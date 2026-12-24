/* Uptime · Automatiser avec Ansible et Git (BTS SIO SISR) — la forge GitLab interne, côté fenêtres : cadre, navigation, composants,
   Markdown, coloration, comparaison de fichiers, événements. Les pages sont dans console-depot.js (dépôt) et console-mr.js
   (requêtes de fusion, tickets). L'état L est celui du terminal ; chaque changement appelle ctx.changed(). */
(function (G) {
'use strict';
const CD = G.BTA, G0 = CD.git, T = CD.time, ME = 'alternant', URL0 = CD.GL_PROJ;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ===================================================================== icônes maison (16 px, trait)
const IC = {
  hex: '<path d="M8 1.6 13.6 4.8v6.4L8 14.4 2.4 11.2V4.8z"/><path d="M8 5.2v5.6M5.6 6.6 8 8l2.4-1.4"/>',
  search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.4 3.4"/>', chev: '<path d="m6 4 4 4-4 4"/>', chevd: '<path d="m4 6 4 4 4-4"/>',
  mr: '<circle cx="4" cy="3.6" r="1.6"/><circle cx="4" cy="12.4" r="1.6"/><circle cx="12" cy="12.4" r="1.6"/><path d="M4 5.2v5.6M12 10.8V6.4a2 2 0 0 0-2-2H7.4"/><path d="m9 2.8-1.6 1.6L9 6"/>',
  code: '<path d="m5.4 4.4-3.4 3.6 3.4 3.6M10.6 4.4 14 8l-3.4 3.6"/>', rocket: '<path d="M9.6 2.4c2.4 0 4 1.6 4 4-1.2 2.8-3.4 4.8-6 5.6L4.4 8.8c.8-2.6 2.8-4.8 5.2-6.4z"/><circle cx="10" cy="6" r="1.2"/><path d="M4.4 8.8 2.4 9.6l1.2 2.8 2.8 1.2.8-2"/>',
  build: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><path d="m5 6.4 2 1.6-2 1.6M8.6 10h2.6"/>', cloud: '<path d="M4.4 12.6a3 3 0 0 1-.3-6 4 4 0 0 1 7.7-.9 2.9 2.9 0 0 1 .4 6.9z"/>',
  gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.6v1.8M8 12.6v1.8M1.6 8h1.8M12.6 8h1.8M3.5 3.5l1.3 1.3M11.2 11.2l1.3 1.3M3.5 12.5l1.3-1.3M11.2 4.8l1.3-1.3"/>',
  users: '<circle cx="6" cy="5.4" r="2.4"/><path d="M1.6 13.6c.6-2.4 2.2-3.6 4.4-3.6s3.8 1.2 4.4 3.6"/><path d="M10.6 3.2a2.2 2.2 0 0 1 0 4.4M12 10.2c1.4.4 2.2 1.6 2.6 3.4"/>',
  file: '<path d="M4 1.8h5.2L12.5 5v9.2H4z"/><path d="M9 1.8V5h3.5"/>', dir: '<path d="M1.8 4.2h4.4l1.4 1.6h6.6v7.4H1.8z"/>',
  commit: '<circle cx="8" cy="8" r="2.6"/><path d="M1.6 8h3.8M10.6 8h3.8"/>', branch: '<circle cx="4.4" cy="3.4" r="1.6"/><circle cx="4.4" cy="12.6" r="1.6"/><circle cx="11.6" cy="5" r="1.6"/><path d="M4.4 5v6M11.6 6.6c0 2.6-2 3.2-5.6 4.4"/>',
  lock: '<rect x="3.2" y="7" width="9.6" height="7" rx="1.2"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2"/>', ok: '<circle cx="8" cy="8" r="6.2"/><path d="m5.2 8.2 1.9 1.9 3.8-4"/>',
  fail: '<circle cx="8" cy="8" r="6.2"/><path d="m5.8 5.8 4.4 4.4M10.2 5.8l-4.4 4.4"/>', run: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.4V8h2.8"/>', pend: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 5.6v4.8M9.8 5.6v4.8"/>',
  manual: '<circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="1.8"/><path d="M8 4v1.4M8 10.6V12M4 8h1.4M10.6 8H12"/>', skip: '<circle cx="8" cy="8" r="6.2"/><path d="m4.6 11.4 6.8-6.8"/>',
  created: '<circle cx="8" cy="8" r="6.2" stroke-dasharray="2.2 1.8"/>', blocked: '<circle cx="8" cy="8" r="6.2"/><path d="M8 4.6v4M8 11v.2"/>',
  play: '<path d="M5 3.2v9.6L12.6 8z"/>', retry: '<path d="M13 8a5 5 0 1 1-1.6-3.6"/><path d="M13.2 2.4v2.8h-2.8"/>', cancel: '<circle cx="8" cy="8" r="6.2"/><path d="m4.6 11.4 6.8-6.8"/>',
  x: '<path d="m4 4 8 8M12 4l-8 8"/>', plus: '<path d="M8 3v10M3 8h10"/>', edit: '<path d="m10.6 2.6 2.8 2.8-7.6 7.6H3v-2.8z"/>', trash: '<path d="M3 4.4h10M6.2 4.4V2.6h3.6v1.8M4.4 4.4l.8 9.2h5.6l.8-9.2"/>',
  eye: '<path d="M1.6 8S4 3.6 8 3.6 14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>', eyeoff: '<path d="M2 2l12 12M6.4 4A6.8 6.8 0 0 1 8 3.6c4 0 6.4 4.4 6.4 4.4a11 11 0 0 1-1.8 2.4M4 5.4A11 11 0 0 0 1.6 8S4 12.4 8 12.4a6.6 6.6 0 0 0 2.6-.5"/>',
  info: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 5v.1"/>', warn: '<path d="M8 2 14.6 13.6H1.4z"/><path d="M8 6.4v3.4M8 11.6v.1"/>', copy: '<rect x="5" y="5" width="8.4" height="8.4" rx="1"/><path d="M3 10.6V3h7.6"/>',
  thumb: '<path d="M5 7.4 7.6 2.6c1 0 1.6.6 1.4 1.8L8.6 6.6h4c.8 0 1.4.8 1.2 1.6l-1 4.4c-.2.6-.8 1-1.4 1H5zM2 7.4h3v6.2H2z"/>', env: '<path d="M2.2 4.4 8 1.8l5.8 2.6v7.2L8 14.2l-5.8-2.6z"/><path d="M2.2 4.4 8 7l5.8-2.6M8 7v7.2"/>',
  bell: '<path d="M4 11V7.4a4 4 0 0 1 8 0V11l1.2 1.2H2.8z"/><path d="M6.6 13.6a1.6 1.6 0 0 0 2.8 0"/>', help: '<circle cx="8" cy="8" r="6.2"/><path d="M6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.2v.4M8 11.4v.1"/>',
  ext: '<path d="M9.4 2.6h4v4M13.4 2.6 7.6 8.4M12 9.6v3.8H2.6V4h3.8"/>', star: '<path d="m8 2 1.8 3.8 4.2.5-3.1 2.9.8 4.2L8 11.3l-3.7 2.1.8-4.2L2 6.3l4.2-.5z"/>', doc: '<path d="M3.4 1.8h9.2v12.4H3.4zM5.6 5h4.8M5.6 8h4.8M5.6 11h3"/>',
  runner: '<rect x="2" y="3" width="12" height="7.6" rx="1.2"/><path d="M5 13.4h6M8 10.6v2.8M5 6.4l1.6 1.2L5 8.8"/>', key: '<circle cx="5" cy="8" r="2.8"/><path d="M7.8 8h6.4M12 8v2.4M10.2 8v1.6"/>',
  sidebar: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><path d="M6 2.6v10.8"/>',
};
const ic = (n, c) => `<svg class="bta-ic ${c || ''}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || ''}</svg>`;
Object.assign(IC, { issue: '<circle cx="8" cy="8" r="6.2"/><circle cx="8" cy="8" r="1.4"/>', graph: '<path d="M4 2v12M4 5.4c0 3 7 1.6 7 5.2M4 11.4h0"/><circle cx="4" cy="4" r="1.5"/><circle cx="11" cy="11.6" r="1.5"/><circle cx="4" cy="12.6" r="1.5"/>', chat: '<path d="M2 3h12v8H7l-3 2.6V11H2z"/>', hist: '<path d="M2.4 8a5.6 5.6 0 1 0 1.8-4.1"/><path d="M4 1.8v2.6h2.6M8 5v3.2l2 1.4"/>', cmp: '<path d="M5 2.6v10.8M11 2.6v10.8M2.6 5 5 2.6 7.4 5M8.6 11l2.4 2.4 2.4-2.4"/>', check: '<path d="m3 8.4 3.2 3.2L13 4.8"/>', tag: '<path d="M2 2.4h5.4L14 9l-5 5-7-6.6z"/><circle cx="5" cy="5.4" r=".9"/>' });
const pill = (t, k) => `<span class="bta-pill bta-pill-${k || 'n'}">${t}</span>`;
const btn = (label, act, o = {}) => `<button type="button" class="bta-btn${o.k ? ' bta-btn-' + o.k : ''}${o.sm ? ' bta-sm' : ''}${o.on ? ' bta-pressed' : ''}" data-act="${act}"${o.x != null ? ` data-x="${esc(o.x)}"` : ''}${o.dis ? ' disabled' : ''}${o.on != null ? ` aria-pressed="${!!o.on}"` : ''}${o.aria ? ` aria-label="${esc(o.aria)}" title="${esc(o.aria)}"` : ''}>${o.ic ? ic(o.ic) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const link = (to, html, cls) => `<a href="#" data-act="nav" data-x="${esc(to)}"${cls ? ` class="${cls}"` : ''}>${html}</a>`;
const alertBox = (k, html, o = {}) => `<div class="bta-al bta-al-${k}" role="${k === 'danger' ? 'alert' : 'status'}">${ic(k === 'danger' ? 'fail' : k === 'success' ? 'ok' : k === 'warning' ? 'warn' : 'info')}<div>${html}</div>${o.x ? btn('', 'dismiss', { x: o.x, sm: 1, k: 'ghost', ic: 'x', aria: 'Fermer' }) : ''}</div>`;
const P0 = u => CD.PEOPLE[u] || { full: u, hue: 220 };
const av = u => `<span class="bta-av" style="--hue:${P0(u).hue}" title="${esc(P0(u).full)}" aria-hidden="true">${esc(P0(u).full[0])}</span>`;
const who = u => `${av(u)}<span class="bta-who">${esc(P0(u).full)}</span>`;
const short = s => String(s || '').slice(0, 8), s1 = n => (n > 1 ? 's' : '');
const ROLE = { Owner: 'Propriétaire', Maintainer: 'Mainteneur', Developer: 'Développeur', Reporter: 'Rapporteur' };

// ===================================================================== coloration YAML, INI, modèles
function hlYaml(src) {
  return String(src).split('\n').map(l => {
    if (/^\s*#/.test(l)) return `<span class="bta-y-cm">${esc(l)}</span>`;
    const m = /^(\s*)(- )?([\w./$-]+|"[^"]*")(:)(\s.*|$)/.exec(l);
    const val = v => { const e = esc(v); if (/^\s*(true|false|null|~)\s*$/.test(v)) return `<span class="bta-y-kw">${e}</span>`; if (/^\s*-?\d+(\.\d+)?\s*$/.test(v)) return `<span class="bta-y-nb">${e}</span>`; if (/^\s*!vault/.test(v)) return `<span class="bta-y-vt">${e}</span>`; if (/\{\{.*\}\}|\$\{?\w+/.test(v)) return e.replace(/(\{\{.*?\}\}|\$\{?[A-Z_][A-Z0-9_]*\}?)/g, '<span class="bta-y-in">$1</span>'); return `<span class="bta-y-st">${e}</span>`; };
    if (m) return `${m[1]}${m[2] ? '<span class="bta-y-pu">- </span>' : ''}<span class="bta-y-k">${esc(m[3])}</span><span class="bta-y-pu">:</span>${m[5] ? val(m[5]) : ''}`;
    const s = /^(\s*)(- )(.*)$/.exec(l); if (s) return `${s[1]}<span class="bta-y-pu">- </span>${val(s[3])}`;
    if (/^\s*\$ANSIBLE_VAULT|^\s*[0-9a-f]{40,}$/.test(l)) return `<span class="bta-y-vt">${esc(l)}</span>`;
    return esc(l);
  });
}
const hlIni = s => String(s).split('\n').map(l => (/^\s*[#;]/.test(l) ? `<span class="bta-y-cm">${esc(l)}</span>` : /^\s*\[.*\]/.test(l) ? `<span class="bta-y-kw">${esc(l)}</span>` : esc(l).replace(/^([\w-]+)(\s*=\s*)(.*)$/, '<span class="bta-y-k">$1</span><span class="bta-y-pu">$2</span><span class="bta-y-st">$3</span>')));
const hlTpl = s => String(s).split('\n').map(l => esc(l).replace(/(\{\{.*?\}\}|\{%.*?%\})/g, '<span class="bta-y-in">$1</span>').replace(/(&lt;\/?)([a-z][\w]*)/g, '$1<span class="bta-y-k">$2</span>'));
const paint = (path, s) => { const t = s.replace(/\n$/, ''); return /\.ya?ml$/.test(path) ? hlYaml(t) : /\.(ini|cfg)$/.test(path) ? hlIni(t) : /\.(j2|html)$/.test(path) ? hlTpl(t) : t.split('\n').map(esc); };

// ===================================================================== Markdown (sous-ensemble de GitLab : titres, listes, tableaux, code, cases, citations)
function md(src, repo) {
  const out = [], L0 = String(src).replace(/\r/g, '').split('\n'); let i = 0;
  const inl = s => { const keep = []; let t = esc(s).replace(/`([^`]+)`/g, (m, c) => { keep.push(c); return `\u0001${keep.length - 1}\u0001`; }); t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*]+)\*/g, '$1<em>$2</em>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, a, u) => (repo && !/^https?:/.test(u) ? `<a href="#" data-act="nav" data-x="blob/main/${u}">${a}</a>` : `<span class="bta-lnk">${a}</span>`)).replace(/(^|\s)!(\d+)\b/g, '$1<a href="#" data-act="nav" data-x="mr/$2">!$2</a>').replace(/(^|\s)#(\d+)\b/g, '$1<a href="#" data-act="nav" data-x="issues/$2">#$2</a>'); return t.replace(/\u0001(\d+)\u0001/g, (m, n) => `<code>${keep[n]}</code>`); };
  while (i < L0.length) {
    const l = L0[i]; let m;
    if (/^```/.test(l)) { const b = []; i++; while (i < L0.length && !/^```/.test(L0[i])) b.push(L0[i++]); i++; out.push(`<pre class="bta-mdpre">${esc(b.join('\n'))}</pre>`); continue; }
    if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) { out.push(`<h${m[1].length + 1}>${inl(m[2])}</h${m[1].length + 1}>`); i++; continue; }
    if (/^\|/.test(l) && /^\|[\s:|-]+\|?\s*$/.test(L0[i + 1] || '')) { const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()); const h = cells(l); i += 2; const rows = []; while (i < L0.length && /^\|/.test(L0[i])) rows.push(cells(L0[i++])); out.push(`<div class="bta-tw"><table class="bta-t"><thead><tr>${h.map(c => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${h.map((c, k) => `<td>${inl(r[k] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue; }
    if (/^\s*[-*]\s+/.test(l)) { const b = []; while (i < L0.length && /^\s*[-*]\s+/.test(L0[i])) { const x = L0[i++].replace(/^\s*[-*]\s+/, ''), k = /^\[([ x])\]\s+(.*)$/.exec(x); b.push(k ? `<li class="bta-task"><input type="checkbox" disabled${k[1] === 'x' ? ' checked' : ''}> ${inl(k[2])}</li>` : `<li>${inl(x)}</li>`); } out.push(`<ul>${b.join('')}</ul>`); continue; }
    if (/^\s*\d+[.)]\s+/.test(l)) { const b = []; while (i < L0.length && /^\s*\d+[.)]\s+/.test(L0[i])) b.push(`<li>${inl(L0[i++].replace(/^\s*\d+[.)]\s+/, ''))}</li>`); out.push(`<ol>${b.join('')}</ol>`); continue; }
    if (/^>\s?/.test(l)) { const b = []; while (i < L0.length && /^>\s?/.test(L0[i])) b.push(inl(L0[i++].replace(/^>\s?/, ''))); out.push(`<blockquote>${b.join('<br>')}</blockquote>`); continue; }
    if (!l.trim()) { i++; continue; }
    const b = []; while (i < L0.length && L0[i].trim() && !/^(#{1,4}\s|\||```|>|\s*[-*]\s|\s*\d+[.)]\s)/.test(L0[i])) b.push(inl(L0[i++])); if (!b.length) b.push(inl(L0[i++])); out.push(`<p>${b.join('<br>')}</p>`);
  }
  return out.join('');
}

