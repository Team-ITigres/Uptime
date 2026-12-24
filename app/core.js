/* Uptime — noyau : namespace, utilitaires DOM, icônes, événements, toasts, dialogues. */
(function (G) {
'use strict';
const U = G.Uptime = G.Uptime || {};
U.views = U.views || {};

// ------------------------------------------------------------ utilitaires
U.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
U.$ = (s, r = document) => r.querySelector(s);
U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
U.strip = html => { const d = document.createElement('div'); d.innerHTML = String(html || ''); return d.textContent || ''; };
U.norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
U.plural = (n, one, many) => `${n} ${n > 1 ? (many || one + 's') : one}`;
U.pct = (f, d = 0) => (Math.round(f * 100 * 10 ** d) / 10 ** d).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %';
U.num = n => Math.round(n).toLocaleString('fr-FR');
U.DAY = 864e5;
U.dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
U.reduced = () => document.documentElement.classList.contains('u-still') || matchMedia('(prefers-reduced-motion: reduce)').matches;
U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Chiffre d'un raccourci clavier « 1, 2, 3… » : la touche de la rangée du haut suffit, sans Maj, quel que soit le clavier
// (sur un AZERTY elle produit & é " ' : on lit la position de la touche), ainsi que le pavé numérique. 0 si ce n'en est pas un.
U.digit = e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return 0;
  if (/^[1-9]$/.test(e.key)) return +e.key;
  const m = /^(?:Digit|Numpad)([1-9])$/.exec(e.code || ''); return m ? +m[1] : 0;
};
// Mode développeur (tests uniquement, jamais affiché) : window.UPTIME_DEV = true ou localStorage 'uptime-dev' = '1',
// lu une fois au démarrage. Lève les verrous de chapitres et de missions.
U.dev = (() => { if (G.UPTIME_DEV === true) return true; try { return G.localStorage.getItem('uptime-dev') === '1'; } catch (e) { return false; } })();

// ------------------------------------------------------------ bus d'événements
const subs = {};
U.on = (ev, f) => { (subs[ev] ||= []).push(f); return () => { subs[ev] = subs[ev].filter(x => x !== f); }; };
U.emit = (ev, d) => (subs[ev] || []).slice().forEach(f => { try { f(d); } catch (e) { console.warn('[uptime]', ev, e); } });

// ------------------------------------------------------------ nettoyage par vue
let cleanups = [];
U.onLeave = f => cleanups.push(f);
U.leave = () => { const c = cleanups; cleanups = []; c.forEach(f => { try { f(); } catch (e) { /* rien */ } }); };
U.listen = (target, ev, f, opt) => { target.addEventListener(ev, f, opt); U.onLeave(() => target.removeEventListener(ev, f, opt)); };
U.every = (ms, f) => { const t = setInterval(f, ms); U.onLeave(() => clearInterval(t)); return t; };

// ------------------------------------------------------------ icônes (traits fins, 24×24)
const P = {
  chevron: '<path d="M6 9l6 6 6-6"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  today: '<circle cx="12" cy="13" r="4"/><path d="M12 3v3M4.2 6.2l2 2M19.8 6.2l-2 2M2.5 17h19M6 21h12"/>',
  route: '<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h7.5a3 3 0 0 0 0-6h-5a3 3 0 0 1 0-6H17"/>',
  memory: '<rect x="3" y="7" width="13" height="14" rx="2"/><path d="M7 3h10a4 4 0 0 1 4 4v10"/><path d="M7 14h5"/>',
  codex: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H20v15H5.5A1.5 1.5 0 0 0 4 19.5v-15z"/><path d="M4 19.5A1.5 1.5 0 0 0 5.5 21H20v-3"/><path d="M9 8h7M9 11.5h5"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  flame: '<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.4 1.3-3.6 2.3-5 .2 1.6.9 2.6 1.9 2.9C11 9 10.6 6 12 3z"/>',
  bolt: '<path d="M13 2 5 13.5h6L10 22l8-11.5h-6z"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9.5 3 2.5-3 2.5M12.5 15H17"/>',
  browser: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18M6.5 6.5h.01M9 6.5h.01"/>',
  topo: '<circle cx="5.5" cy="12" r="2.5"/><circle cx="18.5" cy="5.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/><path d="m7.8 10.9 8.4-4.3M7.8 13.1l8.4 4.3M18.5 8v8"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  split: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  reload: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v4h-4"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
  cert: '<circle cx="12" cy="9" r="6"/><path d="m8.5 14 -1.5 7 5-2.5 5 2.5-1.5-7"/><path d="m9.5 9 1.8 1.8L14.8 7.5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  mission: '<path d="M4 20V5"/><path d="M4 5h11l-2 3.5 2 3.5H4"/>',
  game: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7 10.5v4M5 12.5h4M15.5 11.5h.01M18 13.5h.01"/>',
  quiz: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.8h.01"/>',
  say: '<path d="M5 5h14v10H9l-4 4z"/>',
  recap: '<path d="M4 6h10M4 12h10M4 18h6"/><path d="m15 17 2.5 2.5L22 15"/>',
  explore: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 9h18"/><path d="m11 13 6 2.2-2.6 1-1 2.6z"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v3a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 19v-3"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/>',
  shield: '<path d="M12 3 5 6v5.5c0 4.5 3 8 7 9.5 4-1.5 7-5 7-9.5V6z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z"/>',
  id: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16c.6-1.6 1.8-2.4 3.2-2.4s2.6.8 3.2 2.4M14.5 10h4M14.5 13.5h3"/>',
  server: '<rect x="4" y="3.5" width="16" height="7" rx="2"/><rect x="4" y="13.5" width="16" height="7" rx="2"/><path d="M8 7h.01M8 17h.01M12 7h4M12 17h4"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  net: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><circle cx="12" cy="13" r="2"/><path d="M12 7v4M10.5 14.3 6.5 17.7M13.5 14.3l4 3.4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  more: '<circle cx="5.5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18.5" cy="12" r="1"/>',
  school: '<path d="M12 4.5 2.5 9l9.5 4.5L21.5 9z"/><path d="M6.5 11v4.6c1.6 1.6 3.4 2.4 5.5 2.4s3.9-.8 5.5-2.4V11M21.5 9v5.5"/>',
  flag: '<path d="M5 21V4M5 4h12l-2.5 4L17 12H5"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
  pulse: '<path d="M2.5 12h4l2.2-5.5 4.6 11 2.4-5.5h5.8"/>',
};
const DOMICON = { reseau: 'net', identite: 'id', systemes: 'server', cloud: 'cloud', securite: 'shield', pilotage: 'compass' };
// ------------------------------------------------------------ plein écran (navigateur)
U.fs = {
  el: () => document.fullscreenElement || document.webkitFullscreenElement || null,
  enter(el = document.documentElement) { const f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f) return Promise.reject(new Error('fs')); try { return Promise.resolve(f.call(el)); } catch (e) { return Promise.reject(e); } },
  exit() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (f && U.fs.el()) { try { return Promise.resolve(f.call(document)); } catch (e) { /* rien */ } } return Promise.resolve(); },
  help() { const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent); U.toast(`<span class="u-tp"><b>Le plein écran est bloqué dans cette fenêtre.</b> Utilise celui de ton navigateur : ${mac ? '<kbd>⌃</kbd><kbd>⌘</kbd><kbd>F</kbd>' : '<kbd>F11</kbd>'}. Astuce : ouvre l'app depuis son lien en pleine page.</span>`, '', 7000); },
  toggle() { return (U.fs.el() ? U.fs.exit() : U.fs.enter()).then(() => true, () => { U.fs.help(); return false; }); },
};
const fsSync = () => { document.documentElement.classList.toggle('u-isfs', !!U.fs.el()); U.$$('[data-fs]').forEach(b => { b.setAttribute('aria-pressed', !!U.fs.el()); b.setAttribute('aria-label', U.fs.el() ? 'Quitter le plein écran' : 'Plein écran'); b.title = U.fs.el() ? 'Quitter le plein écran' : 'Plein écran'; const i = b.querySelector('.u-ic'); if (i) i.outerHTML = U.icon(U.fs.el() ? 'shrink' : 'expand'); }); };
document.addEventListener('fullscreenchange', fsSync); document.addEventListener('webkitfullscreenchange', fsSync);
U.fsBtn = (cls = 'u-iconbtn') => `<button type="button" class="${cls}" data-fs aria-pressed="${!!U.fs.el()}" aria-label="${U.fs.el() ? 'Quitter le plein écran' : 'Plein écran'}" title="${U.fs.el() ? 'Quitter le plein écran' : 'Plein écran'}">${U.icon(U.fs.el() ? 'shrink' : 'expand')}</button>`;
U.icon = (n, cls = '') => `<svg class="u-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${P[n] || P.more}</svg>`;
U.domIcon = (dom, cls) => U.icon(DOMICON[dom] || 'layers', cls);

