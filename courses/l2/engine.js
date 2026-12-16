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

// ================================================================ topologie (viewBox 760×300)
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
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || esc0;
  const pos = lab.pos || {}, c = L.c; let s = '';
  const v = lab.vlan || 10;
  const storm = Object.keys(c.storm).map(Number);
  const pairs = {};
  for (const l of L.links) { const k = [l.a.d, l.b.d].sort().join('~'); (pairs[k] ||= []).push(l); }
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
      for (const e of [l.a, l.b]) { const x = endInfo(L, e.d, e.p, vv); ends.push(x); }
      const ss = ends.filter(Boolean).map(x => x.st);
      if (ss.includes('down')) st = 'down'; else if (ss.includes('stuck')) st = 'stuck'; else if (ss.includes('two')) st = 'two'; else if (ss.includes('idle')) st = 'idle';
      if (storm.length && [l.a, l.b].some(e => storm.some(sv => (c.storm[sv].ports || []).some(([dn, lp]) => dn === e.d && (lp === e.p || X.physOf(L, dn, lp).includes(e.p)))))) st = 'stuck';
    }
    if (st === 'down' && [l.a, l.b].some(e => L.D[e.d].ifs && L.D[e.d].ifs[e.p] && L.D[e.d].ifs[e.p].err)) ends[0] = ends[0] || null;
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${st}"/>`;
    const tt = Math.min(.42, Math.max(.2, 46 / len));
    [[l.a, tt], [l.b, 1 - tt]].forEach(([e, t], k) => {
      const d = L.D[e.d]; if (!d || (d.kind !== 'sw' && d.kind !== 'rt')) return;
      const px = x1 + dx * t + nx * 12 * (k ? -1 : 1), py = y1 + dy * t + ny * 12 * (k ? -1 : 1);
      const info = ends[k]; const err = d.ifs[e.p] && d.ifs[e.p].err;
      const po = d.kind === 'sw' && X.logical(L, e.d, e.p) !== e.p ? X.logical(L, e.d, e.p) : '';
      s += `<text x="${px}" y="${py + 4}" class="tif">${esc(e.p)}${po ? ' · ' + po : ''}</text>`;
      if (err || (info && info.txt)) s += `<text x="${px}" y="${py + 16}" class="tif l2-role ${err ? 'l2-err' : info.st === 'two' || info.st === 'stuck' ? 'l2-blk' : ''}">${esc(err ? 'err-disabled (' + err + ')' : info.txt)}</text>`;
    });
  });
  if (storm.length) s += `<text x="380" y="18" class="tarl l2-storm">Boucle active : tempête de diffusion dans le${storm.length > 1 ? 's' : ''} VLAN ${storm.join(', ')}</text>`;
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue; const term = !!(lab.routers || {})[dn];
    let icon, sub = '', badge = '';
    if (d.kind === 'sw') {
      const t = X.api.stp(L, dn, v); const root = t && t.root === t.bid && Object.keys(t.ports).length;
      icon = swIcon(x, y, root ? 'root' : ''); sub = t ? `${d.stp.mode === 'mst' ? 'MST' + X.mstInst(d, v) : 'VLAN ' + v} · prio ${X.bidPrio(t.bid)}` : d.model;
      if (root) badge = `racine ${d.stp.mode === 'mst' ? 'MST' + X.mstInst(d, v) : 'VLAN ' + v}`;
    } else if (d.kind === 'rt') { icon = RT(x, y, 22, ''); sub = d.model; }
    else if (d.kind === 'dumb') { icon = dumbIcon(x, y); sub = 'non administrable'; }
    else { const l = X.api.lease(L, dn); const H = X.HOSTS[dn]; const ip = H.ip === 'dhcp' ? (l ? l.ip + (l.rogue ? ' (pirate)' : '') : 'pas de bail DHCP') : H.ip.split('/')[0]; icon = hostIcon(x, y, H.ip === 'dhcp' && (!l || l.rogue) ? 'bad' : ''); sub = ip; }
    const small = d.kind === 'host' || d.kind === 'dumb';
    s += `<g class="tnode ${sel === dn ? 'sel' : ''} ${term ? '' : 'l2-passive'}" ${term ? `data-r="${dn}" tabindex="0" role="button" aria-label="Terminal de ${dn}"` : ''}><circle cx="${x}" cy="${y + 6}" r="${small ? 26 : 38}" fill="transparent"/>${icon}<text x="${x}" y="${y + (small ? 30 : 34)}" class="tnm ${small ? 'sm' : ''}">${esc(dn)}</text><text x="${x}" y="${y + (small ? 43 : 48)}" class="trid">${esc(sub)}</text>${badge ? `<text x="${x}" y="${y - 22}" class="tbadge">${esc(badge)}</text>` : ''}</g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: X.createLab, snapshot: X.snapshot, restore: X.restore, tick: X.tick, api: X.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
