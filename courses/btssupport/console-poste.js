/* Uptime · Le centre de services (BTS SIO SISR) — l'outil de prise en main à distance, et ce que le bureau Windows gagne dans ce cours :
   page « Réseau et Internet », navigateur, logiciel de guichet, imprimante par défaut. Complète console-win.js, sans y toucher. */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, T = X.time, WP = X.win, { APPS, ACT, ICO } = WP; const { esc } = X.util, { ic, btn, opts, badge } = X.ui.c;

// ===================================================================== bureau : navigateur
const HOME = [['intranet.aurora-sport.fr', 'Intranet'], ['billetterie.aurora-sport.fr', 'Billetterie'], ['parc.aurora-sport.fr', 'Assistance'], ['www.service-public.gouv.fr', 'Service-public']];
const ERR = { ERR_NAME_NOT_RESOLVED: ['Ce site est inaccessible', h => `L'adresse IP du serveur de ${h} est introuvable.`], DNS_PROBE_FINISHED_NO_INTERNET: ['Ce site est inaccessible', h => `Impossible de trouver l'adresse DNS de ${h}. Diagnostic du problème.`], ERR_INTERNET_DISCONNECTED: ['Vous n\'êtes pas connecté à Internet', () => 'Vérifiez les câbles réseau, le modem et le routeur.'], ERR_CONNECTION_TIMED_OUT: ['Ce site est inaccessible', h => `${h} a mis trop de temps à répondre.`], ERR_CONNECTION_REFUSED: ['Ce site est inaccessible', h => `${h} n'autorise pas la connexion.`] };
APPS.web = {
  icon: 'web', multi: true, elev: false, w: 88, h: 88, title: (L, w) => `${w.st.r && w.st.r.ok ? w.st.r.title : w.st.r ? w.st.r.host : 'Nouvel onglet'} – Microsoft Edge`,
  body(D, w) { const r = w.st.r, e = r && !r.ok && ERR[r.err]; return `<div class="csuw-addr"><button type="button" class="csuw-b" data-x="web:home"><span>Accueil</span></button><input class="csuw-in csuw-path" data-m="u" data-enter="web:go" value="${esc(w.st.u || '')}" placeholder="Rechercher ou saisir une adresse web" aria-label="Adresse" spellcheck="false" autocomplete="off"><button type="button" class="csuw-b pri" data-x="web:go"><span>Ouvrir</span></button></div><div class="csuw-page" data-sc="web">${!r ? `<h4>Accès rapide</h4><div class="csuw-qa">${HOME.map(([u, t]) => `<button type="button" data-x="web:q" data-v="${u}">${ICO.web}<span>${t}<small>${u}</small></span></button>`).join('')}</div>` : r.ok ? `<article><h3>${esc(r.title)}</h3>${r.body.map(p => `<p>${esc(p)}</p>`).join('')}</article>` : `<div class="csuw-nopage">${ICO.warn}<h3>${e ? e[0] : 'Adresse non valide'}</h3><p>${e ? esc(e[1](r.host)) : ''}</p><code>${esc(r.err)}</code></div>`}</div>`; },
};
const visit = (D, w, u) => { if (!u) return; w.st.u = u; w.st.r = WP.browseTo(D.L, u); };
Object.assign(ACT, { 'web:go'(D, w) { visit(D, w, (w.st.u || '').trim()); }, 'web:q'(D, w, v) { visit(D, w, v); }, 'web:home'(D, w) { w.st.r = null; w.st.u = ''; } });

// ===================================================================== bureau : applications qui parlent à un serveur
const app0 = APPS.app.body;
APPS.app.body = (D, w) => { const s = WP.appState(D.L, w.st.id), a = WP.app(D.L, w.st.id); if (!s || !a) return app0(D, w); if (!WP.did(D.L, 'appstate', e => e.id === a.id && e.ok === s.ok)) WP.ev(D.L, 'appstate', { id: a.id, ok: s.ok }); return `<div class="csuw-btx ${s.ok ? 'ok' : 'ko'}"><header><b>${esc(a.n)}</b><span>version ${esc(a.v)}</span></header><div>${s.ok ? ICO.check : ICO.err}<h4>${esc(s.t)}</h4><p>${esc(s.d)}</p>${s.ok ? '' : `<button type="button" class="csuw-b std" data-x="btx:retry"><span>Réessayer</span></button>`}</div><footer>Réglages du poste : <code>${esc(WP.INI)}</code></footer></div>`; };
ACT['btx:retry'] = D => { D.L.now += 4000; };
const run0 = WP.Desk.prototype.runApp;
WP.Desk.prototype.runApp = function (id) { if (id === 'Microsoft.Edge') { this.open('web', {}); return; } run0.call(this, id); };

