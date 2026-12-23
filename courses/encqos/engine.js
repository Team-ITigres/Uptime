/* Uptime — cours ENCQOS : adaptateur window.ENGINE et topologie. Le modèle réseau et la CLI IOS XE vivent dans sim.js (G.EQOS).
   La topologie montre l'effet des politiques (débit, pertes, DSCP sur le lien, MOS), jamais la classe choisie :
   retrouver la classe, c'est le travail de l'apprenant. */
(function (G) {
'use strict';
const Q = G.EQOS;
if (!Q) throw new Error('ENCQOS : sim.js doit être chargé avant engine.js');

function session(L, name) { L.R[name] = L.R[name] || { out: [] }; return Q.iosSession(L, name); }
const prompt = S => Q.iosPrompt(S);
const exec = (S, line) => Q.iosExec(S, line);
const complete = (S, line) => Q.iosComplete(S, line);
const help = (S, line) => Q.iosHelp(S, line);
function classify(t) {
  if (/^\s*\^$|^% /.test(t)) return 'err';
  if (/^\*?Mar {2}9 .*%(LINK|LINEPROTO|SYS|CLEAR)-/.test(t)) return 'log';
  if (/^ +Class-map: |^ +Service-policy ?/.test(t)) return 'eq-t-class';
  if (/b\/w exceed drops: [1-9]|drop rate [1-9]\d* bps$|^ +(exceeded|violated) [1-9]\d* packets/.test(t)) return 'eq-t-drop';
  if (/^Success rate is 100 percent|^\[OK\]/.test(t)) return 'okk';
  return null;
}

// ================================================================ santé d'un flux
const nf = (x, d = 1) => x.toFixed(d).replace('.', ',');
const mbit = k => k >= 1000 ? nf(k / 1000) + ' M' : Math.round(k) + ' k';
function health(L, id) {
  const f = L.F[id], c = (L.c || Q.compute(L)).fl[id]; if (!c) return { s: 'ko', t: '—' };
  if (f.app === 'voix') return { s: c.mos >= 4.2 ? 'ok' : c.mos >= 3.6 ? 'mid' : 'ko', t: 'MOS ' + nf(c.mos, 2) };
  if (!f.el) { const p = c.loss * 100; return { s: c.loss <= (f.mx || 0.01) ? 'ok' : c.loss < 0.05 ? 'mid' : 'ko', t: p < 0.05 ? 'sans perte' : 'perd ' + nf(p, p < 10 ? 1 : 0) + ' %' }; }
  return { s: c.thr >= (f.tgt || 0) ? 'ok' : c.thr >= (f.tgt || 0) * 0.6 ? 'mid' : 'ko', t: mbit(c.thr) + 'bit/s' };
}
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.sw) { const n = Object.values(d.ifs).filter(i => i.sp.in || i.sp.out).length; return { ok: true, label: n ? n + ' port(s) avec politique' : 'aucune politique' }; }
  const bad = Object.keys(L.F).filter(id => L.F[id].dir === rn && health(L, id).s !== 'ok').length;
  return { ok: !bad, label: (d.ifs[Q.WAN].sp.out || 'FIFO') + (bad ? ` · ${bad} flux en peine` : '') };
}
const legend = '<span class="full">tous les flux servis</span><span class="two">un flux en peine</span><span class="stuck">file pleine chez l\'opérateur</span><span class="down">interface coupée</span>';

