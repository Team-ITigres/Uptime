/* Uptime · Gérer le parc informatique (BTS SIO SISR) — le bureau du poste AUR-BTQ-07 : assistant d'installation de l'agent d'inventaire,
   page locale de l'agent (http://127.0.0.1:62354) et journal. Libellés anglais du vrai produit, traduits « en clair » à côté.
   L'état durable est dans L.host (sim.js) ; L.ui.poste ne garde que l'écran affiché. */
(function (G) {
'use strict';
const X = G.GP, { esc } = X.util, { ic, btn } = X.ui.c;
const TITLE = `GLPI Agent ${X.AGENT}`;

// ===================================================================== étapes de l'assistant : [titre, sous-titre, contenu(w), en clair, bouton]
const radio = (w, name, v, t, small) => `<label class="gp-chk"><input type="radio" name="gpw-${name}" data-w="${name}" value="${v}" ${w[name] === v ? 'checked' : ''}><span>${t}${small ? `<small>${small}</small>` : ''}</span></label>`;
const STEPS = {
  welcome: { big: 1, t: `Welcome to the Setup Wizard for ${TITLE}`, b: () => `<p>The Setup Wizard will install ${TITLE} on your computer. Click Next to continue or Cancel to exit Setup.</p>`, fr: 'L\'assistant va installer l\'agent d\'inventaire. <b>Next</b> veut dire Suivant, <b>Back</b> Retour, <b>Cancel</b> Annuler.', next: 'license' },
  license: { t: 'End-User License Agreement', s: 'Please read the following license agreement carefully', b: w => `<div class="gp-lic"><p>GNU GENERAL PUBLIC LICENSE<br>Version 2, June 1991</p><p>Everyone is permitted to copy and distribute verbatim copies of this license document, but changing it is not allowed.</p></div><label class="gp-chk"><input type="checkbox" data-w="accept" ${w.accept ? 'checked' : ''}><span>I accept the terms in the License Agreement</span></label>`, fr: 'C\'est une licence <b>libre</b> : tu peux utiliser, copier et modifier le programme. Coche la case pour accepter, sinon le bouton Next reste grisé.', ok: w => w.accept, back: 'welcome', next: 'type' },
  type: { t: 'Choose Setup Type', s: 'Choose the setup type that best suits your needs', b: w => `<div class="gp-radios">${radio(w, 'type', 'typical', '<b>Typical</b>', 'Installs the most common program features. Recommended for most users.')}${radio(w, 'type', 'complete', '<b>Complete</b>', 'All program features will be installed.')}</div>`, fr: '<b>Typical</b> installe l\'essentiel : l\'inventaire de ce poste. C\'est ce qu\'il nous faut.', back: 'license', next: 'targets' },
  targets: { t: 'Choose Targets', s: 'Choose where the result will be sent.', b: w => `<fieldset><legend>Local Target</legend><input type="text" value="" disabled aria-label="Local Target"><small>Local path or UNC path</small></fieldset><fieldset><legend>Remote Targets</legend><input type="text" data-w="server" value="${esc(w.server)}" aria-label="Remote Targets" autocomplete="off" spellcheck="false"><small>You can set multiple URIs by separating them with commas<br>'https://server/glpi/,...'</small></fieldset><label class="gp-chk"><input type="checkbox" data-w="quick" ${w.quick ? 'checked' : ''}><span>Quick installation</span></label>`, fr: '<b>Remote Targets</b> est l\'adresse du serveur qui recevra l\'inventaire. Elle est écrite dans la console de parc : Administration &gt; Inventaire &gt; Configuration. <b>Quick installation</b> saute les réglages avancés.', ok: w => w.server.trim(), back: 'type', next: w => w.quick ? 'ready' : 'mode' },
  mode: { t: 'Choose an Execution Mode', s: 'Choose which way you want GLPI Agent to be executed.', b: w => `<fieldset><legend>Execution Mode</legend><div class="gp-radios">${radio(w, 'mode', 'service', 'As a Windows Service')}${radio(w, 'mode', 'task', 'As a Windows Task')}${radio(w, 'mode', 'manual', 'Manually')}</div></fieldset>`, fr: '<b>As a Windows Service</b> : l\'agent tourne en permanence, sans que personne n\'ait à y penser. C\'est le choix par défaut, garde-le.', back: 'targets', next: 'ready' },
  ready: { t: `Ready to install ${TITLE}`, b: () => '<p>Click Install to begin the installation. Click Back to review or change any of your installation settings. Click Cancel to exit the wizard.</p>', fr: 'Dernière vérification avant l\'installation. Un vrai Windows demanderait ici un compte administrateur.', back: 'targets', next: 'done', label: 'Install' },
  done: { big: 1, t: `Completed the ${TITLE} Setup Wizard`, b: () => '<p>Click the Finish button to exit the Setup Wizard.</p>', fr: 'C\'est installé. L\'agent a maintenant une petite page web, visible seulement depuis ce poste : ouvre-la depuis le bureau.', label: 'Finish' },
};
const fresh = () => ({ win: 'desk', step: 'welcome', accept: false, type: 'typical', server: '', quick: true, mode: 'service', page: '' });

X.ui.mountPoste = (el, ctx) => {
  const L = ctx.L, w = L.ui.poste = Object.assign(fresh(), L.ui.poste);
  const root = document.createElement('div'); root.className = 'gp-root gp-desk'; el.innerHTML = ''; el.appendChild(root);
  const setup = () => {
    const s = STEPS[w.step], ok = !s.ok || s.ok(w);
    return `<section class="gp-win" role="dialog" aria-label="${TITLE} Setup"><header><span>${ic('box', 'sm')}${TITLE} Setup</span><button type="button" class="gp-ib" data-d="close" aria-label="Fermer la fenêtre">${ic('x', 'sm')}</button></header>
      <div class="gp-wiz ${s.big ? 'big' : ''}"><div class="gp-wh"><h2>${s.t}</h2>${s.s ? `<p>${s.s}</p>` : ''}</div><div class="gp-wb">${s.b(w)}</div>
      <footer>${s.back ? '<button type="button" class="gp-wbtn" data-d="back">Back</button>' : ''}<button type="button" class="gp-wbtn pri" data-d="next" ${ok ? '' : 'disabled'}>${s.label || 'Next'}</button>${w.step === 'done' ? '' : '<button type="button" class="gp-wbtn" data-d="close">Cancel</button>'}</footer></div>
      <aside class="gp-fr"><b>En clair</b> ${s.fr}</aside></section>`;
  };
  const web = () => {
    const h = L.host; let body, fr;
    if (!h.installed) { body = '<h2>Ce site est inaccessible</h2><p>127.0.0.1 n\'autorise pas la connexion.</p><p><code>ERR_CONNECTION_REFUSED</code></p>'; fr = 'Rien ne répond à cette adresse : l\'agent n\'est pas encore installé sur ce poste.'; }
    else if (w.page === 'now') { body = '<p class="gp-agok">OK</p><p><button type="button" class="gp-agl" data-d="home">Back</button></p>'; fr = h.last === 'ok' ? 'L\'inventaire est parti, et le serveur l\'a accepté. Retourne dans la console de parc : la fiche est dans Parc &gt; Ordinateurs.' : 'OK veut seulement dire « j\'ai lancé l\'inventaire ». Pour savoir s\'il est arrivé, lis le journal de l\'agent, sur le bureau.'; }
    else { body = `<div class="gp-ag"><p class="v">This is ${TITLE}</p><p>The current status is waiting</p><p><button type="button" class="gp-agl" data-d="force">Force an inventory</button></p><p class="t">Next server target execution planned for:</p><ul><li>server0: ${esc(h.server)}<div>Planned tasks: Inventory</div></li></ul></div>`; fr = 'L\'agent attend (<b>waiting</b>) son prochain envoi, une fois par jour. <b>Force an inventory</b> lui demande de le faire tout de suite. <b>server0</b> est l\'adresse à laquelle il écrit : vérifie-la.'; }
    return `<section class="gp-win web"><header><span>${ic('apps', 'sm')}Navigateur</span><button type="button" class="gp-ib" data-d="close" aria-label="Fermer la fenêtre">${ic('x', 'sm')}</button></header><div class="gp-url">${ic('info', 'xs')}http://127.0.0.1:62354/${w.page}</div><div class="gp-wbody">${body}</div><aside class="gp-fr"><b>En clair</b> ${fr}</aside></section>`;
  };
  const log = () => {
    const h = L.host, fr = { host: 'Ligne <b>[error]</b> : l\'agent n\'a pas trouvé le serveur. L\'adresse saisie est fausse. Relance l\'installateur et corrige « Remote Targets ».', off: '<b>Inventory is disabled</b> : le serveur a répondu, mais il refuse les inventaires. Active-les dans la console : Administration &gt; Inventaire.', ok: 'Pas d\'erreur : l\'inventaire a été envoyé au serveur.' }[h.last] || 'Un <b>journal</b> est un fichier où un programme note ce qu\'il fait, ligne après ligne.';
    return `<section class="gp-win"><header><span>${ic('list', 'sm')}glpi-agent.log</span><button type="button" class="gp-ib" data-d="close" aria-label="Fermer la fenêtre">${ic('x', 'sm')}</button></header><pre class="gp-log" tabindex="0">${h.log.length ? h.log.map(l => `<span class="${/\[error\]/.test(l) ? 'ko' : ''}">${esc(l)}</span>`).join('\n') : '(fichier absent : l\'agent n\'est pas installé)'}</pre><aside class="gp-fr"><b>En clair</b> ${fr}</aside></section>`;
  };
  const paint = () => {
    const icon = (d, i, t) => `<button type="button" class="gp-dic" data-d="${d}">${ic(i)}<span>${t}</span></button>`;
    root.innerHTML = `<div class="gp-dicons">${icon('setup', 'box', `GLPI-Agent-${X.AGENT}-x64.msi`)}${icon('web', 'apps', 'Page de l\'agent')}${icon('log', 'list', 'Journal de l\'agent')}</div><div class="gp-dmain">${w.win === 'setup' ? setup() : w.win === 'web' ? web() : w.win === 'log' ? log() : `<p class="gp-dhint">Bureau du poste ${esc(L.host.name)}. ${L.host.installed ? 'L\'agent est installé. Ouvre sa page.' : 'Ouvre le fichier .msi pour installer l\'agent.'}</p>`}</div><footer class="gp-task"><b>${esc(L.host.name)}</b><span>${esc(X.util.DT.long(L.today))}</span></footer>`;
  };
  const save = () => { ctx.changed && ctx.changed(); };
  const act = (op, a) => { try { return X.act(L, op, a); } catch (e) { ctx.toast && ctx.toast(esc(e.message)); return undefined; } };
  const DO = {
    setup: () => Object.assign(w, fresh(), { win: 'setup', server: L.host.server }), web: () => Object.assign(w, { win: 'web', page: '' }), log: () => { w.win = 'log'; X.see(L, 'agentlog'); }, close: () => { w.win = 'desk'; }, home: () => { w.page = ''; },
    back: () => { w.step = STEPS[w.step].back; }, force: () => { act('host.force'); w.page = 'now'; },
    next: () => { const s = STEPS[w.step]; if (s.ok && !s.ok(w)) return; if (w.step === 'done') { w.win = 'desk'; return; } if (w.step === 'ready') act('host.install', { server: w.server }); w.step = typeof s.next === 'function' ? s.next(w) : s.next; },
  };
  root.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b || b.disabled) return; DO[b.dataset.d](); paint(); save(); const n = root.querySelector('.gp-win input[type=text]:not(:disabled), .gp-win .pri, .gp-win .gp-agl'); if (n) n.focus(); });
  root.addEventListener('input', e => { const t = e.target; if (!t.dataset.w) return; w[t.dataset.w] = t.type === 'checkbox' ? t.checked : t.value; const n = root.querySelector('[data-d="next"]'), s = STEPS[w.step]; if (n) n.disabled = !!(s.ok && !s.ok(w)); });
  root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); const n = root.querySelector('[data-d="next"]'); if (n && !n.disabled) n.click(); } if (e.key === 'Escape' && w.win !== 'desk') { w.win = 'desk'; paint(); } });
  paint(); ctx.setUrl && ctx.setUrl(L.host.name.toLowerCase() + '/bureau');
  return { go: () => paint(), destroy() {} };
};
})(typeof window !== 'undefined' ? window : globalThis);
