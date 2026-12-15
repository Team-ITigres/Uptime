/* Uptime — démarrage (dernier script chargé). */
(function (G) {
'use strict';
const U = G.Uptime;
const start = () => { try { U.boot(); } catch (e) { console.error(e); const r = document.getElementById('u-root'); if (r) r.innerHTML = '<p style="padding:40px;font:16px system-ui">Uptime n\'a pas pu démarrer : ' + U.esc(e.message) + '</p>'; } };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
