/* Uptime — terminal simulé (un par routeur) : historique, Tab, « ? », Ctrl+Z/C/L, invites ask, coloration. */
(function (G) {
'use strict';
const U = G.Uptime, esc = U.esc;

// Coloration des sorties (reprise V1 : IOS, logs, Ansible, HTTP, diffs)
const classify = t => /^(fatal: |ERROR!|\S+ \| (FAILED|UNREACHABLE)!|curl: \(|bash: |sed: |grep: |HTTP\/1\.1 [45])/.test(t) ? 'err'
  : /^(changed: |\S+ \| CHANGED|HTTP\/1\.1 2)/.test(t) ? 'chg' : /^(ok: |\S+ \| SUCCESS)/.test(t) ? 'okk' : /^(PLAY|TASK) \[/.test(t) ? 'pb'
  : /^\+[^+]/.test(t) ? 'dadd' : /^-[^-]/.test(t) ? 'ddel' : /^\*\w{3}\s+\d+ .*%/.test(t) ? 'log' : /^\*\w{3}\s+\d+ .*(OSPF-1|IKEv2|BGP-|TCP-6)/.test(t) ? 'dbg'
  : /^%|^\s*\^$/.test(t) ? 'err' : /^(PS |Connect-|Get-|Set-|New-)/.test(t) ? 'ps' : '';
U.classify = classify;
const CONF = m => m && m !== 'exec' && m !== 'priv';

U.term = {
  // o = { E, L, name, S, banner, onCommand(line, res), onActivity() }
  create(o) {
    const { E, L, name } = o; const S = o.S || E.session(L, name);
    const noHelp = () => !!(E.noHelpKey || (S && S.noHelpKey));
    // Coloration : ENGINE.classify(ligne) si le moteur en fournit une (classe ou null), sinon la coloration par défaut
    const cls = x => { if (typeof E.classify === 'function') { try { const r = E.classify(x); if (r) return r; } catch (er) { /* repli */ } } return classify(x); };
    const el = document.createElement('div'); el.className = 'u-term';
    el.innerHTML = `<div class="u-tscreen" role="log" tabindex="0" aria-label="Sortie du terminal ${esc(name)}"></div>
      <div class="u-tline"><label class="u-tprompt" for=""></label><input class="u-tin" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-label="Commande sur ${esc(name)}"></div>
      <div class="u-tfoot"><span><kbd>Tab</kbd> compléter ${noHelp() ? '' : '<kbd>?</kbd> aide '}<kbd>↑</kbd><kbd>↓</kbd> historique ${noHelp() ? '' : '<kbd>Ctrl</kbd><kbd>Z</kbd> fin de config'}</span><button type="button" class="lnk u-tclr">Effacer l'écran</button></div>`;
    const scr = U.$('.u-tscreen', el), inp = U.$('.u-tin', el), pr = U.$('.u-tprompt', el);
    const iid = 'tin-' + Math.random().toString(36).slice(2, 8); inp.id = iid; pr.htmlFor = iid;
    let buf = [], ask = null, secret = false, hist = [], hpos = -1, visible = false, unread = false;
    const line = l => `<div class="${l.c}">${l.c === 'cmd' ? `<span class="pp">${esc(l.p)}</span>${esc(l.t)}` : (esc(l.t) || '&nbsp;')}</div>`;
    // Lignes longues : elles restent sur une ligne (tableaux alignés) ; la zone défile horizontalement et un dégradé signale ce qui dépasse à droite
    let ovT = 0;
    const ovx = () => { ovT = 0; const max = scr.scrollWidth - scr.clientWidth; scr.classList.toggle('ovx', max > 1 && scr.scrollLeft < max - 1); };
    const ovLater = () => { if (!ovT) ovT = requestAnimationFrame(ovx); };
    scr.addEventListener('scroll', ovLater, { passive: true });
    const render = () => { scr.innerHTML = buf.map(line).join(''); scr.scrollTop = scr.scrollHeight; ovLater(); };
    const push = (c, t, p) => {
      const ls = String(t).split('\n').map(x => ({ c: c == null ? cls(x) : c, t: x, p }));
      buf.push(...ls); if (buf.length > 3000) { buf.splice(0, buf.length - 3000); render(); }
      else { scr.insertAdjacentHTML('beforeend', ls.map(line).join('')); scr.scrollTop = scr.scrollHeight; ovLater(); }
      if (!visible) { unread = true; o.onActivity && o.onActivity(); }
    };
    const promptStr = () => ask || E.prompt(S);
    // Saisie masquée (ask.secret) : comme un mot de passe, rien n'est affiché ni gardé dans l'historique
    const maskCSS = !!(G.CSS && CSS.supports && CSS.supports('-webkit-text-security', 'disc'));
    const setSecret = v => { secret = !!v; inp.classList.toggle('secret', secret); if (!maskCSS) inp.type = secret ? 'password' : 'text'; inp.setAttribute('autocomplete', secret ? 'new-password' : 'off'); };
    const setPrompt = () => { pr.textContent = promptStr(); };
    const flush = () => { const R = L.R && L.R[name]; if (!R || !R.out) return; const out = R.out.splice(0); if (out.length) push(null, out.join('\n')); };
    // Exécute une ligne (saisie, solution rejouée) ; record=false pour la relecture silencieuse
    const run = (l, { record = true, quiet = false } = {}) => {
      const wasSecret = secret;
      if (!quiet) { scr.scrollLeft = 0; push('cmd', wasSecret ? '' : l, promptStr()); }
      let res; try { res = E.exec(S, l) || {}; } catch (e) { console.error(e); res = { out: '% Erreur interne du simulateur' }; }
      ask = res.ask || null; setSecret(!!(ask && res.secret));
      if (res.clear) { buf = []; render(); } // exec peut demander d'effacer l'écran (Clear-Host, cls, clear…)
      if (!quiet && res.out) push(null, res.out);
      if (!quiet) flush();
      if (record && o.onCommand) o.onCommand(l, res, { secret: wasSecret });
      setPrompt(); return res;
    };
    inp.addEventListener('keydown', e => {
      const v = inp.value;
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); inp.value = ''; hpos = -1; if (v.trim() && !secret) hist.push(v); run(v); U.store.P.stats.cmds++; return; }
      if (secret && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Tab')) { e.preventDefault(); return; } // saisie masquée : ni historique ni complétion
      if (secret && e.key === '?') return; // « ? » fait partie du mot de passe
      if (e.key === 'Tab') { e.preventDefault(); let c = null; try { c = E.complete && E.complete(S, v); } catch (er) { c = null; } if (c) inp.value = c; else U.sfx.error(); return; }
      if (e.key === '?' && !noHelp()) { e.preventDefault(); push('cmd', v + '?', promptStr()); let h = ''; try { h = E.help ? E.help(S, v) : ''; } catch (er) { h = ''; } push('help', h || '% Aucune aide disponible ici'); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); if (!hist.length) return; hpos = hpos < 0 ? hist.length - 1 : Math.max(0, hpos - 1); inp.value = hist[hpos]; return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); if (hpos < 0) return; hpos++; if (hpos >= hist.length) { hpos = -1; inp.value = ''; } else inp.value = hist[hpos]; return; }
      if (e.ctrlKey && /^[zc]$/i.test(e.key)) {
        e.preventDefault(); const z = e.key.toLowerCase() === 'z';
        push('cmd', (secret ? '' : v) + (z ? '^Z' : '^C'), promptStr());
        if (ask) { ask = null; setSecret(false); if (S.pending !== undefined) S.pending = null; if (S.pend !== undefined) S.pend = null; if (S.more !== undefined) S.more = null; }
        else if (CONF(S.mode)) { run('end', { quiet: true }); }
        inp.value = ''; setPrompt(); return;
      }
      if (e.ctrlKey && /^l$/i.test(e.key)) { e.preventDefault(); buf = []; render(); }
    });
    scr.addEventListener('click', () => { if (!String(G.getSelection())) inp.focus({ preventScroll: true }); });
    U.$('.u-tclr', el).addEventListener('click', () => { buf = []; render(); inp.focus(); });
    if (o.banner) push('sys', o.banner);
    unread = false;
    setPrompt();
    return {
      el, S, name, push, run, flush, setPrompt, render,
      get ask() { return ask; }, set ask(v) { ask = v; if (!v) setSecret(false); setPrompt(); },
      get secret() { return secret; },
      get unread() { return unread; },
      setHist: h => { hist = h.slice(-200); },
      show() { visible = true; unread = false; flush(); setPrompt(); scr.scrollTop = scr.scrollHeight; ovLater(); },
      hide() { visible = false; },
      focus() { inp.focus({ preventScroll: true }); },
      type(l) { inp.value = l; },
    };
  },
};
})(window);
