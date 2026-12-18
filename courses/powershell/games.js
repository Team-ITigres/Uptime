(function (G) {
'use strict';
const W = G.GAMES, E = G.PW.engine, esc = G.GAMEKIT.esc;
const host = 'ADM-QL01';
function workshop(el, title, body, solve) {
  el.innerHTML = '<section class="pw-game"><header><b>' + esc(title) + '</b><span>ADM-QL01</span></header>' +
    body + '<div class="pw-feedback" aria-live="polite"></div></section>';
  const root = el.firstElementChild;
  const verdict = root.querySelector('.pw-feedback');
  let done = false;
  return {
    find: sel => root.querySelector(sel),
    feedback(text, success = false) {
      verdict.textContent = text;
      verdict.dataset.ok = String(success);
      if (success && !done) { done = true; solve(); }
    },
    click(action) {
      root.addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (button) action(button.dataset.action, button);
      });
    }
  };
}
const btn = (id, label) => '<button type="button" data-action="' + id + '">' + esc(label) + '</button>';

// Chaque atelier démarre avec un monde indépendant, même après un retour dans la leçon.
W.pwTerminal = (el, o = {}, solve = () => {}) => {
  const ui = workshop(el, o.goal, '<pre class="pw-log" role="log" tabindex="0" aria-label="Historique de la session"></pre>' +
    '<form class="pw-input"><label><span></span><input aria-label="Commande PowerShell" autocomplete="off" spellcheck="false"></label>' +
    '<button type="submit">Exécuter</button></form><div class="pw-actions">' +
    btn('tip', 'Indice') + btn('reset', 'Nouvelle session') + '</div><details><summary>Exemple de commande</summary><pre>' +
    esc(o.example) + '</pre></details>', solve);
  const log = ui.find('.pw-log'), input = ui.find('input'), prompt = ui.find('label span');
  let L, S, cursor, buffer, history;
  function reset() {
    L = E.createLab({ routers: { [host]: {} } });
    S = E.session(L, host);
    cursor = 0;
    history = [];
    buffer = input.value = '';
    log.textContent = 'PowerShell 7 · environnement isolé\n';
    prompt.textContent = E.prompt(S);
    ui.feedback('Entrée pour lancer la commande. ↑ et ↓ pour parcourir les essais.');
  }
  reset();
  ui.click(action => {
    if (action === 'reset') reset();
    if (action === 'tip') ui.feedback(o.tip);
    input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { input.value = ''; cursor = history.length; return; }
    if (e.key === 'Tab' && !e.shiftKey && input.value && input.selectionStart === input.value.length) {
      const completed = E.complete(S, input.value);
      if (completed && completed !== input.value) { e.preventDefault(); input.value = completed; }
    }
    if (!['ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (cursor === history.length) buffer = input.value;
    cursor = Math.max(0, Math.min(history.length, cursor + (e.key === 'ArrowUp' ? -1 : 1)));
    input.value = history[cursor] ?? buffer;
  });
  ui.find('form').addEventListener('submit', event => {
    event.preventDefault();
    const line = input.value;
    if (!line.trim() && !S.here) return;
    history.push(line);
    cursor = history.length;
    buffer = input.value = '';
    const before = E.prompt(S), result = E.exec(S, line);
    if (result.clear) log.textContent = '';
    else {
      const entry = document.createElement('span');
      entry.textContent = before + line + '\n' + (result.out ? result.out + '\n' : '');
      if (result.err) entry.className = 'pw-error';
      log.appendChild(entry);
      log.scrollTop = log.scrollHeight;
    }
    prompt.textContent = E.prompt(S);
    if (o.check(L, E.api, S)) ui.feedback(o.win, true);
    else ui.feedback(result.err ? 'Lis la première erreur puis rappelle la commande avec ↑ pour la corriger.' : o.tip);
    input.focus();
  });
};

// Derrière chaque ligne de la vue, un objet complet : on ouvre sa fiche pour lire ce qu’aucune colonne n’affiche.
W.pwFiche = (el, o = {}, solve = () => {}) => {
  const L = E.createLab({});
  const procs = L.hosts[host].processes.slice(0, 7);
  const target = procs.find(p => p.ProcessName === 'Code') || procs[0];
  const decoys = procs.filter(p => p !== target && /explorer|pwsh/.test(p.ProcessName)).slice(0, 2);
  const choices = [target, ...decoys].sort((a, b) => a.Id - b.Id);
  const mb = v => (v / 1048576).toFixed(0);
  const when = t => new Date(t).toISOString().slice(11, 16) + ' UTC';
  const ui = workshop(el, 'Ouvre la fiche d’un processus',
    '<p>Karim demande où se trouve le programme <b>Code</b> sur le disque. La vue de <code>Get-Process</code> ne montre que quatre colonnes. Clique une ligne pour ouvrir la fiche complète de l’objet.</p>' +
    '<div class="pw-tbl" role="list">' + procs.map((p, i) => '<button type="button" role="listitem" data-action="row' + i + '"><span>' + p.Id +
      '</span><span>' + esc(p.ProcessName) + '</span><span>' + p.CPU.toFixed(2) + '</span><span>' + mb(p.WS) + '</span></button>').join('') + '</div>' +
    '<pre class="pw-code pw-card" aria-live="polite">Aucune fiche ouverte.</pre>' +
    '<p class="pw-ask">Chemin de l’exécutable de Code :</p><div class="pw-actions">' +
    choices.map(p => btn('pick' + p.Id, p.Path)).join('') + '</div>', solve);
  ui.find('.pw-tbl').insertAdjacentHTML('afterbegin', '<div class="pw-th"><span>Id</span><span>ProcessName</span><span>CPU(s)</span><span>WS(M)</span></div>');
  let opened = 0;
  ui.click(action => {
    if (action.startsWith('row')) {
      const p = procs[+action.slice(3)];
      opened++;
      ui.find('.pw-card').textContent = 'Get-Process -Id ' + p.Id + ' | Format-List *\n\n' +
        'ProcessName : ' + p.ProcessName + '\nId          : ' + p.Id + '\nCPU         : ' + p.CPU +
        '\nWS          : ' + p.WS + '   (octets)\nPath        : ' + p.Path + '\nStartTime   : ' + when(p.StartTime) +
        '\n\nMéthodes   : Kill(), Refresh(), WaitForExit()';
      ui.feedback(p === target ? 'Voilà la fiche de Code. Repère la propriété qui donne son emplacement.' :
        'Fiche de ' + p.ProcessName + '. Les quatre colonnes n’en montraient qu’une partie. Cherche maintenant Code.');
      return;
    }
    const id = +action.slice(4);
    if (!opened) return ui.feedback('Ouvre d’abord une fiche : aucune colonne visible ne contient de chemin.');
    if (id === target.Id) ui.feedback('Exact. Path est une propriété de l’objet, cachée par la vue mais transmise intacte à la commande suivante du pipeline. Get-Process -Name Code | Select-Object Path l’afficherait directement.', true);
    else ui.feedback('Ce chemin appartient à un autre processus. Ouvre la fiche dont ProcessName vaut Code et lis sa propriété Path.');
  });
};

// Le banc exécute chaque préfixe du pipeline sur les véritables processus du modèle.
W.pwPipe = (el, o = {}, solve = () => {}) => {
  const stages = ['Select-Object -First 2','Format-Table ProcessName,WS',
    'Sort-Object WS -Descending','Select-Object ProcessName,WS','Sort-Object ProcessName'];
  const ui = workshop(el, 'Construis le top mémoire', '<p>Garde les deux plus gros processus, dans l’ordre décroissant. Le CSV doit contenir exactement ProcessName et WS.</p>' +
    '<div class="pw-blocks">' + stages.map((s,i) => btn(i,s)).join('') + '</div>' +
    '<pre class="pw-code"></pre><div class="pw-actions">' + btn('back','Retirer la dernière étape') +
    btn('run','Exporter et relire') + '</div><pre class="pw-result" aria-live="polite"></pre>', solve);
  const L = E.createLab({}), S = E.session(L,host), chain = [];
  const expected = L.hosts[host].processes.slice().sort((a,b) => b.WS-a.WS).slice(0,2);
  function refresh() {
    const source = ['Get-Process', ...chain.map(i => stages[i])].join(' | ');
    ui.find('.pw-code').textContent = source;
    ui.find('.pw-result').textContent = E.exec(S, source).out;
    stages.forEach((s,i) => { ui.find('[data-action="' + i + '"]').disabled = chain.includes(i); });
    ui.find('[data-action="back"]').disabled = !chain.length;
    return source;
  }
  refresh();
  ui.click(action => {
    if (action === 'back') chain.pop();
    else if (action !== 'run') chain.push(Number(action));
    const source = refresh();
    if (action !== 'run') {
      ui.feedback('Aperçu du flux actuel. Vérifie le nombre de lignes et les propriétés avant l’export.');
      return;
    }
    const path = 'C:\\Reports\\essai.csv';
    const result = E.exec(S, source + ' | Export-Csv -NoTypeInformation -Path ' + path);
    const rows = E.api.csv(L,path);
    ui.find('.pw-result').textContent = result.err ? result.out : E.api.file(L,path) || '(vide)';
    if (chain.includes(1)) return ui.feedback('Format-Table produit des instructions de mise en page. Retire cette étape pour conserver les propriétés métier.');
    if (rows.length !== 2) return ui.feedback('La projection choisit des colonnes. Utilise -First pour limiter le nombre de lignes.');
    if (Object.keys(rows[0]).join(',') !== 'ProcessName,WS') return ui.feedback('Les deux lignes portent encore des colonnes superflues. Projette les deux propriétés demandées.');
    if (!rows.every((r,i) => r.ProcessName === expected[i].ProcessName && +r.WS === expected[i].WS))
      return ui.feedback('Prendre les deux premières lignes avant le tri élimine définitivement des candidats. Trie le jeu complet sur WS.');
    ui.feedback('Le CSV relu contient les deux maxima. Le tri numérique a précédé la réduction du nombre de lignes.',true);
  });
};

// Réconciliation en deux passes : calcul du delta puis test de convergence sur le nouvel état.
W.pwDelta = (el, o = {}, solve = () => {}) => {
  const users = [
    { sam:'camille.rousseau', exists:false, member:false, approved:true },
    { sam:'lea.martin', exists:true, member:true, approved:true },
    { sam:'hugo.petit', exists:true, member:false, approved:true },
    { sam:'ext.ondalis.marc', exists:true, member:false, approved:false }
  ];
  const ui = workshop(el,'Réconcilier GRP-Accueil',
    '<p>Assure la présence des comptes et des adhésions autorisés. Toute ligne hors mandat reste intacte. Prépare le delta, applique-le puis prouve que le prochain passage sera vide.</p>' +
    '<div class="pw-grid"></div><div class="pw-actions">' + btn('plan','Simuler -WhatIf') + btn('commit','Appliquer le plan') +
    '</div><pre class="pw-result"></pre>',solve);
  let ready = false, pass = 0;
  function invalidate() {
    ready = false;
    ui.find('[data-action="commit"]').disabled = true;
    ui.find('.pw-result').textContent = 'Aucun plan validé';
  }
  function draw() {
    ui.find('.pw-grid').innerHTML = users.map((u,i) => '<fieldset><legend>' + u.sam + '</legend><p>' +
      (u.approved ? 'Autorisé' : 'Hors mandat') + ' · ' + (u.exists ? 'Présent' : 'Absent') + ' · ' +
      (u.member ? 'Membre' : 'Non membre') + '</p><label><input type="checkbox" id="pw-create-' + i +
      '"> Créer le compte</label><label><input type="checkbox" id="pw-join-' + i + '"> Ajouter au groupe</label></fieldset>').join('');
    invalidate();
  }
  draw();
  ui.find('.pw-grid').addEventListener('change', invalidate);
  ui.click(action => {
    const jobs = [];
    let problem = '';
    users.forEach((u,i) => {
      const create = ui.find('#pw-create-' + i).checked, join = ui.find('#pw-join-' + i).checked;
      if (create) jobs.push('New-ADUser · ' + u.sam);
      if (join) jobs.push('Add-ADGroupMember · ' + u.sam);
      if (problem) return;
      if (!u.approved && (create || join)) problem = 'Le mandat exclut ce compte. Son absence du groupe est attendue.';
      else if (create && u.exists) problem = 'Ce compte existe déjà. Recréer son identifiant produit une collision.';
      else if (join && u.member) problem = 'Cette adhésion existe déjà. Retire l’écriture inutile du plan.';
      else if (u.approved && !u.exists && !create) problem = 'Crée le compte absent avant de lui attribuer le groupe.';
      else if (u.approved && !u.member && !join) problem = 'Une création seule ne donne pas l’accès. Contrôle aussi les comptes déjà présents.';
      if (problem) problem = u.sam + ' · ' + problem;
    });
    ui.find('.pw-result').textContent = jobs.join('\n') || '0 modification';
    if (problem) return ui.feedback(problem);
    if (action === 'plan') {
      ready = jobs.length > 0;
      ui.find('[data-action="commit"]').disabled = !ready;
      ui.feedback(ready ? 'Les écarts sont exacts. La simulation a laissé les comptes intacts.' :
        'Le nouvel état satisfait le mandat sans écriture supplémentaire. La seconde passe est vide.', pass > 0 && !ready);
    } else if (ready) {
      users.filter(u => u.approved).forEach(u => { u.exists = u.member = true; });
      pass++;
      draw();
      ui.feedback('État relu après application. Calcule à nouveau le delta pour vérifier la convergence.');
    }
  });
};

// Fenêtre de supervision : les événements restent immuables et la sélection déplace le seuil.
W.pwWindow = (el, o = {}, solve = () => {}) => {
  const entries = [
    ['ERP',-4],['Billetterie',0],['Sauvegarde',12],['Boutique',29],['Stade',30],['Compta',72]
  ];
  const ui = workshop(el,'Fenêtre de rotation',
    '<p>À minuit UTC, prépare deux files distinctes. D’abord les secrets déjà expirés, ensuite les échéances de maintenant inclus à J+30 exclu.</p>' +
    '<div class="pw-grid"><label>Borne basse incluse (jours)<input type="number" value="-10" min="-30" max="90"></label>' +
    '<label>Borne haute exclue (jours)<input type="number" value="15" min="-30" max="90"></label></div>' +
    '<div class="pw-timeline"></div><pre class="pw-code"></pre>' + btn('save','Archiver cette file'),solve);
  const low = ui.find('input[min="-30"]'), high = ui.find('label:last-child input');
  let phase = 0;
  function show() {
    const a = low.valueAsNumber, b = high.valueAsNumber;
    const valid = low.validity.valid && high.validity.valid && a < b;
    const selected = entries.map(([,d]) => valid && d >= a && d < b);
    ui.find('.pw-timeline').innerHTML = entries.map(([name,d],i) =>
      '<div data-hit="' + selected[i] + '"><strong>' + name + '</strong> J' + (d >= 0 ? '+' : '') + d +
      '<span>' + (selected[i] ? 'Retenu' : 'Écarté') + '</span></div>').join('');
    ui.find('.pw-code').textContent = valid ? '$fin -ge $jour.AddDays(' + a + ') -and $fin -lt $jour.AddDays(' + b + ')' : 'Choisis deux entiers croissants.';
    ui.find('button').disabled = !valid;
    return [a,b];
  }
  low.oninput = high.oninput = show;
  show();
  ui.click(() => {
    const [a,b] = show();
    if (!phase) {
      if (a > -4 || b !== 0) return ui.feedback('Le plus ancien écart vaut −4. Arrête la première file à zéro exclu pour laisser J+0 à la rotation préventive.');
      phase++;
      ui.feedback('ERP est déjà expiré. Prépare maintenant la fenêtre préventive sans chevauchement.');
    } else if (a !== 0 || b !== 30) ui.feedback('Le début doit reprendre exactement la fin de la première file. J+30 appartient à la fenêtre suivante.');
    else ui.feedback('Les bornes contiguës évitent le double comptage. En production, interroge tout le passé pour les expirations sans historique connu.',true);
  });
};
})(typeof window !== 'undefined' ? window : globalThis);
