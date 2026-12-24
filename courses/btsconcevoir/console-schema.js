/* Uptime · Concevoir une solution (BTS SIO SISR) — éditeur de schéma réseau. RÉUTILISABLE PAR COPIE (module E6), avec
   sim-schema.js et course-schema.css. Il ne connaît ni le cours ni les missions : tout passe par les options.

   const ed = X.schemaEditor(el, {
     get: () => D,                      le schéma courant (voir sim-schema.js)
     act: (op, args) => résultat,       applique une modification (en général S.op) ; peut lever une exception en français
     put: D => {},                      remplace le schéma (annuler, rétablir)
     changed: () => {},                 après chaque modification
     toast: (html, 'ok'|'ko') => {},    messages
     tab: 'dessin', onTab: t => {},     onglet ouvert : dessin, reseaux, flux, maquette, controles, liens
     tray: () => [{ role, type, name, n }], place: (role, x, y) => id      matériel à placer (facultatif)
     services: [['', '…'], ['dossiers', '…']]                              services qu'un serveur ou un stockage peut rendre
     uses: () => [{ id, t, from, to }], max: 60                            usages surveillés pendant les essais de panne
     onFail: id => {},                                                     un élément a été coupé dans la maquette
     note: () => html, extra: () => issues, locked: () => bool             bandeau, contrôles ajoutés, lecture seule })
   ed.draw(), ed.tab(nom), ed.destroy()

   Souris : glisser pour déplacer, « Relier » puis deux clics. Clavier : Tab, flèches, Suppr, Ctrl + Z ; au clavier et au
   doigt, le volet de droite offre « Relier à ». L'onglet « Liens » donne le schéma en texte.                              */
