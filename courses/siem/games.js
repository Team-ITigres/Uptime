/* Uptime · Journaux et SIEM — 5 mini-jeux interactifs propres au cours (G.GAMES.*).
   - eventid : associer un extrait de journal Windows/Sysmon à son Event ID et sa signification.
   - kqlbuild : assembler un pipeline KQL étape par étape pour répondre à une question d'enquête.
   - ecsmap : normaliser des champs hétérogènes (Windows, PAN-OS, Syslog, Entra) vers ECS.
   - sigmatune : diagnostiquer un faux positif / faux négatif sur une règle Sigma et choisir le bon réglage.
   - retentioncalc : arbitrer Hot/Warm/Cold + filtrage bruit pour respecter NIS2 et le budget Aurora. */
(function (G) {
'use strict';
const K = G.GAMEKIT;
const esc = K.esc;

// ===================================================================== 1. eventid
G.GAMES.eventid = (el, opts = {}, solve = () => {}) => {
  const rounds = opts.rounds || [
    {
      log: 'Account Name: t.durand | Logon Type: 3 | Source Network Address: 185.220.101.47 | Failure Reason: Bad password (0xc000006a)',
      q: 'Quel Event ID Windows correspond à cet échec d\'ouverture de session ?',
      o: ['4624 — Ouverture réussie', '4625 — Échec d\'ouverture de session', '4672 — Privilèges spéciaux', '4769 — Ticket TGS Kerberos'],
      a: 1,
      w: '<b>4625</b> journalise chaque échec d\'authentification Windows. Corrélé par IP source sur plusieurs comptes, c\'est le signal clé du password spraying.',
    },
    {
      log: 'Service Name: MSSQLSvc/srv-sql01.aurora.local:1433 | Ticket Encryption Type: 0x17 (RC4-HMAC) | Account: t.durand',
      q: 'Quel Event ID Active Directory signale cette demande de ticket de service (Kerberoasting) ?',
      o: ['4768 — Demande de TGT', '4769 — Demande de ticket de service (TGS)', '4720 — Création de compte', '1102 — Journal effacé'],
      a: 1,
      w: '<b>4769</b> trace les demandes TGS. Un chiffrement <code>0x17</code> (RC4) demandé par un compte standard vers un SPN applicatif est l\'indicateur classique du Kerberoasting.',
    },
    {
      log: 'Image: C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe | ParentImage: WINWORD.EXE | Hashes: SHA256=9F8A…',
      q: 'Quel Event ID Sysmon fournit le processus parent, la ligne de commande et le hash SHA-256 ?',
      o: ['Sysmon ID 1 — ProcessCreate', 'Sysmon ID 3 — NetworkConnect', 'Sysmon ID 11 — FileCreate', 'Sysmon ID 22 — DNSQuery'],
      a: 0,
      w: '<b>Sysmon Event ID 1</b> enrichit la création de processus bien au-delà de 4688 : hash cryptographique, processus parent complet et GUID de corrélation.',
    },
    {
      log: 'Subject: adm-rogue | Log: Security | Message: The audit log was cleared.',
      q: 'Quel Event ID critique (et urgent) signale l\'effacement du journal de sécurité Windows ?',
      o: ['7045 — Nouveau service', '4698 — Tâche planifiée', '1102 — Journal d\'audit effacé', '4776 — Validation NTLM'],
      a: 2,
      w: '<b>1102</b> (Security) et <b>104</b> (System) signalent un effacement de journal : technique MITRE <code>T1070.001</code>. C\'est pourquoi l\'envoi temps réel vers un SIEM externe est vital.',
    },
    {
      log: 'Service Name: AuroraSyncSvc | Image Path: cmd.exe /c powershell -enc JABjAD0ATgBlAHcA | Account: LocalSystem',
      q: 'Quel Event ID Windows (journal System) trace l\'installation d\'un nouveau service de persistance ?',
      o: ['4624 — Ouverture de session', '7045 — Nouveau service installé', '4728 — Ajout à un groupe', 'Sysmon ID 22 — Requête DNS'],
      a: 1,
      w: '<b>7045</b> (Service Control Manager) est un signal fort de persistance ou d\'exécution latérale (PsExec, service malveillant, technique <code>T1543.003</code>).',
    },
    {
      log: 'SourceImage: C:\\Temp\\dump.exe | TargetImage: C:\\Windows\\System32\\lsass.exe | GrantedAccess: 0x1010',
      q: 'Quel Event ID Sysmon détecte cette tentative de lecture mémoire sur LSASS (vol d\'identifiants) ?',
      o: ['Sysmon ID 1 — ProcessCreate', 'Sysmon ID 10 — ProcessAccess', 'Sysmon ID 11 — FileCreate', 'Sysmon ID 13 — RegistryEvent'],
      a: 1,
      w: '<b>Sysmon Event ID 10</b> trace les ouvertures de handle sur un autre processus. Un accès vers <code>lsass.exe</code> avec droits de lecture mémoire est le marqueur de <code>T1003.001</code>.',
    },
  ];
  K.rounds(el, rounds, (r, box, done) => {
    box.innerHTML = `
      <div class="sm-g-wrap">
        <pre class="sm-g-log">${esc(r.log)}</pre>
        <p class="sm-g-q">${r.q}</p>
        <div class="sm-g-opts">${r.o.map((t, i) => `<button type="button" class="sm-g-opt" data-i="${i}">${esc(t)}</button>`).join('')}</div>
        <div class="sm-g-fb" aria-live="polite"></div>
      </div>`;
    let locked = false;
    box.querySelectorAll('.sm-g-opt').forEach(b => b.addEventListener('click', () => {
      if (locked) return;
      const idx = Number(b.dataset.i);
      const ok = idx === r.a;
      if (ok) {
        locked = true;
        b.classList.add('is-ok');
        K.fb(box.querySelector('.sm-g-fb'), true, r.w);
        done(true);
      } else {
        b.classList.add('is-ko');
        b.disabled = true;
        K.fb(box.querySelector('.sm-g-fb'), false, 'Ce n\'est pas le bon Event ID. Relis les champs clés dans l\'extrait ci-dessus.');
      }
    }));
  }, solve, opts.intro || 'Identifie l\'Event ID correspondant à chaque extrait de journal Aurora.');
};

// ===================================================================== 2. kqlbuild
G.GAMES.kqlbuild = (el, opts = {}, solve = () => {}) => {
  const rounds = opts.rounds || [
    {
      goal: 'Compter les échecs 4625 par IP source et trier du plus fréquent au moins fréquent.',
      answer: ['SecurityEvent', '| where EventID == 4625', '| summarize tentatives = count() by SourceIP', '| sort by tentatives desc'],
      distractors: ['| project User, Host', 'Firewall'],
      why: 'En KQL, on filtre toujours tôt (<code>where</code>) avant d\'agréger (<code>summarize</code>), puis on trie (<code>sort by</code>) pour faire remonter les IP les plus actives.',
    },
    {
      goal: 'Repérer les connexions Entra ID à haut risque et les corréler avec les gros uploads Proxy (> 10 Mo) sur le même utilisateur.',
      answer: ['SigninLogs', '| where RiskLevel == "high"', '| join kind=inner (Proxy | where BytesOut > 10000000) on User', '| project User, Country, Domain, BytesOut'],
      distractors: ['| take 5', 'Syslog'],
      why: 'Le <code>join kind=inner ... on User</code> croise deux tables distinctes (identité cloud + proxy réseau) sur la clé pivot <code>User</code>.',
    },
    {
      goal: 'Construire un histogramme horaire des événements normalisés en échec.',
      answer: ['AllEvents', '| where event.outcome == "failure"', '| summarize total = count() by bin(@timestamp, 1h)', '| sort by @timestamp asc'],
      distractors: ['| distinct host.name', 'CloudAudit'],
      why: '<code>bin(@timestamp, 1h)</code> regroupe les horodatages en tranches régulières d\'une heure : c\'est la base des courbes d\'anomalie de volume.',
    },
    {
      goal: 'Lister les demandes de tickets Kerberos RC4 (4769 + 0x17) et n\'afficher que l\'horodatage, l\'utilisateur et le service ciblé.',
      answer: ['SecurityEvent', '| where EventID == 4769 and TicketEncryption == "0x17"', '| project TimeGenerated, User, ServiceName', '| take 20'],
      distractors: ['| summarize avg(BytesOut)', 'Proxy'],
      why: 'On filtre d\'abord exactement sur <code>EventID == 4769</code> et <code>0x17</code>, puis <code>project</code> ne conserve que les colonnes utiles à l\'analyste.',
    },
  ];
  K.rounds(el, rounds, (r, box, done) => {
    const pool = K.shuffle(r.answer.concat(r.distractors));
    const chosen = [];
    const draw = () => {
      box.innerHTML = `
        <div class="sm-g-wrap">
          <p class="sm-g-q"><b>Objectif :</b> ${esc(r.goal)}</p>
          <div class="sm-g-pipe" aria-label="Pipeline KQL assemblé">
            ${chosen.length ? chosen.map((c, idx) => `<button type="button" class="sm-g-chip is-sel" data-rm="${idx}">${esc(c)} &times;</button>`).join('') : '<span class="sm-muted">Clique sur les blocs ci-dessous dans le bon ordre…</span>'}
          </div>
          <div class="sm-g-pool">
            ${pool.map((p, idx) => `<button type="button" class="sm-g-chip" data-add="${idx}" ${chosen.includes(p) ? 'disabled' : ''}>${esc(p)}</button>`).join('')}
          </div>
          <div class="sm-g-acts">
            <button type="button" class="sm-btn sm-btn-pri" data-check="1" ${chosen.length < r.answer.length ? 'disabled' : ''}>Valider la requête</button>
            <button type="button" class="sm-btn" data-reset="1">Réinitialiser</button>
          </div>
          <div class="sm-g-fb" aria-live="polite"></div>
        </div>`;
      box.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => { chosen.push(pool[Number(b.dataset.add)]); draw(); }));
      box.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', () => { chosen.splice(Number(b.dataset.rm), 1); draw(); }));
      const rst = box.querySelector('[data-reset]');
      if (rst) rst.addEventListener('click', () => { chosen.length = 0; draw(); });
      const chk = box.querySelector('[data-check]');
      if (chk) chk.addEventListener('click', () => {
        const ok = chosen.length === r.answer.length && chosen.every((v, i) => v === r.answer[i]);
        if (ok) { K.fb(box.querySelector('.sm-g-fb'), true, r.why); done(true); }
        else { K.fb(box.querySelector('.sm-g-fb'), false, 'L\'ordre ou un bloc ne correspond pas. Pense : Table → filtre where → agrégation/jointure → tri/projection.'); }
      });
    };
    draw();
  }, solve, opts.intro || 'Assemble un pipeline KQL valide pour chaque scénario d\'enquête.');
};

