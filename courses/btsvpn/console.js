/* Uptime · Relier les sites et les télétravailleurs — fenêtre « Captures » (un lecteur de trames, trois points d'écoute du même
   réseau) et liste des fenêtres d'une mission. Le lecteur vient de console-trames.js ; les autres fenêtres de
   console-nomade.js, console-parefeu.js, console-distant.js et console-dossier.js. */
(function (G) {
'use strict';
const X = G.BVP, { esc, I, monter, nav, veiller } = X.K, T = X.trames, P = X.POINTS;

// ================================================================ captures
/* Trois écoutes simultanées : la même activité, vue sur Internet, au siège et à Lyon. Une comparaison met côte à côte ce que lit un
   curieux et ce que lit le destinataire. */
const lisible = o => { const s = o.map(x => x > 31 && x < 127 ? String.fromCharCode(x) : '.').join(''); return s; };
// ce qu'un curieux peut tirer d'une liste de trames
X.fuites = tr => { const o = { ips: new Set(), secrets: false, contenu: false, protos: {} }; for (const t of tr) { o.protos[t.proto] = (o.protos[t.proto] || 0) + 1; for (const a of t.champs['ip.addr'] || []) if (/^10\.|^192\.168\./.test(a)) o.ips.add(a); const s = lisible(t.o); if (s.includes('motdepasse=')) o.secrets = true; if (/Maillot|remise|Tarifs/.test(s)) o.contenu = true; } return o; };
X.monterCaptures = (el, ctx) => {
  const L = ctx.L, R = monter(el, 'bvp-cap'), pts = L.V.R['rt-lyon'] ? ['wan', 'siege', 'lyon'] : ['wan', 'siege'], u = L.ui.cap ||= { p: 'wan', vue: 'lect', l: {} }; let lect = null;
  const url = () => nav(ctx, `cap:${u.vue === 'comp' ? 'comparer' : u.p}`, `capture://${u.vue === 'comp' ? 'comparaison' : P[u.p].carte.replace(/\s/g, '/').toLowerCase()}`), trames = p => T.analyser(X.tramesDe(L, p || u.p));
  function tete() { return `<div class="points" role="tablist" aria-label="Point d'écoute">${pts.map(p => `<button type="button" role="tab" aria-selected="${u.vue === 'lect' && u.p === p}" class="${u.vue === 'lect' && u.p === p ? 'on' : ''}" data-p="${p}">${p === 'wan' ? I.globe : I.prise}<span><b>${p === 'wan' ? 'Sur Internet' : p === 'siege' ? 'Au siège' : 'À Lyon'}</b><small>${esc(P[p].carte)}</small></span></button>`).join('')}<button type="button" role="tab" aria-selected="${u.vue === 'comp'}" class="${u.vue === 'comp' ? 'on' : ''}" data-comp>${I.oeil}<span><b>Comparer</b><small>curieux et destinataire</small></span></button></div>`; }
  function comparer() {
    const A = trames('wan'), B = trames('siege'), f = X.fuites(A), g = X.fuites(B), col = (t, s, x, n) => `<section><h3>${t}</h3><p class="p">${s}</p><ul>${[[x.ips.size ? `Adresses internes visibles : ${[...x.ips].slice(0, 4).join(', ')}` : 'Aucune adresse interne visible', !!x.ips.size], [x.secrets ? 'Le mot de passe du dépôt est lisible' : 'Aucun mot de passe lisible', x.secrets], [x.contenu ? 'Le contenu des échanges est lisible' : 'Le contenu est illisible', x.contenu]].map(([m, v]) => `<li class="${v ? 'vu' : 'non'}">${v ? I.oeil : I.bouclier}${esc(m)}</li>`).join('')}</ul><table><tbody>${Object.entries(x.protos).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v} trame${v > 1 ? 's' : ''}</td></tr>`).join('') || `<tr><td>${n}</td></tr>`}</tbody></table></section>`;
    return `<div class="comp">${!L.cap ? '<p class="vide">Lance d\'abord une capture, dans l\'onglet « Sur Internet ».</p>' : col('Sur Internet', 'Ce que lit un curieux entre les deux sites.', f, 'Rien n\'est passé.') + col('Au siège', 'Ce que reçoit le serveur, une fois l\'enveloppe ouverte.', g, 'Rien n\'est arrivé.')}</div>`;
  }
  function dessiner() {
    if (lect) { lect.detruire(); lect = null; } R.innerHTML = tete() + '<div class="zone"></div>'; const Z = R.querySelector('.zone'); if (u.vue === 'comp') { Z.innerHTML = comparer(); return; }
    lect = X.lecteur(Z, { trames: () => trames(), ui: u.l[u.p] ||= {}, carte: P[u.p].carte, capture: { active: () => X.capture.active(L), demarrer: () => { X.capture.demarrer(L); }, arreter: () => X.capture.arreter(L), vider: () => X.capture.vider(L) }, vide: '<p><b>Rien à montrer.</b></p><p>Le bouton bleu démarre la capture. Pendant qu\'elle tourne, les postes travaillent ; tes propres essais au terminal s\'ajoutent.</p>',
      change: q => { const l = u.l[u.p], t = l.sel && trames().find(x => x.n === l.sel); X.ev(L, 'lect', { q, p: u.p, proto: t ? t.proto : null, mdp: !!(t && lisible(t.o).includes('motdepasse=')), filtre: l.filtre || '', champ: t && l.champ != null ? champDe(t, l.champ) : null }); ctx.changed(); } });
  }
  const champDe = (t, c) => { const [i, j] = String(c).split(':'), k = t.couches[+i - 1]; return !k ? 'frame' : j === '' ? k.id : (k.champs[+j] || {}).k || k.id; };
  R.addEventListener('click', e => { const b = e.target.closest('[data-p],[data-comp]'); if (!b || b.closest('.bvp-lect')) return; if (b.dataset.p) { u.vue = 'lect'; u.p = b.dataset.p; } else { u.vue = 'comp'; const f = X.fuites(trames('wan')); X.ev(L, 'comparer', { fait: !!(L.cap && L.cap.ev.length), clair: f.contenu, n: Object.keys(f.protos).length, esp: !!f.protos.ESP, wg: !!f.protos.WireGuard }); } dessiner(); url(); ctx.changed(); });
  dessiner(); url(); const fin = veiller(R, () => L.cap ? L.cap.t0 + '/' + L.cap.ev.length : '', () => { if (u.vue === 'comp') dessiner(); else if (lect) lect.rafraichir(); });
  return { destroy() { fin(); if (lect) lect.detruire(); }, go(r) { const v = String(r).split(':')[1]; if (v === 'comparer') u.vue = 'comp'; else if (pts.includes(v)) { u.vue = 'lect'; u.p = v; } dessiner(); } };
};

// ================================================================ fenêtres d'une mission
const TOUTES = { cap: L => ({ id: 'cap', label: 'Captures', url: 'capture://', mount: X.monterCaptures }), dos: L => ({ id: 'dos', label: 'Dossier VPN', url: 'https://dossier.aurora.local/vpn', mount: X.monterDossier }), rem: L => ({ id: 'rem', label: 'Bureau à distance', url: 'remmina://connexions', mount: X.monterDistant }), thomas: L => ({ id: 'thomas', label: 'PC-THOMAS', url: 'pc-thomas://wireguard', mount: X.monterNomade('PC-THOMAS') }), ines: L => ({ id: 'ines', label: 'PC-INES', url: 'pc-ines://wireguard', mount: X.monterNomade('PC-INES') }), pf: L => ({ id: 'pf', label: 'fw-annecy', url: 'https://192.168.70.1/', mount: X.monterParefeu }) };
X.consoles = L => ((L.spec && L.spec.consoles) || []).map(k => TOUTES[k](L));
})(typeof window !== 'undefined' ? window : globalThis);
