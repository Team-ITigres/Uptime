(function (G) {
  'use strict';
  const K = G.GAMEKIT;
  const esc = K.esc;

  // Manches propres au cours : render(manche, conteneur, suivant). Le rounds du kit appelle render(conteneur, manche,
  // done(ok, why)) : ne pas le réutiliser ici. Après une manche réussie, le texte d'explication reste affiché et un
  // bouton ouvre la manche suivante ; la dernière manche réussie appelle solve().
  const play = (el, R, render, solve, intro) => {
    let i = 0;
    el.innerHTML = `<div class="game rounds vu-rounds"><div class="rhead"><span class="rn"></span></div>${intro ? `<p class="vu-gintro">${intro}</p>` : ''}<div class="rbody"></div><div class="rnext"><button type="button" class="btn" hidden>Manche suivante</button></div></div>`;
    const nextB = el.querySelector('.rnext button');
    const show = () => {
      let passed = false;
      el.querySelector('.rn').textContent = `Manche ${i + 1} / ${R.length}`;
      nextB.hidden = true;
      const body = document.createElement('div'); body.className = 'rbody';
      el.querySelector('.rbody').replaceWith(body);
      render(R[i], body, () => {
        if (passed) return; passed = true;
        if (i < R.length - 1) { nextB.hidden = false; nextB.focus({ preventScroll: true }); } else solve();
      });
    };
    nextB.addEventListener('click', () => { i++; show(); });
    show();
  };
  const fbx = (f, ok, html) => { if (!f) return; f.className = 'vu-gfb gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = html; };

  // 1. Arbitre de priorisation (CVSS + EPSS + KEV + Contexte Aurora)
  G.GAMES.cvssTriage = (el, opts = {}, solve = () => {}) => {
    const rounds = opts.rounds || [
      {
        host: 'web01 (Billetterie)',
        exposure: 'Internet',
        crit: '4/4',
        cve: 'LAB-2026-4101 · CWE-862',
        cvss: '8.7 (v4.0)',
        epss: '72 %',
        kev: true,
        ans: 'P1',
        why: 'Exposé sur Internet, criticité 4/4, présent au catalogue CISA KEV et EPSS à 72 % : c’est une urgence absolue P1 (SLA 24 h).'
      },
      {
        host: 'archive01 (Archives)',
        exposure: 'Isolé',
        crit: '1/4',
        cve: 'LAB-2026-4103 · CWE-125',
        cvss: '8.7 (v4.0)',
        epss: '0,2 %',
        kev: false,
        ans: 'P4',
        why: 'Malgré un CVSS v4.0 de 8,7, l’actif est isolé du réseau, sa criticité est 1/4, l’EPSS est très faible (0,2 %) et il n’est pas dans KEV : priorité P4 (SLA 90 j).'
      },
      {
        host: 'SRV-NPS01 (Identité)',
        exposure: 'Interne',
        crit: '4/4',
        cve: 'LAB-2026-4104 · CWE-787',
        cvss: '8.5 (v4.0)',
        epss: '21 %',
        kev: false,
        ans: 'P2',
        why: 'Actif interne critique (4/4) avec un EPSS élevé (21 %, supérieur au seuil de 10 %) : priorité P2 (SLA 7 jours).'
      },
      {
        host: 'srv-web01 (Supervision)',
        exposure: 'Interne',
        crit: '2/4',
        cve: 'LAB-2026-4102 · CWE-400',
        cvss: '6.5 (v3.1)',
        epss: '1,8 %',
        kev: false,
        ans: 'P3',
        why: 'Actif interne de criticité modérée (2/4), hors KEV et EPSS faible : priorité P3 (SLA 30 jours).'
      }
    ];

    play(el, rounds, (r, box, next) => {
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><strong>${esc(r.host)}</strong><span class="vu-tag vu-blue">${esc(r.cve)}</span></div>
          <div class="vu-gmetrics">
            <span><b>Exposition :</b> ${esc(r.exposure)}</span>
            <span><b>Criticité :</b> ${esc(r.crit)}</span>
            <span><b>CVSS :</b> ${esc(r.cvss)}</span>
            <span><b>EPSS :</b> ${esc(r.epss)}</span>
            <span><b>CISA KEV :</b> ${r.kev ? '<b class="vu-ko">OUI</b>' : 'Non'}</span>
          </div>
        </div>
        <p class="vu-gprompt">Quelle priorité Aurora retiens-tu pour ce dossier ?</p>
        <div class="vu-gchoices">
          ${['P1', 'P2', 'P3', 'P4'].map(p => `<button type="button" class="vu-btn vu-gopt" data-p="${p}">${p}</button>`).join('')}
        </div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const fb = box.querySelector('.vu-gfb');
      box.querySelectorAll('[data-p]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ok = btn.getAttribute('data-p') === r.ans;
          fbx(fb, ok, (ok ? '<b>Exact !</b> ' : `<b>Non (${esc(r.ans)} attendu).</b> `) + esc(r.why));
          if (ok) {
            box.querySelectorAll('[data-p]').forEach(b => (b.disabled = true));
            next();
          }
        });
      });
    }, solve, opts.intro || 'Évalue chaque vulnérabilité en croisant CVSS, EPSS, CISA KEV et contexte Aurora.');
  };

  // 2. Chasseur de faux positifs (Bannière externe vs Scan authentifié)
  G.GAMES.backportCheck = (el, opts = {}, solve = () => {}) => {
    const rounds = opts.rounds || [
      {
        host: 'mon01 (Ubuntu 24.04)',
        banner: 'aurora-agent/1.8 (port 9100)',
        auth: 'dpkg-query: aurora-agent 1.8-5 (active: 1.8-5, restart: no)',
        advisory: 'Correctif rétroporté dans la révision 1.8-5.',
        ans: 'fp',
        why: 'La bannière affiche toujours 1.8, mais le scan authentifié prouve que la révision rétroportée 1.8-5 est active en mémoire : c’est un faux positif.'
      },
      {
        host: 'web01 (Ubuntu 24.04)',
        banner: 'aurora-web/3.4.1 (port 443)',
        auth: 'dpkg-query: aurora-web 3.4.1-2 (active: 3.4.1-1, restart: REQUIRED)',
        advisory: 'Correctif dans la révision 3.4.1-2 (service à relancer).',
        ans: 'restart',
        why: 'Le paquet 3.4.1-2 est installé sur disque, mais l’ancienne version 3.4.1-1 tourne encore en mémoire : il faut relancer le service.'
      },
      {
        host: 'bastion (Ubuntu 24.04)',
        banner: 'OpenSSH_9.6p1 / aurora-core 5.12',
        auth: 'dpkg-query: aurora-core 5.12-1 (active: 5.12-1)',
        advisory: 'Correctif dans la révision 5.12-2 (redémarrage noyau requis).',
        ans: 'vuln',
        why: 'La révision installée et active est bien 5.12-1 (inférieure à 5.12-2) : la vulnérabilité est confirmée.'
      }
    ];

    const labels = [
      ['fp', 'Faux positif (rétroporté)'],
      ['restart', 'Activation requise (redémarrage)'],
      ['vuln', 'Vulnérable (à corriger)']
    ];

    play(el, rounds, (r, box, next) => {
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><strong>${esc(r.host)}</strong></div>
          <pre class="vu-gpre">Scan externe   : ${esc(r.banner)}\nScan auth.     : ${esc(r.auth)}\nAvis éditeur   : ${esc(r.advisory)}</pre>
        </div>
        <div class="vu-gchoices">
          ${labels.map(([k, lbl]) => `<button type="button" class="vu-btn vu-gopt" data-k="${k}">${esc(lbl)}</button>`).join('')}
        </div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const fb = box.querySelector('.vu-gfb');
      box.querySelectorAll('[data-k]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ok = btn.getAttribute('data-k') === r.ans;
          fbx(fb, ok, (ok ? '<b>Bien vu !</b> ' : '<b>Pas tout à fait.</b> ') + esc(r.why));
          if (ok) {
            box.querySelectorAll('[data-k]').forEach(b => (b.disabled = true));
            next();
          }
        });
      });
    }, solve, opts.intro || 'Compare la bannière réseau et le relevé authentifié pour qualifier chaque alerte.');
  };

  // 3. Chef d'orchestre des anneaux de déploiement
  G.GAMES.ringPlanner = (el, opts = {}, solve = () => {}) => {
    const items = opts.items || [
      { id: 'adm-ql01', label: 'adm-ql01 (Poste admin Quentin)', ring: 'Pilote', why: 'Poste IT : idéal en Pilote pour détecter tôt une régression.' },
      { id: 'caisse01', label: 'caisse01 (Caisse boutique test)', ring: 'Limité', why: 'Un poste métier représentatif en Limité valide les périphériques boutique avant le stade.' },
      { id: 'vente01', label: 'vente01 (Billetterie stade)', ring: 'Général', why: 'Poste critique de billetterie : déployé uniquement en Général après validation Pilote + Limité.' },
      { id: 'SRV-NPS01', label: 'SRV-NPS01 (Serveur RADIUS/WSUS)', ring: 'Général', why: 'Serveur d’infrastructure critique : déployé en dernière vague avec fenêtre contrôlée.' }
    ];
    const rings = ['Pilote', 'Limité', 'Général'];
    const choiceMap = {};

    function render() {
      el.innerHTML = `<div class="vu-game">
        <p class="vu-gprompt">Affecte chaque machine Windows à l’anneau de déploiement adapté, puis valide le plan.</p>
        <div class="vu-ringlist">
          ${items.map(it => `<div class="vu-ringrow">
            <span><strong>${esc(it.id)}</strong> <small>${esc(it.label)}</small></span>
            <div class="vu-gchoices">
              ${rings.map(r => `<button type="button" class="vu-btn ${choiceMap[it.id] === r ? 'vu-primary' : 'vu-ghost'}" data-host="${esc(it.id)}" data-ring="${r}">${r}</button>`).join('')}
            </div>
          </div>`).join('')}
        </div>
        <div class="vu-gactions"><button type="button" class="vu-btn vu-primary" data-check="1">Valider la répartition</button></div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;

      el.querySelectorAll('[data-host]').forEach(btn => {
        btn.addEventListener('click', () => {
          choiceMap[btn.getAttribute('data-host')] = btn.getAttribute('data-ring');
          render();
        });
      });

      el.querySelector('[data-check]').addEventListener('click', () => {
        const fb = el.querySelector('.vu-gfb');
        const missing = items.filter(it => !choiceMap[it.id]);
        if (missing.length) {
          fbx(fb, false, 'Affecte un anneau à chaque machine avant de valider.');
          return;
        }
        const wrong = items.filter(it => choiceMap[it.id] !== it.ring);
        if (!wrong.length) {
          fbx(fb, true, '<b>Parfait !</b> Les postes IT essuient les plâtres (Pilote), puis un échantillon métier (Limité), avant la billetterie et les serveurs critiques (Général).');
          solve();
        } else {
          fbx(fb, false, `<b>À ajuster :</b> ${esc(wrong[0].id)} — ${esc(wrong[0].why)}`);
        }
      });
    }
    render();
  };

  // 4. Commission des dérogations (Exceptions & Mesures compensatoires)
  G.GAMES.waiverAudit = (el, opts = {}, solve = () => {}) => {
    const rounds = opts.rounds || [
      {
        title: 'archive01 — Gel comptable 7 jours',
        control: 'Isolement du segment VLAN archives (vérifié)',
        duration: '168 heures (7 jours)',
        reason: 'Clôture comptable en cours, fenêtre de redémarrage planifiée lundi prochain.',
        ans: 'approve',
        why: 'La mesure compensatoire est appliquée ET vérifiée, la durée est bornée (7 j) et le motif métier est précis : la dérogation est recevable.'
      },
      {
        title: 'web01 — Portail billetterie Internet (KEV)',
        control: 'Aucune mesure compensatoire',
        duration: '720 heures (30 jours)',
        reason: 'L’équipe manque de temps cette semaine.',
        ans: 'reject',
        why: 'Refus immédiat : pas de mesure compensatoire vérifiée sur un actif exposé Internet touché par une faille KEV.'
      },
      {
        title: 'sync01 — Connecteur boutique (Zero-day)',
        control: 'Restriction des accès IP (NON vérifiée)',
        duration: '72 heures (3 jours)',
        reason: 'En attente du correctif éditeur.',
        ans: 'reject',
        why: 'Une mesure compensatoire déclarée mais non vérifiée ne suffit pas : il faut d’abord tester et prouver que le blocage fonctionne.'
      }
    ];

    play(el, rounds, (r, box, next) => {
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><strong>${esc(r.title)}</strong></div>
          <ul class="vu-glist">
            <li><b>Mesure compensatoire :</b> ${esc(r.control)}</li>
            <li><b>Durée demandée :</b> ${esc(r.duration)}</li>
            <li><b>Motif :</b> ${esc(r.reason)}</li>
          </ul>
        </div>
        <div class="vu-gchoices">
          <button type="button" class="vu-btn vu-primary" data-dec="approve">Approuver la dérogation</button>
          <button type="button" class="vu-btn vu-ghost" data-dec="reject">Refuser la demande</button>
        </div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const fb = box.querySelector('.vu-gfb');
      box.querySelectorAll('[data-dec]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ok = btn.getAttribute('data-dec') === r.ans;
          fbx(fb, ok, (ok ? '<b>Bonne décision !</b> ' : '<b>Erreur de gouvernance.</b> ') + esc(r.why));
          if (ok) {
            box.querySelectorAll('[data-dec]').forEach(b => (b.disabled = true));
            next();
          }
        });
      });
    }, solve, opts.intro || 'En tant que responsable sécurité, décide si chaque demande de dérogation respecte les règles Aurora.');
  };

  // 5. Chrono Zero-Day (Réponse séquencée sur sync01)
  G.GAMES.zeroDayClock = (el, opts = {}, solve = () => {}) => {
    const rounds = opts.rounds || [
      {
        stage: 'T + 0 min · Alerte CERT-FR (CERTFR-ALE)',
        ctx: 'Une faille critique zero-day est exploitée activement sur le composant aurora-sync exposé sur Internet (sync01). Aucun correctif éditeur n’existe.',
        choices: [
          'Attendre le Patch Tuesday du mois prochain',
          'Déclarer l’incident à l’astreinte et appliquer une mesure compensatoire immédiate',
          'Classer le dossier en faux positif car le scan externe est incertain'
        ],
        a: 1,
        why: 'Face à un zero-day exposé Internet, on saisit immédiatement l’astreinte et on contient l’exposition sans attendre le correctif.'
      },
      {
        stage: 'T + 45 min · Confinement appliqué',
        ctx: 'Tu as configuré une restriction d’accès sur sync01 pour bloquer l’interface vulnérable depuis Internet.',
        choices: [
          'Clore le dossier immédiatement',
          'Vérifier effectivement que la restriction bloque l’accès non autorisé et surveiller le bulletin éditeur',
          'Désactiver la supervision pour éviter les alertes'
        ],
        a: 1,
        why: 'Une mesure compensatoire non vérifiée est un faux sentiment de sécurité. Le dossier reste suivi jusqu’à la sortie du correctif.'
      },
      {
        stage: 'T + 18 h · Correctif éditeur publié',
        ctx: 'L’éditeur publie la révision corrigée. Tu installes le paquet et relances le service sur sync01.',
        choices: [
          'Exécuter la recette métier, lancer un scan authentifié frais, puis clore le dossier',
          'Supprimer le ticket sans rescanner',
          'Laisser la dérogation expirer seule'
        ],
        a: 0,
        why: 'La clôture opposable exige trois preuves : version active corrigée, recette métier réussie et scan authentifié frais.'
      }
    ];

    play(el, rounds, (r, box, next) => {
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><span class="vu-tag vu-red">${esc(r.stage)}</span></div>
          <p>${esc(r.ctx)}</p>
        </div>
        <div class="vu-gchoices vu-gcol">
          ${r.choices.map((c, i) => `<button type="button" class="vu-btn vu-gopt" data-i="${i}">${esc(c)}</button>`).join('')}
        </div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const fb = box.querySelector('.vu-gfb');
      box.querySelectorAll('[data-i]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ok = Number(btn.getAttribute('data-i')) === r.a;
          fbx(fb, ok, (ok ? '<b>Réflexe exact !</b> ' : '<b>Mauvaise décision.</b> ') + esc(r.why));
          if (ok) {
            box.querySelectorAll('[data-i]').forEach(b => (b.disabled = true));
            next();
          }
        });
      });
    }, solve, opts.intro || 'Pilote la cellule de crise zero-day étape par étape sur sync01.');
  };

  // 6. Pilote SLA & MTTR (Arbitrages d'indicateurs en comité)
  G.GAMES.slaImpact = (el, opts = {}, solve = () => {}) => {
    const rounds = opts.rounds || [
      {
        metric: 'Couverture authentifiée : 62 % → 96 % | Vulnérabilités ouvertes : +18',
        ctx: 'Après avoir autorisé les connecteurs sur les bornes du stade et les serveurs de supervision, le nombre total de vulnérabilités ouvertes bondit.',
        choices: [
          'C’est une régression de sécurité majeure due aux nouveaux connecteurs',
          'C’est une amélioration de visibilité : on découvre la dette réelle auparavant masquée',
          'Il faut désactiver les scans authentifiés pour revenir au chiffre précédent'
        ],
        a: 1,
        why: 'Augmenter la couverture authentifiée révèle les failles qui existaient déjà sur les actifs aveugles. C’est la première étape indispensable.'
      },
      {
        metric: 'Dossier R101 détecté lundi 08 h · Ticket créé mercredi 08 h · SLA P1 = 24 h',
        ctx: 'L’équipe demande pourquoi R101 apparaît déjà en retard de 24 h alors que le ticket vient tout juste d’être ouvert.',
        choices: [
          'Parce que le chronomètre SLA démarre à la première détection, jamais à l’ouverture du ticket',
          'Parce que le serveur de temps NTP est déréglé',
          'Parce que les tickets P1 expirent toujours à minuit'
        ],
        a: 0,
        why: 'L’exposition au risque débute dès la détection. Faire partir le SLA à la création du ticket masquerait le temps réel de remédiation.'
      },
      {
        metric: 'Rapport initial (Lundi) : 50 % couverture, 10 ouverts · Rapport final (Vendredi) : 92 % couverture, 4 ouverts',
        ctx: 'Karim souhaite présenter cette progression au COMEX et à l’auditeur ISO 27001.',
        choices: [
          'Copier-coller une capture d’écran du tableau de bord vivant sans date',
          'Utiliser la comparaison de deux rapports figés sur le même périmètre (Parc) + export CSV sécurisé',
          'Supprimer le rapport de lundi pour ne montrer que vendredi'
        ],
        a: 1,
        why: 'Deux rapports figés sur le même périmètre prouvent objectivement la réduction du risque et le respect de la mesure ISO 27001 A.8.8.'
      }
    ];

    play(el, rounds, (r, box, next) => {
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><span class="vu-tag vu-blue">${esc(r.metric)}</span></div>
          <p>${esc(r.ctx)}</p>
        </div>
        <div class="vu-gchoices vu-gcol">
          ${r.choices.map((c, i) => `<button type="button" class="vu-btn vu-gopt" data-i="${i}">${esc(c)}</button>`).join('')}
        </div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const fb = box.querySelector('.vu-gfb');
      box.querySelectorAll('[data-i]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ok = Number(btn.getAttribute('data-i')) === r.a;
          fbx(fb, ok, (ok ? '<b>Analyse exacte !</b> ' : '<b>Interprétation erronée.</b> ') + esc(r.why));
          if (ok) {
            box.querySelectorAll('[data-i]').forEach(b => (b.disabled = true));
            next();
          }
        });
      });
    }, solve, opts.intro || 'Interprète chaque indicateur de pilotage comme un responsable d’infrastructure en comité sécurité.');
  };

  // 7. Construire un vecteur CVSS v3.1 (métriques de base, formule officielle du FIRST, portée inchangée)
  G.GAMES.cvssMetrics = (el, opts = {}, solve = () => {}) => {
    const M = [
      ['AV', 'Vecteur d’attaque (AV) : d’où part l’attaquant ?', [['N', 'Réseau, Internet compris', 0.85], ['A', 'Même segment réseau', 0.62], ['L', 'Sur la machine', 0.55], ['P', 'Contact physique', 0.2]]],
      ['AC', 'Complexité (AC) : faut-il des conditions rares ?', [['L', 'Faible, ça marche à tous les coups', 0.77], ['H', 'Élevée, conditions rares', 0.44]]],
      ['PR', 'Privilèges requis (PR) : faut-il un compte ?', [['N', 'Aucun compte', 0.85], ['L', 'Compte standard', 0.62], ['H', 'Compte administrateur', 0.27]]],
      ['UI', 'Interaction utilisateur (UI) : une victime doit-elle agir ?', [['N', 'Aucune', 0.85], ['R', 'Oui, un clic ou une ouverture', 0.62]]],
      ['C', 'Confidentialité (C) : que peut-il lire ?', [['H', 'Tout', 0.56], ['L', 'Une partie', 0.22], ['N', 'Rien', 0]]],
      ['I', 'Intégrité (I) : que peut-il modifier ?', [['H', 'Tout', 0.56], ['L', 'Une partie', 0.22], ['N', 'Rien', 0]]],
      ['A', 'Disponibilité (A) : peut-il arrêter le service ?', [['H', 'Totalement', 0.56], ['L', 'Il le ralentit', 0.22], ['N', 'Non', 0]]]
    ];
    const rounds = opts.rounds || [
      {
        title: 'web01 — portail de billetterie',
        ctx: 'Depuis Internet, un attaquant envoie une requête piégée au portail, sans aucun compte et sans qu’un utilisateur ait à cliquer. L’attaque réussit à tous les coups : il lit et modifie toutes les réservations et peut arrêter le site.',
        want: { AV: 'N', AC: 'L', PR: 'N', UI: 'N', C: 'H', I: 'H', A: 'H' },
        why: 'Attaque à distance, sans compte ni victime, avec un impact total : 9,8, la note des failles les plus graves. C’est le profil de Log4Shell (10,0, avec une portée élargie).'
      },
      {
        title: 'adm-ql01 — poste d’un administrateur',
        ctx: 'Le code malveillant se déclenche quand Quentin ouvre une pièce jointe piégée sur son poste : l’attaquant n’a besoin d’aucun compte, mais il lui faut ce geste de la victime. Le code s’exécute alors sur la machine elle-même et peut tout lire, tout modifier et bloquer le poste.',
        want: { AV: 'L', AC: 'L', PR: 'N', UI: 'R', C: 'H', I: 'H', A: 'H' },
        why: 'Le fichier est exécuté sur le poste : vecteur Local, et il faut l’ouverture par Quentin (UI:R). L’impact reste total, mais ces deux freins ramènent la note à 7,8 (élevée).'
      },
      {
        title: 'archive01 — serveur d’archives',
        ctx: 'Seul un employé branché sur le même segment réseau que le serveur, avec un compte standard, peut le faire planter, à tous les coups et sans l’aide de personne. Il ne lit ni ne modifie aucune donnée.',
        want: { AV: 'A', AC: 'L', PR: 'L', UI: 'N', C: 'N', I: 'N', A: 'H' },
        why: 'Segment voisin (AV:A), compte requis (PR:L), et seule la disponibilité est touchée : 5,7, une gravité moyenne.'
      }
    ];
    const W = Object.fromEntries(M.map(([k, , vals]) => [k, Object.fromEntries(vals.map(v => [v[0], v[2]]))]));
    const up = x => Math.ceil(Math.round(x * 100000) / 10000) / 10;
    const score = v => {
      const iss = 1 - (1 - W.C[v.C]) * (1 - W.I[v.I]) * (1 - W.A[v.A]);
      const imp = 6.42 * iss;
      if (imp <= 0) return 0;
      const ex = 8.22 * W.AV[v.AV] * W.AC[v.AC] * W.PR[v.PR] * W.UI[v.UI];
      return up(Math.min(imp + ex, 10));
    };
    const band = s => s === 0 ? ['Aucune', 'vu-neutral'] : s < 4 ? ['Faible', 'vu-green'] : s < 7 ? ['Moyenne', 'vu-amber'] : s < 9 ? ['Élevée', 'vu-red'] : ['Critique', 'vu-red'];
    const fr = n => n.toFixed(1).replace('.', ',');

    play(el, rounds, (r, box, next) => {
      const v = { AV: 'P', AC: 'H', PR: 'H', UI: 'R', C: 'N', I: 'N', A: 'N' };
      box.innerHTML = `<div class="vu-game">
        <div class="vu-gcard">
          <div class="vu-ghead"><strong>${esc(r.title)}</strong></div>
          <p style="margin:0">${esc(r.ctx)}</p>
        </div>
        <div class="vu-cvm">${M.map(([k, label, vals]) => `<div class="vu-cvm-row" data-row="${k}">
          <span class="vu-cvm-lab">${esc(label)}</span>
          <span class="vu-cvm-seg" role="group" aria-label="${esc(label)}">${vals.map(([c, t]) => `<button type="button" class="vu-segbtn" data-m="${k}" data-v="${c}" aria-pressed="false"><b>${c}</b> ${esc(t)}</button>`).join('')}</span>
        </div>`).join('')}</div>
        <div class="vu-gcard vu-cvm-out" aria-live="polite"></div>
        <div class="vu-gchoices"><button type="button" class="vu-btn vu-primary" data-check="1">Vérifier mon vecteur</button></div>
        <div class="vu-gfb" aria-live="polite"></div>
      </div>`;
      const out = box.querySelector('.vu-cvm-out');
      const fb = box.querySelector('.vu-gfb');
      const paint = () => {
        box.querySelectorAll('[data-m]').forEach(b => {
          const on = v[b.dataset.m] === b.dataset.v;
          b.classList.toggle('vu-on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        const s = score(v); const [bl, bc] = band(s);
        out.innerHTML = `<code>CVSS:3.1/AV:${v.AV}/AC:${v.AC}/PR:${v.PR}/UI:${v.UI}/S:U/C:${v.C}/I:${v.I}/A:${v.A}</code><div style="margin-top:6px">Score de base : <b>${fr(s)}</b> / 10 <span class="vu-tag ${bc}">${bl}</span></div>`;
      };
      box.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => {
        v[b.dataset.m] = b.dataset.v;
        box.querySelectorAll('.vu-cvm-row').forEach(row => row.classList.remove('vu-cvm-bad'));
        paint();
      }));
      box.querySelector('[data-check]').addEventListener('click', () => {
        const bad = M.filter(([k]) => v[k] !== r.want[k]).map(([k]) => k);
        box.querySelectorAll('.vu-cvm-row').forEach(row => row.classList.toggle('vu-cvm-bad', bad.includes(row.dataset.row)));
        if (!bad.length) {
          fbx(fb, true, '<b>Vecteur exact !</b> ' + esc(r.why));
          box.querySelectorAll('button').forEach(b => (b.disabled = true));
          next();
        } else {
          fbx(fb, false, `<b>${bad.length} métrique${bad.length > 1 ? 's' : ''} à revoir</b> (encadrée${bad.length > 1 ? 's' : ''} en rouge) : relis le scénario, mot par mot.`);
        }
      });
      paint();
    }, solve, opts.intro || 'Traduis chaque scénario en métriques CVSS : le score de base se calcule en direct avec la formule officielle v3.1.');
  };
})(typeof window !== 'undefined' ? window : globalThis);