// Logo : une ligne de signal qui monte et se fixe sur un point « UP ».
U.logo = (cls = '') => `<svg class="u-logo ${cls}" viewBox="0 0 40 40" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" class="u-logo-bg"/><path d="M8 24h5.5l3-9 4.5 14 3-8.5H27" class="u-logo-ln"/><circle cx="31" cy="20.5" r="3.2" class="u-logo-dot"/></svg>`;

// Anneau de progression SVG
U.ring = (f, size = 44, sw = 4, cls = '', inner = '') => {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, v = U.clamp(f || 0, 0, 1);
  return `<span class="u-ring ${cls}" style="--s:${size}px"><svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="u-ring-bg" stroke-width="${sw}"/>${v > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="u-ring-fg" stroke-width="${sw}" stroke-dasharray="${(C * v).toFixed(2)} ${C.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ''}</svg>${inner ? `<span class="u-ring-in">${inner}</span>` : ''}</span>`;
};

// ------------------------------------------------------------ toasts
U.toast = (html, cls = '', ms = 3800) => {
  const box = U.$('#u-toasts'); if (!box) return;
  const t = document.createElement('div'); t.className = 'u-toast ' + cls; t.setAttribute('role', 'status'); t.innerHTML = html;
  box.appendChild(t);
  setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 500);
};