// ===================================================================== comparaison de deux versions : lignes, ou côte à côte ; commentaires sur une ligne
// o = { side, notes: [{ path, line, … }], comment: true, open: 'fichier:ligne' }
function diffRows(a, b) {
  const d = CD.udiff(a || '', b || ''), R = []; let la = 0, lb = 0;
  for (const l of d ? d.split('\n') : []) { const h = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l); if (h) { la = Number(h[1]); lb = Number(h[2]); R.push({ k: 'h', t: l }); continue; } if (l[0] === '+') R.push({ k: '+', b: lb++, t: l.slice(1) }); else if (l[0] === '-') R.push({ k: '-', a: la++, t: l.slice(1) }); else R.push({ k: ' ', a: la++, b: lb++, t: l.slice(1) }); }
  return R;
}
const thread = (L, n) => `<div class="bta-thread${n.done ? ' bta-done' : ''}">${av(n.who)}<div><b>${esc(P0(n.who).full)}</b> <small>${esc(T.ago(L, n.at))}</small>${n.thread ? pill(n.done ? ic('check') + 'Résolu' : 'À traiter', n.done ? 'ok' : 'warn') : ''}<div class="bta-md bta-mdn">${md(n.body)}</div></div></div>`;
function diffHtml(L, a, b, file, o = {}) {
  const R = diffRows(a, b), ins = R.filter(r => r.k === '+').length, del = R.filter(r => r.k === '-').length, nt = (o.notes || []).filter(n => n.path === file), used = new Set();
  const plus = ln => (o.comment && ln ? `<button type="button" class="bta-addc" data-act="cline" data-x="${esc(file)}:${ln}" aria-label="Commenter la ligne ${ln} de ${esc(file)}">${ic('plus')}</button>` : '');
  const extra = (ln, cols) => { let h = ''; for (const n of nt) if (n.line === ln) { used.add(n); h += `<tr class="bta-dnote"><td colspan="${cols}">${thread(L, n)}</td></tr>`; } if (o.open === file + ':' + ln) h += `<tr class="bta-dnote"><td colspan="${cols}"><div class="bta-comment"><label class="bta-vh" for="bta-cl">Commentaire sur la ligne ${ln}</label><textarea id="bta-cl" data-f="cline" rows="3" placeholder="Écris un commentaire…">${esc(o.draft || '')}</textarea><div class="bta-fact">${btn('Ajouter le commentaire', 'clineok', { k: 'conf', sm: 1 })}${btn('Annuler', 'clineno', { sm: 1 })}</div></div></td></tr>`; return h; };
  let body = '';
  if (o.side) { for (let i = 0; i < R.length; i++) { const r = R[i]; if (r.k === 'h') { body += `<tr class="bta-dhk"><td></td><td colspan="3">${esc(r.t)}</td></tr>`; continue; } if (r.k === ' ') { body += `<tr><td>${r.a}</td><td>${esc(r.t)}</td><td>${plus(r.b)}${r.b}</td><td>${esc(r.t)}</td></tr>${extra(r.b, 4)}`; continue; } const A = [], B = []; while (R[i] && R[i].k === '-') A.push(R[i++]); while (R[i] && R[i].k === '+') B.push(R[i++]); i--; for (let k = 0; k < Math.max(A.length, B.length); k++) { const x = A[k], y = B[k]; body += `<tr><td class="${x ? 'bta-dl' : 'bta-dv'}">${x ? x.a : ''}</td><td class="${x ? 'bta-dl' : 'bta-dv'}">${x ? esc(x.t) : ''}</td><td class="${y ? 'bta-dr' : 'bta-dv'}">${y ? plus(y.b) + y.b : ''}</td><td class="${y ? 'bta-dr' : 'bta-dv'}">${y ? esc(y.t) : ''}</td></tr>${y ? extra(y.b, 4) : ''}`; } } }
  else for (const r of R) body += r.k === 'h' ? `<tr class="bta-dhk"><td></td><td></td><td>${esc(r.t)}</td></tr>` : `<tr class="${r.k === '+' ? 'bta-dadd' : r.k === '-' ? 'bta-ddel' : ''}"><td>${r.a || ''}</td><td>${plus(r.b)}${r.b || ''}</td><td>${r.k}${esc(r.t)}</td></tr>${r.b ? extra(r.b, 3) : ''}`;
  const rest = nt.filter(n => !used.has(n)), vault = CD.vault.is(a || '') || CD.vault.is(b || '');
  return `<section class="bta-diff" id="bta-f-${CD.util.hash(file, 6)}" aria-label="${esc(file)}"><div class="bta-diffh">${ic(vault ? 'lock' : 'file')}<b>${esc(file)}</b>${a == null ? pill('Nouveau fichier', 'info') : b == null ? pill('Supprimé', 'danger') : ''}${vault ? pill('chiffré avec ansible-vault', 'n') : ''}<span class="bta-sp"></span><span class="bta-add">+${ins}</span> <span class="bta-del">−${del}</span>${o.seen ? `<label class="bta-seen"><input type="checkbox" data-f="seen:${esc(file)}"${o.seen.has(file) ? ' checked' : ''}> Vu</label>` : ''}</div>${o.seen && o.seen.has(file) ? '' : `${rest.map(n => `<div class="bta-dnote bta-dtop"><small>Ligne ${n.line}</small>${thread(L, n)}</div>`).join('')}<div class="bta-diffs"><table class="${o.side ? 'bta-side2' : ''}"><tbody>${body}</tbody></table></div>`}</section>`;
}
CD.ui = { esc, ic, pill, btn, link, alertBox, av, who, short, s1, ROLE, paint, md, diffRows, diffHtml, thread, P0, ME, URL0 };
CD.views = {}; CD.acts = {}; CD.inputs = {};

