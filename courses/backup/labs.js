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
  const S3 = '--bucket aurora-backup-paris --endpoint-url https://s3-paris.aurora.local';
  const validator = '& "C:\\Program Files\\Veeam\\Backup and Replication\\Backup\\Veeam.Backup.Validator.exe"';
  // Chaque mission terminal se joue sur deux machines : vbr01 (PowerShell, module Veeam) et repo01 (Linux durci).
  const solutions = {
    1: {
      vbr01: [
        `aws s3api get-bucket-versioning ${S3}`,
        `aws s3api get-object-lock-configuration ${S3}`,
        `aws s3api put-object-lock-configuration ${S3} --object-lock-configuration '{"ObjectLockEnabled":"Enabled","Rule":{"DefaultRetention":{"Mode":"COMPLIANCE","Days":14}}}'`,
        `aws s3api get-object-lock-configuration ${S3}`,
        'Get-VBRBackupRepository',
        '$job = Get-VBRJob -Name "BJ-FICHIERS01"',
        'Enable-VBRJobVSSIntegration -Job $job',
        '$key = Get-VBREncryptionKey -Description "K1"',
        'Set-VBRJobAdvancedStorageOptions -Job $job -EnableEncryption $true -EncryptionKey $key',
        'Set-VBRJobSchedule -Job $job -Daily -At "22:00"',
        '$s3 = Get-VBRBackupRepository -Name "S3-Paris"',
        'Add-VBRBackupCopyJob -Name "BCJ-FICHIERS01-S3" -Mode Immediate -BackupJob $job -TargetRepository $s3',
        'Enable-VBRJob -Job $job',
        'Start-VBRJob -Job $job',
        'Get-VBRBackup',
        `aws s3api list-object-versions ${S3}`,
        '$copy = Get-VBRBackup -Name "BCJ-FICHIERS01-S3"',
        'Get-VBRRestorePoint -Backup $copy | Format-List',
        'Set-Location "C:\\Program Files\\Veeam\\Backup and Replication\\Backup"',
        '.\\Veeam.Backup.Validator.exe /backup:BCJ-FICHIERS01-S3',
        'Start-VBRScanBackup -Object $copy -ScanMode MostRecent -EnableAntivirusScan',
      ],
      repo01: [
        'df -h /srv/vault',
        'sudo ls -lh /srv/vault/BJ-FICHIERS01',
        'journalctl -u veeamtransport -n 8 --no-pager',
      ],
    },
    2: {
      vbr01: [
        '$job = Get-VBRJob -Name "BJ-SQL01"',
        '$key = Get-VBREncryptionKey -Description "K1"',
        'Set-VBRJobAdvancedBackupOptions -Job $job -Algorithm Incremental',
        '$opt = Get-VBRJobOptions -Job $job',
        '$opt.BackupStorageOptions.RetainCycles = 6',
        'Set-VBRJobOptions -Job $job -Options $opt',
        'Set-VBRJobAdvancedViOptions -Job $job -EnableChangeTracking $true -UseChangeTracking $true',
        'Set-VBRJobAdvancedStorageOptions -Job $job -EnableEncryption $true -EncryptionKey $key',
        '$vss = Get-VBRJobVSSOptions -Job $job',
        '$vss.Enabled = $true',
        '$vss.SqlBackupOptions.TransactionLogsProcessing = "Backup"',
        '$vss.SqlBackupOptions.BackupLogsFrequencyMin = 15',
        'Set-VBRJobVssOptions -Job $job -Options $vss',
        'Set-VBRJobSchedule -Job $job -Periodicaly -FullPeriod 60 -PeriodicallyKind Minutes',
        'Enable-VBRJob -Job $job',
        'Start-VBRJob -Job $job',
        'Start-Sleep -Seconds 7200',
        'Get-VBRBackupSession -Name "BJ-SQL01*"',
        '$b = Get-VBRBackup -Name "BJ-SQL01"',
        'Get-VBRRestorePoint -Backup $b',
        validator + ' /backup:BJ-SQL01',
        'Start-VBRScanBackup -Object $b -ScanMode MostRecent -EnableAntivirusScan',
      ],
      repo01: [
        'date -u',
        'findmnt /srv/vault',
        'df -hT /srv/vault',
        'mkdir -p ~/audit-sql',
        'cd ~/audit-sql',
        'sudo ls -l /srv/vault/BJ-SQL01 > points.txt',
        'journalctl -u veeamtransport -n 14 --no-pager > agent.log',
        'grep -F SQL01 agent.log',
        'sha256sum points.txt agent.log > SHA256SUMS',
        'sha256sum -c SHA256SUMS',
        'ls -lh',
        'sudo du -sh /srv/vault',
      ],
    },
    3: {
      repo01: [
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
        'sudo ufw allow from 10.40.8.0/24 to any port 6162 proto tcp',
        'sudo ufw allow from 10.40.8.0/24 to any port 2500:3300 proto tcp',
        'sudo ufw --force enable',
        'sudo ufw status verbose',
        'sudo systemctl start sshd',
        'sudo ss -tlnp',
        'sudo systemctl stop sshd',
        'sudo systemctl enable --now veeamtransport',
        'systemctl is-enabled veeamtransport',
        'sudo touch /srv/vault/maintenance.txt',
        'sudo chattr +i /srv/vault/maintenance.txt',
        'sudo lsattr /srv/vault/maintenance.txt',
        'sudo rm /srv/vault/maintenance.txt || true',
      ],
      vbr01: [
        '$repo = Get-VBRBackupRepository -Name "Repo01-Durci"',
        'Set-VBRBackupRepository -Repository $repo -EnableBackupImmutability -ImmutabilityPeriod 21',
        '$repo | Format-List',
        '$job = Get-VBRJob -Name "BJ-AD01"',
        'Start-VBRJob -Job $job',
        'Get-VBRRestorePoint -Backup (Get-VBRBackup -Name "BJ-AD01") | Format-List',
        validator + ' /backup:BJ-AD01',
      ],
    },
    4: {
      vbr01: [
        '$job = Get-VBRJob -Name "BJ-FICHIERS01"',
        '$opt = Get-VBRJobOptions -Job $job',
        '$opt.BackupStorageOptions.RetainDaysToKeep = 14',
        '$opt.GenerationPolicy.GFSWeeklyBackups = 4',
        '$opt.GenerationPolicy.GFSMonthlyBackups = 12',
        '$opt.GenerationPolicy.GFSYearlyBackups = 3',
        'Set-VBRJobOptions -Job $job -Options $opt',
        'Get-VBREncryptionKey',
        'Get-SecretVault',
        '$k1 = Read-Host -AsSecureString -Prompt "Mot de passe K1"',
        'Exercice-K1-Aurora!',
        'Set-Secret -Vault SequestreAurora -Name K1 -SecureStringSecret $k1',
        'Get-Secret -Vault SequestreAurora -Name K1',
        '$pw = Read-Host -AsSecureString -Prompt "Mot de passe K2"',
        'Exercice-K2-Aurora!',
        '$key = Add-VBREncryptionKey -Password $pw -Description "K2"',
        'Set-Secret -Vault SequestreAurora -Name K2 -SecureStringSecret $pw',
        'Get-Secret -Vault SequestreAurora -Name K2',
        'Set-VBRJobAdvancedStorageOptions -Job $job -EnableEncryption $true -EncryptionKey $key',
        'Start-VBRJob -Job $job -FullBackup',
        'Get-VBRTapeLibrary | Import-VBRTapeMedium',
        'Get-VBRTapeMedium',
        'Get-VBRTapeJob -Name "TJ-FICHIERS01-Ondalis" | Start-VBRJob',
        '$tape = Get-VBRBackup -Name "TJ-FICHIERS01-Ondalis"',
        validator + ' /backup:TJ-FICHIERS01-Ondalis',
        'Start-VBRScanBackup -Object $tape -ScanMode MostRecent -EnableAntivirusScan',
        'Get-VBRTapeMedium | Export-VBRTapeMedium',
        'Get-VBRTapeMedium',
      ],
      repo01: [
        'mkdir -p ~/audit-daf/restaure',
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
    },
  };
  const order = { 1: ["vbr01", "repo01"], 2: ["vbr01", "repo01"], 3: ["repo01", "vbr01"], 4: ["vbr01", "repo01"] };
  function shell(L, n) {
    for (const r of order[n]) {
      const session = E.session(L, r);
      for (const line of solutions[n][r]) {
        const result = E.exec(session, line);
        if (session.status && !/\|\| true$/.test(line)) throw Error(r + " · " + line + " · " + result.out);
      }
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
      routers: { repo01: {}, vbr01: {} },
      consoles: ["backup"],
      firstWindow: n === 3 ? "t:repo01" : "c:backup",
      setup,
      objectives,
      hints,
      solutionSteps,
      ...(solutions[n] ? {
        solution: Object.fromEntries(order[n].map((r) => [r, solutions[n][r].join("\n")])),
        solOrder: order[n],
      } : {}),
      solve,
    };
  }
  G.LABS = [
    mission(
      1,
      "Les deux chemins du budget",
      15,
      `<p>Léa prépare la clôture de la DAF. La baie du siège contient les fichiers de travail et leurs instantanés. Karim veut savoir ce qui restera si tout le local technique disparaît.</p>
<p>Crée une protection de <b>SRV-FICHIERS01</b>. Le contrat de cette première nuit prévoit une image complète quotidienne avec VSS, chiffrée, vers le dépôt durci <b>Repo01-Durci</b> et une seconde écriture automatique sur le dépôt objet <b>S3-Paris</b>. Active une protection <b>Compliance de 14 jours au minimum</b> sur la destination distante avant la collecte.</p>
<p>La preuve immédiate est la relecture du point distant, suivie de son analyse. La recette applicative viendra plus tard. Tu disposes du budget pour deux images de 620 Gio. Les données de production restent en place.</p>
<div class="tip">L’heure est figée. Utilise Start sur la tâche BJ-FICHIERS01 pour matérialiser les deux copies sans attendre demain. Sur vbr01, la CLI AWS cible le service S3 compatible <code>https://s3-paris.aurora.local</code>, bucket <code>aurora-backup-paris</code>. Relève la version effectivement écrite avec <code>list-object-versions</code>.</div>`,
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
          "Chiffrer la tâche et programmer le trajet Repo01-Durci → S3-Paris.",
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
        "Commence par la destination. Sur vbr01, consulte le versionnement et la configuration avec <code>aws s3api</code>. Un réglage de rétention par défaut ne protège pas rétroactivement les versions déjà écrites. Ouvre Backup Infrastructure → Backup Repositories et repère le dépôt S3 Compatible.",
        "Le mode Governance accepte une dérogation privilégiée. La DAF exige la contrainte plus forte. La durée d’immuabilité se règle en jours, la période des tâches en minutes.",
        "Dans l’assistant de la tâche, distingue Storage (dépôt principal) et Secondary Target (copie). Si Guest Processing indique crash-consistent, rien ne coordonne le gel des écritures avec Windows. Vérifie aussi la case de chiffrement.",
        "Clique sur Finish puis Start. Dans Backups → Object Storage, ouvre le point Full (copy) de S3-Paris. Validate relit la chaîne. Scan Backup cherche un signal de contamination. Il faut les deux verdicts sur le même point.",
      ],
      [
        "Dans Backup Infrastructure → Backup Repositories, ouvre S3-Paris. Coche Make recent backups immutable, saisis 14 jours, choisis Compliance, garde Repository reachable coché puis clique sur Apply.",
        "Ouvre Home → Jobs → Backup puis BJ-FICHIERS01. Dans l’assistant, choisis Active full on every run et Enable backup file encryption (Storage), Application-aware processing (VSS) (Guest Processing), Run the job automatically et 1 440 minutes (Schedule).",
        "Indique Repo01-Durci comme Backup repository et Backup copy job → S3-Paris comme destination secondaire. Clique sur Finish puis sur Start dans le ruban.",
        "Dans History → Jobs, vérifie que la session Backup + Backup Copy cite les deux points. Un résultat Warning impose de corriger la destination et de relancer Start.",
        "Dans Backups → Object Storage, ouvre la copie sur S3-Paris. Clique sur Validate puis Scan Backup. Contrôle le verdict Clean et la date de fin de l’immuabilité.",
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
        "Lance le premier passage immédiatement après Finish. L’horloge peut ensuite franchir plusieurs échéances. Deux clics immédiats sur Start créeraient des points au même instant.",
        "Avance de 120 minutes dans Lab Clock (champ Minutes à avancer) ou avec <code>Start-Sleep -Seconds 7200</code> sur vbr01, puis ouvre dans Backups → Disk le dernier incrément. L’arbre doit comporter trois lignes dont deux lectures à 6 Gio. Utilise Validate et Scan Backup sur ce dernier point.",
      ],
      [
        "Ouvre Home → Jobs → Backup puis BJ-SQL01. Choisis Repo01-Durci, 6 restore points in chain, Incremental, aucune destination secondaire, Run the job automatically toutes les 60 minutes.",
        "Dans Guest Processing, choisis Application-aware processing + SQL Server et 15 minutes pour Backup logs every. Coche Use changed block tracking data et le chiffrement. Clique sur Finish.",
        "Clique sur Start pour la base. Si tu as déjà des points, utilise Active Full avant de relancer le cycle.",
        "Ouvre Lab Clock, saisis 120 minutes et clique sur Avancer. Dans History → Jobs, compare les lectures de 240, 6 et 6 Gio et les dates UTC.",
        "Ouvre le dernier incrément dans Backups → Disk. Vérifie dans Restore point chain la complète et les deux incréments, puis clique sur Validate et Scan Backup.",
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
<p>Rétablis le service en réservant <code>/srv/vault</code> au compte et au groupe <code>vault</code> avec le mode <code>700</code>. Rétablis l’heure synchronisée. Coupe SSH, limite son accès au bastion 10.40.8.10 avec UFW, puis démarre-le temporairement pour le contrôle d’écoute. Arrête-le à nouveau et laisse son démarrage automatique désactivé. Préserve l’accès du service de transport Veeam depuis 10.40.8.0/24 (TCP 6162 et la plage de données 2500-3300). Depuis vbr01, active ensuite l’immuabilité de <b>21 jours au moins</b> sur Repo01-Durci.</p>
<p>La tâche BJ-AD01 de SRV-AD01 est déjà préparée. Exécute-la après durcissement et relis le résultat. Cette politique de laboratoire complète les contrôles d’administration indépendants. Les seules permissions Unix ne constituent pas une garantie WORM.</p>`,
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
          "Démarrer veeamtransport et activer son démarrage automatique.",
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
        "Coupe SSH depuis la console locale. Avant de le démarrer temporairement, active UFW en refus entrant par défaut et autorise le bastion en SSH et les flux Veeam définis dans le brief. Contrôle avec <code>ss -tlnp</code>, puis arrête SSH.",
        "Crée le témoin <code>/srv/vault/maintenance.txt</code> puis marque-le avec <code>chattr +i</code>. Pour les 21 jours d’immuabilité, ouvre Repo01-Durci dans Backup Repositories ou utilise <code>Set-VBRBackupRepository</code> sur vbr01.",
      ],
      [
        "Dans Backup Infrastructure → Managed Servers → repo01 (Linux), relève les écarts. Depuis repo01, monte le volume et contrôle le reflink. Crée le compte système, verrouille son mot de passe et corrige les droits.",
        "Depuis la console locale, coupe sshd, configure UFW, démarre sshd pour contrôler son écoute, puis arrête-le. Rétablis NTP et active veeamtransport.",
        "Crée maintenance.txt sur le volume, marque-le immuable et relis son attribut avec lsattr.",
        "Dans Repo01-Durci, coche Make recent backups immutable avec 21 jours puis Apply. Lance Start sur BJ-AD01 et clique sur Validate sur son nouveau point.",
      ],
      (L) => shell(L, 3),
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
        "La profondeur de conservation et le verrou répondent à deux questions différentes. Pour l’exercice de restauration au terminal, liste d’abord les membres de l’archive avec <code>tar -tf</code>. Va dans Home → Jobs → GFS Retention pour définir le nombre de périodes. La simulation retient des complètes de référence.",
        "Dans Data Encryption Passwords, Escrow et Test recovery sont deux opérations successives. K1 reste nécessaire après rotation. Un test de récupération rétablit aussi la disponibilité si tu as suspendu la version.",
        "La rotation change les futures écritures. Lance Active Full sur BJ-FICHIERS01. Pour une copie ponctuelle, il est inutile de programmer la bande comme seconde destination permanente.",
        "Utilise Import Tape (Tape Infrastructure). Depuis le nouveau point local, Copy Backup vers Bandes-Ondalis. Ouvre la copie pour Validate et Scan Backup avant Export Tape.",
      ],
      [
        "Dans GFS Retention, saisis respectivement 14, 4, 12 et 3 dans Jours, Semaines, Mois et Années. Clique sur Enregistrer la rétention sans purger.",
        "Dans Data Encryption Passwords, clique sur Escrow puis Test recovery pour K1. Utilise Add Password dans le ruban, repère le nouveau mot de passe actif et répète Escrow et Test recovery.",
        "Ouvre BJ-FICHIERS01 et clique sur Active Full. Dans Backups → Disk, ouvre cette image et contrôle son Encryption password.",
        "Dans Tape Infrastructure → Libraries → MSL-Ondalis, clique sur Import Tape. Reviens au nouveau point local et, dans Copy Backup, choisis Bandes-Ondalis puis Copy.",
        "Ouvre le point sur bande. Clique sur Validate et Scan Backup. Une fois les deux contrôles acquis, retourne dans MSL-Ondalis et clique sur Export Tape. Constate que la lecture exige désormais un rappel de bande.",
        "Rouvre le point local : Validate, Scan Backup, puis assistant Restore en Guest files restore, élément DAF/Budget.xlsx, destination Dossier alternatif. Fais valider la session par Léa dans History → Restore.",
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
<p>Accorde les deux périmètres, prépare des tâches quotidiennes <b>API, chiffrées, sans CBT</b> vers Repo01-Durci et collecte les deux sources. Restaure uniquement <code>Thomas/Devis.eml</code> dans la <b>Boîte témoin</b>. Fais valider le contenu par Hugo et produis le rapport.</p>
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
        "Le stockage de la messagerie et les objets de configuration du locataire ont des connecteurs distincts. Consulte Inventory → Microsoft 365 & Entra ID avant de modifier les tâches.",
        "Une collecte API n’accède pas aux blocs du disque du fournisseur. Choisis Microsoft Graph API pour chacune des deux tâches. CBT ne s’applique pas. Les permissions ne déclenchent pas une collecte à elles seules.",
        "Dans Backups → Disk, repère BJ-M365 et non le manifeste Entra. Validate puis Scan Backup. L’assistant Restore en Restore items (Microsoft Graph) permet de choisir un objet puis une cible alternative.",
        "Après la restauration, ouvre History → Restore. Le référent affiché pour la messagerie doit confirmer la pièce jointe et les destinataires. Clique ensuite sur Issue report pour cette session précise.",
      ],
      [
        "Ouvre Inventory → Microsoft 365 & Entra ID et clique sur Accorder le périmètre pour les deux sources approuvées.",
        "Ouvre BJ-M365 : Repo01-Durci, chiffrement, Microsoft Graph API, Run the job automatically toutes les 1 440 minutes. Clique sur Finish puis Start. Répète ces réglages pour BJ-ENTRA et lance sa collecte.",
        "Dans Backups → Disk, ouvre le point M365. Clique sur Validate et Scan Backup. Dans Restore, choisis Restore items (Microsoft Graph), Thomas/Devis.eml puis Boîte témoin, et clique sur Finish.",
        "Dans History → Restore, ouvre la session du devis. Lis les contrôles attendus, choisis Hugo dans Validated by, coche la confirmation et clique sur Validate. En cas de mauvaise cible, relance une restauration.",
        "Depuis cette session, clique sur Issue report. Dans History → Restore Reports, contrôle la référence du point, la méthode API, la cible et le nom du valideur.",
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
        "Dans Recovery Plans, saisis les durées en minutes. L’écart entre le RTO et le MTD permet au métier de rattraper les opérations manuelles.",
        "Ouvrir l’enclave prépare le réseau. Dans Backups → Disk, vérifie la date du point BJ-SQL01. Avancer l’horloge consommerait la marge de perte admissible avant l’essai.",
        "La vente a besoin du portail, qui interroge SQL. L’accès SQL dépend de l’annuaire et du DNS. Remonte ainsi jusqu’au seul élément sans prérequis puis déroule la chaîne.",
        "Pour figer les cinq étapes dans le rapport, retourne dans History → Restore après la vente. Une preuve émise trop tôt reste historique. Tu peux en émettre une seconde après validation du plan.",
      ],
      [
        "Dans Recovery Plans, saisis 30, 90 et 120 minutes, choisis Karim et clique sur Enregistrer les objectifs. Clique sur Ouvrir l’enclave.",
        "Dans Backups → Disk, ouvre la complète BJ-SQL01 : Validate, Scan Backup, puis Restore en Entire VM restore vers Enclave. Dans History → Restore, fais valider la session par Sofiane.",
        "Retourne dans Recovery Plans. Dans Ordre de redémarrage, valide Enclave et réseau puis AD et DNS. Contrôle successivement le temps, la résolution et l’authentification témoin.",
        "Valide SQL, Portail et Vente témoin. La somme atteint 70 minutes. Clique sur Autoriser l’ouverture progressive pour enregistrer la décision de Karim.",
        "Retourne dans History → Restore, ouvre la session SQL validée puis clique sur Issue report. Il doit indiquer 20 minutes de perte potentielle au lancement, les cinq étapes et 70 minutes de reprise.",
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
      `<p>Ondalis propose un exercice de perte du siège. Un ancien devis de test ne prouve rien sur le partage DAF. Karim demande à Léa de travailler à partir de la seule copie distante du budget pendant que Repo01-Durci est déconnecté.</p>
<p>Rends Repo01-Durci indisponible depuis Backup Repositories et garde-le déconnecté pour le bilan. Restaure <b>DAF/Budget.xlsx</b> dans un <b>Dossier alternatif</b>, vérifie le document avec Léa et établis le rapport. Fixe un rappel de recette tous les <b>30 jours</b>.</p>
<p>Dans Security & Compliance, traite les six contrôles du groupe <b>Identités de secours</b>. Pour chacun, applique le profil attendu, puis consigne une revue positive de Quentin à partir du dossier d’exercice <code>REC-2026</code> en ajoutant la référence du contrôle. Fige le bilan du groupe. Les références sont simulées, aucune donnée sensible ne doit être saisie.</p>`,
      (L) => {
        protect(L, "cloud", 30);
        const p = B.seed(L, "files", -60);
        B.copy(L, p.id, "cloud");
        B.entry(L, "Audit", "REC-2026 · essais d’identité disponibles auprès de Quentin");
      },
      [
        objective(
          "Mettre Repo01-Durci hors ligne sans perdre la disponibilité de la copie distante verrouillée.",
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
        "La projection de panne est utile pour prévoir le résultat, mais elle ne coupe aucun accès. Décoche réellement Repository reachable sur Repo01-Durci. Une copie autonome sur S3-Paris reste lisible.",
        "Le budget est un fichier du partage DAF. L’essai doit viser le dossier de comparaison. Validate et Scan Backup sur le point objet, choisis le chemin précis et sollicite la personne responsable des fichiers.",
        "Le calendrier des recettes est distinct du calendrier des collectes. Dans Security & Compliance, un réglage conforme peut encore être À tester. Lis la méthode de contrôle et sélectionne Quentin pour chaque revue.",
        "Renseigne par exemple REC-2026-realm pour le contrôle de l’annuaire. Une correction après revue retire le statut éprouvé. Reviens au groupe Identités de secours lorsque le compteur atteint 6 sur 6 puis clique sur Émettre le bilan.",
      ],
      [
        "Dans Backup Repositories → Repo01-Durci, décoche Repository reachable et clique sur Apply. Laisse S3-Paris en ligne avec son immuabilité. Ouvre la copie du partage dans Backups → Object Storage.",
        "Validate, Scan Backup, puis Restore de DAF/Budget.xlsx en Guest files restore vers Dossier alternatif. Dans History → Restore, valide avec Léa puis Issue report. Règle Remind every (days) à 30 dans Restore test reminder.",
        "Ouvre Security & Compliance → Identités de secours. Pour chaque contrôle, consulte le profil attendu, choisis la valeur dans Choix autorisé et clique sur Enregistrer le contrôle avant de consigner la revue.",
        "Contrôle notamment l’indépendance de l’annuaire, le second facteur matériel et la lecture limitée aux sources. Traite aussi l’approbation, la session et l’accès de secours selon les fiches.",
        "Sur chacune des six fiches, choisis Quentin et une référence comme REC-2026-second pour le second facteur. Coche Preuve examinée et contrôle réussi puis Consigner la revue. Reviens au groupe et vérifie que les six lignes sont éprouvées.",
        "Clique sur Émettre le bilan dans le groupe Identités de secours. Ouvre le bilan obtenu et vérifie les références. Une correction ultérieure nécessite une nouvelle revue et un nouveau bilan.",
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
        "Ouvre le plan pour isoler et assainir. Une erreur de clé sur toutes les versions ne signifie pas que les données sont perdues. Dans Data Encryption Passwords, le séquestre de K1 est encore disponible. Une rotation seule ne déchiffrerait rien.",
        "Après récupération de K1, lance Scan Backup sur 11 h 35 sans tenter de restaurer cette version. L’image de 7 h est trop ancienne. Validate et Scan Backup sur celle de 10 h 10. Choisis Tout et Enclave puis fais contrôler la transaction par Sofiane.",
        "Déroule le plan dans l’ordre des prérequis. Une fois la vente validée, reviens à l’essai SQL pour émettre une preuve portant les cinq étapes. Retourne au plan pour la décision de Karim. Ne modifie pas la connexion de Repo01-Durci.",
      ],
      [
        "Dans Recovery Plans, choisis Karim et enregistre RPO 120, RTO 150, MTD 210 avec Enregistrer les objectifs. Clique sur Ouvrir l’enclave puis Assainir les accès. Vérifie que le siège reste déconnecté.",
        "Dans Data Encryption Passwords, clique sur Test recovery pour K1. Dans Backups → Object Storage, ouvre la version de 11 h 35 UTC et lance Scan Backup. Conserve le verdict Infected et l’immuabilité intacte.",
        "Ouvre la version de 10 h 10 UTC. Clique sur Validate, lance Scan Backup et contrôle le verdict Clean. Elle précède le premier indice de vingt minutes et représente 110 minutes de perte potentielle à midi.",
        "Restaure en Entire VM restore vers Enclave. Dans History → Restore, choisis Sofiane et valide les contrôles SQL. Compare la dernière vente récupérée au journal externe avant d’accepter la recette simulée.",
        "Depuis Recovery Plans, valide Enclave et réseau, AD et DNS, SQL, Portail puis Vente témoin. Enregistre le résultat de bout en bout avec Issue report sur la session de 10 h 10.",
        "Vérifie dans Restore Reports que la preuve contient les cinq étapes et le bon point. Reviens dans Recovery Plans puis clique sur Autoriser l’ouverture progressive. L’autorisation ne reconnecte aucun réseau de production.",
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
