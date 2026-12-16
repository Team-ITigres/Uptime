(function (G) {
  'use strict';
  const K = G.GAMEKIT;
  const esc = K && K.esc ? K.esc : (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]);

  // =====================================================================
  // 1. edrTree — Inspecteur d'arbre de processus
  // =====================================================================
  G.GAMES.edrTree = (el, opts = {}, solve = () => {}) => {
    const defaultRounds = [
      {
        title: 'Poste COM-TH01 · Ouverture d’un devis',
        prompt: 'Clique sur le nœud qui révèle la rupture de comportement légitime dans cet arbre.',
        nodes: [
          { depth: 0, pid: 688, img: 'winlogon.exe', detail: 'Ouverture de session interactive' },
          { depth: 1, pid: 1684, img: 'explorer.exe', detail: 'Bureau Windows (Thomas)' },
          { depth: 2, pid: 3100, img: 'WINWORD.EXE', detail: 'Invitation.docm (pièce jointe externe)' },
          { depth: 3, pid: 4312, img: 'powershell.exe', detail: '-NoP -W Hidden -Enc JABjAGwA…' },
          { depth: 2, pid: 5440, img: 'OneDrive.exe', detail: 'Synchronisation des documents' },
        ],
        answer: 3,
        explain: '<code>WINWORD.EXE</code> qui lance <code>powershell.exe</code> avec des arguments masqués (<code>-W Hidden -Enc</code>) est un indicateur comportemental fort (MITRE <code>T1059.001</code>).',
      },
      {
        title: 'Serveur web01 · Processus système suspect',
        prompt: 'Quel processus présente une filiation anormale par rapport à l’architecture Windows ?',
        nodes: [
          { depth: 0, pid: 4, img: 'System', detail: 'Noyau Windows' },
          { depth: 1, pid: 612, img: 'services.exe', detail: 'Gestionnaire de contrôle des services' },
          { depth: 2, pid: 940, img: 'svchost.exe', detail: '-k netsvcs (signé Microsoft)' },
          { depth: 1, pid: 2140, img: 'w3wp.exe', detail: 'Pool applicatif IIS (billetterie)' },
          { depth: 2, pid: 6188, img: 'cmd.exe', detail: '/c whoami /priv && net localgroup administrators' },
        ],
        answer: 4,
        explain: 'Un processus serveur web (<code>w3wp.exe</code>) qui lance <code>cmd.exe</code> pour énumérer les privilèges indique presque toujours une exécution de commande à distance (webshell ou RCE).',
      },
      {
        title: 'Poste BIL-07 · Faux positif ou incident ?',
        prompt: 'Identifie l’élément qui permet de confirmer que ce traitement correspond au changement autorisé CHG-221.',
        nodes: [
          { depth: 0, pid: 1684, img: 'explorer.exe', detail: 'Bureau Windows (Léa)' },
          { depth: 1, pid: 3100, img: 'EXCEL.EXE', detail: 'Ventes.xlsm (partage métier)' },
          { depth: 2, pid: 6312, img: 'powershell.exe', detail: 'Rapport signé · CHG-221 · Signataire : Aurora BI' },
          { depth: 3, pid: 6312, img: 'Réseau (ID 3)', detail: '10.26.4.20:443 · intranet.aurora.local (autorisé)' },
        ],
        answer: 2,
        explain: 'La signature de script interne (<code>Aurora BI</code>) associée au classeur métier <code>Ventes.xlsm</code> et au ticket <code>CHG-221</code> permet de distinguer une activité autorisée d’un incident.',
      },
    ];
    const rounds = opts.rounds || defaultRounds;

    K.rounds(
      el,
      rounds,
      (round, done) => {
        const box = document.createElement('div');
        box.className = 'ed-game';
        box.innerHTML = `
          <div class="ed-game-head">
            <h3 class="ed-game-title">${esc(round.title)}</h3>
          </div>
          <p class="ed-game-desc">${round.prompt}</p>
          <div class="ed-game-tree">
            ${round.nodes
              .map(
                (n, i) => `<button type="button" class="ed-game-node" data-idx="${i}" style="margin-left:${n.depth * 18}px;width:calc(100% - ${n.depth * 18}px)">
                  <span><code>PID ${esc(n.pid)}</code> <strong>${esc(n.img)}</strong> — ${esc(n.detail)}</span>
                </button>`,
              )
              .join('')}
          </div>
          <div class="ed-game-fb-slot" aria-live="polite"></div>
        `;
        const slot = box.querySelector('.ed-game-fb-slot');
        box.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-idx]');
          if (!btn || box.dataset.locked) return;
          const idx = Number(btn.getAttribute('data-idx'));
          const ok = idx === round.answer;
          btn.classList.add(ok ? 'is-ok' : 'is-ko');
          if (ok) {
            box.dataset.locked = '1';
            K.fb(slot, true, round.explain);
            done(true);
          } else {
            K.fb(slot, false, 'Ce nœud fait partie du fonctionnement normal ou ne suffit pas seul. Regarde le couple parent → enfant et les arguments.');
          }
        });
        return box;
      },
      solve,
      opts.intro,
    );
  };

  // =====================================================================
  // 2. edrTriage — Triage SOC & décision de confinement
  // =====================================================================
  G.GAMES.edrTriage = (el, opts = {}, solve = () => {}) => {
    const defaultRounds = [
      {
        title: 'Alerte A31 · BIL-08 (Critique)',
        log: 'WINWORD.EXE (Invitation.docm) → powershell.exe (PID 7312) → 192.0.2.44:443 (refus proxy)\nRegistre (ID 13) : Valeur de démarrage · identité non vérifiée',
        prompt: 'Quelle décision immédiate dois-tu prendre ?',
        options: [
          'Isoler BIL-08 sous INC-431, collecter les traces en Live Response puis valider la remédiation',
          'Redémarrer immédiatement BIL-08 pour tuer le processus en mémoire',
          'Créer une exclusion sur WINWORD.EXE pour éviter le bruit',
        ],
        answer: 0,
        explain: 'L’isolement coupe la propagation tout en gardant le canal EDR ouvert pour collecter les traces volatiles. Un redémarrage immédiat détruit la mémoire vive et les preuves.',
      },
      {
        title: 'Alerte A21 · BIL-07 (Moyenne)',
        log: 'EXCEL.EXE (Ventes.xlsm) → powershell.exe (PID 6312, Script signé Aurora BI)\nRéseau (ID 3) : 10.26.4.20:443 (intranet.aurora.local) · Ticket CHG-221 confirmé par Léa',
        prompt: 'Comment réduire durablement ce bruit sans créer d’angle mort ?',
        options: [
          'Désactiver la règle R17 sur tout le parc Aurora',
          'Qualifier en Activité autorisée et poser une exception ciblée (poste, document, signataire, ≤ 7 j)',
          'Ajouter C:\\Users en exclusion antivirus sur BIL-07',
        ],
        answer: 1,
        explain: 'On ne désactive jamais une règle critique globalement. Une exception bornée dans le temps et restreinte au couple poste + parent + document + signataire préserve la détection sur le reste du parc.',
      },
      {
        title: 'Alerte A24 · SD-LEA01 (Basse)',
        log: 'CompanyPortal.exe → SupportUpdate.exe (Signé Ondalis) → Registre (ID 13 : SupportTray)\nTicket CHG-224 planifié, reçu de distribution encore en attente de confirmation par Hugo',
        prompt: 'Quel statut de triage est rigoureux à ce stade ?',
        options: [
          'Clôturer immédiatement en Faux positif sans attendre Hugo',
          'Isoler SD-LEA01 par précaution',
          'Laisser en « À vérifier » jusqu’à réception de la confirmation de signature et du reçu Intune',
        ],
        answer: 2,
        explain: 'Un triage rigoureux ne clôture jamais une alerte sans preuve vérifiée, et n’isole pas un poste de support sans indice hostile établi.',
      },
    ];
    const rounds = opts.rounds || defaultRounds;

    K.rounds(
      el,
      rounds,
      (round, done) => {
        const box = document.createElement('div');
        box.className = 'ed-game';
        box.innerHTML = `
          <div class="ed-game-head"><h3 class="ed-game-title">${esc(round.title)}</h3></div>
          <pre class="ed-game-log">${esc(round.log)}</pre>
          <p class="ed-game-desc">${round.prompt}</p>
          <div class="ed-game-opts">
            ${round.options
              .map((o, i) => `<button type="button" class="ed-game-node" data-idx="${i}">${esc(o)}</button>`)
              .join('')}
          </div>
          <div class="ed-game-fb-slot" aria-live="polite"></div>
        `;
        const slot = box.querySelector('.ed-game-fb-slot');
        box.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-idx]');
          if (!btn || box.dataset.locked) return;
          const idx = Number(btn.getAttribute('data-idx'));
          const ok = idx === round.answer;
          btn.classList.add(ok ? 'is-ok' : 'is-ko');
          if (ok) {
            box.dataset.locked = '1';
            K.fb(slot, true, round.explain);
            done(true);
          } else {
            K.fb(slot, false, 'Réévalue le risque opérationnel et la préservation des preuves avant de choisir.');
          }
        });
        return box;
      },
      solve,
      opts.intro,
    );
  };

  // =====================================================================
  // 3. edrExcl — Audit d'exclusions antivirus dangereuses
  // =====================================================================
  G.GAMES.edrExcl = (el, opts = {}, solve = () => {}) => {
    const items = opts.items || [
      {
        path: 'C:\\Users',
        context: 'Héritage parc · « pour accélérer les profils »',
        danger: true,
        why: 'Tout utilisateur standard peut écrire dans C:\\Users (Téléchargements, AppData). Exclure ce chemin neutralise l’antivirus sur la zone la plus ciblée par les rançongiciels.',
      },
      {
        path: 'C:\\Temp',
        context: 'Ancien test de déploiement',
        danger: true,
        why: 'Répertoire temporaire partagé et accessible en écriture : c’est un refuge classique pour déposer des charges utiles sans déclencher l’analyse temps réel.',
      },
      {
        path: '*.ps1',
        context: 'Ajouté pour éviter un faux positif sur un script d’exploitation',
        danger: true,
        why: 'Exclure une extension entière (surtout PowerShell) crée un angle mort global sur tout le poste.',
      },
      {
        path: 'D:\\SQLData\\AuroraBilletterie.mdf',
        context: 'Base SQL Server dédiée, ACL restreinte au compte de service, validée par changement',
        danger: false,
        why: 'Exclusion ciblée sur un fichier de base de données précis, dans un dossier non modifiable par les utilisateurs, conformément aux recommandations éditeur.',
      },
    ];

    let idx = 0;
    const render = () => {
      const it = items[idx];
      el.innerHTML = `<div class="ed-game">
        <div class="ed-game-head">
          <h3 class="ed-game-title">Audit d’exclusion ${idx + 1} / ${items.length}</h3>
          <span class="ed-game-score">${idx} / ${items.length} validées</span>
        </div>
        <div class="ed-excl-row">
          <div>
            <div class="ed-excl-path">${esc(it.path)}</div>
            <div class="ed-sub">${esc(it.context)}</div>
          </div>
          <div class="ed-game-actions">
            <button type="button" class="ed-btn ed-btn-crit" data-ans="danger">Purger (dangereuse)</button>
            <button type="button" class="ed-btn ed-btn-ok" data-ans="keep">Maintenir (ciblée)</button>
          </div>
        </div>
        <div class="ed-game-fb-slot" aria-live="polite"></div>
      </div>`;
      const slot = el.querySelector('.ed-game-fb-slot');
      el.querySelectorAll('[data-ans]').forEach((b) => {
        b.addEventListener('click', () => {
          const pickDanger = b.getAttribute('data-ans') === 'danger';
          const ok = pickDanger === it.danger;
          K.fb(slot, ok, it.why);
          if (ok) {
            idx++;
            if (idx >= items.length) {
              solve();
            } else {
              const next = document.createElement('button');
              next.type = 'button';
              next.className = 'ed-btn ed-btn-pri';
              next.textContent = 'Exclusion suivante →';
              next.style.marginTop = '8px';
              next.addEventListener('click', render);
              slot.appendChild(next);
            }
          }
        });
      });
    };
    render();
  };

  // =====================================================================
  // 4. edrCis — Prérequis de durcissement CIS / ANSSI
  // =====================================================================
  G.GAMES.edrCis = (el, opts = {}, solve = () => {}) => {
    const defaultRounds = [
      {
        title: 'Reprise de BitLocker sur ADM-QL01',
        prompt: 'Le volume C: est chiffré à 100 % mais sa protection est suspendue. Quel prérequis dois-tu vérifier AVANT de reprendre BitLocker ?',
        options: [
          'Vérifier que la clé de récupération est bien séquestrée hors du poste (Coffre / Entra / AD)',
          'Désactiver le pare-feu Windows pendant la reprise',
          'Supprimer le compte administrateur local',
        ],
        answer: 0,
        explain: 'Sans séquestre externe vérifié, un changement matériel ou une mise à jour TPM/UEFI peut verrouiller définitivement le poste sans moyen de récupération.',
      },
      {
        title: 'Activation de la Protection LSA (RunAsPPL)',
        prompt: 'Tu actives la protection LSA sur un poste. Comment confirmes-tu qu’elle est réellement active ?',
        options: [
          'La commande PowerShell s’est terminée sans erreur : c’est immédiatement actif',
          'Redémarrer en fenêtre de maintenance puis vérifier l’événement WinInit 12 (démarrage protégé de LSASS)',
          'Vérifier que Windows Defender est en mode Audit',
        ],
        answer: 1,
        explain: 'La protection LSA (RunAsPPL) est appliquée au démarrage du système. Il faut redémarrer puis confirmer l’événement <code>WinInit 12</code>.',
      },
      {
        title: 'Activation de Credential Guard',
        prompt: 'Après redémarrage, quelle propriété WMI/CIM prouve que Credential Guard tourne effectivement ?',
        options: [
          'SecurityServicesRunning contient 1 dans root\\Microsoft\\Windows\\DeviceGuard (Win32_DeviceGuard)',
          'AntivirusEnabled vaut True dans Get-MpComputerStatus',
          'ProtectionStatus vaut On dans Get-BitLockerVolume',
        ],
        answer: 0,
        explain: '<code>SecurityServicesConfigured</code> indique ce qui est demandé, mais seul <code>SecurityServicesRunning</code> contenant <code>1</code> prouve que Credential Guard est actif.',
      },
    ];
    const rounds = opts.rounds || defaultRounds;

    K.rounds(
      el,
      rounds,
      (round, done) => {
        const box = document.createElement('div');
        box.className = 'ed-game';
        box.innerHTML = `
          <div class="ed-game-head"><h3 class="ed-game-title">${esc(round.title)}</h3></div>
          <p class="ed-game-desc">${round.prompt}</p>
          <div class="ed-game-opts">
            ${round.options
              .map((o, i) => `<button type="button" class="ed-game-node" data-idx="${i}">${esc(o)}</button>`)
              .join('')}
          </div>
          <div class="ed-game-fb-slot" aria-live="polite"></div>
        `;
        const slot = box.querySelector('.ed-game-fb-slot');
        box.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-idx]');
          if (!btn || box.dataset.locked) return;
          const idx = Number(btn.getAttribute('data-idx'));
          const ok = idx === round.answer;
          btn.classList.add(ok ? 'is-ok' : 'is-ko');
          if (ok) {
            box.dataset.locked = '1';
            K.fb(slot, true, round.explain);
            done(true);
          } else {
            K.fb(slot, false, 'Ce n’est pas le bon prérequis ou la bonne preuve technique.');
          }
        });
        return box;
      },
      solve,
      opts.intro,
    );
  };

  // =====================================================================
  // 5. edrRing — Pilotage des anneaux de déploiement
  // =====================================================================
  G.GAMES.edrRing = (el, opts = {}, solve = () => {}) => {
    const defaultRounds = [
      {
        title: 'Anneau Pilote · Recette ASR en conflit',
        prompt: 'En mode Audit sur ADM-QL01, la recette ASR remonte un conflit : un export Office lance encore un processus enfant. Que fais-tu ?',
        options: [
          'Forcer quand même la promotion sur Pilote, Siège et Stade',
          'Déployer la correction métier, relancer la recette en Audit puis promouvoir Pilote en Blocage',
          'Abandonner définitivement ASR sur tout le parc',
        ],
        answer: 1,
        explain: 'Le mode Audit sert précisément à détecter les dépendances métier avant blocage. On corrige la dépendance, on reteste en Audit, puis on promeut l’anneau.',
      },
      {
        title: 'Anneau Stade · Pilote d’impression non signé (WDAC)',
        prompt: 'Pilote et Siège sont en WDAC Appliqué, mais sur l’anneau Stade la recette échoue à cause d’un pilote d’impression de billetterie non approuvé. Quelle est la bonne gouvernance ?',
        options: [
          'Installer le pilote signé/approuvé, relancer la recette sur Stade puis promouvoir Stade',
          'Passer les 6 postes en mode Désactivé',
          'Promouvoir Stade en ignorant le guichet de billetterie',
        ],
        answer: 0,
        explain: 'WDAC contrôle aussi les pilotes en mode noyau. Un pilote non approuvé bloquerait les caisses un jour de match : on installe la version signée, on reteste, puis on promeut.',
      },
    ];
    const rounds = opts.rounds || defaultRounds;

    K.rounds(
      el,
      rounds,
      (round, done) => {
        const box = document.createElement('div');
        box.className = 'ed-game';
        box.innerHTML = `
          <div class="ed-game-head"><h3 class="ed-game-title">${esc(round.title)}</h3></div>
          <p class="ed-game-desc">${round.prompt}</p>
          <div class="ed-game-opts">
            ${round.options
              .map((o, i) => `<button type="button" class="ed-game-node" data-idx="${i}">${esc(o)}</button>`)
              .join('')}
          </div>
          <div class="ed-game-fb-slot" aria-live="polite"></div>
        `;
        const slot = box.querySelector('.ed-game-fb-slot');
        box.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-idx]');
          if (!btn || box.dataset.locked) return;
          const idx = Number(btn.getAttribute('data-idx'));
          const ok = idx === round.answer;
          btn.classList.add(ok ? 'is-ok' : 'is-ko');
          if (ok) {
            box.dataset.locked = '1';
            K.fb(slot, true, round.explain);
            done(true);
          } else {
            K.fb(slot, false, 'Une promotion sans recette validée ou un abandon global va à l’encontre du déploiement par anneaux.');
          }
        });
        return box;
      },
      solve,
      opts.intro,
    );
  };
})(typeof window !== 'undefined' ? window : globalThis);