// ===================================================================== 3. ecsmap
G.GAMES.ecsmap = (el, opts = {}, solve = () => {}) => {
  const items = opts.items || [
    { src: 'Windows 4625', field: 'IpAddress: "185.220.101.47"', ecs: 'source.ip', why: 'Toute adresse IP initiatrice d\'une connexion ou authentification se normalise en <code>source.ip</code>.' },
    { src: 'PAN-OS fw01', field: 'dstuser: "t.durand"', ecs: 'user.name', why: 'Qu\'il s\'appelle <code>TargetUserName</code>, <code>srcuser</code> ou <code>UserPrincipalName</code>, l\'identifiant converge vers <code>user.name</code>.' },
    { src: 'Entra SigninLogs', field: 'ResultType: "50126"', ecs: 'event.outcome', why: 'Un code retour métier (<code>0</code> vs <code>50126</code>) est traduit en valeur normalisée <code>event.outcome</code> (<code>success</code> / <code>failure</code>).' },
    { src: 'Sysmon ID 1', field: 'CommandLine: "powershell -enc ..."', ecs: 'process.command_line', why: 'La ligne de commande complète d\'un processus va dans <code>process.command_line</code>, ce qui permet d\'écrire une seule règle pour Windows et Linux.' },
    { src: 'Squid proxy01', field: 'dst_host: "drop-sync-eu.xyz"', ecs: 'url.domain', why: 'Le nom de domaine ciblé dans une requête HTTP/HTTPS ou DNS se normalise dans <code>url.domain</code> (ou <code>dns.question.name</code>).' },
    { src: 'AWS CloudTrail', field: 'sourceIPAddress: "45.142.212.61"', ecs: 'source.ip', why: 'Même dans les journaux d\'API cloud AWS, l\'adresse IP appelante se mappe vers <code>source.ip</code> pour permettre la corrélation transversale.' },
    { src: 'Linux sshd (bastion)', field: 'Failed password for invalid user root', ecs: 'event.outcome', why: 'Un échec SSH sur Linux se traduit en <code>event.outcome: "failure"</code>, exactement comme un 4625 Windows ou un 50126 Entra ID.' },
  ];
  const targets = ['source.ip', 'user.name', 'event.outcome', 'process.command_line', 'url.domain'];
  K.rounds(el, items, (r, box, done) => {
    box.innerHTML = `
      <div class="sm-g-wrap">
        <div class="sm-g-card-src"><span class="sm-tag">${esc(r.src)}</span><code>${esc(r.field)}</code></div>
        <p class="sm-g-q">Vers quel champ <b>ECS (Elastic Common Schema)</b> normaliser cet attribut ?</p>
        <div class="sm-g-opts">${targets.map(t => `<button type="button" class="sm-g-opt" data-v="${esc(t)}"><code>${esc(t)}</code></button>`).join('')}</div>
        <div class="sm-g-fb" aria-live="polite"></div>
      </div>`;
    let locked = false;
    box.querySelectorAll('.sm-g-opt').forEach(b => b.addEventListener('click', () => {
      if (locked) return;
      if (b.dataset.v === r.ecs) {
        locked = true; b.classList.add('is-ok');
        K.fb(box.querySelector('.sm-g-fb'), true, r.why); done(true);
      } else {
        b.classList.add('is-ko'); b.disabled = true;
        K.fb(box.querySelector('.sm-g-fb'), false, 'Non, regarde la nature sémantique de la valeur (IP, utilisateur, résultat, commande ou domaine).');
      }
    }));
  }, solve, opts.intro || 'Associe chaque champ propriétaire au bon champ normalisé ECS.');
};

