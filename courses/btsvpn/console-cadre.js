/* Uptime · Relier les sites et les télétravailleurs — cadre commun des fenêtres : échappement, icônes au trait, navigation dans la
   barre d'adresse simulée, boîtes de dialogue accessibles, rafraîchissement quand l'état change ailleurs (terminal). */
(function (G) {
'use strict';
const X = G.BVP;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const svg = d => `<svg viewBox="0 0 20 20" class="ic" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  plus: svg('<path d="M10 4v12M4 10h12"/>'), croix: svg('<path d="M5 5l10 10M15 5L5 15"/>'), corb: svg('<path d="M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10"/>'), crayon: svg('<path d="M4 16l1-4 8-8 3 3-8 8z"/>'), bas: svg('<path d="M6 8l4 4 4-4"/>'), droite: svg('<path d="M8 5l5 5-5 5"/>'), haut: svg('<path d="M10 16V5M5 10l5-5 5 5"/>'), rafr: svg('<path d="M15 7a6 6 0 1 0 1 5M16 3v4h-4"/>'),
  dossier: svg('<path d="M3 5h5l2 2h7v9H3z"/>'), fichier: svg('<path d="M5 3h7l3 3v11H5zM12 3v3h3"/>'), globe: svg('<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c5 5 5 9 0 14M10 3c-5 5-5 9 0 14"/>'), bouclier: svg('<path d="M10 3l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V5z"/>'), alerte: svg('<path d="M10 3l8 14H2zM10 8v4M10 14.500v.5"/>'), info: svg('<circle cx="10" cy="10" r="7"/><path d="M10 9v5M10 6v.5"/>'), ok: svg('<path d="M4 10l4 4 8-9"/>'), cle: svg('<circle cx="7" cy="13" r="3"/><path d="M9 11l7-7M13 7l2 2"/>'), ecran: svg('<rect x="3" y="4" width="14" height="9" rx="1"/><path d="M7 16h6"/>'), journal: svg('<path d="M5 3h10v14H5zM8 7h4M8 10h4M8 13h2"/>'), gens: svg('<circle cx="10" cy="7" r="3"/><path d="M4 17c0-4 3-6 6-6s6 2 6 6"/>'), grille: svg('<path d="M3 4h14v12H3zM3 8h14M3 12h14M8 4v12"/>'), oeil: svg('<path d="M2 10c3-5 13-5 16 0-3 5-13 5-16 0z"/><circle cx="10" cy="10" r="2"/>'), prise: svg('<path d="M7 3v4M13 3v4M5 7h10v3a5 5 0 0 1-10 0zM10 15v3"/>'),
};
// racine d'une fenêtre ; la classe s'ajoute au cadre commun
function monter(el, cls) { el.innerHTML = `<div class="bvp-root ${cls}"></div>`; return el.firstElementChild; }
function nav(ctx, route, url) { ctx.L.ui.route = route; ctx.setUrl(url); }
// Redessine quand l'état change ailleurs, sauf si l'apprenant est en train d'écrire dans la fenêtre
function veiller(R, signature, dessiner) { let s = signature(); const t = setInterval(() => { if (!R.isConnected) return; const n = signature(); if (n === s || (R.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) return; s = n; dessiner(); }, 800); return () => clearInterval(t); }
/* boîte de dialogue : { titre, corps, boutons: [{ t, pri, f(boite) -> false pour rester }], large } ; Échap ferme, Tab reste dedans */
function boite(R, o) {
  const avant = document.activeElement, v = document.createElement('div'); v.className = 'bvp-voile'; v.innerHTML = `<div class="bvp-dlg ${o.large ? 'large' : ''}" role="dialog" aria-modal="true" aria-label="${esc(o.titre)}"><header><b>${esc(o.titre)}</b><button type="button" data-x aria-label="Fermer">${I.croix}</button></header><div class="corps">${o.corps}</div><p class="faute" role="alert" hidden></p><footer>${(o.boutons || [{ t: 'OK', pri: 1 }]).map((b, i) => `<button type="button" class="${b.pri ? 'pri' : ''}" data-b="${i}">${esc(b.t)}</button>`).join('')}</footer></div>`; R.appendChild(v);
  const D = v.firstElementChild, fermer = () => { v.remove(); if (avant && avant.isConnected) avant.focus(); }, faute = m => { const p = D.querySelector('.faute'); p.hidden = !m; p.textContent = m || ''; return false; };
  v.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x != null) fermer(); else if (b.dataset.b != null) { const k = (o.boutons || [{}])[+b.dataset.b]; if (!k.f || k.f(D, faute) !== false) fermer(); } });
  v.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); fermer(); return; } if (e.key !== 'Tab') return; const F = [...D.querySelectorAll('button,input,select,textarea')].filter(x => !x.disabled && x.offsetParent), a = F[0], z = F[F.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } });
  const f = D.querySelector('.corps input,.corps textarea,.corps select') || D.querySelector('footer .pri') || D.querySelector('button'); if (f) f.focus(); if (o.pret) o.pret(D, faute); return { fermer, D };
}
const heure = (t, sec) => { const d = new Date(t + 36e5), z = n => String(n).padStart(2, '0'); return `${z(d.getUTCHours())}:${z(d.getUTCMinutes())}${sec ? ':' + z(d.getUTCSeconds()) : ''}`; };
const date = t => { const d = new Date(t + 36e5), z = n => String(n).padStart(2, '0'); return `${z(d.getUTCDate())}/${z(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
X.K = { esc, I, svg, monter, nav, veiller, boite, heure, date };
})(typeof window !== 'undefined' ? window : globalThis);