// ===================================================================== bureau : Paramètres > Réseau et Internet, imprimante par défaut
WP.SETPAGE.net = (D, w, card, tb) => {
  const L = D.L, n = L.net, c = WP.conf(L), src = { dhcp: 'Automatique (DHCP)', static: 'Manuel' }; const st = !n.link ? 'Non connecté' : c.src === 'apipa' ? 'Réseau non identifié' : 'Connecté';
  return `<h3>Réseau et Internet <i>${ICO.chev}</i> Ethernet</h3>${card(ICO.net, esc(n.name), st)}<div class="csuw-kvs"><div><span>Attribution d'adresse IP :</span><b>${src[n.mode]}</b></div><div><span>Attribution du serveur DNS :</span><b>${src[n.dnsMode]}</b>${tb('se:dns', 'Modifier', { c: 'std', l: 'Modifier les serveurs DNS' })}</div><div><span>Adresse IPv4 :</span><b>${esc(c.ip) || '—'}</b></div><div><span>Passerelle par défaut IPv4 :</span><b>${esc(c.gw) || '—'}</b></div><div><span>Serveurs DNS IPv4 :</span><b>${c.dns.map(esc).join(', ') || '—'}</b></div><div><span>Adresse physique (MAC) :</span><b>${esc(n.mac)}</b></div></div>`;
};
ACT['se:dns'] = D => {
  const L = D.L, n = L.net; D.elev('Paramètres réseau', 'Microsoft Windows', tok => {
    D.dialog({ t: 'Modifier les paramètres DNS', b: '<p>Choisis le mode. En automatique, l\'adresse du DNS est donnée par le réseau du lieu où se trouve le poste.</p>', fields: [{ k: 'm', l: 'Attribution du serveur DNS', v: n.dnsMode, opts: [['dhcp', 'Automatique (DHCP)'], ['static', 'Manuel']] }, { k: 'd', l: 'DNS préféré (mode manuel seulement)', v: n.dns[0] || '' }], btns: [['Enregistrer', v => { const r = WP.setNet(L, tok, v.m === 'dhcp' ? { dnsMode: 'dhcp' } : { dnsMode: 'static', dns: [v.d.trim()] }); if (r.err) return 'Impossible d\'enregistrer. Vérifiez l\'adresse saisie.'; }, 1], ['Annuler', null]] }); D.done();
  });
};
ACT['se:defp'] = (D, w, v) => { WP.setDefault(D.L, v); D.ctx.toast(`${esc(v)} est maintenant l'imprimante par défaut.`); };