// ------------------------------------------------------------ XP flottants
U.floatXP = (n, at, label) => {
  if (!at || !at.getBoundingClientRect) return;
  const r = at.getBoundingClientRect(); if (!r.width && !r.height) return;
  const f = document.createElement('div'); f.className = 'u-xpf'; f.innerHTML = `${U.icon('bolt')}+${n}${label ? ` <small>${U.esc(label)}</small>` : ''}`;
  f.style.left = (r.left + r.width / 2) + 'px'; f.style.top = (r.top - 6) + 'px';
  document.body.appendChild(f); setTimeout(() => f.remove(), 1300);
};

// ------------------------------------------------------------ dialogues maison (pas de confirm/alert)
U.dialog = ({ title, body = '', ok = 'Confirmer', cancel = 'Annuler', danger = false, wide = false }) => new Promise(res => {
  const ov = document.createElement('div'); ov.className = 'u-modal'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
  ov.innerHTML = `<div class="u-modal-card ${wide ? 'wide' : ''}"><h2>${title}</h2><div class="u-modal-body">${body}</div><div class="u-modal-act">${cancel ? `<button type="button" class="btn ghost" data-v="0">${cancel}</button>` : ''}<button type="button" class="btn ${danger ? 'danger' : ''}" data-v="1">${ok}</button></div></div>`;
  const prev = document.activeElement;
  const close = v => { ov.classList.add('out'); document.removeEventListener('keydown', kh, true); setTimeout(() => ov.remove(), 180); if (prev && prev.focus) prev.focus({ preventScroll: true }); res(v); };
  const kh = e => { if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
  ov.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) close(b.dataset.v === '1'); else if (e.target === ov) close(false); });
  document.addEventListener('keydown', kh, true);
  document.body.appendChild(ov); setTimeout(() => (U.$('[data-v="1"]', ov)).focus(), 30);
});

// Copier dans le presse-papiers (avec repli execCommand)
U.copy = text => new Promise(res => {
  const fallback = () => { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); res(ok); } catch (e) { res(false); } };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => res(true), fallback); else fallback(); } catch (e) { fallback(); }
});

// Confettis discrets (petits rectangles verts / encre / teinte)
U.confetti = (n = 36, hue) => {
  if (U.reduced()) return;
  const box = document.createElement('div'); box.className = 'u-confetti'; box.setAttribute('aria-hidden', 'true');
  const cols = ['var(--signal)', 'var(--ink)', hue != null ? `hsl(${hue} 70% 55%)` : 'var(--amber)', 'var(--signal)'];
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.style.cssText = `left:${10 + Math.random() * 80}%;background:${cols[i % cols.length]};--dx:${(Math.random() - .5) * 220}px;--r:${(Math.random() - .5) * 900}deg;animation-delay:${Math.random() * .35}s;animation-duration:${1.6 + Math.random() * 1.2}s;width:${4 + Math.random() * 5}px;height:${7 + Math.random() * 7}px`;
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 3400);
};

// Typographie française : espace fine insécable avant : ; ? ! et dans « » (hors code)
U.typo = root => {
  if (!root) return; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement && n.parentElement.closest('pre,code,kbd,.cfgx,textarea,script,style,svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const ns = []; while (w.nextNode()) ns.push(w.currentNode);
  ns.forEach(n => { const t = n.nodeValue.replace(/ ([:;?!»])/g, '\u202f$1').replace(/« /g, '«\u202f'); if (t !== n.nodeValue) n.nodeValue = t; });
};
// Salutation selon l'heure
U.greet = () => { const h = new Date().getHours(); return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'; };
U.dateLong = (t = Date.now()) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
U.go = h => { if (location.hash.slice(1) === h) U.emit('route'); else location.hash = h; };
})(window);