// ===================================================================== navigation (menu latéral « Projet », vu par un développeur : pas de Paramètres)
const NAV = [
  ['projet', 'Vue d\'ensemble du projet', null, 'hex'],
  ['gerer', 'Gérer', [['activite', 'Activité'], ['membres', 'Membres'], ['contributions', 'Contributions']], 'users'],
  ['planifier', 'Planifier', [['issues', 'Tickets'], ['tableau', 'Tableau des tickets']], 'issue'],
  ['code', 'Code', [['mr', 'Requêtes de fusion'], ['arbre', 'Dépôt'], ['branches', 'Branches'], ['commits', 'Commits'], ['graphe', 'Graphe du dépôt'], ['comparer', 'Comparer les révisions']], 'code'],
];
const SEC = { projet: 'projet', activite: 'gerer', membres: 'gerer', contributions: 'gerer', issues: 'planifier', tableau: 'planifier' };
const ITEM = { blob: 'arbre', edit: 'arbre', blame: 'arbre', hist: 'arbre', commit: 'commits', newmr: 'mr', conflits: 'mr' };
const CRUMB = { projet: 'Vue d\'ensemble', activite: 'Activité', membres: 'Membres', issues: 'Tickets', tableau: 'Tableau des tickets', contributions: 'Contributions', mr: 'Requêtes de fusion', newmr: 'Requêtes de fusion', conflits: 'Requêtes de fusion', arbre: 'Dépôt', blob: 'Dépôt', edit: 'Dépôt', blame: 'Dépôt', hist: 'Dépôt', branches: 'Branches', commits: 'Commits', commit: 'Commits', graphe: 'Graphe du dépôt', comparer: 'Comparer les révisions', recherche: 'Recherche' };
const URL_OF = r => { const [k, ...z] = r.split('/'), x = z.join('/'); return URL0 + ({ projet: '', activite: '/activity', membres: '/-/project_members', contributions: '/-/graphs/main', tableau: '/-/boards', issues: '/-/issues' + (x && '/' + x), mr: '/-/merge_requests' + (x && '/' + x), newmr: '/-/merge_requests/new', conflits: `/-/merge_requests/${x}/conflicts`, arbre: '/-/tree/' + (x || 'main'), blob: '/-/blob/' + x, edit: '/-/edit/' + x, blame: '/-/blame/' + x, hist: '/-/commits/' + x, branches: '/-/branches', commits: '/-/commits/' + (x || 'main'), commit: '/-/commit/' + x, graphe: '/-/network/main', comparer: '/-/compare/' + x, recherche: '/-/search' }[k] || ''); };

