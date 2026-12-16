(function (G) {
  "use strict";
  const B = G.BKP,
    E = G.ENGINE;
  const objective = (t, c) => ({ t, c });
  const source = (L, id) => L.jobs[id];
  const points = (L, id, repo = "local") =>
    L.points.filter((p) => p.job === id && p.repo === repo && !B.reason(L, p));
  const coherent = (L, id) => points(L, id).find((p) => p.consistent && p.key);
  const validated = (L, id, object, target) =>
    L.tests.find(
      (t) =>
        t.job === id &&
        t.object === object &&
        t.target === target &&
        t.passed &&
        t.reviewer === B.sources[id].owner,
    );
  const evidence = (L, id, object, target) =>
    L.reports.find(
      (r) =>
        r.job === id &&
        r.object === object &&
        r.target === target &&
        r.passed &&
        r.scan === "Sans détection" &&
        r.chain.length &&
        L.tests.some((t) => t.id === r.test && t.passed),
    );
  function configure(L, id, patch = {}) {
    B.config(L, id, {
      method: B.sources[id].method,
      enabled: true,
      crypto: true,
      repo: "local",
      copy: "",
      interval: 1440,
      mode: "Complète",
      cbt: false,
      log: 0,
      ...patch,
    });
  }
  function prove(L, p, object, target) {
    B.verify(L, p.id);
    B.scan(L, p.id);
    const test = B.restore(L, p.id, object, target);
    B.accept(L, test.id, B.sources[p.job].owner);
    return test;
  }
  function protect(L, id, days) {
    B.setRepo(L, id, {
      mode: id === "local" ? "Linux" : "Compliance",
      days,
      online: true,
    });
  }
  const solutions = {
    1: [
      'export S3_ENDPOINT=https://s3-paris.aurora.local',
      'export S3_BUCKET=aurora-backup-paris',
      'aws s3api get-bucket-versioning --bucket "$S3_BUCKET" --endpoint-url "$S3_ENDPOINT"',
      'aws s3api get-object-lock-configuration --bucket "$S3_BUCKET" --endpoint-url "$S3_ENDPOINT"',
      `aws s3api put-object-lock-configuration --bucket "$S3_BUCKET" --endpoint-url "$S3_ENDPOINT" --object-lock-configuration '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"COMPLIANCE","Days":14}}}'`,
      'aws s3api get-object-lock-configuration --bucket "$S3_BUCKET" --endpoint-url "$S3_ENDPOINT"',
      'df -h /srv/vault',
      'vaultctl configure files --enable --encrypt --method VSS --mode Complète --interval 1440 --repository local --copy cloud',
      'vaultctl jobs',
      'vaultctl run files',
      'aws s3 ls "s3://$S3_BUCKET" --endpoint-url "$S3_ENDPOINT"',
      'aws s3api list-object-versions --bucket "$S3_BUCKET" --endpoint-url "$S3_ENDPOINT"',
      'aws s3api get-object-retention --bucket "$S3_BUCKET" --key P6.backup --version-id v-P6 --endpoint-url "$S3_ENDPOINT"',
      'vaultctl verify --latest files cloud',
      'vaultctl scan --latest files cloud',
      'journalctl -u vault-agent -n 8 --no-pager',
    ],
    2: [
      'date -u',
      'findmnt /srv/vault',
      'df -hT /srv/vault',
      'vaultctl configure sql --enable --encrypt --method SQL --mode Incrémentale --interval 60 --cycle 6 --cbt --log-interval 15',
      'vaultctl run sql',
      'vaultctl advance 120',
      'vaultctl verify --latest sql local',
      'vaultctl scan --latest sql local',
      'mkdir -p ~/audit-sql',
      'cd ~/audit-sql',
      'vaultctl list > points.txt',
      'journalctl -u vault-agent -n 14 --no-pager > agent.log',
      'grep -F SQL01 agent.log',
      'sha256sum points.txt agent.log > SHA256SUMS',
      'sha256sum -c SHA256SUMS',
      'ls -lh',
      'sudo du -sh /srv/vault',
    ],
    3: [
      'lsblk -f',
      'cat /etc/fstab',
      'sudo mount /srv/vault',
      'findmnt /srv/vault',
      'mount',
      'sudo xfs_info /srv/vault',
      'df -hT /srv/vault',
      'sudo useradd -r -U -s /usr/sbin/nologin vault',
      'sudo passwd -l vault',
      'id vault',
      'sudo chown vault:vault /srv/vault',
      'sudo chmod 700 /srv/vault',
      'stat -c "%U:%G %a" /srv/vault',
      'sudo timedatectl set-ntp true',
      'timedatectl status',
      'sudo ss -tlnp',
      'sudo systemctl disable --now sshd',
      'sudo ss -tlnp',
      'sudo ufw default deny incoming',
      'sudo ufw allow from 10.40.8.10 to any port 22 proto tcp',
      'sudo ufw allow from 10.40.8.0/24 to any port 7443 proto tcp',
      'sudo ufw --force enable',
      'sudo ufw status verbose',
      'sudo systemctl start sshd',
      'sudo ss -tlnp',
      'sudo systemctl stop sshd',
      'sudo systemctl enable --now vault-agent',
      'systemctl is-enabled vault-agent',
      'sudo touch /srv/vault/maintenance.txt',
      'sudo chattr +i /srv/vault/maintenance.txt',
      'sudo lsattr /srv/vault/maintenance.txt',
      'sudo rm /srv/vault/maintenance.txt || true',
      'sudo vaultctl lock 21',
      'vaultctl run ad',
      'vaultctl verify --latest ad local',
      'sudo lsattr /srv/vault',
      'sudo du -sh /srv/vault',
    ],
    4: [
      'vaultctl set-policy 14 4 12 3',
      'vaultctl key escrow K1',
      'vaultctl key test K1',
      'vaultctl key rotate',
      'vaultctl key escrow K2',
      'vaultctl key test K2',
      'vaultctl run files',
      'vaultctl media tape online',
      'vaultctl copy --latest files local tape',
      'vaultctl verify --latest files tape',
      'vaultctl scan --latest files tape',
      'vaultctl media tape offline',
      'mkdir -p ~/audit-daf ~/audit-daf/restaure',
      'cd ~/audit-daf',
      'cd ~/daf',
      'sha256sum budget.csv > ~/audit-daf/budget.sha256',
      'cd ~/audit-daf',
      'tar -cf daf.tar -C ~/daf budget.csv notes.txt',
      'tar -tf daf.tar',
      'tar -xf daf.tar -C restaure budget.csv',
      'cd restaure',
      'sha256sum -c ../budget.sha256',
      'cmp ~/daf/budget.csv budget.csv',
      'cat budget.csv',
      'ls -l',
    ],
  };
  function shell(L, lines) {
    const session = E.session(L, "repo01");
    for (const line of lines) {
      const result = E.exec(session, line);
      if (session.status) throw Error(line + " · " + result.out);
    }
  }
  function mission(
    n,
    title,
    mins,
    brief,
    setup,
    objectives,
    hints,
    solutionSteps,
    solve,
  ) {
    return {
      id: "backup-" + n,
      n,
      title,
      level: n < 3 ? "Fondation" : n < 6 ? "Intermédiaire" : "Avancé",
      mins,
      brief,
      routers: { repo01: {} },
      consoles: ["backup"],
      firstWindow: n === 3 ? "t:repo01" : "c:backup",
      setup,
      objectives,
      hints,
      solutionSteps,
      ...(solutions[n] ? { solution: { repo01: solutions[n].join("\n") } } : {}),
      solve,
    };
  }
  G.LABS = [
    mission(
      1,
      "Les deux chemins du budget",
      15,
      `<p>Léa prépare la clôture de la DAF. La baie du siège contient les fichiers de travail et leurs instantanés. Karim veut savoir ce qui restera si tout le local technique disparaît.</p>
<p>Crée une protection de <b>SRV-FICHIERS01</b>. Le contrat de cette première nuit prévoit une image complète quotidienne avec VSS, chiffrée, vers le coffre Linux et une seconde écriture automatique sur le dépôt objet de Paris. Active une protection <b>Compliance de 14 jours au minimum</b> sur la destination distante avant la collecte.</p>
<p>La preuve immédiate est la relecture du point distant, suivie de son analyse. La recette applicative viendra plus tard. Tu disposes du budget pour deux images de 620 Gio. Les données de production restent en place.</p>
<div class="tip">L’heure est figée. Utilise Exécuter dans la tâche pour matérialiser les deux copies sans attendre demain. Au terminal, la CLI AWS cible le service S3 compatible <code>https://s3-paris.aurora.local</code>, bucket <code>aurora-backup-paris</code>. Relève la version effectivement écrite avec <code>list-object-versions</code>.</div>`,
      (L) => {
        B.entry(L, "Demande", "DAF · clôture annuelle, vérifier la perte du siège");
      },
      [
        objective(
          "Activer SRV-FICHIERS01 en complète toutes les 1 440 minutes avec VSS.",
          (L) => {
            let j = source(L, "files");
            return (
              j.enabled &&
              j.interval === 1440 &&
              j.method === "VSS" &&
              j.mode === "Complète"
            );
          },
        ),
        objective(
          "Chiffrer la tâche et programmer le trajet Coffre Linux → Objet distant.",
          (L) => {
            let j = source(L, "files");
            return j.crypto && j.repo === "local" && j.copy === "cloud";
          },
        ),
        objective(
          "Configurer Compliance pour au moins 14 jours sur le stockage objet en ligne.",
          (L) => {
            let r = L.repo.cloud;
            return r.online && r.mode === "Compliance" && r.days >= 14;
          },
        ),
        objective(
          "Produire une image complète locale cohérente et sa copie distante autonome chiffrée, protégée au moins 14 jours à l’écriture.",
          (L) =>
            points(L, "files", "cloud").some(
              (p) =>
                p.full &&
                p.key &&
                p.consistent &&
                p.mode === "Compliance" &&
                p.until - p.time >= 14 * B.day &&
                B.locked(L, p) &&
                points(L, "files").some(
                  (q) => q.id === p.origin && q.full && q.key === p.key && q.consistent,
                ),
            ),
        ),
        objective(
          "Vérifier et analyser sans alerte une copie distante sous Compliance issue du coffre local.",
          (L) =>
            points(L, "files", "cloud").some(
              (p) =>
                p.verified &&
                p.scan === "Sans détection" &&
                p.mode === "Compliance" &&
                B.locked(L, p) &&
                p.key &&
                p.consistent &&
                B.getPoint(L, p.origin)?.repo === "local",
            ),
        ),
      ],
      [
        "Commence par la destination. Au terminal, consulte le versionnement et la configuration avec <code>aws s3api</code>. Un réglage de rétention par défaut ne protège pas rétroactivement les versions déjà écrites. Ouvre Dépôts et repère le support S3.",
        "Le mode Governance accepte une dérogation privilégiée. La DAF exige la contrainte plus forte. La durée du dépôt se règle en jours, la période des tâches en minutes.",
        "Dans Tâches, distingue le dépôt principal et la copie. Si le résumé indique Crash, l’agent ne coordonnera pas le gel des écritures avec Windows. Vérifie aussi la case de chiffrement.",
        "Enregistre puis exécute. Dans Points, choisis la ligne Objet distant de type Copie autonome. Vérifier relit la chaîne. Analyser cherche un signal de contamination. Il faut les deux verdicts sur le même point.",
      ],
      [
        "Dans Dépôts, ouvre Objet distant. Choisis Compliance, durée 14 jours, conserve la connexion active puis enregistre.",
        "Ouvre Tâches → SRV-FICHIERS01. Active la collecte et le chiffrement, choisis Complète, VSS et 1 440 minutes.",
        "Indique Coffre Linux comme dépôt principal et Objet distant comme copie automatique. Enregistre puis clique sur Exécuter.",
        "Dans Exécutions, vérifie que les deux identifiants sont présents. Un résultat Partiel impose de corriger la destination et de refaire une exécution.",
        "Dans Points, ouvre la copie autonome sur Objet distant. Vérifie la chaîne puis lance Analyser. Contrôle le verdict Sans détection et la date de fin du verrou.",
      ],
      (L) => {
        protect(L, "cloud", 14);
        configure(L, "files", { copy: "cloud" });
        B.run(L, "files");
        const p = B.latest(L, "files", "cloud");
        B.verify(L, p.id);
        B.scan(L, p.id);
      },
    ),
    mission(
      2,
      "Une chaîne pour la billetterie",
      20,
      `<p>Sofiane a mesuré 240 Gio sur SQL01. En période de vente, il refuse de relire ce volume toutes les heures. Il veut une chaîne locale de six points au maximum avant de refaire une complète, avec suivi des blocs modifiés et traitement SQL.</p>
<p>Programme une <b>incrémentale chiffrée toutes les 60 minutes</b>, cycle de 6, et une demande de sauvegarde des journaux toutes les 15 minutes. Produis une base et deux incréments espacés d’au moins une heure chacun. Vérifie la chaîne du troisième point et analyse-la.</p>
<p>Au terminal, conserve un relevé de points et un extrait du journal, puis calcule et vérifie leur manifeste d’empreintes. La console représente les journaux par leur paramètre de collecte. Elle ne simule ni les LSN ni une récupération à la seconde. Ne présente pas le réglage de 15 minutes comme une mesure de perte réelle.</p>`,
      (L) => {
        B.entry(
          L,
          "Inventaire",
          "SQL01 · modèle de récupération complet, première sauvegarde à établir",
        );
      },
      [
        objective(
          "Planifier SQL01 vers le coffre Linux toutes les 60 minutes en incrémentale, cycle 6.",
          (L) => {
            let j = L.jobs.sql;
            return (
              j.enabled &&
              j.repo === "local" &&
              j.interval === 60 &&
              j.mode === "Incrémentale" &&
              j.cycle === 6
            );
          },
        ),
        objective(
          "Activer CBT, chiffrement et méthode SQL avec journaux toutes les 15 minutes.",
          (L) => {
            let j = L.jobs.sql;
            return j.cbt && j.crypto && j.method === "SQL" && j.log === 15;
          },
        ),
        objective(
          "Établir une base complète SQL de 240 Gio chiffrée et cohérente avec le bon intervalle de journal.",
          (L) =>
            points(L, "sql").some(
              (p) =>
                p.type === "Complète" &&
                p.size === 240 &&
                p.key &&
                p.consistent &&
                p.log === 15,
            ),
        ),
        objective(
          "Obtenir une chaîne complète puis deux incréments de 6 Gio, espacés d’au moins 60 minutes, avec lecture réduite.",
          (L) => points(L, "sql").some((p) => sqlChain(L, p)),
        ),
        objective("Relire et analyser sans alerte cette chaîne de trois points.", (L) =>
          points(L, "sql").some(
            (p) => sqlChain(L, p) && p.verified && p.scan === "Sans détection",
          ),
        ),
      ],
      [
        "Le premier passage d’une tâche incrémentale sans base produit une complète. Inutile de programmer deux tâches concurrentes sur SQL01.",
        "La méthode de cohérence et le type de sauvegarde sont deux champs différents. Les journaux exigent la méthode SQL. Le suivi des blocs réduit la lecture à la source.",
        "Lance le premier passage immédiatement après enregistrement. L’horloge peut ensuite franchir plusieurs échéances. Deux clics immédiats sur Exécuter créeraient des points au même instant.",
        "Avance de 120 minutes dans Horloge ou avec <code>vaultctl advance 120</code>, puis ouvre dans Points le dernier incrément local. L’arbre doit comporter trois lignes dont deux lectures à 6 Gio. Utilise Vérifier et Analyser sur ce dernier point.",
      ],
      [
        "Ouvre Tâches → SQL01 · Billetterie. Active la tâche, choisis Incrémentale, cycle 6, toutes les 60 minutes, avec Coffre Linux et sans copie.",
        "Choisis SQL, renseigne 15 minutes pour les journaux et active CBT ainsi que le chiffrement. Enregistre.",
        "Clique sur Exécuter pour la base. Si tu as déjà des points, utilise la commande Complète forcée avant de relancer le cycle.",
        "Ouvre Horloge, saisis 120 minutes et avance. Dans Exécutions, compare les lectures de 240, 6 et 6 Gio et les dates UTC.",
        "Ouvre le dernier incrément dans Points. Vérifie la présence de la complète et des deux incréments, puis clique sur Vérifier et Analyser.",
      ],
      (L) => {
        configure(L, "sql", {
          interval: 60,
          mode: "Incrémentale",
          cycle: 6,
          cbt: true,
          log: 15,
        });
        B.run(L, "sql", "Complète");
        B.advance(L, 120);
        const p = B.latest(L, "sql", "local");
        B.verify(L, p.id);
        B.scan(L, p.id);
      },
    ),
    mission(
      3,
      "Fermer le dépôt sans perdre la main",
      22,
      `<p>Quentin intervient sur <b>repo01</b> depuis une console locale de maintenance indépendante de SSH. Le volume dédié est préformaté en XFS avec reflink et attend son montage. L’agent est arrêté, sa relance au démarrage a été oubliée, le répertoire appartient à root et la synchronisation du temps est coupée.</p>
<p>Rétablis le service en réservant <code>/srv/vault</code> au compte et au groupe <code>vault</code> avec le mode <code>700</code>. Rétablis l’heure synchronisée. Coupe SSH, limite son accès au bastion 10.40.8.10 avec UFW, puis démarre-le temporairement pour le contrôle d’écoute. Arrête-le à nouveau et laisse son démarrage automatique désactivé. Préserve l’accès de l’agent sur TCP 7443 depuis 10.40.8.0/24. Active ensuite le verrou Linux de <b>21 jours au moins</b>.</p>
<p>Une tâche de sauvegarde de SRV-AD01 est déjà préparée. Exécute-la après durcissement et relis le résultat. Cette politique de laboratoire complète les contrôles d’administration indépendants. Les seules permissions Unix ne constituent pas une garantie WORM.</p>`,
      (L) => {
        Object.assign(L.host, {
          service: false, boot: false, sync: false, mounted: false, vaultAccount: false,
        });
        configure(L, "ad");
        B.entry(L, "Maintenance", "Console locale active · accès de secours validé");
      },
      [
        objective(
          "Monter le volume dédié et réserver /srv/vault à vault:vault en mode 700.",
          (L) =>
            L.host.mounted &&
            L.host.owner === "vault" &&
            L.host.group === "vault" &&
            L.host.mode === "700",
        ),
        objective(
          "Restreindre le compte système et exercer l’accès SSH temporaire depuis le bastion.",
          (L) => B.maintenanceReady(L) && L.host.maintenanceSsh === true,
        ),
        objective(
          "Poser l’attribut immuable sur le fichier témoin de maintenance.",
          (L) => L.host.mounted && L.files["/srv/vault/maintenance.txt"]?.immutable === true,
        ),
        objective(
          "Démarrer vault-agent et activer son démarrage automatique.",
          (L) => L.host.service && L.host.boot,
        ),
        objective(
          "Réactiver la synchronisation du temps et désactiver SSH maintenant et au démarrage.",
          (L) => L.host.sync && !L.host.ssh && !L.host.sshBoot,
        ),
        objective(
          "Faire accepter au dépôt durci un verrou Linux de 21 jours minimum.",
          (L) =>
            B.hardened(L) && L.repo.local.mode === "Linux" && L.repo.local.days >= 21,
        ),
        objective(
          "Créer et vérifier une sauvegarde locale de l’état système AD chiffrée et verrouillée 21 jours au moins.",
          (L) =>
            points(L, "ad").some(
              (p) =>
                p.method === "État système" &&
                p.key &&
                p.verified &&
                p.mode === "Linux" &&
                B.locked(L, p) &&
                p.until - p.time >= 21 * B.day,
            ),
        ),
      ],
      [
        "Repère le volume avec <code>lsblk -f</code> et lis <code>/etc/fstab</code>. Vérifie ensuite <code>reflink=1</code> avec <code>xfs_info</code>.",
        "Crée vault comme compte système avec son groupe et un shell nologin. Verrouille le mot de passe puis applique propriétaire et mode sur le volume monté.",
        "Coupe SSH depuis la console locale. Avant de le démarrer temporairement, active UFW en refus entrant par défaut et autorise les deux flux définis dans le brief. Contrôle avec <code>ss -tlnp</code>, puis arrête SSH.",
        "Crée le témoin <code>/srv/vault/maintenance.txt</code> puis marque-le avec <code>chattr +i</code>. Pour le verrou de 21 jours, ouvre Dépôts ou consulte <code>man vaultctl</code>.",
      ],
      [
        "Dans Hôte Linux, relève les écarts. Depuis repo01, monte le volume et contrôle le reflink. Crée le compte système, verrouille son mot de passe et corrige les droits.",
        "Depuis la console locale, coupe sshd, configure UFW, démarre sshd pour contrôler son écoute, puis arrête-le. Rétablis NTP et active vault-agent.",
        "Crée maintenance.txt sur le volume, marque-le immuable et relis son attribut avec lsattr.",
        "Dans Dépôts, active le verrou Linux de 21 jours. Exécute la tâche AD puis vérifie son nouveau point dans la console web.",
      ],
      (L) => shell(L, solutions[3]),
    ),
    mission(
      4,
      "La rotation qui reste lisible",
      25,
      `<p>Le contrôle interne exige une conservation glissante de <b>14 jours, 4 semaines, 12 mois et 3 années</b> sur les sauvegardes. Une image DAF chiffrée avec K1 a déjà été collectée. Avant de changer de clé, prouve que le séquestre permet de retrouver K1.</p>
<p>Réalise la rotation et exerce aussi le séquestre de la nouvelle version. Produis une nouvelle image chiffrée, puis dépose une copie autonome de celle-ci sur la bande externe d’Ondalis. Vérifie et analyse cette copie pendant que le lecteur est disponible. Termine en déconnectant la bande.</p>
<p>Termine par une restauration granulaire. Dans la console, restaure <code>DAF/Budget.xlsx</code> dans Dossier alternatif et fais valider l’essai par Léa. Au terminal, utilise <code>tar</code> sur les fichiers témoins de <code>~/daf</code>. Extrais uniquement <code>budget.csv</code> dans <code>~/audit-daf/restaure</code> et compare son empreinte au manifeste de la source. Le lecteur est normalement hors ligne. Le dépôt de bande du simulateur représente un support amovible. Sa déconnexion simule le retrait et la remise au convoyeur. Le registre de transport réel serait signé séparément.</p>`,
      (L) => {
        configure(L, "files");
        B.seed(L, "files", -1440);
        const dir = "/home/quentin/daf";
        L.files[dir] = { dir: true, mode: "700", owner: "quentin", group: "quentin" };
        for (const [name, body] of [
          ["budget.csv", "poste,montant\nbilletterie,24000\n"],
          ["notes.txt", "Brouillon de clôture\n"],
        ]) L.files[dir + "/" + name] = {
          body, size: body.length, mode: "600", owner: "quentin", group: "quentin",
        };
        B.entry(
          L,
          "Rotation",
          "Ancienne version K1 · vérifier le séquestre avant bascule",
        );
      },
      [
        objective(
          "Appliquer la rétention GFS 14 jours, 4 semaines, 12 mois, 3 années.",
          (L) => {
            let p = L.policy;
            return p.daily === 14 && p.weekly === 4 && p.monthly === 12 && p.yearly === 3;
          },
        ),
        objective(
          "Conserver K1 accessible, sous séquestre et testée, avec une ancienne image DAF encore lisible.",
          (L) =>
            keyOK(L, "K1") &&
            points(L, "files").some((p) => p.key === "K1" && p.time < 0),
        ),
        objective(
          "Faire une rotation et tester le séquestre de la nouvelle clé active.",
          (L) => L.key.active !== "K1" && keyOK(L, L.key.active),
        ),
        objective(
          "Créer une complète DAF locale cohérente sous la nouvelle clé active.",
          (L) =>
            L.key.active !== "K1" &&
            points(L, "files").some(
              (p) => p.full && p.consistent && p.key === L.key.active,
            ),
        ),
        objective(
          "Déposer sur bande une copie autonome de cette nouvelle image, vérifiée et analysée sans alerte.",
          (L) => !!offlineCopy(L),
        ),
        objective(
          "Retirer du réseau la bande contrôlée en conservant la copie.",
          (L) => !L.repo.tape.online && !!offlineCopy(L),
        ),
        objective("Restaurer uniquement un fichier DAF vers une cible distincte et valider son contenu.", (L) => {
          const prefix = "/home/quentin/audit-daf/restaure/";
          const source = L.files["/home/quentin/daf/budget.csv"];
          const restored = Object.keys(L.files).filter((path) => path.startsWith(prefix));
          return (source && restored.length === 1 && restored[0] === prefix + "budget.csv" &&
            L.files[restored[0]].body === source.body) ||
            !!validated(L, "files", "DAF/Budget.xlsx", "Dossier alternatif");
        }),
      ],
      [
        "La profondeur de conservation et le verrou répondent à deux questions différentes. Pour l’exercice de restauration au terminal, liste d’abord les membres de l’archive avec <code>tar -tf</code>. Va dans Rétention pour définir le nombre de périodes. La simulation retient des complètes de référence.",
        "Dans Clés, le séquestre et sa vérification sont deux opérations successives. K1 reste nécessaire après rotation. Un test de récupération rétablit aussi la disponibilité si tu as suspendu la version.",
        "La rotation change les futures écritures. Lance une nouvelle complète depuis Tâches. Pour une copie ponctuelle, il est inutile de programmer la bande comme seconde destination permanente.",
        "Connecte Rotation externe dans Dépôts. Depuis le nouveau point local, copie vers ce support. Ouvre la copie pour vérifier et analyser avant de décocher la connexion du lecteur.",
      ],
      [
        "Dans Rétention, saisis respectivement 14, 4, 12 et 3 dans les champs journalier, hebdomadaire, mensuel et annuel. Enregistre sans purger.",
        "Dans Clés, place K1 sous séquestre et teste sa récupération. Lance Rotation, repère la nouvelle version active et répète le séquestre et le test pour celle-ci.",
        "Dans Tâches, lance une complète forcée de SRV-FICHIERS01. Dans Points, ouvre cette image pour contrôler sa version de clé.",
        "Dans Dépôts → Rotation externe, active la connexion et conserve le mode Aucun avec zéro jour. Reviens au nouveau point local, choisis Rotation externe puis Copie autonome.",
        "Ouvre le point sur bande. Clique sur Vérifier et Analyser. Une fois les deux contrôles acquis, retourne dans Dépôts → Rotation externe et décoche la connexion. Enregistre et constate que la lecture exige désormais un rappel de bande.",
        "Rouvre le point local : vérifie-le, analyse-le, restaure DAF/Budget.xlsx dans Dossier alternatif puis fais valider l’essai par Léa.",
      ],
      (L) => {
        B.retention(L, { daily: 14, weekly: 4, monthly: 12, yearly: 3 });
        secure(L, "K1");
        B.rotate(L);
        secure(L, L.key.active);
        configure(L, "files");
        const p = B.run(L, "files");
        B.setRepo(L, "tape", { online: true });
        const q = B.copy(L, p.id, "tape");
        B.verify(L, q.id);
        B.scan(L, q.id);
        B.setRepo(L, "tape", { online: false });
        prove(L, p, "DAF/Budget.xlsx", "Dossier alternatif");
      },
    ),
    mission(
      5,
      "Un devis dans la boîte témoin",
      22,
      `<p>Thomas signale la disparition d’un devis dans sa boîte professionnelle. Hugo veut démontrer qu’Aurora sait restituer le message sans modifier la boîte active. L’accord de la direction couvre le connecteur M365 et un inventaire distinct des configurations Entra.</p>
<p>Accorde les deux périmètres, prépare des tâches quotidiennes <b>API, chiffrées, sans CBT</b> vers le coffre Linux et collecte les deux sources. Restaure uniquement <code>Thomas/Devis.eml</code> dans la <b>Boîte témoin</b>. Fais valider le contenu par Hugo et produis le rapport.</p>
<p>Le connecteur de configuration ne collecte aucun secret. La mission ne promet ni la recréation automatique des identifiants ni la restauration intégrale du locataire. Les données de démonstration sont fictives.</p>`,
      (L) => {
        B.entry(
          L,
          "Service Desk",
          "SD-241 · accord de lecture M365 et inventaire Entra signé",
        );
      },
      [
        objective(
          "Accorder les périmètres API M365 et Entra.",
          (L) => L.scopes.mail && L.scopes.entra,
        ),
        objective(
          "Planifier les deux tâches quotidiennes sur Linux avec chiffrement, API et sans CBT.",
          (L) =>
            ["mail", "entra"].every((id) => {
              let j = L.jobs[id];
              return (
                j.enabled &&
                j.interval === 1440 &&
                j.method === "API" &&
                !j.cbt &&
                j.crypto &&
                j.repo === "local"
              );
            }),
        ),
        objective(
          "Collecter les deux jeux de données chiffrés avec leurs objets attendus.",
          (L) =>
            coherent(L, "mail")?.objects.includes("Thomas/Devis.eml") &&
            coherent(L, "entra")?.objects.includes("Groupes.json"),
        ),
        objective(
          "Restaurer Thomas/Devis.eml seul dans la Boîte témoin depuis une sauvegarde API chiffrée.",
          (L) =>
            L.tests.some(
              (t) =>
                t.job === "mail" &&
                t.target === "Boîte témoin" &&
                t.object === "Thomas/Devis.eml" &&
                B.getPoint(L, t.point)?.key &&
                B.getPoint(L, t.point)?.method === "API",
            ),
        ),
        objective(
          "Obtenir la recette de Hugo sur ce message après vérification et analyse.",
          (L) => !!validated(L, "mail", "Thomas/Devis.eml", "Boîte témoin"),
        ),
        objective(
          "Émettre le rapport de restitution granulaire du devis chiffré.",
          (L) => {
            const r = evidence(L, "mail", "Thomas/Devis.eml", "Boîte témoin");
            return r && B.getPoint(L, r.point)?.key && r.reviewer === "Hugo";
          },
        ),
      ],
      [
        "Le stockage de la messagerie et les objets de configuration du locataire ont des connecteurs distincts. Consulte Connecteurs avant de modifier les tâches.",
        "Une collecte API n’accède pas aux blocs du disque du fournisseur. Choisis API pour chacune des deux tâches et laisse CBT désactivé. Les permissions ne déclenchent pas une collecte à elles seules.",
        "Dans Points, repère la source M365 et non le manifeste Entra. Vérifie et analyse l’image. Le formulaire de restauration permet de choisir un objet puis une cible alternative.",
        "Après la restauration, ouvre Essais. Le propriétaire affiché pour la messagerie doit confirmer la pièce jointe et les destinataires. Émets ensuite un rapport sur cet essai précis.",
      ],
      [
        "Ouvre Connecteurs et accorde les deux périmètres approuvés. Vérifie que le statut de chaque source passe à Autorisé.",
        "Dans Tâches, ouvre M365, active la collecte et le chiffrement, méthode API, période 1 440 minutes, Coffre Linux, sans CBT. Enregistre et exécute. Répète ces réglages pour Entra et lance sa collecte.",
        "Dans Points, ouvre le point M365. Utilise Vérifier et Analyser. Sélectionne Thomas/Devis.eml au lieu de Tout, puis Boîte témoin. Lance Restaurer.",
        "Dans Essais, ouvre la restitution du devis. Lis les contrôles métier, sélectionne Hugo et valide la recette. En cas de mauvaise cible, crée un nouvel essai.",
        "Depuis le détail de cet essai, clique sur Émettre le rapport. Dans Rapports, contrôle la référence du point, la méthode API, la cible et le nom du valideur.",
      ],
      (L) => {
        for (const id of ["mail", "entra"]) {
          B.authorize(L, id, true);
          configure(L, id);
          B.run(L, id);
        }
        B.report(
          L,
          prove(L, B.latest(L, "mail", "local"), "Thomas/Devis.eml", "Boîte témoin").id,
        );
      },
    ),
    mission(
      6,
      "Le chronomètre du stade",
      28,
      `<p>Karim fixe pour la billetterie une perte admissible de <b>30 minutes</b>, un retour du service en <b>90 minutes</b> et une interruption maximale de <b>120 minutes</b>. L’exercice commence avec une image SQL capturée il y a vingt minutes et un réseau de reprise à préparer.</p>
<p>Enregistre les objectifs et le décideur. Isole la cible, vérifie la chaîne SQL, analyse-la et restaure la base complète en enclave. Fais confirmer le dernier billet par Sofiane. Déroule ensuite le plan jusqu’à la vente témoin et obtiens la décision de Karim.</p>
<p>Le chronomètre du plan additionne les durées des étapes, transfert compris dans le forfait de reprise SQL de cet exercice local. Le temps de copie de l’essai séparé est une mesure technique. Émets le rapport après la vente pour conserver les cinq étapes.</p>`,
      (L) => {
        B.seed(L, "sql", -20);
        B.entry(L, "Exercice", "Stade · isolement à préparer, chronomètre arrêté");
      },
      [
        objective("Désigner Karim avec RPO 30, RTO 90 et MTD 120 minutes.", (L) =>
          budgetOK(L, 30, 90, 120),
        ),
        objective(
          "Préparer une enclave isolée et y valider une restauration SQL intégrale de moins de 31 minutes d’âge.",
          (L) => {
            const t = validated(L, "sql", "Tout", "Enclave");
            return L.plan.isolated && t && t.time - B.getPoint(L, t.point).time <= 30;
          },
        ),
        objective(
          "Valider le socle puis AD et DNS avant SQL.",
          (L) => L.plan.started.slice(0, 3).join("/") === "socle/identite/base",
        ),
        objective(
          "Ouvrir le portail et terminer la vente témoin dans les 90 minutes.",
          (L) => sequence(L) && L.plan.elapsed <= 90,
        ),
        objective(
          "Obtenir le feu vert de Karim avec le budget contractuel.",
          (L) => L.plan.approved && budgetOK(L, 30, 90, 120),
        ),
        objective(
          "Émettre après la vente une preuve SQL avec les cinq étapes, un RPO de 30, un RTO de 90 et les mesures conformes.",
          (L) => !!proofPlan(L, 30, 90),
        ),
      ],
      [
        "Dans Plan de reprise, saisis les durées en minutes. L’écart entre le RTO et le MTD permet au métier de rattraper les opérations manuelles.",
        "Le bouton d’isolement prépare le réseau. Dans Points, vérifie la date de SQL01. Avancer l’horloge consommerait la marge de perte admissible avant l’essai.",
        "La vente a besoin du portail, qui interroge SQL. L’accès SQL dépend de l’annuaire et du DNS. Remonte ainsi jusqu’au seul élément sans prérequis puis déroule la chaîne.",
        "Pour figer les cinq étapes dans le rapport, retourne dans Essais après la vente. Une preuve émise trop tôt reste historique. Tu peux en émettre une seconde après validation du plan.",
      ],
      [
        "Dans Plan de reprise, saisis 30, 90 et 120 minutes, choisis Karim et enregistre. Clique sur Isoler l’enclave.",
        "Dans Points, vérifie et analyse la complète SQL du coffre local. Restaure Tout dans Enclave puis ouvre cet essai et fais valider la recette par Sofiane.",
        "Retourne au plan. Valide Enclave et réseau puis AD et DNS. Contrôle successivement le temps, la résolution et l’authentification témoin.",
        "Valide SQL, Portail et Vente témoin. La somme atteint 70 minutes. Utilise Autoriser la reprise pour enregistrer la décision de Karim.",
        "Retourne dans Essais, sélectionne le test SQL validé puis émets le rapport. Il doit indiquer 20 minutes de perte potentielle au lancement, les cinq étapes et 70 minutes de reprise.",
      ],
      (L) => {
        B.budget(L, { rpo: 30, rto: 90, mtd: 120, owner: "Karim" });
        B.isolate(L);
        const t = prove(L, B.latest(L, "sql"), "Tout", "Enclave");
        resume(L);
        B.approve(L);
        B.report(L, t.id);
      },
    ),
    mission(
      7,
      "Le contrôle contradictoire",
      32,
      `<p>Ondalis propose un exercice de perte du siège. Un ancien devis de test ne prouve rien sur le partage DAF. Karim demande à Léa de travailler à partir de la seule copie distante du budget pendant que le coffre Linux est déconnecté.</p>
<p>Rends le dépôt local indisponible depuis Dépôts, garde-le déconnecté pour le bilan. Restaure <b>DAF/Budget.xlsx</b> dans un <b>Dossier alternatif</b>, vérifie le document avec Léa et établis le rapport. Fixe un rappel de recette tous les <b>30 jours</b>.</p>
<p>Dans Audit, traite les six contrôles du groupe <b>Identités de secours</b>. Pour chacun, applique le profil attendu, puis consigne une revue positive de Quentin à partir du dossier d’exercice <code>REC-2026</code> en ajoutant la référence du contrôle. Fige le bilan du groupe. Les références sont simulées, aucune donnée sensible ne doit être saisie.</p>`,
      (L) => {
        protect(L, "cloud", 30);
        const p = B.seed(L, "files", -60);
        B.copy(L, p.id, "cloud");
        B.entry(L, "Audit", "REC-2026 · essais d’identité disponibles auprès de Quentin");
      },
      [
        objective(
          "Mettre le coffre Linux hors ligne sans perdre la disponibilité de la copie distante verrouillée.",
          (L) =>
            !L.repo.local.online &&
            points(L, "files", "cloud").some((p) => B.locked(L, p)),
        ),
        objective(
          "Faire valider par Léa la restitution granulaire du budget depuis le dépôt objet vers un dossier alternatif.",
          (L) =>
            L.tests.some(
              (t) =>
                t.passed &&
                t.reviewer === "Léa" &&
                t.target === "Dossier alternatif" &&
                t.object === "DAF/Budget.xlsx" &&
                B.getPoint(L, t.point)?.repo === "cloud",
            ),
        ),
        objective(
          "Émettre la preuve distante du budget et programmer le rappel à 30 jours.",
          (L) =>
            evidence(L, "files", "DAF/Budget.xlsx", "Dossier alternatif")?.repo ===
              "cloud" && L.schedule.interval === 30,
        ),
        objective(
          "Corriger les six écarts du groupe Identités de secours.",
          (L) => B.score(L, "access").ok === 6,
        ),
        objective(
          "Faire éprouver par Quentin les six réglages courants avec une référence REC-2026 pour chacun.",
          (L) =>
            B.score(L, "access").list.every(
              (a) =>
                a.verified &&
                a.last.owner === "Quentin" &&
                a.last.note.includes("REC-2026"),
            ),
        ),
        objective(
          "Figer un bilan des identités avec six contrôles conformes et éprouvés.",
          (L) =>
            L.exports.some(
              (x) =>
                x.group === "access" &&
                x.ok === 6 &&
                x.verified === 6 &&
                x.items.every((a) => a.last.note.includes("REC-2026")),
            ),
        ),
      ],
      [
        "La projection de panne est utile pour prévoir le résultat, mais elle ne coupe aucun accès. Déconnecte réellement le coffre Linux dans la simulation. Une copie autonome sur Paris reste lisible.",
        "Le budget est un fichier du partage DAF. L’essai doit viser le dossier de comparaison. Vérifie le point objet, analyse-le, choisis le chemin précis et sollicite la personne responsable des fichiers.",
        "Le calendrier des recettes est distinct du calendrier des collectes. Dans Audit, un réglage conforme peut encore être À tester. Lis la méthode de contrôle et sélectionne Quentin pour chaque revue.",
        "Renseigne par exemple REC-2026-realm pour le contrôle de l’annuaire. Une correction après revue retire le statut éprouvé. Reviens au groupe Identités de secours lorsque le compteur atteint 6 sur 6 puis fige le bilan.",
      ],
      [
        "Dans Dépôts → Coffre Linux, décoche la connexion et enregistre. Laisse Objet distant en ligne avec son verrou. Ouvre la copie autonome du partage dans Points.",
        "Vérifie, analyse puis restaure DAF/Budget.xlsx vers Dossier alternatif. Dans Essais, valide avec Léa et émets le rapport. Règle le rappel à 30 jours dans Essais.",
        "Ouvre Audit → Identités de secours. Pour chaque ligne, consulte le profil attendu et sélectionne la valeur correspondante. Applique la configuration avant de consigner le test.",
        "Contrôle notamment l’indépendance de l’annuaire, le second facteur matériel et la lecture limitée aux sources. Traite aussi l’approbation, la session et l’accès de secours selon les fiches.",
        "Sur chacune des six fiches, choisis Quentin et une référence comme REC-2026-second pour le second facteur. Coche la réussite et enregistre la revue. Reviens au groupe et vérifie que les six lignes sont éprouvées.",
        "Clique sur Figer le bilan dans le groupe Identités de secours. Ouvre le bilan obtenu et vérifie les références. Une correction ultérieure nécessite une nouvelle revue et un nouveau bilan.",
      ],
      (L) => {
        B.setRepo(L, "local", { online: false });
        B.report(
          L,
          prove(L, B.latest(L, "files", "cloud"), "DAF/Budget.xlsx", "Dossier alternatif")
            .id,
        );
        B.schedule(L, 30);
        for (const id of B.groups.access.items) {
          B.changeControl(L, id, B.fields[id].expected);
          B.review(L, id, "Quentin", "REC-2026-" + id, true);
        }
        B.exportAudit(L, "access");
      },
    ),
    mission(
      8,
      "Boss · Les guichets sous confinement",
      40,
      `<p>À midi UTC, un rançongiciel bloque le siège. Le premier indice crédible remonte à <b>10 h 30 UTC</b>. Les collectes sont suspendues. Le coffre local est inaccessible. La clé K1 a été suspendue mais son séquestre est intact. Les versions objet sont verrouillées.</p>
<p>Karim conduit la reprise. Le contrat de crise tolère <b>120 minutes de perte, 150 minutes de reprise et 210 minutes d’interruption maximale</b>. Préserve les versions suspectes. Analyse la plus récente pour la qualifier, puis trouve une image SQL strictement antérieure au premier indice et encore dans la fenêtre de perte. Ne reconnecte pas le siège.</p>
<p>Ouvre une enclave, assainis les accès, teste le séquestre et restaure <b>Tout</b> pour SQL01. Sofiane doit rapprocher la dernière transaction. Déroule le plan jusqu’à une vente témoin puis émets la preuve complète. Obtiens enfin l’autorisation d’ouverture progressive. L’enclave reste séparée, la bascule réelle est hors exercice.</p>
<div class="tip">Le forfait de l’étape SQL suppose ici que les données ont déjà été préparées. Mesure aussi la durée de transfert indiquée dans l’essai. Conserve les preuves avant toute décision.</div>`,
      (L) => {
        protect(L, "cloud", 45);
        for (const time of [-300, -110, -25])
          B.seed(L, "sql", time, "cloud", time === -25);
        B.keys(L, "K1", "escrow");
        B.keys(L, "K1", "disable");
        L.repo.local.online = false;
        L.plan.incident = true;
        B.entry(L, "Confinement", "Premier indice à 10 h 30 UTC · siège isolé", "Alerte");
      },
      [
        objective(
          "Fixer avec Karim les objectifs 120 / 150 / 210 minutes, isoler la zone et renouveler les accès en conservant le siège hors ligne.",
          (L) =>
            budgetOK(L, 120, 150, 210) &&
            L.plan.isolated &&
            L.plan.clean &&
            !L.repo.local.online,
        ),
        objective(
          "Récupérer K1 par le séquestre et maintenir les trois images SQL sur le stockage distant verrouillé.",
          (L) =>
            keyOK(L, "K1") &&
            points(L, "sql", "cloud").filter(
              (p) =>
                p.mode === "Compliance" &&
                B.locked(L, p) &&
                [-300, -110, -25].includes(p.time),
            ).length === 3,
        ),
        objective(
          "Qualifier en alerte la version la plus récente sans la supprimer.",
          (L) =>
            L.points.some(
              (p) =>
                p.job === "sql" &&
                p.repo === "cloud" &&
                p.time === -25 &&
                p.scan === "Alerte" &&
                B.locked(L, p),
            ),
        ),
        objective(
          "Relire et analyser sans détection une image distante antérieure au premier indice, âgée au plus de 120 minutes à la déclaration.",
          (L) => !!candidate(L),
        ),
        objective(
          "Obtenir de Sofiane la recette SQL intégrale en enclave à partir de cette image.",
          (L) =>
            L.tests.some(
              (t) =>
                t.passed &&
                t.reviewer === "Sofiane" &&
                t.object === "Tout" &&
                t.target === "Enclave" &&
                t.point === candidate(L)?.id,
            ),
        ),
        objective(
          "Terminer le parcours de vente et produire le rapport distant avec les objectifs de crise et le point retenu.",
          (L) =>
            sequence(L) &&
            proofPlan(L, 120, 150)?.point === candidate(L)?.id &&
            !!candidate(L),
        ),
        objective(
          "Enregistrer après preuve la décision de reprise progressive de Karim dans les limites du plan.",
          (L) =>
            L.plan.approved &&
            L.plan.elapsed <= 150 &&
            budgetOK(L, 120, 150, 210) &&
            !!proofPlan(L, 120, 150),
        ),
      ],
      [
        "Raisonne en UTC. À midi, une perte maximale de deux heures place la borne ancienne à 10 h. Le premier indice à 10 h 30 exclut les versions de 10 h 30 ou plus récentes. La confiance repose aussi sur les contrôles du contenu.",
        "Ouvre le plan pour isoler et assainir. Une erreur de clé sur toutes les versions ne signifie pas que les données sont perdues. Dans Clés, le séquestre de K1 est encore disponible. Une rotation seule ne déchiffrerait rien.",
        "Après récupération de K1, analyse 11 h 35 sans tenter de restaurer cette version. L’image de 7 h est trop ancienne. Vérifie et analyse celle de 10 h 10. Choisis Tout et Enclave puis fais contrôler la transaction par Sofiane.",
        "Déroule le plan dans l’ordre des prérequis. Une fois la vente validée, reviens à l’essai SQL pour émettre une preuve portant les cinq étapes. Retourne au plan pour la décision de Karim. Ne modifie pas la connexion du coffre Linux.",
      ],
      [
        "Dans Plan de reprise, choisis Karim et enregistre RPO 120, RTO 150, MTD 210. Isole l’enclave puis clique sur Assainir les accès. Vérifie que le siège reste déconnecté.",
        "Dans Clés, teste la récupération de K1 déjà sous séquestre. Dans Points, ouvre la version de 11 h 35 UTC et analyse-la. Conserve le verdict Alerte et le verrou intact.",
        "Ouvre la version de 10 h 10 UTC. Vérifie la chaîne, lance Analyser et contrôle le verdict Sans détection. Elle précède le premier indice de vingt minutes et représente 110 minutes de perte potentielle à midi.",
        "Restaure Tout dans Enclave. Dans Essais, sélectionne Sofiane et valide les contrôles SQL. Compare la dernière vente récupérée au journal externe avant d’accepter la recette simulée.",
        "Depuis Plan de reprise, valide Enclave et réseau, AD et DNS, SQL, Portail puis Vente témoin. Enregistre le résultat de bout en bout avec Essais → Émettre le rapport sur le test de 10 h 10.",
        "Vérifie dans Rapports que la preuve contient les cinq étapes et le bon point. Reviens au plan puis clique sur Autoriser la reprise. L’autorisation ne reconnecte aucun réseau de production.",
      ],
      (L) => {
        B.budget(L, { rpo: 120, rto: 150, mtd: 210, owner: "Karim" });
        B.isolate(L);
        B.sanitize(L);
        B.keys(L, "K1", "test");
        B.scan(L, L.points.find((p) => p.time === -25).id);
        const t = prove(
          L,
          L.points.find((p) => p.time === -110),
          "Tout",
          "Enclave",
        );
        resume(L);
        B.report(L, t.id);
        B.approve(L);
      },
    ),
  ];
  function sqlChain(L, p) {
    const chain = B.chain(L, p);
    return (
      chain.length === 3 &&
      chain[0].type === "Complète" &&
      chain.every(
        (q, i) =>
          q.key &&
          q.consistent &&
          q.log === 15 &&
          (!i ||
            (q.type === "Incrémentale" &&
              q.read === 6 &&
              q.size === 6 &&
              q.time - chain[i - 1].time >= 60)),
      )
    );
  }
  function keyOK(L, id) {
    const k = L.key.versions[id];
    return k?.available && k.escrow && k.tested;
  }
  function secure(L, id) {
    B.keys(L, id, "escrow");
    B.keys(L, id, "test");
  }
  function offlineCopy(L) {
    return L.points.find(
      (p) =>
        p.repo === "tape" &&
        p.full &&
        p.job === "files" &&
        p.key !== "K1" &&
        p.key === L.key.active &&
        p.verified &&
        p.scan === "Sans détection" &&
        points(L, "files").some((q) => q.id === p.origin && q.key === p.key),
    );
  }
  function sequence(L) {
    return L.plan.started.join("/") === "socle/identite/base/portail/vente";
  }
  function resume(L) {
    for (const id of Object.keys(B.stages))
      if (!L.plan.started.includes(id)) B.step(L, id);
  }
  function budgetOK(L, rpo, rto, mtd) {
    let a = L.plan;
    return a.owner === "Karim" && a.rpo === rpo && a.rto === rto && a.mtd === mtd;
  }
  function proofPlan(L, rpo, rto) {
    return L.reports.find(
      (r) =>
        r.job === "sql" &&
        r.object === "Tout" &&
        r.target === "Enclave" &&
        r.steps.length === 5 &&
        r.rpo === rpo &&
        r.rto === rto &&
        r.age <= rpo &&
        r.elapsed <= rto &&
        r.passed,
    );
  }
  function candidate(L) {
    return points(L, "sql", "cloud").find(
      (p) =>
        p.verified &&
        p.scan === "Sans détection" &&
        p.time < L.plan.cutoff &&
        p.time >= (L.plan.declaredAt ?? 0) - 120 &&
        p.consistent,
    );
  }
})(typeof window !== "undefined" ? window : globalThis);
