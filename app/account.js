/* Uptime — comptes (pseudo + mot de passe) et progression enregistrée sur le serveur (server/uptime_api.py).
   Mode choisi au démarrage, avant le premier affichage :
   - local  : page ouverte en file:// (développement, outils de test) ; rien ne change, localStorage « uptime-v2 » ;
   - compte : http(s) avec une session valide ; la progression vit sur le serveur (GET / PUT api/progress) ;
   - invité : http(s) sans session, ou API injoignable ; progression en mémoire, gardée dans sessionStorage le temps
     de la visite (jamais dans localStorage).
   En mode compte, sessionStorage ne sert qu'à passer un rechargement sans perdre les derniers progrès (voir stash).
   Le mot de passe n'est jamais conservé ; le cookie de session est HttpOnly (illisible ici). */
(function (G) {
'use strict';
const U = G.Uptime, S = U.store, esc = U.esc;
const GKEY = 'uptime-guest';                // progression de la visite d'un invité (sessionStorage)
const A = { mode: S.local ? 'local' : 'guest', api: 'ok', pseudo: '', expired: '', admin: false };
// Compte administrateur (décidé par le serveur) : tous les chapitres et toutes les missions sont ouverts, sans prérequis.
// Il n'a aucun autre droit : il ne voit ni ne modifie les autres comptes.
const DEV0 = U.dev;
const setAdmin = v => { A.admin = !!v; U.dev = DEV0 || A.admin; };
let rev = 0, sentStr = null, midStr = null, timer = 0, retryT = 0, inflight = null, again = false, fails = 0, unsaved = false, booted = false;

// ------------------------------------------------------------ appels à l'API (URL relatives : même origine que la page)
function api(method, path, body, { timeout = 8000, keepalive = false } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), timeout) : 0;
  const opt = { method, credentials: 'same-origin', cache: 'no-store', headers: {}, keepalive };
  if (ctl) opt.signal = ctl.signal;
  if (method !== 'GET') { opt.headers['X-Uptime'] = '1'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body || {}); }
  let p;
  try { p = fetch('api/' + path, opt); } catch (e) { p = Promise.reject(e); }
  return p.then(r => r.text().then(txt => { let j = null; try { j = JSON.parse(txt); } catch (e) { /* pas du JSON (404 d'un serveur statique…) */ } return { status: r.status, j: j && typeof j === 'object' ? j : {} }; }))
    .catch(() => ({ status: 0, j: {} }))
    .then(r => { clearTimeout(t); return r; });
}
const down = st => st === 0 || st === 404 || st >= 500;
const errMsg = r => down(r.status) ? 'Le serveur des comptes ne répond pas. Réessaie dans un moment.' : (r.j.message || 'Une erreur est survenue. Réessaie.');

// ------------------------------------------------------------ progression : données envoyées (sans les résumés de cours)
const payload = () => { const o = Object.assign({}, S.P); delete o.meta; return o; };
const hasProgress = () => { const P = S.P; return P.xp > 0 || Object.keys(P.courses).length > 0 || Object.keys(P.labs).length > 0 || Object.keys(P.cards).length > 0; };