// ===================================================================== montage
function mount(el, ctx) {
  const L = ctx.L; L.ui = L.ui || {}; let alive = true, bells = (L.bell || []).length;
  const V = { side: !el.clientWidth || el.clientWidth > 760, open: { code: true, planifier: true }, tb: {}, modal: null, notice: null, br: 'main', dir: '', mrTab: 'apercu', mrList: 'opened', isList: 'opened', seen: new Set(), draft: {} };
  const route = () => L.ui.route || 'projet';
  const X = { L, V, ctx, el, gl: () => L.gl, route,
    nav(r) { if (el.clientWidth && el.clientWidth <= 760) V.side = false; L.ui.route = r; V.modal = null; V.notice = null; V.cline = null; ctx.setUrl(URL_OF(r)); render(); ctx.changed(); const m = el.querySelector('.bta-main'); if (m) m.scrollTop = 0; },
    render: () => render(), notice(k, h) { V.notice = [k, h]; }, toast: h => ctx.toast(h),
    changed() { ctx.changed(); const b = L.bell || []; while (bells < b.length) ctx.toast(esc(b[bells++])); },
    head: (title, sub, actions) => `<div class="bta-ph"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions ? `<div class="bta-pha">${actions}</div>` : ''}</div>`,
    sel: (f, opts, cur, lbl) => `<select class="bta-sel" data-f="${f}"${lbl ? ` aria-label="${esc(lbl)}"` : ''}>${opts.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(cur) ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`,
    tabs: (act, T2, cur) => `<div class="bta-tabs" role="tablist">${T2.map(([k, l, n]) => `<button type="button" role="tab" class="bta-tab${cur === k ? ' bta-on' : ''}" data-act="${act}" data-x="${k}" aria-selected="${cur === k}">${l}${n != null ? ` <i class="bta-cnt">${n}</i>` : ''}</button>`).join('')}</div>`,
    // tableau triable et filtrable
    table(id, c) {
      const t = V.tb[id] || (V.tb[id] = { q: '', sort: null }); let rows = c.rows.slice(); if (t.q && c.search) rows = rows.filter(r => c.search(r).toLowerCase().includes(t.q.toLowerCase()));
      if (t.sort) { const f = c.cols[t.sort[0]].s; rows.sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'fr')) * (t.sort[1] ? -1 : 1); }); }
      return `${c.search ? `<div class="bta-fbar"><label class="bta-srch">${ic('search')}<input data-f="q:${id}" value="${esc(t.q)}" placeholder="Rechercher ou filtrer les résultats…" aria-label="Filtrer"></label></div>` : ''}<div class="bta-tw"><table class="bta-t"><thead><tr>${c.cols.map((k, i) => `<th scope="col">${k.s ? `<button type="button" class="bta-th" data-act="sort" data-x="${id}:${i}">${k.h}${t.sort && t.sort[0] === i ? (t.sort[1] ? ' ▾' : ' ▴') : ''}</button>` : k.h}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map(r => `<tr>${c.cols.map(k => `<td>${k.f(r)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${c.cols.length}" class="bta-empty-td">Aucun résultat.</td></tr>`}</tbody></table></div>`;
    },
    // dernier commit qui a touché un fichier ou un dossier
    last(sha, f) { const pick = t => (f.endsWith('/') ? JSON.stringify(Object.entries(t).filter(([k]) => k.startsWith(f))) : t[f]); for (const s of G0.log(L, sha)) { const o = L.objs[s]; if (o.parents.length < 2 && pick(o.tree) !== pick(G0.tree(L, o.parents[0]))) return Object.assign({ sha: s }, o); } return { msg: '', ts: 0, author: 'quentin' }; },
    // enregistre un fichier sur une branche de la forge, comme l'éditeur web
    commitWeb(branch, base, files, msg) { const from = L.gl.refs[base]; L.clock += 60; const t = Object.assign({}, G0.tree(L, from)); for (const [f, c] of Object.entries(files)) { if (c == null) delete t[f]; else t[f] = c; } const sha = G0.commit(L, msg, ME, t, [from]); L.ev.push({ n: 'web-commit', branch, sha, files: Object.keys(files) }); CD.glPush(L, branch, sha); return sha; } };

  function render() {
    if (!alive) return; const r = route(), [k, ...z] = r.split('/'), x = z.join('/'), sec = SEC[k] || 'code', item = ITEM[k] || k; let main;
    try { main = (CD.views[k] || (() => `<div class="bta-empty"><h2>404 : page introuvable</h2><p>La page demandée n'existe pas, ou tu n'as pas le droit de la voir.</p>${btn('Retour au projet', 'nav', { x: 'projet', k: 'conf' })}</div>`))(X, x); } catch (e) { console.error(e); main = alertBox('danger', 'Erreur 500 : la page n\'a pas pu être affichée.'); }
    const nMr = L.gl.mrs.filter(m => m.state === 'opened').length, nIs = L.gl.issues.filter(i => i.state === 'opened').length, cnt = { mr: nMr, issues: nIs };
    const side = NAV.map(([id, label, items, icn]) => { if (!items) return `<a href="#" class="bta-ni${sec === id ? ' bta-on' : ''}" data-act="nav" data-x="${id}"${sec === id ? ' aria-current="page"' : ''}>${ic(icn)}<span>${label}</span></a>`; const op = V.open[id] || sec === id; return `<div class="bta-ng"><button type="button" class="bta-ngh${sec === id ? ' bta-act' : ''}" data-act="grp" data-x="${id}" aria-expanded="${op}">${ic(icn)}<span>${label}</span>${ic(op ? 'chevd' : 'chev', 'bta-chv')}</button>${op ? `<div class="bta-ngi">${items.map(([i, l]) => `<a href="#" class="bta-ni bta-sub${item === i ? ' bta-on' : ''}" data-act="nav" data-x="${i}"${item === i ? ' aria-current="page"' : ''}><span>${l}</span>${cnt[i] ? `<i class="bta-cnt">${cnt[i]}</i>` : ''}</a>`).join('')}</div>` : ''}</div>`; }).join('');
    const tail = !x ? [] : k === 'mr' || k === 'conflits' ? ['!' + x] : k === 'issues' ? ['#' + x] : k === 'commit' ? [short(x)] : /^(blob|edit|blame|hist)$/.test(k) ? x.split('/').slice(1) : k === 'newmr' ? ['Nouvelle'] : [];
    el.innerHTML = `<div class="bta-root${V.side ? '' : ' bta-noside'}"><header class="bta-top"><button type="button" class="bta-tb" data-act="side" aria-label="Afficher ou masquer la barre latérale" title="Barre latérale">${ic('sidebar')}</button><span class="bta-brand">${ic('hex', 'bta-logo')}<span>GitLab <small>Aurora</small></span></span><label class="bta-gsrch">${ic('search')}<input placeholder="Rechercher dans le dépôt" aria-label="Rechercher dans le dépôt" data-f="gsearch" value="${esc(V.q || '')}"></label><span class="bta-sp"></span><button type="button" class="bta-tb" data-act="nav" data-x="issues" aria-label="Tickets : ${nIs} ouverts" title="Tickets">${ic('issue')}${nIs ? `<i class="bta-tbc">${nIs}</i>` : ''}</button><button type="button" class="bta-tb" data-act="nav" data-x="mr" aria-label="Requêtes de fusion : ${nMr} ouvertes" title="Requêtes de fusion">${ic('mr')}${nMr ? `<i class="bta-tbc">${nMr}</i>` : ''}</button><span class="bta-me">${av(ME)}</span></header>
      <div class="bta-body"><nav class="bta-side" aria-label="Projet"><div class="bta-proj"><span class="bta-pav">A</span><div><b>accueil</b><small>Infra</small></div></div>${side}<div class="bta-sfoot"><small>GitLab ${esc(CD.GL_VER)} · instance interne d'Aurora</small></div></nav>
      <main class="bta-main" tabindex="-1"><nav class="bta-bc" aria-label="Fil d'Ariane">${link('projet', 'Infra')}<span aria-hidden="true">/</span>${link('projet', 'accueil')}<span aria-hidden="true">/</span>${tail.length ? link(item, esc(CRUMB[k] || k)) + tail.map((c, i) => `<span aria-hidden="true">/</span>${i < tail.length - 1 ? `<span>${esc(c)}</span>` : `<b>${esc(c)}</b>`}`).join('') : `<b>${esc(CRUMB[k] || k)}</b>`}</nav>${V.notice ? alertBox(V.notice[0], V.notice[1], { x: 'notice' }) : ''}${main}</main></div>${V.modal ? modalHtml() : ''}</div>`;
    if (V.modal) { const m = el.querySelector('.bta-modal'); const f = m.querySelector('input,textarea,select,.bta-btn-conf'); if (f && !m.contains(document.activeElement)) f.focus(); }
  }
  function modalHtml() { const m = V.modal; return `<div class="bta-ovl" data-act="mbg"><div class="bta-modal" role="dialog" aria-modal="true" aria-labelledby="bta-mt"><header><h2 id="bta-mt">${m.title}</h2>${btn('', 'mclose', { k: 'ghost', sm: 1, ic: 'x', aria: 'Fermer' })}</header><div class="bta-mb">${m.err ? alertBox('danger', esc(m.err)) : ''}${m.body(X)}</div><footer>${btn('Annuler', 'mclose', {})}${btn(m.ok, m.act, { k: 'conf', x: m.x })}</footer></div></div>`; }

  const BASE = {
    side: () => { V.side = !V.side; render(); }, nav: x => { if (x === 'arbre') V.dir = ''; if (/^mr\//.test(x)) { V.mrTab = 'apercu'; V.seen = new Set(); } if (x === 'newmr') V.nm = null; if (/^edit\//.test(x)) V.ed = null; X.nav(x); },
    grp: x => { V.open[x] = !V.open[x]; render(); }, sort: x => { const [id, i] = x.split(':'), t = V.tb[id]; t.sort = t.sort && t.sort[0] === Number(i) ? [Number(i), !t.sort[1]] : [Number(i), false]; render(); },
    dismiss: () => { V.notice = null; render(); }, mclose: () => { V.modal = null; render(); }, noop: () => {},
  };
  const guard = fn => { try { fn(); } catch (e) { console.error(e); V.notice = ['danger', 'Une erreur inattendue s\'est produite.']; render(); } };
  const val = f => { const n = el.querySelector(`[data-f="${f}"]`); return n ? n.value : ''; }; X.val = val;
  el.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || !el.contains(t) || t.disabled) return; const a = t.dataset.act; if (a === 'mbg') { if (e.target === t) { V.modal = null; render(); } return; } const f = BASE[a] || (CD.acts[a] && (x => CD.acts[a](X, x))); if (f) { e.preventDefault(); guard(() => f(t.dataset.x)); } });
  el.addEventListener('keydown', e => {
    if (e.key === 'Escape' && V.modal) { e.preventDefault(); V.modal = null; render(); return; }
    if (e.key === 'Tab' && V.modal) { const f = [...el.querySelectorAll('.bta-modal button:not([disabled]),.bta-modal input,.bta-modal select,.bta-modal textarea')], i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } return; }
    if (e.key === 'Enter' && e.target.matches('[data-f="gsearch"]')) { e.preventDefault(); V.q = e.target.value.trim(); if (V.q) X.nav('recherche'); }
  });
  el.addEventListener('input', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return; if (f.startsWith('q:')) { V.tb[f.slice(2)].q = e.target.value; const p = e.target.selectionStart; render(); const n = el.querySelector(`[data-f="${f}"]`); if (n) { n.focus(); n.setSelectionRange(p, p); } return; } const h = CD.inputs[f.split(':')[0]]; if (h && !h.change) h(X, e.target.value, f.split(':').slice(1).join(':'), e.target); });
  el.addEventListener('change', e => { const f = e.target.dataset && e.target.dataset.f; if (!f) return; const h = CD.inputs[f.split(':')[0]]; if (h && h.change) guard(() => h(X, e.target.type === 'checkbox' ? e.target.checked : e.target.value, f.split(':').slice(1).join(':'), e.target)); });
  // le terminal a changé la forge pendant qu'on la regardait
  const sign = () => JSON.stringify([L.gl.refs, L.gl.mrs.map(m => [m.state, m.notes.length, m.sha]), L.gl.issues.map(i => [i.state, i.notes.length])]); let sig = sign();
  const clock = setInterval(() => { if (!alive) return; const s = sign(); if (s === sig) return; sig = s; if (!V.modal && !el.contains(document.activeElement)) render(); }, 1200);
  ctx.setUrl(URL_OF(route())); render();
  return { destroy() { alive = false; clearInterval(clock); }, go(r) { L.ui.route = r || 'projet'; V.modal = null; V.notice = null; render(); } };
}
CD.consoles = L => [{ id: 'gitlab', label: 'GitLab · infra/accueil', url: URL_OF((L.ui && L.ui.route) || 'projet'), icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.6 20.2 7.3v9.4L12 21.4l-8.2-4.7V7.3z"/><path d="M12 7.8v8.4M8.4 9.9 12 12l3.6-2.1"/></svg>', mount }];
CD.onChange = f => { f.change = true; return f; };
})(typeof window !== 'undefined' ? window : globalThis);