// ===================================================================== 4. sigmatune
G.GAMES.sigmatune = (el, opts = {}, solve = () => {}) => {
  const rounds = opts.rounds || [
    {
      rule: 'title: Execution PowerShell\ndetection:\n  selection:\n    EventID: 4688\n    ProcessName|contains: powershell\n  condition: selection',
      symptom: 'Problème : 450 alertes/jour déclenchées par le script de sauvegarde planifié <code>svc-backup</code> sur <code>SRV-FICHIERS01</code>.',
      o: [
        'Désactiver complètement la règle PowerShell',
        'Ajouter un bloc filter excluant User: svc-backup et le chemin exact C:\\Scripts\\aurora-backup-check.ps1',
        'Passer la sévérité de Moyenne à Informative sans toucher au filtre',
      ],
      a: 1,
      w: 'On ne désactive jamais une règle utile : on ajoute une <b>exclusion la plus étroite possible</b> (compte + script précis) pour garder la détection active si <code>svc-backup</code> lançait un autre script.',
    },
    {
      rule: 'title: Password Spray AD\ndetection:\n  selection:\n    EventID: 4625\n  condition: selection | count() by SourceIP > 100',
      symptom: 'Problème : un attaquant teste 1 mot de passe sur 12 comptes depuis la même IP (12 échecs en 5 min) et passe totalement inaperçu (faux négatif).',
      o: [
        'Compter les comptes distincts dcount(User) >= 5 par SourceIP sur une fenêtre courte (15 min)',
        'Monter le seuil à 500 échecs pour éviter le bruit',
        'Remplacer EventID 4625 par EventID 4624',
      ],
      a: 0,
      w: 'Le password spray reste volontairement sous les seuils de verrouillage par compte. La bonne métrique est le nombre d\'<b>utilisateurs distincts</b> (<code>dcount(User)</code>) visés par une même IP source.',
    },
    {
      rule: 'title: Kerberoasting\ndetection:\n  selection:\n    EventID: 4769\n    TicketEncryption: 0x17\n  condition: selection',
      symptom: 'Problème : quelques comptes machines (terminant par <code>$</code>) déclenchent parfois des tickets légitimes sur un vieil applicatif.',
      o: [
        'Exclure les ServiceName se terminant par $ (ex. krbtgt / comptes machines) tout en gardant les SPN applicatifs',
        'Supprimer la condition TicketEncryption: 0x17',
        'Ne surveiller que les connexions du week-end',
      ],
      a: 0,
      w: 'Exclure les tickets machines (<code>ServiceName endswith "$"</code>) est une pratique standard de tuning Kerberoasting : les vrais SPN ciblés (<code>MSSQLSvc/</code>, <code>HTTP/</code>) restent couverts.',
    },
    {
      rule: 'title: Upload HTTP massif\ndetection:\n  selection:\n    Method: POST\n    BytesOut|gte: 10000000\n  condition: selection',
      symptom: 'Problème : le serveur de sauvegarde <code>SRV-FICHIERS01</code> déclenche une alerte chaque soir vers <code>s3.eu-west-3.amazonaws.com</code>.',
      o: [
        'Exclure uniquement le couple SourceIP == 10.10.10.22 et Domain == "s3.eu-west-3.amazonaws.com"',
        'Monter le seuil BytesOut à 100 Go pour ne plus être dérangé',
        'Désactiver la collecte du proxy proxy01',
      ],
      a: 0,
      w: 'Exclure le couple exact (hôte de sauvegarde + destination AWS Paris légitime) supprime le faux positif sans ouvrir la porte à une exfiltration vers un domaine inconnu.',
    },
  ];
  K.rounds(el, rounds, (r, box, done) => {
    box.innerHTML = `
      <div class="sm-g-wrap">
        <pre class="sm-g-log">${esc(r.rule)}</pre>
        <p class="sm-g-q">${r.symptom}</p>
        <div class="sm-g-opts">${r.o.map((t, i) => `<button type="button" class="sm-g-opt" data-i="${i}">${esc(t)}</button>`).join('')}</div>
        <div class="sm-g-fb" aria-live="polite"></div>
      </div>`;
    let locked = false;
    box.querySelectorAll('.sm-g-opt').forEach(b => b.addEventListener('click', () => {
      if (locked) return;
      if (Number(b.dataset.i) === r.a) {
        locked = true; b.classList.add('is-ok');
        K.fb(box.querySelector('.sm-g-fb'), true, r.w); done(true);
      } else {
        b.classList.add('is-ko'); b.disabled = true;
        K.fb(box.querySelector('.sm-g-fb'), false, 'Attention : ce choix crée un angle mort ou ne règle pas la cause racine.');
      }
    }));
  }, solve, opts.intro || 'Ajuste chaque règle Sigma pour réduire le bruit sans aveugler le SOC.');
};