// ===================================================================== l'outil de prise en main
const DEF = 'Bonjour, je peux me connecter à ton poste pour ';
X.ui.mountPoste = (el, ctx) => {
  const L = ctx.L, st = { d: {}, err: '', key: '' }; let desk = null; const root = document.createElement('div'); root.className = 'csu-root csu-rc'; el.innerHTML = ''; el.appendChild(root);
  const url = () => 'https://assistance.aurora-sport.fr/' + (L.remote ? 'session/' + L.remote.pc : 'nouvelle-session');
  const list = () => Object.keys(X.PCS).filter(n => X.PCS[n].on(L)), openT = () => L.tickets.filter(X.OPEN);
  const kill = () => { if (desk) { desk.destroy(); desk = null; } };
  const form = () => {
    const t = Q.ticket(L, L.ui.rtk), names = list(); if (t && !st.d.tk) { st.d.tk = t.id; const p = t.items.map(i => X.label(L, i.t, i.id)).find(n => names.includes(n)); if (p) st.d.pc = p; }
    root.innerHTML = `<div class="csu-rcf"><header>${ic('screen')}<div><h1>Prise en main à distance</h1><p>Tu verras l'écran de l'utilisateur, et il verra tout ce que tu fais. Il accepte d'abord ; il peut couper à tout moment.</p></div></header>
      ${names.length ? `<div class="csu-form solo"><label>Poste à aider<select data-r="pc">${opts(names.map(n => [n, `${n} · ${X.PCS[n].who}`]), st.d.pc, '-----')}</select></label><label>Ticket concerné<select data-r="tk">${opts(openT().map(z => [z.id, `${z.id} · ${z.title}`]), st.d.tk, '-----')}</select></label>
      <label>Message affiché à l'utilisateur<textarea data-r="text" rows="3" placeholder="${DEF}…">${esc(st.d.text || '')}</textarea></label><small>Dis ce que tu vas faire. Demande-lui de fermer ses documents personnels.</small>${st.err ? `<div class="csu-ban err" role="alert">${ic('err')}<div>${esc(st.err)}</div></div>` : ''}<div class="csu-btnrow">${btn('Demander l\'accès', 'ask', { i: 'send', pri: 1 })}</div></div>` : `<div class="csu-none">${ic('screen')}<p>Aucun poste à aider pour l'instant.</p></div>`}
      <section class="csu-box"><h3>${ic('hist', 'sm')}Journal des connexions</h3>${L.rlog.length ? `<ul class="csu-rlog">${L.rlog.slice().reverse().map(r => `<li><span>${T.hm(r.t)}</span><b>${esc(r.pc)}</b><span>ticket ${r.tk}</span><span>${esc(r.res)}${r.end ? `, fermée à ${T.hm(r.end)}` : ''}</span></li>`).join('')}</ul>` : '<p class="csu-mut">Chaque connexion est notée ici : qui, quand, sur quel poste, pour quel ticket.</p>'}</section></div>`;
  };
  const session = () => {
    const r = L.remote, P = X.PCS[r.pc], w = X.pc(L, r.pc); kill();
    root.innerHTML = `<div class="csu-rcs"><header><span class="csu-dot"></span><b>${esc(r.pc)}</b><span>${esc(P.who)} te voit travailler</span><span class="csu-mut">ticket ${r.tk}, depuis ${T.hm(r.since)}</span>${btn('Terminer la session', 'end', { i: 'x', cls: 'danger' })}</header><div class="csu-rcd"></div></div>`;
    desk = WP.desktop(root.querySelector('.csu-rcd'), { L: w, setUrl: () => {}, changed: () => ctx.changed && ctx.changed(), toast: h => ctx.toast && ctx.toast(h) });
  };
  const paint = () => { const k = L.remote ? 'on:' + L.remote.pc : 'off'; if (L.remote && st.key === k && desk) return; st.key = k; if (L.remote) session(); else { kill(); form(); } ctx.setUrl && ctx.setUrl(url()); };
  root.addEventListener('input', e => { const k = e.target.dataset.r; if (k) st.d[k] = e.target.value; });
  root.addEventListener('change', e => { const k = e.target.dataset.r; if (k) st.d[k] = e.target.value; });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b || (b.dataset.a !== 'ask' && b.dataset.a !== 'end') || b.closest('.csu-rcd')) return; st.err = '';
    try { if (b.dataset.a === 'ask') { if (!st.d.pc) X.util.err('Choisis le poste à aider.'); if (!st.d.tk) X.util.err('Choisis le ticket : on n\'intervient jamais sans trace.'); X.act(L, 'remote.ask', { pc: st.d.pc, tk: +st.d.tk, text: st.d.text || '' }); ctx.toast && ctx.toast(`${esc(X.PCS[st.d.pc].who)} a accepté. La session est ouverte.`); } else { X.act(L, 'remote.close'); L.ui.rtk = 0; st.d = {}; ctx.toast && ctx.toast('Session fermée.'); } } catch (x) { if (!x.gp) console.error(x); st.err = x.message; }
    if (!L.remote) st.key = ''; paint(); ctx.changed && ctx.changed();
  });
  // la console de tickets partage le même état : on suit ses changements
  const timer = setInterval(() => { if (!root.isConnected) return; const k = L.remote ? 'on:' + L.remote.pc : 'off'; const sig = k + '|' + openT().length + '|' + (L.ui.rtk || 0); if (sig !== st.sig) { st.sig = sig; if (k !== st.key || !L.remote) { if (!root.contains(document.activeElement)) { if (!L.remote) st.d.tk = ''; st.key = ''; paint(); } } } }, 700);
  paint(); st.sig = (L.remote ? 'on:' + L.remote.pc : 'off') + '|' + openT().length + '|' + (L.ui.rtk || 0);
  return { go() { st.key = ''; paint(); }, destroy() { clearInterval(timer); kill(); }, get desk() { return desk && desk.desk; } };
};
})(typeof window !== 'undefined' ? window : globalThis);
