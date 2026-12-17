/* Uptime — cours L2 : adaptateur window.ENGINE construit sur G.L2SW (sim.js).
   Terminaux IOS-XE des commutateurs Catalyst et du routeur C8200, onglets, légende et topologie SVG :
   chaque lien montre l'état calculé par le spanning tree pour le VLAN suivi (transmet, bloqué, incohérent,
   boucle) et le commutateur racine porte un badge. */
(function (G) {
'use strict';
const X = G.L2SW;
if (!X) throw new Error('L2 : sim.js doit être chargé avant engine.js');
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ================================================================ terminaux
function session(L, name) {
  const d = L.D[name]; L.R[name] = L.R[name] || { out: [] };
  if (!d || (d.kind !== 'sw' && d.kind !== 'rt')) return { L, rn: name, kind: 'none', mode: 'exec', ifs: [] };
  return X.iosSession(L, name);
}
function prompt(S) { return S.kind === 'ios' ? X.iosPrompt(S) : '> '; }
function exec(S, line) {
  if (S.kind !== 'ios') return { out: 'Cet équipement n\'a pas de console.' };
  try { return X.iosExec(S, String(line || '')); } catch (e) { return { out: '% Erreur interne du simulateur : ' + e.message }; }
}
function complete(S, line) { return S.kind === 'ios' ? X.iosComplete(S, line) : null; }
function help(S, line) { return S.kind === 'ios' ? X.iosHelp(S, line) : ''; }
function classify(t) {
  if (/^\*\w{3} \d+ [\d:.]+: %(PM-4-ERR_DISABLE|SPANTREE-2-(BLOCK|ROOTGUARD_BLOCK|LOOPGUARD_BLOCK|RECV_PVID|CHNL)|PORT_SECURITY-2|STORM_CONTROL-3|SW_MATM-4|UDLD-4|SW_DAI-4|CDP-4-NATIVE|SPANTREE-7|EC-5-CANNOT|EC-5-L3DONT)/.test(t)) return 'err';
  if (/^\*\w{3} \d+ [\d:.]+: %/.test(t)) return 'log';
  if (/^Success rate is 100 percent|^!!!!!$|^\.!!!!$|^\[OK\]$/.test(t)) return 'okk';
  if (/^Success rate is 0 percent|^\.\.\.\.\.$/.test(t)) return 'err';
  if (/^(%|Command rejected|Conflict between|Total secure mac-addresses|Default VLAN|VTP VLAN configuration not allowed)/.test(t) || /^\s*\^$/.test(t)) return 'err';
  if (/ (BKN\*|BLK) /.test(t) || /\((s|I|D)\)/.test(t) && /^\d+\s+Po\d/.test(t) || /err-disabled/.test(t)) return 'chg';
  return null;
}

// ================================================================ onglets et légende
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'rt') { const n = Object.keys(d.ifs).filter(i => i.includes('.') && d.ifs[i].ip != null).length; return { ok: n > 0, label: n ? `${n} sous-interface${n > 1 ? 's' : ''}` : 'aucune sous-interface' }; }
  const err = Object.values(d.ifs).filter(i => i.err).length;
  if (err) return { ok: false, label: `${err} port${err > 1 ? 's' : ''} err-disabled` };
  if (Object.values(L.c.storm).some(s => !s.limited && s.ports.some(([x]) => x === rn))) return { ok: false, label: 'tempête de diffusion' };
  const roots = Object.entries(L.c.stp[rn] || {}).filter(([k, t]) => t.root === t.bid && Object.keys(t.ports).length).map(([k]) => k);
  const mode = d.stp.mode === 'mst' ? 'MST' : d.stp.mode === 'pvst' ? 'PVST+' : 'Rapid PVST+';
  if (roots.length) return { ok: true, label: `${mode} · racine ${roots.length > 2 ? roots.length + ' arbres' : roots.map(k => (k[0] === 'm' ? 'MST' : 'VLAN ') + k.slice(1)).join(', ')}` };
  return { ok: true, label: mode };
}
const legend = '<span class="full">transmet</span><span class="two">bloqué par STP</span><span class="stuck">boucle ou incohérence</span><span class="idle">VLAN non transporté</span><span class="down">coupé ou err-disabled</span>';