function guestSave() { if (A.mode !== 'guest') return; try { sessionStorage.setItem(GKEY, JSON.stringify(payload())); } catch (e) { /* stockage indisponible : la visite reste en mémoire */ } }
function guestLoad() { try { const s = sessionStorage.getItem(GKEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function guestClear() { try { sessionStorage.removeItem(GKEY); } catch (e) { /* rien */ } }

// Support branché dans U.store : chaque S.save() arrive ici.
const sink = {
  save(now) {
    clearTimeout(timer);
    if (A.mode === 'account') { if (!inflight && !unsaved) clearTimeout(retryT); timer = setTimeout(push, now ? 0 : 1500); }
    else if (A.mode === 'guest') timer = setTimeout(guestSave, now ? 0 : 120);
  },
};

// Envoi de la progression (PUT api/progress) ; un seul envoi à la fois, regroupé, réessayé en cas d'échec.
function push(keepalive) {
  clearTimeout(timer); clearTimeout(retryT);
  if (A.mode !== 'account') return;
  if (inflight) { again = true; return; }
  const data = payload(), str = JSON.stringify(data);
  if (str === sentStr) { mark(false); return; }
  const who = A.pseudo; midStr = str;
  // keepalive (page qui se ferme) : le navigateur limite le corps à 64 Ko ; au-delà, envoi normal
  inflight = api('PUT', 'progress', { rev, data }, { timeout: 15000, keepalive: !!keepalive && str.length < 60000 }).then(r => {
    inflight = null;
    if (A.mode !== 'account' || A.pseudo !== who) return;
    if (r.status === 200 && typeof r.j.rev === 'number') {
      rev = r.j.rev; sentStr = str; fails = 0; mark(false);
      if (again || JSON.stringify(payload()) !== sentStr) { again = false; push(); }
      return;
    }
    again = false;
    if (r.status === 409) { conflict(r.j); return; }
    if (r.status === 401) { expire(); return; }
    // réseau, serveur, trop de requêtes… : on garde tout en mémoire et on réessaie de plus en plus tard
    fails++; mark(true);
    retryT = setTimeout(push, Math.min(60000, 2000 * 2 ** Math.min(fails - 1, 5)));
  });
}

// 409 : un autre appareil a enregistré entre-temps ; sa version remplace celle-ci.
function conflict(j) {
  if (j.data && typeof j.data === 'object') {
    rev = typeof j.rev === 'number' ? j.rev : rev;
    S.adopt(j.data); sentStr = JSON.stringify(payload()); fails = 0; mark(false);
    U.toast(`<span class="u-toast-ic">${U.icon('reload')}</span><span><b>Progression mise à jour</b><em>Un autre appareil a enregistré entre-temps : c'est sa version qui s'affiche.</em></span>`, '', 6000);
    refresh();
  } else { rev = typeof j.rev === 'number' ? j.rev : 0; sentStr = null; push(); }
}

// 401 : session expirée ; la progression reste en mémoire, on propose de se reconnecter.
function expire() {
  A.expired = A.pseudo; A.expRev = rev; A.mode = 'guest'; A.pseudo = ''; fails = 0; setAdmin(false);
  guestSave(); mark(false); paint(); U.emit('account', A);
  U.toast(`<span class="u-toast-ic gold">${U.icon('lock')}</span><span><b>Session expirée</b><em>Ta progression est gardée sur cette page. Reconnecte-toi pour l'enregistrer.</em><button type="button" class="btn sm soft u-toast-btn" data-acct="login">Se reconnecter</button></span>`, '', 10000);
}

// Page rechargée ou fermée avec des progrès pas encore envoyés : le navigateur abandonne souvent l'envoi (au-delà de 64 Ko
// surtout, ce que dépasse une mission sous Linux). On en garde une copie dans l'onglet, reprise au rechargement si le
// serveur en est resté à la même révision, ou n'a reçu depuis que l'envoi alors en cours (mid) ; sinon sa version l'emporte.
const UKEY = 'uptime-unsent';
function stash() { try { sessionStorage.setItem(UKEY, JSON.stringify({ pseudo: A.pseudo, rev, mid: inflight ? midStr : null, data: payload() })); } catch (e) { /* stockage indisponible : reste l'envoi */ } }
function unstash() { try { const s = sessionStorage.getItem(UKEY); sessionStorage.removeItem(UKEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
function flushSoon(keepalive) { if (A.mode === 'account') { if (JSON.stringify(payload()) !== sentStr) { stash(); push(keepalive); } else unstash(); } else guestSave(); }
G.addEventListener('pagehide', () => flushSoon(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSoon(true); });
G.addEventListener('online', () => { if (unsaved) push(); });

// Enregistre tout de suite et attend la réponse (avant une déconnexion). Vrai si tout est enregistré.
async function flushNow() {
  if (A.mode !== 'account') return true;
  for (let k = 0; k < 3; k++) {
    if (inflight) await inflight;
    if (A.mode !== 'account') return false;
    if (JSON.stringify(payload()) === sentStr) return true;
    push(); if (inflight) await inflight;
  }
  return JSON.stringify(payload()) === sentStr;
}

// ------------------------------------------------------------ démarrage (appelé par main.js avant le premier affichage)
A.init = () => {
  if (S.local) return null;
  S.setSink(sink);
  return api('GET', 'me', null, { timeout: 4000 }).then(r => {
    if (r.status === 200 && r.j.pseudo) {
      return api('GET', 'progress', null, { timeout: 4000 }).then(p => {
        if (p.status === 200) { A.mode = 'account'; A.pseudo = r.j.pseudo; setAdmin(r.j.admin); useServer(p.j, false);
          const u = unstash(); if (u && u.pseudo === A.pseudo && u.data && (u.rev === rev || (u.rev + 1 === rev && u.mid === sentStr))) { S.adopt(u.data); push(); }
          return;
        }
        guest(p.status === 401 ? 'ok' : 'down');
      });
    }
    guest(r.status === 401 ? 'ok' : 'down');
  }).catch(e => { console.warn('[uptime] comptes', e); guest('down'); });
};
function guest(apiState) {
  A.mode = 'guest'; A.api = apiState;
  const g = guestLoad(); if (g) S.adopt(g);
}
// Progression reçue du serveur ; un compte encore vide prend le pseudo comme nom affiché.
function useServer(j, keepOnboarded) {
  const onb = S.P.onboarded;
  if (j && j.data && typeof j.data === 'object') S.adopt(j.data);
  else { S.adopt(null); S.P.name = A.pseudo; if (keepOnboarded) S.P.onboarded = onb; }
  rev = j && typeof j.rev === 'number' ? j.rev : 0;
  sentStr = JSON.stringify(payload()); fails = 0; unsaved = false;
}

// ------------------------------------------------------------ actions
async function register(pseudo, password) {
  const r = await api('POST', 'register', { pseudo, password });
  if (r.status !== 201) return errMsg(r);
  A.mode = 'account'; A.api = 'ok'; A.pseudo = r.j.pseudo || pseudo; A.expired = ''; setAdmin(r.j.admin);
  // la progression de la visite est gardée et part dans le nouveau compte
  if (!S.P.name) S.P.name = A.pseudo;
  rev = 0; sentStr = null; guestClear(); push();
  done(`Compte créé : ${A.pseudo}`, 'Ta progression est enregistrée sur le serveur.');
  return '';
}
async function login(pseudo, password) {
  const r = await api('POST', 'login', { pseudo, password });
  if (r.status !== 200) return errMsg(r);
  const who = r.j.pseudo || pseudo, p = await api('GET', 'progress');
  if (p.status !== 200) { api('POST', 'logout', {}); return errMsg(p); }
  const back = A.expired && A.expired.toLowerCase() === who.toLowerCase();
  A.mode = 'account'; A.api = 'ok'; A.pseudo = who; setAdmin(r.j.admin);
  if (back) { rev = A.expRev || 0; sentStr = null; push(); }        // reconnexion : la visite repart sur le serveur (409 si l'autre version est plus récente)
  else useServer(p.j, true);                                          // compte existant : sa progression remplace celle de l'invité
  A.expired = ''; guestClear();
  done(`Connecté : ${A.pseudo}`, back ? 'Ta progression est de nouveau enregistrée.' : 'Ta progression est chargée.');
  return '';
}
async function logout() {
  if (!(await flushNow())) {
    const ok = await U.dialog({ title: 'Progression non enregistrée', body: 'Tes derniers progrès n\'ont pas encore pu être envoyés au serveur. Si tu te déconnectes maintenant, ils seront perdus.', ok: 'Se déconnecter quand même', danger: true });
    if (!ok) return;
  }
  await api('POST', 'logout', {});
  toGuest();
  U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>Déconnecté</b><em>Tu continues en invité.</em></span>`);
}
async function remove(password) {
  const r = await api('DELETE', 'account', { password });
  if (r.status !== 200) return errMsg(r);
  toGuest();
  U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>Compte supprimé</b><em>Ton compte et ta progression ont été effacés du serveur.</em></span>`);
  return '';
}
function toGuest() {
  clearTimeout(timer); clearTimeout(retryT);
  A.mode = 'guest'; A.pseudo = ''; A.expired = ''; rev = 0; sentStr = null; fails = 0; unsaved = false; setAdmin(false);
  S.adopt(null); S.P.onboarded = true; guestClear(); unstash();
  mark(false); U.emit('account', A);
  if (booted) { if (location.hash.slice(1) === 'home' || !location.hash) U.route(); else location.hash = 'home'; }
}
function done(title, sub) {
  mark(false); U.emit('account', A);
  U.toast(`<span class="u-toast-ic">${U.icon('check')}</span><span><b>${esc(title)}</b><em>${esc(sub)}</em></span>`);
  refresh();
}
function refresh() {
  if (!booted) return;
  U.applySettings && U.applySettings(); U.emit('cards');
  if (!document.querySelector('.u-welcome')) U.refreshRoute();
  else paint();
}

// ------------------------------------------------------------ interface : bandeau invité, indicateur, barre latérale, profil
function mark(v) { unsaved = v; paint(); }
function paint() {
  const bar = document.getElementById('u-acctbar');
  if (bar) {
    const show = A.mode === 'guest';
    bar.hidden = !show; bar.parentElement.classList.toggle('acct-on', show);
    if (show) {
      const html = A.expired
        ? `${U.icon('lock')}<p><b>Session expirée :</b> ta progression n'est plus enregistrée.</p><button type="button" class="btn sm soft" data-acct="login">Se reconnecter</button>`
        : A.api === 'ok'
          ? `${U.icon('bulb')}<p><b>Mode invité :</b> ta progression ne sera pas enregistrée.</p><button type="button" class="lnk" data-acct="login">Se connecter</button><button type="button" class="btn sm soft" data-acct="register">Créer un compte</button>`
          : `${U.icon('bulb')}<p><b>Mode invité :</b> ta progression ne sera pas enregistrée. <span class="mut">Comptes indisponibles pour le moment.</span></p>`;
      if (bar.dataset.h !== html) { bar.innerHTML = html; bar.dataset.h = html; }
    }
  }
  let pill = document.getElementById('u-sync');
  if (unsaved && A.mode === 'account') {
    if (!pill) { pill = document.createElement('button'); pill.type = 'button'; pill.id = 'u-sync'; pill.className = 'u-sync'; pill.setAttribute('data-acct', 'retry'); document.body.appendChild(pill); }
    pill.innerHTML = `<i aria-hidden="true"></i><span>Non enregistré</span><small>nouvel essai…</small>`;
    pill.setAttribute('aria-label', 'Progression non enregistrée : le serveur ne répond pas. Réessayer maintenant');
    pill.title = 'Le serveur ne répond pas. Ta progression est gardée sur cette page et sera envoyée dès que possible. Clique pour réessayer.';
  } else if (pill) pill.remove();
}
// Morceaux insérés par router.js et profile.js (vides en mode local)
A.active = () => A.mode !== 'local';
A.shellBar = () => A.mode === 'local' ? '' : '<div class="u-acctbar" id="u-acctbar" role="region" aria-label="Compte" hidden></div>';
A.railHTML = () => {
  if (A.mode === 'local') return '';
  if (A.mode === 'account') return `<a href="#profile" class="u-rf-acct" title="Ton compte">${U.icon('profile')}<span><b>${esc(A.pseudo)}</b><small>Progression enregistrée</small></span></a>`;
  return `<a href="#profile" class="u-rf-acct guest" title="${A.api === 'ok' ? 'Mode invité : ta progression n\'est pas enregistrée' : 'Comptes indisponibles pour le moment'}">${U.icon('profile')}<span><b>Invité</b><small>${A.api === 'ok' ? 'Non enregistré' : 'Comptes indisponibles'}</small></span></a>`;
};
A.profileHTML = () => {
  if (A.mode === 'local') return '';
  if (A.mode === 'account') return `<section class="u-card u-pad u-sec u-acct-sec" aria-labelledby="acct-h"><div class="u-cardh"><h2 id="acct-h">Compte</h2><span class="mut">connecté</span></div>
    <div class="u-acct-row"><span class="u-acct-av">${U.icon('profile')}</span><div><b>${esc(A.pseudo)}</b><small>Ta progression est enregistrée sur le serveur et te suit sur tous tes appareils.</small></div>
    <div class="u-acct-act"><button type="button" class="btn ghost" data-acct="logout">Se déconnecter</button><button type="button" class="lnk u-danger" data-acct="delete">Supprimer mon compte</button></div></div></section>`;
  return `<section class="u-card u-pad u-sec u-acct-sec" aria-labelledby="acct-h"><div class="u-cardh"><h2 id="acct-h">Compte</h2><span class="mut">invité</span></div>
    <div class="u-acct-row"><span class="u-acct-av">${U.icon('profile')}</span><div><b>${A.expired ? 'Session expirée' : 'Mode invité'}</b><small>${A.api === 'ok' ? 'Ta progression reste sur cette page le temps de ta visite. Crée un compte pour la garder : elle y sera transférée.' : 'Ta progression reste sur cette page le temps de ta visite. Les comptes sont indisponibles pour le moment.'}</small></div>
    ${A.api === 'ok' ? `<div class="u-acct-act"><button type="button" class="btn go" data-acct="register">Créer un compte</button><button type="button" class="btn ghost" data-acct="login">Se connecter</button></div>` : ''}</div></section>`;
};
A.dataText = () => A.mode === 'account' ? 'Ta progression est enregistrée sur ton compte. L\'export t\'en donne une copie ; un import remplace la progression du compte.'
  : A.mode === 'guest' ? 'Mode invité : ta progression disparaît quand tu fermes l\'onglet. Copie l\'export pour la garder.' : '';
A.boot = () => { booted = true; paint(); };

// ------------------------------------------------------------ fenêtres : création, connexion, suppression
function modal(html, label, onSubmit) {
  const prev = document.activeElement;
  const ov = document.createElement('div'); ov.className = 'u-modal u-acct-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', label);
  ov.innerHTML = `<div class="u-modal-card u-acct">${html}<button type="button" class="u-acct-x" data-x aria-label="Fermer">${U.icon('close')}</button></div>`;
  const close = () => { if (!ov.isConnected) return; ov.classList.add('out'); document.removeEventListener('keydown', kh, true); setTimeout(() => ov.remove(), 180); if (prev && prev.focus && prev.isConnected) prev.focus({ preventScroll: true }); };
  const kh = e => {
    if (!ov.isConnected) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key === 'Tab') { // la tabulation reste dans la fenêtre
      const f = U.$$('button:not([disabled]),input:not([disabled]),a[href]', ov).filter(x => !x.closest('[hidden]'));
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  };
  ov.addEventListener('mousedown', e => { if (e.target === ov) close(); });
  ov.addEventListener('click', e => { if (e.target.closest('[data-x]')) close(); });
  ov.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, btn = U.$('[type=submit]', form), err = U.$('.u-acct-err', form);
    if (btn.disabled) return;
    const label0 = btn.innerHTML; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.innerHTML = `<span class="u-spin" aria-hidden="true"></span>${esc(btn.dataset.busy || 'Patiente…')}`;
    err.textContent = '';
    let msg = '';
    try { msg = await onSubmit(form); } catch (x) { msg = 'Une erreur est survenue. Réessaie.'; console.warn(x); }
    if (!ov.isConnected) return;
    btn.disabled = false; btn.removeAttribute('aria-busy'); btn.innerHTML = label0;
    if (msg) { err.textContent = msg; const pw = U.$('input[type=password]', form); if (pw) { pw.value = ''; pw.focus(); } }
    else close();
  });
  document.addEventListener('keydown', kh, true);
  document.body.appendChild(ov); U.typo(ov);
  setTimeout(() => { const i = U.$('form:not([hidden]) input:not([type=hidden])', ov); if (i) i.focus(); }, 40);
  return { ov, close };
}
const field = (name, label, type, ac, extra = '') => `<label class="u-field"><span>${label}</span><input type="${type}" name="${name}" autocomplete="${ac}" ${extra} required></label>`;
const pseudoField = () => field('username', 'Pseudo <small>3 à 24 caractères : lettres, chiffres, point, tirets</small>', 'text', 'username', 'maxlength="24" autocapitalize="none" autocorrect="off" spellcheck="false"');

function openAuth(tab) {
  if (document.querySelector('.u-acct-ov')) return;
  const prog = hasProgress();
  const html = `<div class="u-acct-tabs" role="tablist" aria-label="Compte">
      <button type="button" role="tab" id="acct-t-reg" aria-controls="acct-f-reg" data-tab="register">Créer un compte</button>
      <button type="button" role="tab" id="acct-t-log" aria-controls="acct-f-log" data-tab="login">Se connecter</button></div>
    <form id="acct-f-reg" role="tabpanel" aria-labelledby="acct-h-reg" data-form="register" novalidate>
      <h2 id="acct-h-reg">Créer ton compte</h2>
      <p class="u-acct-lead">Ta progression sera enregistrée et te suivra sur tous tes appareils.${prog ? ' Ce que tu as fait pendant cette visite est gardé.' : ''}</p>
      ${pseudoField()}${field('password', 'Mot de passe', 'password', 'new-password', 'maxlength="256"')}
      <p class="u-note">${U.icon('key')}<span>Ton mot de passe ne peut pas être récupéré : sans lui, le compte est perdu. Garde-le dans ton gestionnaire de mots de passe.</span></p>
      <p class="u-acct-err" role="alert"></p>
      <div class="u-modal-act"><button type="submit" class="btn go big" data-busy="Création…">Créer mon compte</button></div>
    </form>
    <form id="acct-f-log" role="tabpanel" aria-labelledby="acct-h-log" data-form="login" novalidate>
      <h2 id="acct-h-log">${A.expired ? 'Te reconnecter' : 'Te connecter'}</h2>
      <p class="u-acct-lead">${A.expired ? 'Ta session a expiré. Reconnecte-toi : la progression de cette page sera de nouveau enregistrée.' : 'Retrouve ta progression enregistrée.'}</p>
      ${pseudoField().replace('<input', A.expired ? `<input value="${esc(A.expired)}"` : '<input')}${field('password', 'Mot de passe', 'password', 'current-password', 'maxlength="256"')}
      ${prog && !A.expired ? `<p class="u-note">${U.icon('bulb')}<span>La progression de ton compte remplacera celle de cette visite d'invité.</span></p>` : ''}
      <p class="u-acct-err" role="alert"></p>
      <div class="u-modal-act"><button type="submit" class="btn go big" data-busy="Connexion…">Se connecter</button></div>
    </form>`;
  const m = modal(html, tab === 'login' ? 'acct-h-log' : 'acct-h-reg', form => {
    const pseudo = form.elements.username.value.trim(), pw = form.elements.password.value;
    if (!pseudo || !pw) return Promise.resolve('Indique ton pseudo et ton mot de passe.');
    return form.dataset.form === 'register' ? register(pseudo, pw) : login(pseudo, pw);
  });
  const show = t => {
    U.$$('[data-tab]', m.ov).forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    U.$$('[data-form]', m.ov).forEach(f => { f.hidden = f.dataset.form !== t; });
    m.ov.setAttribute('aria-labelledby', t === 'login' ? 'acct-h-log' : 'acct-h-reg');
  };
  m.ov.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { show(b.dataset.tab); const i = U.$(`[data-form="${b.dataset.tab}"] input`, m.ov); if (i) i.focus(); } });
  m.ov.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('[data-tab]'); if (b && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); const t = b.dataset.tab === 'login' ? 'register' : 'login'; show(t); U.$(`[data-tab="${t}"]`, m.ov).focus(); } });
  show(tab === 'login' ? 'login' : 'register');
}
function openDelete() {
  if (document.querySelector('.u-acct-ov') || A.mode !== 'account') return;
  modal(`<form data-form="delete" novalidate><h2 id="acct-h-del">Supprimer ton compte</h2>
      <p class="u-acct-lead">C'est définitif : ton compte <b>${esc(A.pseudo)}</b> et toute ta progression sont effacés du serveur, sans retour possible. Copie l'export de ton profil avant si tu veux en garder une trace.</p>
      <input type="text" name="username" autocomplete="username" value="${esc(A.pseudo)}" hidden>
      ${field('password', 'Confirme avec ton mot de passe', 'password', 'current-password', 'maxlength="256"')}
      <p class="u-acct-err" role="alert"></p>
      <div class="u-modal-act"><button type="button" class="btn ghost" data-x>Annuler</button><button type="submit" class="btn danger" data-busy="Suppression…">Supprimer définitivement</button></div></form>`,
  'acct-h-del', form => { const pw = form.elements.password.value; return pw ? remove(pw) : Promise.resolve('Indique ton mot de passe.'); });
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-acct]'); if (!b || A.mode === 'local') return;
  const k = b.dataset.acct;
  if (k === 'register' || k === 'login') openAuth(k);
  else if (k === 'logout') logout();
  else if (k === 'delete') openDelete();
  else if (k === 'retry') push();
});

Object.defineProperty(A, 'unsaved', { get: () => unsaved });
A.open = openAuth;
U.account = A;
})(window);