// ================================================================ topologie (viewBox 760 × 300)
const POS = { 'rt-siege': [92, 44], 'rt-log': [668, 44], 'sw-siege': [92, 168], 'sw-log01': [668, 168] };
const PANEL = { 'rt-siege': [174, 'siège → entrepôt'], 'rt-log': [384, 'entrepôt → siège'] };
const SITE = { 'sw-siege': ['Siège', 'IPBX, ERP, sauvegarde'], 'sw-log01': ['Entrepôt', 'WMS, caméras, voix'] };
function drawTopo(svg, lab, L, sel, RTS, esc) {
  RTS = RTS || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  if (!L.c) Q.compute(L);
  const terms = lab.routers || {}; let s = '', bloat = false;
  s += `<g class="eq-cloud"><rect x="300" y="18" width="160" height="42" rx="21"/><text x="380" y="36" class="eq-ct">Opérateur</text><text x="380" y="51" class="eq-cs">contrat ${Math.round(L.wan.cir / 1e6)} Mbit/s</text></g>`;
  for (const rn of ['rt-siege', 'rt-log']) {
    if (!L.D[rn]) continue; const eg = L.c.eg[rn], ids = Object.keys(L.F).filter(id => L.F[id].dir === rn), left = rn === 'rt-siege', y = POS[rn][1];
    const cls = eg.node.down ? 'down' : eg.prov.bloat ? 'stuck' : ids.some(id => health(L, id).s !== 'ok') ? 'two' : 'full'; if (eg.prov.bloat) bloat = true;
    s += `<line x1="${left ? 116 : 644}" y1="${y}" x2="${left ? 300 : 460}" y2="40" class="lk ${cls}"/>`;
    const [px, title] = PANEL[rn]; if (!ids.length) continue;
    s += `<g class="eq-panel"><rect x="${px}" y="88" width="202" height="${ids.length * 21 + 32}" rx="10"/><text x="${px + 12}" y="107" class="eq-ph">${title}</text>`;
    ids.forEach((id, k) => { const h = health(L, id), c = L.c.fl[id], yy = 127 + k * 21; s += `<circle cx="${px + 16}" cy="${yy - 4}" r="4.5" class="eq-dot ${h.s}"/><text x="${px + 27}" y="${yy}" class="eq-fn">${esc(L.F[id].n)}</text><text x="${px + 121}" y="${yy}" class="eq-fd">${Q.dscpName(c.dWan).toUpperCase().replace('DEFAULT', 'DF')}</text><text x="${px + 193}" y="${yy}" class="eq-fv ${h.s}">${h.t}</text>`; });
    s += '</g>';
  }
  if (bloat) s += '<text x="380" y="78" class="eq-warn">file pleine chez l\'opérateur : ta politique ne décide de rien</text>';
  for (const [r, w] of [['rt-siege', 'sw-siege'], ['rt-log', 'sw-log01']]) if (L.D[r] && L.D[w]) s += `<line x1="${POS[r][0]}" y1="66" x2="${POS[w][0]}" y2="154" class="lk lan"/>`;
  for (const [n, [x, y]] of Object.entries(POS)) {
    const d = L.D[n]; if (!d) continue; const click = terms[n] ? ` data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : '';
    const icon = d.sw ? `<g class="eq-sw"><rect x="${x - 34}" y="${y - 14}" width="68" height="28" rx="6"/><path d="M${x - 20},${y - 4}h40m-6,-4l6,4l-6,4M${x + 20},${y + 5}h-40m6,-4l-6,4l6,4"/></g>` : RTS(x, y, 22, '');
    const lab2 = d.sw ? 'Catalyst 9300' : d.ifs[Q.WAN].sp.out ? 'sortie : ' + d.ifs[Q.WAN].sp.out : 'sortie : FIFO';
    // l'étiquette du routeur se place sous l'icône ; le fil vers le commutateur passe derrière un fond de carte
    const ly = d.sw ? y + 30 : y + 38, tw = Math.min(168, Math.max(n.length, lab2.length) * 6.4 + 8);
    s += `<g class="tnode ${sel === n ? 'sel' : ''}${terms[n] ? '' : ' eq-passive'}"${click}><circle cx="${x}" cy="${y}" r="30" fill="transparent"/>${icon}<rect x="${x - tw / 2}" y="${ly - 11}" width="${tw}" height="29" class="eq-tbg"/><text x="${x}" y="${ly}" class="tnm sm">${esc(n)}</text><text x="${x}" y="${ly + 13}" class="trid">${esc(lab2)}</text></g>`;
    if (d.sw) s += `<text x="${x}" y="${ly + 36}" class="eq-site">${SITE[n][0]}</text><text x="${x}" y="${ly + 50}" class="trid">${SITE[n][1]}</text>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = { createLab: Q.createLab, snapshot: Q.snapshot, restore: Q.restore, tick: Q.tick, api: Object.assign(Q.api, { health }), session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
