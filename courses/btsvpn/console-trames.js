/* Uptime — lecteur de trames graphique (à la manière d'un analyseur de paquets : liste, détails, octets), réutilisable.
   À copier avec sim-trames.js et course-trames.css ; ne changer que ESPACE, et le préfixe .bvp-lect si besoin.

   const lect = X.lecteur(el, {
     trames: () => T.analyser([...]),      // les trames à montrer (relues à chaque rafraîchissement)
     ui: L.ui.lecteur ||= {},              // état d'affichage sérialisable : { filtre, saisie, sel, champ, plie, flux }
     carte: 'Ethernet',                    // nom de l'interface écoutée
     capture: { active(), demarrer(), arreter(), vider() },  // facultatif : sans lui, le lecteur ouvre une capture enregistrée
     change: (quoi) => {},                 // appelé après chaque action ('filtre', 'sel', 'champ', 'flux', 'capture')
     vide: '<p>…</p>',                     // facultatif : message quand il n'y a rien à montrer
   });
   lect.rafraichir()  lect.detruire() */
(function (G) {
'use strict';
const ESPACE = 'BVP';
const X = G[ESPACE], T = X.trames;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ic = d => `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
const IC = {
  go: ic('<path d="M4 15c1-6 5-10 12-11-2 2-3 5-2 11z" class="plein"/>'), stop: ic('<rect x="5" y="5" width="10" height="10" rx="1" class="plein"/>'), vider: ic('<path d="M5 6h10M8 6V4h4v2M6 6l1 10h6l1-10"/>'),
  flux: ic('<path d="M3 6h9M9 3l3 3-3 3M17 14H8M11 11l-3 3 3 3"/>'), croix: ic('<path d="M5 5l10 10M15 5L5 15"/>'), ok: ic('<path d="M4 10h11M11 6l4 4-4 4"/>'), haut: ic('<path d="M10 16V4M5 9l5-5 5 5"/>'), bas: ic('<path d="M10 4v12M5 11l5 5 5-5"/>'), barres: ic('<path d="M4 17V9M10 17V3M16 17v-5"/>'), bulle: ic('<path d="M3 4h14v9H9l-4 3v-3H3z"/>'), signet: ic('<path d="M6 3h8v14l-4-3-4 3z"/>'),
};
const COULEUR = { ARP: 'arp', ICMP: 'icmp', DHCP: 'udp', DNS: 'udp', UDP: 'udp', HTTP: 'http', TCP: 'tcp', 'TLSv1.3': 'tcp', ESP: 'tun', WireGuard: 'tun', ISAKMP: 'ike', GRE: 'udp' };

X.lecteur = (el, o) => {
  const ui = o.ui || {}; ui.filtre ||= ''; if (ui.saisie == null) ui.saisie = ui.filtre; ui.plie ||= {};
  let toutes = [], vues = [], F = T.filtrer(ui.filtre), propos = -1, vivant = true;
  const change = q => { if (o.change) o.change(q); };
  el.innerHTML = `<div class="bvp-lect">
    <div class="bvp-lect-outils" role="toolbar" aria-label="Capture">
      ${o.capture ? `<button type="button" data-w="go" title="Démarrer la capture" aria-label="Démarrer la capture">${IC.go}</button><button type="button" data-w="stop" title="Arrêter la capture" aria-label="Arrêter la capture">${IC.stop}</button><button type="button" data-w="vider" title="Effacer les trames" aria-label="Effacer les trames">${IC.vider}</button><i class="sep"></i>` : ''}
      <button type="button" data-w="prec" title="Trame précédente" aria-label="Trame précédente">${IC.haut}</button><button type="button" data-w="suiv" title="Trame suivante" aria-label="Trame suivante">${IC.bas}</button><i class="sep"></i>
      <button type="button" class="large" data-w="flux">${IC.flux}<span>Suivre la conversation</span></button><button type="button" class="large" data-w="stats">${IC.barres}<span>Statistiques</span></button><span class="bvp-lect-carte"></span></div>
    <form class="bvp-lect-filtre" autocomplete="off"><span class="signet">${IC.signet}</span><input type="text" spellcheck="false" autocapitalize="off" aria-label="Filtre d'affichage" placeholder="Appliquer un filtre d'affichage"><button type="button" data-w="effacer" title="Effacer le filtre" aria-label="Effacer le filtre">${IC.croix}</button><button type="submit" title="Appliquer le filtre" aria-label="Appliquer le filtre">${IC.ok}</button><div class="bvp-lect-prop" role="listbox" hidden></div></form>
    <p class="bvp-lect-err" role="alert" hidden></p>
    <div class="bvp-lect-liste" tabindex="0" role="grid" aria-label="Liste des trames"></div>
    <div class="bvp-lect-bas"><div class="bvp-lect-detail" aria-label="Détail de la trame"></div><div class="bvp-lect-droite"><div class="bvp-lect-aide" aria-live="polite"></div><div class="bvp-lect-octets" aria-label="Octets de la trame"></div></div></div>
    <div class="bvp-lect-etat"></div><div class="bvp-lect-flux" role="dialog" aria-modal="true" aria-label="Conversation" hidden></div></div>`;
  const $ = s => el.querySelector(s), racine = $('.bvp-lect'), inp = $('input'), liste = $('.bvp-lect-liste'), detail = $('.bvp-lect-detail'), oct = $('.bvp-lect-octets'), aide = $('.bvp-lect-aide'), prop = $('.bvp-lect-prop'), flux = $('.bvp-lect-flux'), errEl = $('.bvp-lect-err');
  const choisie = () => toutes.find(t => t.n === ui.sel) || null;

  // ---------------------------------------------------------------- liste
  function dessinerListe(garde) {
    vues = toutes.filter(F.test); const enBas = liste.scrollTop + liste.clientHeight >= liste.scrollHeight - 30, y = liste.scrollTop;
    if (!toutes.length) liste.innerHTML = `<div class="bvp-lect-vide">${o.vide || '<p>Aucune trame.</p>'}</div>`;
    else liste.innerHTML = `<div class="bvp-lect-tete" role="row">${['No.', 'Time', 'Source', 'Destination', 'Protocol', 'Length', 'Info'].map(x => `<span role="columnheader">${x}</span>`).join('')}</div>` + (vues.length ? vues.map(t => `<div role="row" data-n="${t.n}" class="l ${t.rst ? 'rst' : COULEUR[t.proto] || ''} ${t.n === ui.sel ? 'sel' : ''}" aria-selected="${t.n === ui.sel}"><span>${t.n}</span><span>${t.t.toFixed(6)}</span><span>${esc(t.src)}</span><span>${esc(t.dst)}</span><span>${esc(t.proto)}</span><span>${t.len}</span><span title="${esc(t.info)}">${esc(t.info)}</span></div>`).join('') : '<div class="bvp-lect-vide"><p>Aucune trame ne correspond à ce filtre.</p></div>');
    liste.scrollTop = garde && enBas ? liste.scrollHeight : y; etat();
  }
  function etat() {
    const act = o.capture && o.capture.active(); $('.bvp-lect-etat').innerHTML = `<i class="${act ? 'on' : ''}"></i><span>${o.capture ? (act ? `Capture en cours sur ${esc(o.carte || 'Ethernet')}` : 'Capture arrêtée') : 'Capture enregistrée'}</span><span>Paquets : ${toutes.length}${ui.filtre ? ` · Affichés : ${vues.length} (${toutes.length ? (vues.length / toutes.length * 100).toFixed(1).replace('.', ',') : 0} %)` : ''}</span>`;
    $('.bvp-lect-carte').textContent = o.carte ? `Carte : ${o.carte}` : ''; if (o.capture) { $('[data-w=go]').disabled = act; $('[data-w=stop]').disabled = !act; $('[data-w=vider]').disabled = !toutes.length; }
    const c = choisie(); $('[data-w=flux]').disabled = !(c && T.cleFlux(c)); $('[data-w=prec]').disabled = $('[data-w=suiv]').disabled = !vues.length;
  }

  // ---------------------------------------------------------------- détail et octets
  function dessinerDetail() {
    const t = choisie(); if (!t) { detail.innerHTML = '<p class="rien">Clique sur une trame pour l\'ouvrir.</p>'; oct.innerHTML = ''; aide.innerHTML = ''; return; }
    const cadre = { id: 'frame', nom: `Frame ${t.n}: ${t.len} bytes on wire (${t.len * 8} bits), ${t.len} bytes captured`, champs: [{ t: `Arrival: ${t.t.toFixed(6)} seconds since beginning of capture`, k: '', aide: 'L\'instant où la trame est passée, compté depuis le début de la capture.' }, { t: `Frame Length: ${t.len} bytes`, k: 'frame.len', v: t.len, aide: 'La taille totale de la trame.' }] };
    t.arbre = [cadre, ...t.couches];
    detail.innerHTML = t.arbre.map((c, i) => { const ferme = ui.plie[c.id] !== undefined ? ui.plie[c.id] : c.id === 'frame'; return `<div class="c ${ferme ? '' : 'ouv'}"><button type="button" class="n ${ui.champ === i + ':' ? 'sel' : ''}" data-c="${i}:" aria-expanded="${!ferme}">${ic('<path d="M7 4l6 6-6 6"/>')}<span>${esc(c.nom)}</span></button>${ferme ? '' : c.champs.map((h, j) => `<button type="button" class="f ${ui.champ === i + ':' + j ? 'sel' : ''}" data-c="${i}:${j}">${esc(h.t)}</button>`).join('')}</div>`; }).join('');
    let h = ''; for (let i = 0; i < t.o.length; i += 16) { const L = t.o.slice(i, i + 16), s = (x, k) => `<span data-o="${i + k}">${x}</span>`; h += `<div><em>${T.hex(i, 4)}</em><b>${L.map((x, k) => s(T.hex(x, 2), k)).join('')}</b><u>${L.map((x, k) => s(x > 31 && x < 127 ? esc(String.fromCharCode(x)) : '.', k)).join('')}</u></div>`; } oct.innerHTML = h; marquer();
  }
  function marquer() {
    const t = choisie(); oct.querySelectorAll('.m').forEach(x => x.classList.remove('m')); aide.innerHTML = ''; if (!t) return;
    const [i, j] = String(ui.champ || '').split(':'); const c = t.arbre && t.arbre[+i]; if (ui.champ == null || !c) { aide.innerHTML = '<p>Clique sur une ligne du détail : son rôle s\'explique ici, et ses octets s\'allument dessous.</p>'; return; }
    const h = j === '' ? null : c.champs[+j], off = h ? h.off : c.off, len = h ? h.len : c.len; if (off != null) for (const s of oct.querySelectorAll('[data-o]')) if (+s.dataset.o >= off && +s.dataset.o < off + len) s.classList.add('m');
    const cible = oct.querySelector('.m'); if (cible) { const y = cible.closest('div').offsetTop - oct.offsetTop; if (y < oct.scrollTop || y > oct.scrollTop + oct.clientHeight - 24) oct.scrollTop = Math.max(0, y - 20); }
    const f = h && h.k ? `${h.k} == ${typeof h.v === 'string' && !/^[\d.:a-f]+$/i.test(h.v) ? JSON.stringify(h.v) : h.v}` : c.id !== 'frame' && !h ? c.id : '';
    aide.innerHTML = `<b>${esc(h ? h.t : c.nom)}</b><p>${esc((h ? h.aide : c.aide || (c.id === 'frame' ? 'Le résumé fait par le lecteur : numéro, heure et taille. Ce n\'est pas dans le câble.' : '')) || '')}</p>${f ? `<button type="button" data-f="${esc(f)}">Filtrer : <code>${esc(f)}</code></button>` : ''}`;
  }
  function choisir(n, defile) {
    ui.sel = n; ui.champ = null; liste.querySelectorAll('.l').forEach(l => { const v = +l.dataset.n === n; l.classList.toggle('sel', v); l.setAttribute('aria-selected', v); if (v && defile) { const h = 28, y = l.offsetTop; if (y - h < liste.scrollTop) liste.scrollTop = y - h; else if (y + l.offsetHeight > liste.scrollTop + liste.clientHeight) liste.scrollTop = y + l.offsetHeight - liste.clientHeight; } }); dessinerDetail(); etat(); change('sel');
  }
  const bouger = d => { if (!vues.length) return; const i = vues.findIndex(t => t.n === ui.sel); choisir(vues[Math.max(0, Math.min(vues.length - 1, i < 0 ? 0 : i + d))].n, true); };

  // ---------------------------------------------------------------- filtre
  function colorer() { const f = T.filtrer(inp.value); inp.className = !inp.value.trim() ? '' : f.ok ? 'bon' : 'faux'; return f; }
  function appliquer(v) {
    if (v != null) inp.value = v; const f = colorer(); ui.saisie = inp.value; prop.hidden = true; errEl.hidden = f.ok; if (!f.ok) { errEl.textContent = f.err; return; }
    ui.filtre = inp.value.trim(); F = f; dessinerListe(); change('filtre');
  }
  function proposer() { const m = /([\w.]+)$/.exec(inp.value), L = m ? T.suggestions(m[1]) : []; propos = -1; prop.hidden = !L.length; prop.innerHTML = L.map(x => `<button type="button" role="option" data-p="${x}">${x}</button>`).join(''); }
  function completer(x) { inp.value = inp.value.replace(/[\w.]+$/, x); prop.hidden = true; colorer(); inp.focus(); }

  // ---------------------------------------------------------------- conversation
  function ouvrirFlux(n) {
    const c = T.conversation(toutes, n); if (!c) return; ui.flux = c.titre; flux.hidden = false; flux.innerHTML = `<div class="boite"><header><b>Conversation : ${esc(c.titre)}</b><button type="button" data-w="fermer" aria-label="Fermer">${IC.croix}</button></header><div class="corps">${c.texte.length ? c.texte.map(x => `<pre class="s${x.sens}">${esc(x.texte)}</pre>`).join('') : '<p>Cette conversation ne transporte aucun contenu.</p>'}</div><footer><span><i class="s0"></i>celui qui a commencé</span><span><i class="s1"></i>celui qui répond</span><span>${c.trames.length} trames</span></footer></div>`;
    flux.querySelector('[data-w=fermer]').focus(); change('flux');
  }
  // Vue d'ensemble : part de chaque protocole, et qui parle avec qui (un clic applique le filtre correspondant)
  function ouvrirStats() {
    const tot = toutes.length, P = {}, C = {}; let oct2 = 0; for (const t of toutes) { oct2 += t.len; (P[t.proto] ||= { n: 0, o: 0, f: t.couches[t.couches.length - 1].id }).n++; P[t.proto].o += t.len; const f = t.champs, a = f['ip.src'] ? [f['ip.src'][0], f['ip.dst'][0]] : [f['eth.src'][0], f['eth.dst'][0]], k = a.slice().sort().join(' ↔ '); (C[k] ||= { n: 0, o: 0, a, c: f['ip.src'] ? 'ip.addr' : 'eth.addr' }).n++; C[k].o += t.len; }
    const pct = n => (tot ? n / tot * 100 : 0), tri = o2 => Object.entries(o2).sort((x, y) => y[1].n - x[1].n), octets = n => (n > 1023 ? (n / 1024).toFixed(1).replace('.', ',') + ' Kio' : n + ' octets');
    const filtreP = { ARP: 'arp', ICMP: 'icmp', DHCP: 'dhcp', DNS: 'dns', HTTP: 'http', 'TLSv1.3': 'tls', TCP: 'tcp && !http && !tls', UDP: 'udp', ESP: 'esp', ISAKMP: 'isakmp', WireGuard: 'wg' };
    flux.hidden = false; flux.innerHTML = `<div class="boite"><header><b>Statistiques de la capture</b><button type="button" data-w="fermer" aria-label="Fermer">${IC.croix}</button></header><div class="corps"><h4>Protocoles</h4><div class="barres">${tri(P).map(([k, v]) => `<button type="button" data-f="${esc(filtreP[k] || v.f)}"><span>${esc(k)}</span><i><b style="width:${pct(v.n).toFixed(1)}%"></b></i><em>${v.n} · ${pct(v.n).toFixed(0)} %</em></button>`).join('') || '<p>Rien à compter.</p>'}</div><h4>Conversations</h4><div class="conv">${tri(C).slice(0, 12).map(([k, v]) => `<button type="button" data-f="${esc(`${v.c} == ${v.a[0]} && ${v.c} == ${v.a[1]}`)}"><code>${esc(k)}</code><em>${v.n} trames, ${octets(v.o)}</em></button>`).join('')}</div></div><footer><span>${tot} trames, ${octets(oct2)}</span><span>Un clic sur une ligne applique le filtre.</span></footer></div>`; flux.querySelector('[data-w=fermer]').focus(); change('stats');
  }
  const fermerFlux = () => { flux.hidden = true; flux.innerHTML = ''; $('[data-w=flux]').focus(); };

  // ---------------------------------------------------------------- événements
  racine.addEventListener('click', e => {
    const b = e.target.closest('button,[data-n],[data-o]'); if (!b) { if (e.target === flux) fermerFlux(); return; } const d = b.dataset;
    if (d.w === 'go') { o.capture.demarrer(); ui.sel = null; ui.champ = null; rafraichir(); change('capture'); } else if (d.w === 'stop') { o.capture.arreter(); etat(); change('capture'); } else if (d.w === 'vider') { o.capture.vider(); ui.sel = null; ui.champ = null; rafraichir(); change('capture'); } else if (d.w === 'prec') bouger(-1); else if (d.w === 'suiv') bouger(1); else if (d.w === 'flux') ouvrirFlux(ui.sel); else if (d.w === 'stats') ouvrirStats(); else if (d.w === 'fermer') fermerFlux(); else if (d.w === 'effacer') appliquer('');
    else if (d.p) completer(d.p); else if (d.f) { if (!flux.hidden) fermerFlux(); appliquer(d.f); } else if (d.n) choisir(+d.n);
    else if (d.c) { const [i, j] = d.c.split(':'), t = choisie(); if (j === '') { const c = t.arbre[+i], f = ui.plie[c.id] !== undefined ? ui.plie[c.id] : c.id === 'frame'; ui.plie[c.id] = !f; } ui.champ = d.c; const y = detail.scrollTop; dessinerDetail(); detail.scrollTop = y; const r = detail.querySelector(`[data-c="${d.c}"]`); if (r) r.focus({ preventScroll: true }); change('champ'); } else if (d.o != null) { const t = choisie(), k = +d.o; for (let i = t.arbre.length - 1; i > 0; i--) { const c = t.arbre[i], j = c.champs.findIndex(h => k >= h.off && k < h.off + h.len); if (j >= 0 || (k >= c.off && k < c.off + c.len)) { ui.plie[c.id] = false; ui.champ = i + ':' + (j >= 0 ? j : ''); dessinerDetail(); const r = detail.querySelector('.sel'); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'nearest' }); change('champ'); return; } } }
  });
  racine.querySelector('form').addEventListener('submit', e => { e.preventDefault(); if (propos >= 0 && !prop.hidden) completer(prop.children[propos].dataset.p); else appliquer(); });
  inp.addEventListener('input', () => { ui.saisie = inp.value; colorer(); proposer(); });
  inp.addEventListener('blur', () => setTimeout(() => { if (vivant) prop.hidden = true; }, 160));
  inp.addEventListener('keydown', e => { if (e.key === 'Escape') { prop.hidden = true; return; } if (prop.hidden || !/^Arrow(Up|Down)$|^Tab$/.test(e.key)) return; e.preventDefault(); const n = prop.children.length; if (e.key === 'Tab') { completer(prop.children[Math.max(0, propos)].dataset.p); return; } propos = (propos + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; [...prop.children].forEach((x, i) => x.classList.toggle('on', i === propos)); });
  liste.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); bouger(1); } else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); bouger(-1); } });
  racine.addEventListener('keydown', e => { if (e.key === 'Escape' && !flux.hidden) { e.stopPropagation(); fermerFlux(); } });

  function rafraichir() { if (!vivant) return; toutes = o.trames(); dessinerListe(true); dessinerDetail(); }
  inp.value = ui.saisie; colorer(); rafraichir();
  return { rafraichir, appliquer, detruire() { vivant = false; el.innerHTML = ''; } };
};
})(typeof window !== 'undefined' ? window : globalThis);