(function (G) {
'use strict';
const X = G.BCC, S = X.S, esc = X.esc;
const TABS = [['dessin', 'Dessin'], ['reseaux', 'Réseaux'], ['flux', 'Flux'], ['maquette', 'Maquette'], ['controles', 'Contrôles'], ['liens', 'Liens']];
const btn = (t, a, o = {}) => `<button type="button" class="bc-s-btn ${o.cls || ''}" data-s="${a}" ${o.x != null ? `data-x="${esc(o.x)}"` : ''} ${o.on != null ? `aria-pressed="${!!o.on}"` : ''} ${o.dis ? 'disabled' : ''} ${o.title ? `title="${esc(o.title)}"` : ''}>${t}</button>`;
const opt = (v, t, cur) => `<option value="${esc(v)}" ${String(v) === String(cur == null ? '' : cur) ? 'selected' : ''}>${esc(t)}</option>`;
const fld = (l, h, help) => `<label class="bc-s-f"><span>${l}</span>${h}${help ? `<em>${help}</em>` : ''}</label>`;
const chip = (D, v) => `<i class="bc-s-chip ${v === 'wan' ? 'op' : 'c' + S.vIdx(D, v)}">${v === 'wan' ? 'Internet' : esc(v)}</i>`;

X.schemaEditor = (el, o) => {
  const ui = { tab: o.tab || 'dessin', view: 'log', sel: null, from: null, mode: 'sel', past: [], next: [], ping: null, down: null, form: {} }; let alive = true, drag = null, frame = 0, press = false, pend = false;
  const root = document.createElement('div'); root.className = 'bc-s'; el.appendChild(root);
  const D = () => o.get(), $ = s => root.querySelector(s), ro = () => !!(o.locked && o.locked());
  const say = (h, k) => o.toast && o.toast(h, k);
  const checks = () => S.check(D()).concat(o.extra ? o.extra() : []);
  // applique une modification ; en cas de refus, affiche le motif et ne change rien
  const act = (op, a, quiet) => { if (ro()) { say('Ce schéma est en lecture seule.', 'ko'); return undefined; } const before = JSON.stringify(D()); let r; try { r = op === '#place' ? o.place(a.role, a.x, a.y) : o.act(op, a); } catch (e) { if (!e.use) console.error(e); say(esc(e.message), 'ko'); draw(); return undefined; } if (JSON.stringify(D()) !== before) { ui.past.push(before); if (ui.past.length > 60) ui.past.shift(); ui.next = []; ui.ping = null; } if (o.changed) o.changed(); if (!quiet) draw(); return r === undefined ? true : r; };
  const travel = (a, b) => { if (!a.length || ro()) return; b.push(JSON.stringify(D())); o.put(JSON.parse(a.pop())); ui.sel = null; ui.from = null; ui.ping = null; if (o.changed) o.changed(); draw(); };

  // ------------------------------------------------------------------ volet de réglages
  const vlanPick = (d, l) => {
    const host = S.T(S.node(d, l.a)).host || S.T(S.node(d, l.b)).host; const cur = [].concat(l.v == null ? [] : l.v);
    if (!d.nets.length) return '<p class="bc-s-n">Aucun réseau n\'existe encore. Crée-les dans l\'onglet « Réseaux ».</p>';
    return host ? fld('Réseau de ce lien (mode accès)', `<select data-c="lv" data-x="${l.id}">${opt('', 'Choisir…', cur[0])}${d.nets.map(n => opt(n.vlan, `${n.vlan} · ${n.name}`, cur[0])).join('')}</select>`) :
      `<fieldset class="bc-s-ck"><legend>Réseaux transportés (trunk)</legend>${d.nets.map(n => `<label><input type="checkbox" data-c="lvs" data-x="${l.id}|${n.vlan}" ${cur.includes(n.vlan) ? 'checked' : ''}>${chip(d, n.vlan)}<span>${esc(n.name)}</span></label>`).join('')}${btn('Tous', 'lvall', { x: l.id, cls: 'sm' })}</fieldset>`;
  };
  function props(d) {
    const n = S.node(d, ui.sel), l = S.link(d, ui.sel), z = d.zones.find(q => q.id === ui.sel);
    if (n) {
      const T = S.T(n), ls = S.linksOf(d, n.id); const free = d.nodes.filter(m => m.id !== n.id && !(S.T(m).host && S.linksOf(d, m.id).length) && !S.between(d, n.id, m.id).length);
      return `<h3>${S.icon(n.type)}${esc(T.n)}</h3>${fld('Nom', `<input type="text" data-c="nset" data-x="${n.id}|name" value="${esc(n.name)}" ${T.one ? 'disabled' : ''}>`)}
        ${T.many ? fld('Nombre d\'appareils', `<input type="number" min="1" max="500" data-c="nset" data-x="${n.id}|n" value="${n.n || 1}">`) : ''}${T.host && !T.many ? fld('Adresse IP fixe', `<input type="text" inputmode="decimal" data-c="nset" data-x="${n.id}|ip" value="${esc(n.ip || '')}" placeholder="10.20.30.10">`) : ''}
        ${o.services && T.host && !T.many && n.type !== 'prn' ? fld('Service rendu', `<select data-c="nset" data-x="${n.id}|svc">${o.services.map(([v, t]) => opt(v, t, n.svc)).join('')}</select>`) : ''}
        ${T.act ? fld('En cas de panne', `<select data-c="nset" data-x="${n.id}|res">${Object.entries(S.RES).map(([v, t]) => opt(v, t, n.res)).join('')}</select>`) + `<label class="bc-s-one"><input type="checkbox" data-c="ups" data-x="${n.id}" ${n.ups ? 'checked' : ''}><span>Branché sur l'onduleur</span></label>` : ''}
        ${T.ports ? `<p class="bc-s-n">Ports occupés : <b>${S.portsUsed(d, n.id)} sur ${T.ports}</b></p>` : ''}
        <div class="bc-s-rel"><span>Relié à</span>${ls.map(k => `<button type="button" data-s="sel" data-x="${k.id}">${esc(S.node(d, S.other(k, n.id)).name)}<small>${k.m === 'op' ? 'opérateur' : k.v == null ? 'VLAN ?' : [].concat(k.v).join(', ')}</small></button>`).join('') || '<em>rien pour l\'instant</em>'}</div>
        ${free.length && !(T.host && ls.length) ? fld('Relier à', `<select data-c="linkto" data-x="${n.id}">${opt('', 'Choisir un équipement…')}${free.map(m => opt(m.id, m.name)).join('')}</select>`) : ''}${T.one ? '' : btn('Supprimer', 'del', { cls: 'ko' })}`;
    }
    if (l) return `<h3>Lien</h3><p class="bc-s-n"><b>${esc(S.label(d, l.a))}</b> – <b>${esc(S.label(d, l.b))}</b></p>${l.m === 'op' ? '<p class="bc-s-n">Liaison vers l\'extérieur. Elle ne transporte aucun réseau interne.</p>' : vlanPick(d, l)}${l.m === 'cu' || l.m === 'fo' ? fld('Support', `<select data-c="lset" data-x="${l.id}|m">${opt('cu', 'Cuivre', l.m)}${opt('fo', 'Fibre', l.m)}</select>`) + fld('Longueur, en mètres', `<input type="number" min="1" data-c="lset" data-x="${l.id}|len" value="${l.len}">`, 'Cuivre : 100 m au plus.') : ''}${btn('Supprimer', 'del', { cls: 'ko' })}`;
    if (z) return `<h3>Cadre</h3>${fld('Nom', `<input type="text" data-c="zset" data-x="${z.id}|name" value="${esc(z.name)}">`)}${fld('Nature', `<select data-c="zset" data-x="${z.id}|k">${Object.entries(S.ZONES).map(([v, t]) => opt(v, t, z.k)).join('')}</select>`)}${fld('Largeur', `<input type="number" step="20" data-c="zset" data-x="${z.id}|w" value="${z.w}">`)}${fld('Hauteur', `<input type="number" step="20" data-c="zset" data-x="${z.id}|h" value="${z.h}">`)}${btn('Supprimer', 'del', { cls: 'ko' })}`;
    return `<h3>Réglages</h3><p class="bc-s-n">Clique sur un équipement ou sur un lien pour le régler ici.</p><div class="bc-s-key"><span>Couleurs des réseaux</span>${d.nets.map(n => `<div>${chip(d, n.vlan)}${esc(n.name)}</div>`).join('') || '<em>aucun réseau</em>'}<div><i class="bc-s-chip tr">n</i>plusieurs réseaux (trunk)</div><div><i class="bc-s-chip none">?</i>VLAN à choisir</div></div>`;
  }

  // ------------------------------------------------------------------ onglets
  const canvas = (d, x = {}) => S.svg(d, { live: true, view: ui.view, sel: ui.sel, from: ui.from, ...x });
  const views = () => `<div class="bc-s-seg" role="group" aria-label="Vue du schéma">${[['log', 'Vue logique'], ['phy', 'Vue physique']].map(([k, t]) => `<button type="button" data-s="view" data-x="${k}" aria-pressed="${ui.view === k}">${t}</button>`).join('')}</div>`;
  const PAGES = {
    dessin(d) {
      const tray = o.tray ? o.tray() : []; const lock = ro();
      return `<div class="bc-s-tb">${btn('Relier', 'link', { on: ui.mode === 'link', dis: lock, title: 'Cliquer sur deux équipements (touche L)' })}${btn('Annuler', 'undo', { dis: !ui.past.length || lock, title: 'Ctrl + Z' })}${btn('Rétablir', 'redo', { dis: !ui.next.length || lock, title: 'Ctrl + Y' })}${views()}${btn('Exporter en SVG', 'svg')}<span class="bc-s-hint" aria-live="polite">${ui.mode === 'link' ? (ui.from ? `De <b>${esc(S.label(d, ui.from))}</b> vers… clique sur le deuxième équipement.` : 'Clique sur le premier équipement.') : ''}</span></div>
      <div class="bc-s-ed"><aside class="bc-s-pal">${tray.length ? `<h3>Matériel à placer<em>${tray.length}</em></h3><div class="ls">${tray.map(t => `<button type="button" draggable="true" data-s="place" data-x="${t.role}" data-dg="role:${t.role}" ${lock ? 'disabled' : ''}>${S.icon(t.type)}<span>${esc(t.name)}${t.n ? `<small>× ${t.n}</small>` : ''}</span></button>`).join('')}</div>` : ''}
        <details ${tray.length ? '' : 'open'}><summary>Autre équipement</summary><div class="ls">${Object.entries(S.TYPES).filter(([k, T]) => !(T.one && d.nodes.some(n => n.type === k))).map(([k, T]) => `<button type="button" draggable="true" data-s="add" data-x="${k}" data-dg="type:${k}" ${lock ? 'disabled' : ''}>${S.icon(k)}<span>${esc(T.n)}</span></button>`).join('')}<button type="button" data-s="zone" ${lock ? 'disabled' : ''}><svg class="bc-s-ico" viewBox="-22 -18 44 36" aria-hidden="true"><rect x="-17" y="-12" width="34" height="24" rx="4" stroke-dasharray="4 3"/></svg><span>Cadre</span></button></div></details></aside>
        <div class="bc-s-cv ${ui.mode}" data-cv>${canvas(d)}</div><aside class="bc-s-pr">${props(d)}</aside></div>`;
    },
    reseaux(d) {
      const inp = (n, k, ph, w) => `<input type="text" data-c="net" data-x="${n.vlan}|${k}" value="${esc(n[k])}" placeholder="${ph}" aria-label="${k} du VLAN ${n.vlan}" style="width:${w}px">`; const f = ui.form;
      const cap = n => { const c = S.ip.cidr(n.cidr); return c ? `${c.size - 2} appareils<small>${S.ip.n2ip(c.net + 1)} à ${S.ip.n2ip(c.bc - 1)}</small>` : '—'; };
      const need = n => { const u = d.nodes.filter(q => S.T(q).host && S.vlanOf(d, q.id) === n.vlan).reduce((a, q) => a + (S.T(q).many ? +q.n || 1 : 1), 0); return u || '—'; };
      return `${d.within ? `<p class="bc-s-n">Bloc réservé à ce site : <b>${esc(d.within)}</b>. Laisse la plage DHCP vide pour un réseau de serveurs.</p>` : ''}<div class="bc-s-tw"><table class="bc-s-t"><thead><tr><th>VLAN</th><th>Nom</th><th>Réseau et masque</th><th>Passerelle</th><th>DHCP, de</th><th>à</th><th>Place</th><th>Dessinés</th><th></th></tr></thead><tbody>${d.nets.map(n => `<tr><th scope="row">${chip(d, n.vlan)}</th><td>${inp(n, 'name', 'Nom', 120)}</td><td>${inp(n, 'cidr', '10.20.10.0/24', 128)}</td><td>${inp(n, 'gw', '10.20.10.1', 108)}</td><td>${inp(n, 'd1', 'aucune', 112)}</td><td>${inp(n, 'd2', 'aucune', 112)}</td><td class="cap">${cap(n)}</td><td class="cap">${need(n)}</td><td>${btn('Retirer', 'netdel', { x: n.vlan, cls: 'sm ko' })}</td></tr>`).join('') || '<tr><td colspan="9">Aucun réseau pour l\'instant.</td></tr>'}</tbody></table></div>
        <form class="bc-s-new" data-form="net"><h3>Ajouter un réseau</h3><div>${[['vlan', 'Numéro de VLAN', '20'], ['name', 'Nom', 'Étude'], ['cidr', 'Réseau et masque', '10.20.20.0/24'], ['gw', 'Passerelle', '10.20.20.1'], ['d1', 'DHCP, de', ''], ['d2', 'DHCP, à', '']].map(([k, t, p]) => fld(t, `<input type="text" data-fm="${k}" value="${esc(f[k] || '')}" placeholder="${p}">`)).join('')}</div><button type="submit" class="bc-s-btn pri">Ajouter</button></form>${issues(checks().filter(i => /^v/.test(i.ref || '')))}`;
    },
    flux(d) {
      const l3 = d.nodes.filter(n => S.T(n).l3), cols = d.nets.map(n => n.vlan).concat('wan');
      return `<section class="bc-s-box"><h3>Passerelles</h3><p class="bc-s-n">Pour quitter son réseau, un poste passe par sa passerelle. Coche les réseaux que chaque équipement dessert.</p>${l3.map(n => `<fieldset class="bc-s-ck row"><legend>${esc(n.name)}</legend>${d.nets.map(v => `<label><input type="checkbox" data-c="gw" data-x="${n.id}|${v.vlan}" ${(n.gws || []).includes(v.vlan) ? 'checked' : ''}>${chip(d, v.vlan)}<span>${esc(v.name)}</span></label>`).join('')}</fieldset>`).join('') || '<p>Aucun pare-feu ni routeur sur le schéma.</p>'}</section>
        <section class="bc-s-box"><h3>Matrice de flux</h3><p class="bc-s-n">La ligne ouvre la conversation, la colonne la reçoit. Case vide : le pare-feu refuse. Les réponses reviennent toutes seules.</p><div class="bc-s-tw"><table class="bc-s-t mx"><thead><tr><th>De, vers</th>${cols.map(c => `<th>${chip(d, c)}<small>${c === 'wan' ? '' : esc(S.netName(d, c))}</small></th>`).join('')}</tr></thead><tbody>${d.nets.map(n => `<tr><th scope="row">${chip(d, n.vlan)} ${esc(n.name)}</th>${cols.map(c => c === n.vlan ? '<td class="self">même réseau</td>' : `<td><label class="bc-s-sw"><input type="checkbox" data-c="flow" data-x="${n.vlan}|${c}" ${d.flows.includes(`${n.vlan}>${c}`) ? 'checked' : ''} aria-label="${esc(n.name)} vers ${esc(S.netName(d, c))}"><span></span></label></td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    },
    maquette(d) {
      const hosts = d.nodes.filter(n => S.T(n).host), goals = hosts.filter(n => !S.T(n).many).concat(d.nodes.filter(n => n.type === 'internet')); const p = ui.ping, dn = ui.down;
      const uses = o.uses ? o.uses() : [], max = o.max || 0, weak = uses.length ? S.spof(d, uses, max) : []; const mins = m => m == null ? 'arrêt long' : m === 0 ? 'aucun arrêt' : `${m} min d'arrêt`;
      const res = dn ? uses.map(u => { const m = dn === 'power' ? (S.power(d, u).ok ? 0 : null) : S.outage(d, u, [dn]); return `<li class="${m != null && m <= max ? 'ok' : 'ko'}">${esc(u.t)} : <b>${mins(m)}</b></li>`; }).join('') : '';
      const cut = d.nodes.filter(n => S.T(n).act), off = dn === 'power' ? cut.filter(n => !n.ups).map(n => n.id) : dn ? [dn] : [];
      return `<div class="bc-s-lab"><div class="bc-s-cv view">${S.svg(d, { view: ui.view, down: off, path: p && p.ok ? p : null, pick: true, label: 'Maquette du réseau' })}</div><div class="bc-s-side"><section class="bc-s-box"><h3>Un message passe-t-il ?</h3>${fld('De', `<select data-c="pf">${opt('', 'Choisir…')}${hosts.map(n => opt(n.id, n.name, ui.pf)).join('')}</select>`)}${fld('Vers', `<select data-c="pt">${opt('', 'Choisir…')}${goals.map(n => opt(n.id, n.name, ui.pt)).join('')}</select>`)}${btn('Essayer', 'ping', { cls: 'pri', dis: !ui.pf || !ui.pt })}<div aria-live="polite">${p ? `<p class="bc-s-ans ${p.ok ? 'ok' : 'ko'}">${p.ok ? `Le message arrive : ${p.nodes.map(i => esc(S.label(d, i))).join(', ')}.` : esc(p.why)}</p>` : ''}</div></section>
        ${uses.length ? `<section class="bc-s-box"><h3>Et si ça tombe en panne ?</h3>${fld('Couper', `<select data-c="down">${opt('', 'Rien', dn)}${opt('power', 'Le courant, dix minutes', dn)}${cut.map(n => opt(n.id, n.name, dn)).join('')}${d.links.filter(l => !S.T(S.node(d, l.b)).many && !S.T(S.node(d, l.a)).many).map(l => opt(l.id, S.label(d, l.id), dn)).join('')}</select>`, 'Ou clique sur le schéma.')}<ul class="bc-s-out" aria-live="polite">${res}</ul></section>
        <section class="bc-s-box"><h3>Points fragiles</h3>${weak.length ? `<p class="bc-s-n">Un seul de ces éléments suffit à dépasser ${max} minutes d'arrêt :</p><ul class="bc-s-out">${weak.map(w => `<li class="ko">${esc(w.name)}</li>`).join('')}</ul>` : `<p class="bc-s-ans ok">Aucun élément seul ne dépasse ${max} minutes d'arrêt.</p>`}</section>` : ''}${views()}</div></div>`;
    },
    controles() { const c = checks(); return c.length ? issues(c) : '<p class="bc-s-ans ok">Rien à signaler : adresses, liens, passerelles et longueurs sont cohérents. Il reste à vérifier que le schéma répond au besoin, et cela, aucun contrôle automatique ne le fait à ta place.</p>'; },
    liens(d) { return `<p class="bc-s-n">Le schéma en texte. Utile pour le relire ligne à ligne, ou avec un lecteur d'écran.</p><div class="bc-s-tw"><table class="bc-s-t"><thead><tr><th>De</th><th>Vers</th><th>Support</th><th>Réseaux</th></tr></thead><tbody>${S.describe(d).map(l => `<tr><td>${esc(l.a)}</td><td>${esc(l.b)}</td><td>${esc(l.m)}</td><td>${esc(l.v)}</td></tr>`).join('')}</tbody></table></div>`; },
  };
  const issues = l => l.length ? `<ul class="bc-s-is">${l.map(i => `<li class="${i.lv}"><span>${esc(i.t)}</span>${i.ref ? btn('Voir', 'see', { x: i.ref, cls: 'sm' }) : ''}</li>`).join('')}</ul>` : '';

  // un champ modifié redessine la page : on attend la fin du clic, pour ne pas retirer un bouton sous le doigt
  function draw() {
    if (!alive) return; if (press) { pend = true; return; } const d = D(); if (ui.sel && !S.node(d, ui.sel) && !S.link(d, ui.sel) && !d.zones.some(z => z.id === ui.sel)) ui.sel = null;
    const ae = document.activeElement; let fs = null; if (ae && root.contains(ae)) { for (const k of ['c', 's', 'fm', 'n', 'l', 'z']) if (ae.dataset && ae.dataset[k] != null) { fs = `[data-${k}="${ae.dataset[k]}"]${ae.dataset.x != null ? `[data-x="${ae.dataset.x}"]` : ''}`; break; } }
    const w = root.clientWidth || 1000; root.classList.toggle('nar', w < 860); const ko = checks().filter(i => i.lv === 'ko').length;
    const open = $('.bc-s-pal details') && $('.bc-s-pal details').open;
    root.innerHTML = `<div class="bc-s-tabs" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" data-s="tab" data-x="${k}" aria-selected="${ui.tab === k}">${t}${k === 'controles' && ko ? `<em>${ko}</em>` : ''}</button>`).join('')}</div>${o.note ? o.note(ui.tab) : ''}<div class="bc-s-pg">${PAGES[ui.tab](d)}</div>`;
    if (open != null && $('.bc-s-pal details') && open) $('.bc-s-pal details').open = true;
    if (fs) { const n = $(fs); if (n) n.focus({ preventScroll: true }); }
  }

  // ------------------------------------------------------------------ gestes
  const free = () => { const d = D(); for (let y = 160; y <= 540; y += 80) for (let x = 80; x <= 940; x += 120) if (!d.nodes.some(n => Math.abs(n.x - x) < 90 && Math.abs(n.y - y) < 70)) return { x, y }; return { x: 500, y: 300 }; };
  const put = (kind, x, pos) => { const p = pos || free(); const id = kind === 'role' ? act('#place', { role: x, ...p }, true) : act('add', { type: x, ...p }, true); if (id) ui.sel = id; draw(); };
  const join = (a, b) => { const id = act('link', { a, b }, true); ui.from = null; if (id) { ui.sel = id; const d = D(), l = S.link(d, id); if (l && l.m !== 'op') say('Lien posé. Choisis maintenant son réseau dans le volet.', 'ok'); } draw(); };
  const pickNode = id => { if (ui.mode === 'link') { if (!ui.from) ui.from = id; else if (ui.from === id) ui.from = null; else { join(ui.from, id); return; } draw(); return; } ui.sel = id; draw(); };
  const del = () => { if (!ui.sel) return; const id = ui.sel, d = D(); if (S.node(d, id) && S.T(S.node(d, id)).one) return; ui.sel = null; act(S.node(d, id) ? 'del' : S.link(d, id) ? 'ldel' : 'zone.del', { id }); };
  const cut = id => { ui.down = ui.down === id ? null : id; if (ui.down && ui.down !== 'power' && o.onFail) o.onFail(id); draw(); };
  const setTab = t => { ui.tab = TABS.some(x => x[0] === t) ? t : 'dessin'; ui.mode = 'sel'; ui.from = null; draw(); };
  const ACT = {
    tab: x => { setTab(x); if (o.onTab) o.onTab(ui.tab); }, view: x => { ui.view = x; draw(); }, link: () => { ui.mode = ui.mode === 'link' ? 'sel' : 'link'; ui.from = null; draw(); }, undo: () => travel(ui.past, ui.next), redo: () => travel(ui.next, ui.past),
    place: x => put('role', x), add: x => put('type', x), zone: () => { const id = act('zone.add', { name: 'Nouveau cadre', x: 380, y: 320 }, true); if (id) ui.sel = id; draw(); }, sel: x => { ui.sel = x; draw(); }, del,
    lvall: x => act('lset', { id: x, k: 'v', v: D().nets.map(n => n.vlan) }), netdel: x => act('net.del', { vlan: x }), ping: () => { ui.ping = S.reach(D(), ui.pf, ui.pt); ui.down = null; draw(); },
    see: x => { if (/^v/.test(x)) ACT.tab('reseaux'); else { ui.sel = x; ACT.tab('dessin'); } },
    svg: () => { const st = 'svg{font:13px system-ui,sans-serif;background:#fff}.ln{stroke:#456;stroke-width:2.5}.hit,.hd{display:none}.lb,.bk{fill:#fff;stroke:#9ab}.gl{fill:none;stroke:#234;stroke-width:1.8}text{text-anchor:middle;fill:#123}.zn rect{fill:#f3f6f8;stroke:#9ab;stroke-dasharray:6 4}.zn text{text-anchor:start}.bg{fill:#fff}.ups circle{fill:#fd6}'; const t = S.svg(D(), { view: ui.view, label: 'Schéma réseau' }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('>', `><style>${st}</style>`); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' })); a.download = 'schema-reseau.svg'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); say('Schéma exporté : schema-reseau.svg', 'ok'); },
  };
  const CHG = {
    nset: (x, t) => { const [id, k] = x.split('|'); act('set', { id, k, v: t.value }); }, ups: (x, t) => act('set', { id: x, k: 'ups', v: t.checked }), lv: (x, t) => act('lset', { id: x, k: 'v', v: t.value }), lset: (x, t) => { const [id, k] = x.split('|'); act('lset', { id, k, v: t.value }); },
    lvs: (x, t) => { const [id, v] = x.split('|'); const l = S.link(D(), id); const s = new Set([].concat(l.v == null ? [] : l.v)); if (t.checked) s.add(+v); else s.delete(+v); act('lset', { id, k: 'v', v: [...s] }); }, linkto: (x, t) => { if (t.value) join(x, t.value); },
    zset: (x, t) => { const [id, k] = x.split('|'); act('zone.set', { id, [k]: t.value }); }, net: (x, t) => { const [vlan, k] = x.split('|'); act('net.set', { vlan, k, v: t.value }); }, gw: (x, t) => { const [id, vlan] = x.split('|'); act('gw', { id, vlan, on: t.checked }); }, flow: (x, t) => { const [f, c] = x.split('|'); act('flow', { f, t: c, on: t.checked }); },
    pf: (x, t) => { ui.pf = t.value; ui.ping = null; draw(); }, pt: (x, t) => { ui.pt = t.value; ui.ping = null; draw(); }, down: (x, t) => { ui.down = null; ui.ping = null; if (t.value) cut(t.value); else draw(); },
  };
  const pos = e => { const svg = $('.bc-s-cv svg'); const m = svg.getScreenCTM(); return m ? { x: (e.clientX - m.e) / m.a, y: (e.clientY - m.f) / m.d } : { x: 500, y: 300 }; };
  const onDown = () => { press = true; }, onUp = () => setTimeout(() => { press = false; if (pend) { pend = false; draw(); } }, 0);
  root.addEventListener('pointerdown', onDown, true); document.addEventListener('pointerup', onUp); document.addEventListener('pointercancel', onUp); root.addEventListener('dragend', onUp);
  root.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b && !b.disabled) { e.preventDefault(); ACT[b.dataset.s](b.dataset.x); return; } if (ui.tab === 'maquette') { const n = e.target.closest('[data-n]'); if (n && S.T(S.node(D(), n.dataset.n)).act) { ui.ping = null; cut(n.dataset.n); } } });
  root.addEventListener('change', e => { const t = e.target; if (t.dataset.c) CHG[t.dataset.c](t.dataset.x || '', t); });
  root.addEventListener('input', e => { if (e.target.dataset.fm) ui.form[e.target.dataset.fm] = e.target.value; });
  root.addEventListener('submit', e => { e.preventDefault(); if (act('net.add', { ...ui.form }, true)) { ui.form = {}; say('Réseau ajouté. Pense à sa passerelle, dans l\'onglet « Flux ».', 'ok'); } draw(); });
  root.addEventListener('pointerdown', e => {
    const cv = e.target.closest('[data-cv]'); if (!cv || e.button) return; const n = e.target.closest('[data-n]'), l = e.target.closest('[data-l]'), zr = e.target.closest('[data-zr]'), z = e.target.closest('[data-z]'); const p = pos(e);
    if (n && ui.mode !== 'link') { const q = S.node(D(), n.dataset.n); drag = { k: 'n', id: q.id, dx: q.x - p.x, dy: q.y - p.y, x0: e.clientX, y0: e.clientY, a: { x: q.x, y: q.y } }; }
    else if (n) { pickNode(n.dataset.n); return; } else if (l) { ui.sel = l.dataset.l; draw(); return; }
    else if (zr || z) { const q = D().zones.find(v => v.id === (zr ? zr.dataset.zr : z.dataset.z)); drag = { k: zr ? 'r' : 'z', id: q.id, dx: (zr ? q.w : q.x) - p.x, dy: (zr ? q.h : q.y) - p.y, x0: e.clientX, y0: e.clientY, a: { ...q } }; } else { ui.sel = null; draw(); return; }
    if (ro()) drag.fix = true; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà relâché */ }
  });
  root.addEventListener('pointermove', e => {
    if (!drag || drag.fix) return; if (!drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return; if (!drag.on) { drag.on = true; drag.before = JSON.stringify(D()); } drag.p = pos(e); if (frame) return;
    // pendant le geste, le schéma est modifié directement ; une seule étape d'annulation est gardée, au relâchement
    frame = requestAnimationFrame(() => { frame = 0; if (!drag || !drag.p) return; const p = drag.p, x = p.x + drag.dx, y = p.y + drag.dy; if (drag.k === 'n') S.op(D(), 'move', { id: drag.id, x, y }); else S.op(D(), 'zone.set', drag.k === 'r' ? { id: drag.id, w: x, h: y } : { id: drag.id, x, y }); ui.sel = drag.id; const c = $('.bc-s-cv'); if (c) { const old = c.firstElementChild, t = document.createElement('div'); t.innerHTML = canvas(D()); c.replaceChild(t.firstElementChild, old); } });
  });
  const up = () => { if (!drag) return; const g = drag; drag = null; if (!g.on) { if (g.k === 'n') pickNode(g.id); else { ui.sel = g.id; draw(); } return; } if (JSON.stringify(D()) !== g.before) { ui.past.push(g.before); ui.next = []; if (o.changed) o.changed(); } draw(); };
  root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('dragstart', e => { const b = e.target.closest && e.target.closest('[data-dg]'); if (b) { e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', b.dataset.dg); } });
  root.addEventListener('dragover', e => { if (e.target.closest('[data-cv]')) e.preventDefault(); });
  root.addEventListener('drop', e => { if (!e.target.closest('[data-cv]')) return; e.preventDefault(); const [k, x] = String(e.dataTransfer.getData('text/plain')).split(':'); if (k === 'role' || (k === 'type' && S.TYPES[x])) put(k, x, pos(e)); });
  root.addEventListener('keydown', e => {
    const f = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName); if (f) { if (e.key === 'Enter' && e.target.dataset.c && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.blur(); } return; }
    if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) && ui.tab === 'dessin') { e.preventDefault(); if (/y/i.test(e.key) || e.shiftKey) ACT.redo(); else ACT.undo(); return; }
    const n = e.target.closest('[data-n]'), l = e.target.closest('[data-l]'), z = e.target.closest('[data-z]');
    if ((e.key === 'Enter' || e.key === ' ') && (n || l || z)) { e.preventDefault(); if (ui.tab === 'maquette') { if (n && S.T(S.node(D(), n.dataset.n)).act) cut(n.dataset.n); return; } if (n) pickNode(n.dataset.n); else { ui.sel = (l || z).dataset[l ? 'l' : 'z']; draw(); } return; }
    if (ui.tab !== 'dessin') return; if (/^l$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.target.dataset.s) { ACT.link(); return; } if (e.key === 'Escape' && (ui.mode === 'link' || ui.sel)) { e.stopPropagation(); ui.mode = 'sel'; ui.from = null; ui.sel = null; draw(); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && (n || l || z)) { e.preventDefault(); ui.sel = (n || l || z).dataset[n ? 'n' : l ? 'l' : 'z']; del(); return; }
    const A = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (A && n) { e.preventDefault(); const q = S.node(D(), n.dataset.n); act('move', { id: q.id, x: q.x + A[0] * S.GRID, y: q.y + A[1] * S.GRID }); }
  });
  let ob = null; try { ob = new ResizeObserver(() => { if (root.isConnected && (root.clientWidth < 860) !== root.classList.contains('nar')) draw(); }); ob.observe(root); } catch (e) { /* navigateur ancien */ }
  draw();
  return { el: root, draw, tab: setTab, ui, destroy() { alive = false; document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onUp); if (ob) ob.disconnect(); root.remove(); } };
};
})(typeof window !== 'undefined' ? window : globalThis);