// ===================================================================== 5. retentioncalc
G.GAMES.retentioncalc = (el, opts = {}, solve = () => {}) => {
  const st = { hot: 180, cold: 180, filter: false };
  const budgetMax = opts.budgetMax || 2600;
  const baseGbDay = 110;
  const calc = () => {
    const gb = st.filter ? Math.round(baseGbDay * 0.62) : baseGbDay;
    const cost = Math.round(gb * (st.hot * 0.015 + Math.max(0, st.cold - st.hot) * 0.0012));
    const nis2 = st.hot >= 30 && st.cold >= 365;
    return { gb, cost, nis2, ok: nis2 && cost <= budgetMax };
  };
  let solved = false;
  const render = () => {
    const c = calc();
    el.innerHTML = `
      <div class="sm-g-wrap">
        <p class="sm-g-q">Ajuste la rétention et le filtrage de bruit pour respecter <b>NIS2</b> (Hot &ge; 30 j, Archive Cold &ge; 365 j) tout en restant sous <b>${budgetMax} € / mois</b>.</p>
        <div class="sm-g-sliders">
          <label><span>Stockage Hot (recherche rapide) : <b>${st.hot} jours</b></span><input type="range" min="15" max="180" step="15" value="${st.hot}" data-s="hot"></label>
          <label><span>Archive Cold (conformité NIS2) : <b>${st.cold} jours</b></span><input type="range" min="90" max="730" step="5" value="${st.cold}" data-s="cold"></label>
          <label class="sm-g-chk"><input type="checkbox" ${st.filter ? 'checked' : ''} data-s="filter"><span>Filtrer le bruit réseau (DNS/debug pare-feu &amp; proxy : -38 % volume)</span></label>
        </div>
        <div class="sm-g-meters">
          <div class="sm-kpi ${c.cost > budgetMax ? 'is-hi' : ''}"><span>Coût estimé</span><strong>${c.cost} € / mois</strong><small>Max ${budgetMax} €</small></div>
          <div class="sm-kpi ${c.nis2 ? '' : 'is-hi'}"><span>Conformité NIS2</span><strong>${c.nis2 ? 'Conforme' : 'Non conforme'}</strong><small>Hot &ge; 30 j · Cold &ge; 365 j</small></div>
          <div class="sm-kpi"><span>Volume ingéré</span><strong>${c.gb} Go / j</strong><small>Toutes sources Aurora</small></div>
        </div>
        <div class="sm-g-fb" aria-live="polite"></div>
      </div>`;
    if (c.ok) {
      K.fb(el.querySelector('.sm-g-fb'), true, 'Parfait ! En réduisant le Hot à 30-60 jours, en filtrant le bruit réseau et en archivant en Cold sur 365 jours, Aurora divise sa facture tout en respectant NIS2.');
      if (!solved) { solved = true; solve(); }
    }
    el.querySelectorAll('[data-s]').forEach(inp => inp.addEventListener('input', () => {
      const k = inp.dataset.s;
      st[k] = k === 'filter' ? inp.checked : Number(inp.value);
      if (st.cold < st.hot) st.cold = st.hot;
      render();
    }));
  };
  render();
};
})(typeof window !== 'undefined' ? window : globalThis);
