/* Uptime — cours btsip : adaptateur G.ENGINE. Route chaque onglet vers le bon interpréteur (routeur IOS XE ou poste
   Windows), dessine le schéma du réseau et déclare les outils du navigateur simulé. */
(function (G) {
'use strict';
const B = G.BIP;
const esc0 = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const session = (L, n) => { L.R[n] = L.R[n] || { out: [] }; return B.dev(L, n).kind === 'rt' ? B.iosSession(L, n) : B.winSession(L, n); };
const exec = (S, line) => S.kind === 'ios' ? B.iosExec(S, line) : B.winExec(S, line);
const prompt = S => S.kind === 'ios' ? B.iosPrompt(S) : B.winPrompt(S);
const complete = (S, line) => S.kind === 'ios' ? B.iosComplete(S, line) : B.winComplete(S, line);
const help = (S, line) => S.kind === 'ios' ? B.iosHelp(S, line) : '';
const classify = l => /^\[Aide\]/.test(l) ? 'ipb-aide' : /^(%|\s*\^$|PING : échec|La requête Ping|'.*' n'est pas|Paramètre |L'ajout|La commande suivante|Success rate is 0|Bad mask|\*\*\*)/.test(l) ? 'err'
  : /(Impossible de joindre|Délai d'attente|TTL expirée)/.test(l) ? 'err' : /^(Réponse de|Success rate is 100|!!!!!)/.test(l) ? 'okk' : /^\*\w{3}\s+\d+ .*%/.test(l) ? 'log' : null;

function tabInfo(L, n) {
  const d = B.dev(L, n);
  if (d.kind === 'rt') { const up = Object.keys(d.ifs).filter(i => d.ifs[i].ip && B.ifUp(L, n, i)).length; return { ok: up > 0, label: `${up} port${up > 1 ? 's' : ''} actif${up > 1 ? 's' : ''}` }; }
  const e = B.eff(L, n); return { ok: !!e.ip && e.src !== 'double' && e.src !== 'auto', label: e.src === 'double' ? 'conflit' : e.ip || 'sans adresse' };
}

// ---------------------------------------------------------------- schéma (viewBox 760×300)
const SHAPE = {
  poste: '<rect x="-17" y="-15" width="34" height="23" rx="3" class="ipb-n-b"/><rect x="-13" y="-11" width="26" height="15" rx="1" class="ipb-n-s"/><path d="M-9 14h18M0 8v6" class="ipb-n-l"/>',
  serveur: '<rect x="-14" y="-17" width="28" height="33" rx="3" class="ipb-n-b"/><path d="M-9 -8h18M-9 1h18M-9 10h10" class="ipb-n-l"/><circle cx="8" cy="10" r="1.8" class="ipb-n-d"/>',
  imprimante: '<path d="M-10 -5v-11h20v11" class="ipb-n-b"/><rect x="-17" y="-5" width="34" height="15" rx="3" class="ipb-n-b"/><rect x="-9" y="4" width="18" height="12" class="ipb-n-s"/><circle cx="12" cy="0" r="1.6" class="ipb-n-d"/>',
  camera: '<rect x="-16" y="-9" width="24" height="17" rx="3" class="ipb-n-b"/><path d="M8 -3l10 -6v17l-10 -6" class="ipb-n-b"/><circle cx="-4" cy="0" r="4" class="ipb-n-s"/>',
  internet: '<path d="M-26 12a11 11 0 0 1 2 -21a15 15 0 0 1 28 -5a12 12 0 0 1 18 9a9 9 0 0 1 0 17z" class="ipb-n-b"/>',
};
function drawTopo(svg, lab, L, sel, RTR, esc) {
  RTR = RTR || G.ROUTER_SVG; esc = esc || esc0; const T = lab.topo || {}, pos = T.pos || {}; let lines = '', nodes = '', segs = '';
  const stEnd = e => { const { d, i } = B.endOf(e), x = B.dev(L, d); if (!x) return 'none'; if (x.kind === 'rt') return x.ifs[i].shut ? 'down' : x.ifs[i].ip || x.ifs[i].v6.length ? 'full' : 'idle'; const f = B.eff(L, d); return f.src === 'double' || !f.ip || f.src === 'auto' ? 'stuck' : 'full'; };
  for (const s of L.D.segs) {
    const c = T.segs && T.segs[s.id];
    if (s.p2p) {
      const [a, b] = s.ends.map(B.endOf), pa = pos[a.d], pb = pos[b.d]; if (!pa || !pb) continue; const up = B.ifUp(L, a.d, a.i) && B.ifUp(L, b.d, b.i);
      lines += `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" class="lk ${up ? 'full' : 'down'}"/>`;
      const at = (p, q, t, dy) => `x="${p[0] + (q[0] - p[0]) * t}" y="${p[1] + (q[1] - p[1]) * t + dy}"`;
      const lab1 = (e, p, q) => { const r = B.dev(L, e.d); return r.kind === 'rt' && !r.hidden ? `<text ${at(p, q, .27, -8)} class="tif">${esc(e.i)}</text>` : ''; };
      lines += lab1(a, pa, pb) + lab1(b, pb, pa) + (s.label ? `<text ${at(pa, pb, .5, 18)} class="tsn">${esc(s.label)}</text>` : ''); continue;
    }
    if (!c) continue;
    for (const e of s.ends) { const { d, i } = B.endOf(e), p = pos[d]; if (!p) continue; lines += `<line x1="${c[0]}" y1="${c[1]}" x2="${p[0]}" y2="${p[1]}" class="lk ${stEnd(e)}"/>`; if (i && !B.dev(L, d).hidden) lines += `<text x="${p[0] + (c[0] - p[0]) * (Math.abs(c[1] - p[1]) > 75 ? .74 : .4) + (Math.abs(c[1] - p[1]) > 75 ? c[0] < p[0] - 20 ? -30 : 30 : 0)}" y="${p[1] + (c[1] - p[1]) * (Math.abs(c[1] - p[1]) > 75 ? .74 : .4) + (Math.abs(c[1] - p[1]) > 75 ? 3 : -7)}" class="tif">${esc(i)}</text>`; }
    segs += `<g class="ipb-sw"><rect x="${c[0] - 58}" y="${c[1] - 13}" width="116" height="26" rx="8"/><text x="${c[0]}" y="${c[1] + 4}">${esc(s.label || s.id)}</text></g>`;
  }
  for (const [n, p] of Object.entries(pos)) {
    const d = B.dev(L, n); if (!d) continue; const open = lab.routers && lab.routers[n]; const at = open ? `class="tnode ${sel === n ? 'sel' : ''}" data-r="${esc(n)}" tabindex="0" role="button" aria-label="Terminal de ${esc(n)}"` : 'class="ipb-fix"';
    if (d.kind === 'rt' && !d.hidden) nodes += `<g ${at}><circle cx="${p[0]}" cy="${p[1]}" r="34" fill="transparent"/>${RTR(p[0], p[1], 24)}<text x="${p[0]}" y="${p[1] + 38}" class="tnm">${esc(n)}</text></g>`;
    else { const e = d.hidden ? { ip: d.label || '' } : B.eff(L, n); nodes += `<g ${at}><circle cx="${p[0]}" cy="${p[1]}" r="30" fill="transparent"/><g class="ipb-n ${e.src === 'double' || e.src === 'auto' ? 'ko' : ''}" transform="translate(${p[0]},${p[1]})">${SHAPE[d.hidden ? 'internet' : d.type] || SHAPE.poste}</g><text x="${p[0]}" y="${p[1] + 32}" class="tnm sm">${esc(d.hidden ? d.hidden === true ? 'Internet' : d.hidden : n)}</text><text x="${p[0]}" y="${p[1] + 46}" class="trid">${esc(e.src === 'double' ? e.want + ' en double' : e.ip ? e.ip + (e.l ? '/' + e.l : '') : 'sans adresse')}</text></g>`; }
  }
  svg.innerHTML = lines + segs + nodes;
}
const legend = '<span class="full">actif</span><span class="idle">sans adresse</span><span class="stuck">adresse inutilisable</span><span class="down">éteint</span>';

// ---------------------------------------------------------------- lectures pour les objectifs
const api = {
  ev: B.ev, reach: B.reach, ping: B.ping, eff: B.eff, info: B.info, ifUp: B.ifUp, dev: B.dev,
  pc: (L, n, ip, l, gw) => { const e = B.eff(L, n); return e.src !== 'double' && e.ip === ip && e.l === l && (gw === undefined || e.gw === gw); },
  rif: (L, n, i, ip, l) => { const x = B.dev(L, n).ifs[i]; return !!x && x.ip === ip && x.l === l && B.ifUp(L, n, i); },
  route: (L, n, p, l, nh) => B.rib(L, n, p.includes(':') ? 6 : 4).some(e => e.code === 'S' && B.fa(p.includes(':') ? 6 : 4, e.p) === p && e.l === l && (!nh || e.nh === nh)),
  saved: (L, n) => { const d = B.dev(L, n); return !!d.startup && d.startup === B.cfgLines(d).join('\n'); },
  pinged: (L, a, b) => B.ev(L, 'ping', e => e.d === a && e.dst === b && e.ok) && B.reach(L, a, b),
  planNet: (L, c) => L.D.plan.nets.find(x => x.cidr === c) || null,
  run: (L, d, re) => B.ev(L, 'cmd', e => e.d === d && re.test(e.c)),
};
B.engine = G.ENGINE = { createLab: B.createLab, snapshot: B.snapshot, restore: B.restore, session, exec, prompt, complete, help, classify, tabInfo, drawTopo, legend, api, consoles: L => B.consoles(L) };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