// ================================================================ topologie (positions 760×300, dessinées dans un viewBox 760×400)
function swIcon(x, y, cls) { return `<g class="l2-swi ${cls || ''}"><rect x="${x - 30}" y="${y - 14}" width="60" height="28" rx="6"/><path d="M${x - 18},${y - 4}h30l-5,-4M${x + 18},${y + 5}h-30l5,4"/></g>`; }
function hostIcon(x, y, cls) { return `<g class="l2-hst ${cls || ''}"><rect x="${x - 17}" y="${y - 13}" width="34" height="23" rx="3"/><path d="M${x - 8},${y + 15}h16M${x},${y + 10}v5"/></g>`; }
function dumbIcon(x, y) { return `<g class="l2-dmb"><rect x="${x - 22}" y="${y - 9}" width="44" height="18" rx="4"/><circle cx="${x - 11}" cy="${y}" r="2.5"/><circle cx="${x - 3}" cy="${y}" r="2.5"/><circle cx="${x + 5}" cy="${y}" r="2.5"/><circle cx="${x + 13}" cy="${y}" r="2.5"/></g>`; }
const SHORT = { Root: 'Root', Desg: 'Desg', Altn: 'Altn', Back: 'Back' };
function endInfo(L, dn, ifn, v) {
  const d = L.D[dn]; if (!d || d.kind !== 'sw') return null;
  const i = d.ifs[ifn]; if (i.err) return { st: 'down', txt: 'err-disabled' };
  const lp = X.logical(L, dn, ifn); const x = L.c.V[dn + '|' + lp];
  if (!x || !x.up) return { st: 'down', txt: '' };
  if (x.inc && x.inc[v]) return { st: 'stuck', txt: x.inc[v] + '_Inc' };
  if (!x.vl.includes(v)) return { st: 'idle', txt: '' };
  const s = X.vstate(L, dn, lp, v); if (!s) return { st: 'idle', txt: '' };
  if (s.inc) return { st: 'stuck', txt: s.inc + '_Inc' };
  const txt = (SHORT[s.role] || '') + (s.sts !== 'FWD' ? ' ' + s.sts : '');
  if (s.sts === 'BLK' || s.sts === 'LIS' || s.sts === 'LRN') return { st: 'two', txt };
  return { st: 'full', txt };
}
// Les positions des missions sont données dans un repère 760×300 ; on les étire verticalement (viewBox 760×400)
// pour laisser de la place aux étiquettes de ports, que l'on pose ensuite une à une à un endroit libre.
const VB = '0 0 760 400', SY = y => Math.round(y * 1.2 + 14);
const CW = { tif: 6.7, tnm: 8.4, sm: 7.4, trid: 6.7 }; // largeur moyenne d'un caractère (unités du svg)
const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
function nodeBoxes(x, y, kind, name, sub) {
  const small = kind === 'host' || kind === 'dumb';
  const ic = kind === 'sw' ? [32, 16] : kind === 'rt' ? [24, 24] : kind === 'dumb' ? [24, 11] : [19, 15];
  const nw = name.length * (small ? CW.sm : CW.tnm) / 2 + 3, sw = sub.length * CW.trid / 2 + 3;
  const ny = small ? 30 : 34, sy = small ? 43 : 48;
  return [[x - ic[0], y - ic[1], x + ic[0], y + ic[1]], [x - nw, y + ny - 13, x + nw, y + ny + 3], [x - sw, y + sy - 10, x + sw, y + sy + 3]];
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0;
  if (svg.getAttribute && svg.getAttribute('viewBox') !== VB) svg.setAttribute('viewBox', VB);
  const pos = {}; for (const [k, [x, y]] of Object.entries(lab.pos || {})) pos[k] = [x, SY(y)];
  const c = L.c; let s = '', labels = '';
  const v = lab.vlan || 10;
  const storm = Object.keys(c.storm).map(Number);
  // 1. nœuds : texte affiché et zones occupées
  const nodes = {}, boxes = [];
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue;
    let sub = '', root = false, inst = '';
    if (d.kind === 'sw') {
      const t = X.api.stp(L, dn, v); root = !!(t && t.root === t.bid && Object.keys(t.ports).length);
      inst = d.stp.mode === 'mst' ? 'MST' + X.mstInst(d, v) + ' · ' : '';
      sub = t ? `${inst}${root ? 'racine · ' : ''}prio ${X.bidPrio(t.bid)}` : d.model;
    } else if (d.kind === 'rt') sub = d.model;
    else if (d.kind === 'dumb') sub = 'non administrable';
    else { const l = X.api.lease(L, dn); const H = X.HOSTS[dn]; sub = H.ip === 'dhcp' ? (l ? l.ip + (l.rogue ? ' (pirate)' : '') : 'pas de bail DHCP') : H.ip.split('/')[0]; }
    nodes[dn] = { x, y, d, sub, root, inst };
    boxes.push(...nodeBoxes(x, y, d.kind, dn, sub));
  }
  if (storm.length) boxes.push([150, 4, 610, 26]);
  // 2. liens et étiquettes de ports
  const pairs = {};
  for (const l of L.links) { const k = [l.a.d, l.b.d].sort().join('~'); (pairs[k] ||= []).push(l); }
  const toPlace = [];
  for (const grp of Object.values(pairs)) grp.forEach((l, gi) => {
    const A = pos[l.a.d], B = pos[l.b.d]; if (!A || !B) return;
    const off = (gi - (grp.length - 1) / 2) * 12;
    const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const x1 = A[0] + nx * off, y1 = A[1] + ny * off, x2 = B[0] + nx * off, y2 = B[1] + ny * off;
    const P = c.P[l.a.d + '|' + l.a.p];
    const da = L.D[l.a.d], db = L.D[l.b.d];
    let st = 'full'; const ends = [];
    if (!P || !P.up) st = 'down';
    else {
      const hv = da.kind === 'host' ? X.api.hostVlan(L, l.a.d) : db.kind === 'host' ? X.api.hostVlan(L, l.b.d) : null;
      const vv = hv != null ? hv : v;
      for (const e of [l.a, l.b]) ends.push(endInfo(L, e.d, e.p, vv));
      const ss = ends.filter(Boolean).map(x => x.st);
      if (ss.includes('down')) st = 'down'; else if (ss.includes('stuck')) st = 'stuck'; else if (ss.includes('two')) st = 'two'; else if (ss.includes('idle')) st = 'idle';
      if (storm.length && [l.a, l.b].some(e => storm.some(sv => (c.storm[sv].ports || []).some(([dn, lp]) => dn === e.d && (lp === e.p || X.physOf(L, dn, lp).includes(e.p)))))) st = 'stuck';
    }
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${st}"/>`;
    [[l.a, x1, y1, 1], [l.b, x2, y2, -1]].forEach(([e, ox, oy, sg], k) => {
      const d = L.D[e.d]; if (!d || (d.kind !== 'sw' && d.kind !== 'rt')) return;
      const info = ends[k]; const err = d.ifs[e.p] && d.ifs[e.p].err;
      const po = d.kind === 'sw' && X.logical(L, e.d, e.p) !== e.p ? X.logical(L, e.d, e.p) : '';
      const l1 = e.p + (po ? ' · ' + po : ''), l2 = err ? 'err-disabled (' + err + ')' : info && info.txt ? info.txt : '';
      const cls2 = err ? 'l2-err' : info && (info.st === 'two' || info.st === 'stuck') ? 'l2-blk' : '';
      toPlace.push({ ox, oy, ux: sg * dx / len, uy: sg * dy / len, len, l1, l2, cls2, gi });
    });
  });
  // pose gloutonne : au plus près de son équipement, sans chevaucher icônes, noms ni étiquettes déjà posées
  const placed = [];
  for (const t of toPlace) {
    const w = Math.max(t.l1.length, t.l2.length) * CW.tif / 2 + 3, h = t.l2 ? 13 : 7;
    const box = (cx, cy) => [cx - w, cy - 7, cx + w, cy - 7 + 2 * h];
    const px = -t.uy, py = t.ux; let best = null, bestN = 1e9;
    for (let d = 26 + t.gi * 2; d <= t.len - 30 && bestN; d += 3) for (const o of [0, 13, -13]) {
      const cx = t.ox + t.ux * d + px * o, cy = t.oy + t.uy * d + py * o, bx = box(cx, cy);
      const n = boxes.filter(b => hit(b, bx)).length * 2 + placed.filter(b => hit(b, bx)).length + (d > t.len / 2 ? 0.5 : 0) + (o ? 0.25 : 0);
      if (n < bestN) { bestN = n; best = [cx, cy, bx]; if (!n) break; }
    }
    if (!best) { const d = t.len / 2, cx = t.ox + t.ux * d, cy = t.oy + t.uy * d; best = [cx, cy, box(cx, cy)]; }
    placed.push(best[2]);
    const [cx, cy, bx] = best;
    labels += `<rect x="${(bx[0] + 1).toFixed(1)}" y="${(bx[1] + 1).toFixed(1)}" width="${(bx[2] - bx[0] - 2).toFixed(1)}" height="${(bx[3] - bx[1] - 1).toFixed(1)}" rx="3" class="l2-tbg"/>`;
    labels += `<text x="${cx.toFixed(1)}" y="${(cy + 4).toFixed(1)}" class="tif">${esc(t.l1)}</text>`;
    if (t.l2) labels += `<text x="${cx.toFixed(1)}" y="${(cy + 16).toFixed(1)}" class="tif l2-role ${t.cls2}">${esc(t.l2)}</text>`;
  }
  s += labels;
  s += `<text x="10" y="20" class="tarl l2-cap">Spanning tree affiché : VLAN ${v}</text>`;
  if (storm.length) s += `<text x="380" y="20" class="tarl l2-storm">Boucle active : tempête de diffusion dans le${storm.length > 1 ? 's' : ''} VLAN ${storm.join(', ')}</text>`;
  // 3. nœuds par-dessus les liens
  for (const [dn, n] of Object.entries(nodes)) {
    const { x, y, d, sub, root, inst } = n; const term = !!(lab.routers || {})[dn];
    let icon;
    if (d.kind === 'sw') icon = swIcon(x, y, root ? 'root' : '');
    else if (d.kind === 'rt') icon = RT(x, y, 22, '');
    else if (d.kind === 'dumb') icon = dumbIcon(x, y);
    else { const l = X.api.lease(L, dn); const H = X.HOSTS[dn]; icon = hostIcon(x, y, H.ip === 'dhcp' && (!l || l.rogue) ? 'bad' : ''); }
    const small = d.kind === 'host' || d.kind === 'dumb';
    const bb = nodeBoxes(x, y, d.kind, dn, sub), tb = [Math.min(bb[1][0], bb[2][0]), bb[1][1], Math.max(bb[1][2], bb[2][2]), bb[2][3]];
    const bg = `<rect x="${tb[0].toFixed(1)}" y="${tb[1].toFixed(1)}" width="${(tb[2] - tb[0]).toFixed(1)}" height="${(tb[3] - tb[1]).toFixed(1)}" rx="4" class="l2-tbg"/>`;
    const subTxt = root ? `${esc(inst)}<tspan class="l2-rootx">racine</tspan> · ${esc(sub.slice(inst.length + 9))}` : esc(sub);
    s += `<g class="tnode ${sel === dn ? 'sel' : ''} ${term ? '' : 'l2-passive'}" ${term ? `data-r="${dn}" tabindex="0" role="button" aria-label="Terminal de ${dn}${root ? ', racine du spanning tree' : ''}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 38}" fill="transparent"/>${bg}${icon}<text x="${x}" y="${y + (small ? 30 : 34)}" class="tnm ${small ? 'sm' : ''}">${esc(dn)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${subTxt}</text></g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
