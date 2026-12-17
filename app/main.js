/* Uptime — démarrage (dernier script chargé). */
(function (G) {
'use strict';
const U = G.Uptime;
const start = () => { try { U.boot(); } catch (e) { console.error(e); const r = document.getElementById('u-root'); if (r) r.innerHTML = '<p style="padding:40px;font:16px system-ui">Uptime n\'a pas pu démarrer : ' + U.esc(e.message) + '</p>'; } };
// En http(s), la réponse du serveur de comptes (U.account.init) arrive avant le premier affichage : l'écran
// « Uptime démarre… » reste en place pendant l'attente. En file://, init ne renvoie rien et le démarrage est immédiat.
const go = () => { const p = U.account && U.account.init(); if (p && p.then) p.then(start, start); else start(); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})(window);
