(function (G) {
  "use strict";
  const B = (G.BKP = {});
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const day = 1440;
  const epoch = Date.UTC(2026, 11, 15, 12);
  function date(t) {
    return new Date(epoch + t * 60000).toISOString().slice(0, 16).replace("T", " ");
  }
  function requireState(condition, message) {
    if (!condition) throw Error(message);
  }
  function number(n, min, max) {
    requireState(
      Number.isInteger(+n) && n !== "" && +n >= min && +n <= max,
      "Saisis un entier entre " + min + " et " + max + ".",
    );
    return +n;
  }
  function entry(L, category, detail, status = "OK") {
    const event = { seq: ++L.seq, time: L.now, category, detail, status };
    L.ev.unshift(event);
    return event;
  }
  const sources = {
    files: {
      job: "BJ-FICHIERS01",
      label: "SRV-FICHIERS01",
      owner: "Léa",
      size: 620,
      delta: 18,
      method: "VSS",
      objects: ["DAF/Budget.xlsx", "Commerce/Contrat.pdf", "Stade/Badges.csv"],
      test: "Ouvrir Budget.xlsx avec un compte DAF, comparer les formules et vérifier le refus au compte boutique.",
    },
    sql: {
      job: "BJ-SQL01",
      label: "SQL01 · Billetterie",
      owner: "Sofiane",
      size: 240,
      delta: 6,
      method: "SQL",
      objects: ["Billetterie", "Ventes", "Journaux"],
      test: "Contrôler la base restaurée, rapprocher le dernier billet et vérifier une réservation avec annulation.",
    },
    ad: {
      job: "BJ-AD01",
      label: "SRV-AD01",
      owner: "Quentin",
      size: 80,
      delta: 2,
      method: "État système",
      objects: ["État système", "SYSVOL", "DNS intégré"],
      test: "Suivre le plan de récupération de forêt en enclave. Contrôler DNS, SYSVOL, authentification et réplication avant reconnexion.",
    },
    mail: {
      job: "BJ-M365",
      label: "M365 · Aurora",
      owner: "Hugo",
      size: 450,
      delta: 9,
      method: "API",
      objects: [
        "Thomas/Devis.eml",
        "Léa/Planning.ics",
        "Équipe/Projet.docx",
        "Thomas/Offre.xlsx",
      ],
      test: "Comparer expéditeur, pièce jointe et destinataires dans une boîte témoin. Contrôler les droits de partage à part.",
    },
    entra: {
      job: "BJ-ENTRA",
      label: "Entra · aurora-sport.fr",
      owner: "Quentin",
      size: 12,
      delta: 1,
      method: "API",
      objects: ["Groupes.json", "Applications.json", "Accès conditionnel.json"],
      test: "Comparer les identifiants des groupes et les références des stratégies dans le bac de recette. Aucun secret exporté.",
    },
    web: {
      job: "BJ-WEB01",
      label: "web01",
      owner: "Sofiane",
      size: 40,
      delta: 2,
      method: "Script",
      objects: ["Configuration", "Ressources", "Manifestes"],
      test: "Servir une page depuis le clone, tester la réservation avec la base de recette et contrôler les certificats.",
    },
  };
  const stages = {
    socle: {
      label: "Enclave et réseau",
      needs: [],
      minutes: 12,
      check: "Réseau isolé, temps et résolution de secours",
    },
    identite: {
      label: "AD et DNS",
      needs: ["socle"],
      minutes: 18,
      check: "Authentification témoin et résolution interne",
    },
    base: {
      label: "SQL",
      needs: ["identite"],
      minutes: 22,
      check: "Intégrité et dernière transaction",
    },
    portail: {
      label: "Portail",
      needs: ["base"],
      minutes: 8,
      check: "Parcours du guichet en recette",
    },
    vente: {
      label: "Vente témoin",
      needs: ["portail"],
      minutes: 10,
      check: "Billet unique, paiement simulé puis annulation",
    },
  };
  function base(n) {
    const L = {
      n,
      now: 0,
      seq: 0,
      ev: [],
      ui: { route: "home" },
      R: {},
      files: {},
      jobs: {},
      points: [],
      tests: [],
      reports: [],
      runs: [],
      controls: {},
      exceptions: {},
      reviews: [],
      exports: [],
      repo: {
        local: {
          label: "Repo01-Durci",
          site: "Siège",
          type: "XFS",
          limit: 12000,
          days: 0,
          mode: "Aucun",
          online: true,
        },
        cloud: {
          label: "S3-Paris",
          site: "Paris · eu-west-3",
          type: "S3",
          limit: 24000,
          days: 0,
          mode: "Aucun",
          online: true,
        },
        tape: {
          label: "Bandes-Ondalis",
          site: "Ondalis",
          type: "LTO",
          limit: 8000,
          days: 0,
          mode: "Aucun",
          online: false,
        },
      },
      host: {
        service: true,
        boot: true,
        ssh: true,
        sshBoot: true,
        sync: true,
        mounted: true,
        mode: "755",
        owner: "root",
        group: "root",
      },
      key: {
        active: "K1",
        versions: { K1: { available: true, escrow: false, tested: false } },
      },
      plan: {
        rpo: 240,
        rto: 360,
        mtd: 480,
        owner: "",
        started: [],
        elapsed: 0,
        isolated: false,
        incident: false,
        cutoff: -90,
        declaredAt: 0,
        approved: false,
        clean: false,
      },
      policy: { daily: 7, weekly: 0, monthly: 0, yearly: 0 },
      schedule: { interval: 0, next: 0 },
      scopes: { mail: false, entra: false },
      incidents: [],
      notes: [],
      scenarios: [],
    };
    for (const id in sources) {
      const s = sources[id];
      L.jobs[id] = {
        id,
        enabled: false,
        interval: 1440,
        mode: "Complète",
        method: "Crash",
        cbt: false,
        crypto: false,
        repo: "local",
        copy: "",
        next: 1440,
        log: 0,
        cycle: 7,
      };
    }
    for (const field of Object.values(fields)) L.controls[field.id] = field.initial;
    return L;
  }
  // Nom de la sauvegarde tel que Veeam l'affiche : tâche primaire, tâche de copie ou tâche de bande.
  function backupName(L, job, repo) {
    const j = L.jobs[job], name = sources[job].job;
    if (repo === "tape") return "TJ-" + name.slice(3) + "-Ondalis";
    if (repo === j.repo) return name;
    return j.copyName || "BCJ-" + name.slice(3) + "-" + (L.repo[repo]?.label || repo);
  }
  function getPoint(L, id) {
    return L.points.find((p) => p.id === id);
  }
  function used(L, repo) {
    return L.points.filter((p) => p.repo === repo).reduce((a, p) => a + p.size, 0);
  }
  function ready(L, repo) {
    const r = L.repo[repo];
    return !!r && r.online && (repo !== "local" || (L.host.mounted && L.host.service));
  }
  function sshRestricted(L) {
    const fw = L.host.firewall;
    const ssh = fw?.rules.filter((rule) => rule.port === 22);
    return fw?.enabled && fw.incoming === "deny" && ssh.length === 1 &&
      ["10.40.8.10", "10.40.8.10/32"].includes(ssh[0].from);
  }
  function maintenanceReady(L) {
    const h = L.host;
    return h.vaultAccount && h.vaultPasswordLocked && h.vaultShell === "/usr/sbin/nologin" &&
      sshRestricted(L) && h.firewall.rules.some((rule) => [6162, 7443].includes(rule.port) && rule.from === "10.40.8.0/24");
  }
  function hardened(L) {
    let h = L.host;
    return (
      (L.n !== 3 || maintenanceReady(L)) &&
      h.service &&
      h.boot &&
      !h.ssh &&
      !h.sshBoot &&
      h.sync &&
      h.mounted &&
      h.mode === "700" &&
      h.owner === "vault" &&
      h.group === "vault"
    );
  }
  function locked(L, p) {
    return !!p && (p.hold || p.until > L.now);
  }
  function chain(L, p) {
    const out = [];
    while (p) {
      if (out.includes(p)) return [];
      out.unshift(p);
      if (!p.parent) return p.full ? out : [];
      p = getPoint(L, p.parent);
    }
    return [];
  }
  function reason(L, p) {
    if (!p) return "Point introuvable";
    const path = chain(L, p);
    if (!path.length) return "Chaîne interrompue";
    for (const item of path) {
      if (!ready(L, item.repo)) return "Dépôt inaccessible · " + item.repo;
      if (item.key && !L.key.versions[item.key]?.available)
        return "Clé indisponible · " + item.key;
      if (item.damaged) return "Empreinte invalide · " + item.id;
    }
    return "";
  }
  function latest(L, id, repo) {
    return L.points.find((p) => p.job === id && (!repo || p.repo === repo));
  }
  function config(L, id, data) {
    let j = { ...L.jobs[id], ...data, id };
    requireState(
      !!sources[id] && !!L.repo[j.repo] && j.repo !== "tape",
      "Source ou dépôt principal incorrect.",
    );
    requireState(
      !j.copy || (L.repo[j.copy] && j.copy !== j.repo),
      "Choisis un autre dépôt pour la copie.",
    );
    j.interval = number(j.interval, 15, 10080);
    j.cycle = number(j.cycle, 2, 90);
    j.log = number(j.log, 0, 1440);
    requireState(
      !j.log || (id === "sql" && j.method === "SQL"),
      "Les journaux exigent le traitement SQL.",
    );
    requireState(
      !j.cbt || !["mail", "entra"].includes(id),
      "CBT indisponible pour les API SaaS.",
    );
    requireState(
      ["Crash", sources[id].method].includes(j.method),
      "Traitement incompatible avec la source.",
    );
    requireState(
      ["Complète", "Incrémentale", "Différentielle", "Synthétique"].includes(j.mode),
      "Méthode inconnue.",
    );
    j.next = L.now + j.interval;
    L.jobs[id] = j;
    entry(L, "Configuration", sources[id].label + " · " + j.mode);
  }
  function setRepo(L, id, data) {
    let r = L.repo[id];
    requireState(!!r, "Dépôt inconnu");
    let days = number(data.days ?? r.days, 0, 3650),
      mode = data.mode ?? r.mode;
    requireState(
      [
        "Aucun",
        ...(id === "cloud"
          ? ["Governance", "Compliance"]
          : id === "local"
            ? ["Linux"]
            : []),
      ].includes(mode),
      "Mode incompatible",
    );
    requireState(
      (mode === "Aucun") === (days === 0),
      "Associe une durée positive au verrou ou zéro au mode Aucun.",
    );
    requireState(
      mode !== "Linux" || hardened(L),
      "Le dépôt exige vault:vault, 700, agent actif au démarrage, temps synchronisé et SSH coupé.",
    );
    const limit = number(data.limit ?? r.limit, Math.max(1, used(L, id)), 1000000);
    Object.assign(r, { mode, days, limit, online: data.online ?? r.online });
    entry(L, "Dépôt", r.label + " · " + mode + " · " + days + " j");
  }
  function layout(L, j, force) {
    const prev = latest(L, j.id, j.repo),
      source = sources[j.id],
      path = chain(L, prev);
    const since = L.points.filter(
      (p) =>
        p.repo === j.repo &&
        p.job === j.id &&
        L.points.indexOf(p) <= L.points.indexOf(path[0]),
    ).length;
    let type = force || j.mode;
    if (!prev || (["Incrémentale", "Différentielle"].includes(type) && since >= j.cycle))
      type = "Complète";
    if (type === "Synthétique" && since < j.cycle && !force) type = "Incrémentale";
    const full = ["Complète", "Synthétique"].includes(type);
    const parent = full ? "" : type === "Différentielle" ? path[0]?.id : prev?.id;
    const size = full
      ? source.size
      : Math.min(
          source.size,
          source.delta * (type === "Différentielle" ? Math.max(1, since) : 1),
        );
    const read = type === "Complète" || !j.cbt ? source.size : source.delta;
    return { type, full, parent, size, read };
  }
  function put(L, point, repo) {
    const r = L.repo[repo];
    requireState(ready(L, repo), "Dépôt hors ligne · " + r.label);
    requireState(
      used(L, repo) + point.size <= r.limit,
      "Capacité insuffisante · " + r.label,
    );
    requireState(r.mode !== "Linux" || hardened(L), "Dépôt Linux hors politique");
    let p = {
      ...point,
      id: "P" + ++L.seq,
      repo,
      mode: r.mode,
      until: r.days ? L.now + day * r.days : 0,
      hold: false,
      scan: "À analyser",
      verified: false,
    };
    if (r.days)
      for (const parent of chain(L, getPoint(L, p.parent)))
        parent.until = Math.max(parent.until, p.until);
    L.points.unshift(p);
    entry(L, "Écriture", p.id + " · " + r.label + " · " + p.size + " Gio");
    return p;
  }
  function copy(L, id, target) {
    let p = getPoint(L, id);
    requireState(!reason(L, p), reason(L, p));
    requireState(target !== p.repo, "Dépôt identique");
    return put(
      L,
      {
        ...p,
        full: true,
        parent: "",
        size: sources[p.job].size,
        type: "Copie autonome",
        origin: p.id,
        infected: chain(L, p).some((x) => x.infected),
      },
      target,
    );
  }
  function run(L, id, force) {
    let j = L.jobs[id],
      source = sources[id],
      row = { time: L.now, job: id, status: "En cours", point: "", detail: "" };
    L.runs.unshift(row);
    try {
      requireState(j?.enabled, "Active la tâche avant exécution.");
      requireState(!L.plan.incident, "Collecte suspendue pendant le confinement.");
      if (id in L.scopes)
        requireState(
          L.scopes[id] && j.method === "API",
          "Autorisation API ou périmètre absent.",
        );
      if (j.crypto)
        requireState(
          L.key.versions[L.key.active].available,
          "Clé de chiffrement inaccessible",
        );
      const shape = layout(L, j, force);
      if (!shape.full || shape.type === "Synthétique") {
        let prev = shape.parent ? getPoint(L, shape.parent) : latest(L, id, j.repo);
        requireState(!reason(L, prev), reason(L, prev));
      }
      let p = put(
        L,
        {
          ...shape,
          job: id,
          time: L.now,
          method: j.method,
          consistent: j.method === source.method,
          key: j.crypto ? L.key.active : "",
          log: j.log,
          objects: source.objects.slice(),
          infected: false,
          damaged: false,
        },
        j.repo,
      );
      row.point = p.id;
      row.read = p.read;
      row.size = p.size;
      if (j.copy) row.secondary = copy(L, p.id, j.copy).id;
      row.status = "OK";
      row.detail = p.type;
      return p;
    } catch (error) {
      row.status = row.point ? "Partiel" : "Échec";
      row.detail = error.message;
      entry(L, "Tâche", source.label + " · " + row.detail, row.status);
      throw error;
    }
  }
  function scan(L, id) {
    let p = getPoint(L, id);
    requireState(!reason(L, p), reason(L, p));
    p.scan = chain(L, p).some((x) => x.infected) ? "Alerte" : "Sans détection";
    p.scanned = L.now;
    entry(L, "Analyse", id + " · " + p.scan, p.scan === "Alerte" ? "Alerte" : "OK");
    return p.scan;
  }
  function verify(L, id) {
    let p = getPoint(L, id);
    requireState(!reason(L, p), reason(L, p));
    p.verified = true;
    entry(L, "Intégrité", id + " · chaîne relue");
  }
  function restore(L, id, object = "Tout", target = "Enclave") {
    let p = getPoint(L, id);
    requireState(!reason(L, p), reason(L, p));
    requireState(
      object === "Tout" || p.objects.includes(object),
      "Objet absent du point.",
    );
    requireState(
      ["Enclave", "Boîte témoin", "Dossier alternatif", "Recette"].includes(target),
      "Cible inconnue.",
    );
    requireState(
      target !== "Boîte témoin" || p.job === "mail",
      "La cible attend un message M365.",
    );
    requireState(p.scan !== "Alerte", "Point en quarantaine.");
    if (L.plan.incident)
      requireState(
        L.plan.isolated &&
          target === "Enclave" &&
          p.scan === "Sans détection" &&
          p.time < L.plan.cutoff &&
          p.verified,
        "Crise · isole la cible et choisis un point vérifié, analysé et antérieur au premier indice.",
      );
    const size = object === "Tout" ? sources[p.job].size : 1;
    const t = {
      id: "T" + ++L.seq,
      time: L.now,
      point: id,
      job: p.job,
      object,
      target,
      minutes: Math.ceil(size / (p.repo === "local" ? 12 : 4)) + 3,
      passed: false,
      reviewer: "",
      result: "En attente",
    };
    L.tests.unshift(t);
    entry(L, "Restauration", id + " → " + target + " · " + object);
    return t;
  }
  function accept(L, id, reviewer) {
    const test = L.tests.find((t) => t.id === id);
    requireState(test, "Essai introuvable");
    let p = getPoint(L, test.point);
    requireState(
      p && p.verified && p.scan === "Sans détection",
      "Vérifie la chaîne et analyse le point avant la recette.",
    );
    requireState(
      reviewer === sources[test.job].owner,
      "Validation attendue de " + sources[test.job].owner,
    );
    requireState(
      p.consistent,
      "Le contrôle applicatif de ce scénario échoue sur une image de type Crash.",
    );
    test.reviewer = reviewer;
    test.passed = true;
    test.result = sources[test.job].test;
    entry(L, "Recette", test.id + " validé par " + reviewer);
  }
  function report(L, id) {
    let t = L.tests.find((x) => x.id === id);
    requireState(t?.passed, "Une recette réussie est nécessaire.");
    const p = getPoint(L, t.point);
    requireState(p, "Point absent du catalogue.");
    const r = {
      ...clone(t),
      id: "R" + ++L.seq,
      test: id,
      issued: L.now,
      sourceTime: p.time,
      repo: p.repo,
      scan: p.scan,
      method: p.method,
      chain: chain(L, p).map((x) => x.id),
      elapsed: L.plan.elapsed,
      steps: L.plan.started.slice(),
      rpo: L.plan.rpo,
      rto: L.plan.rto,
      age: (L.plan.incident ? L.plan.declaredAt ?? 0 : t.time) - p.time,
    };
    L.reports.unshift(r);
    entry(L, "Rapport", r.id + " · " + t.id);
    return r;
  }
  function schedule(L, interval) {
    interval = number(interval, 0, 365);
    L.schedule = { interval, next: L.now + interval * day };
    entry(L, "Exercices", interval ? interval + " j" : "Arrêt");
  }
  function retention(L, data) {
    const p = {};
    for (const k of Object.keys(L.policy))
      p[k] = number(data[k], k === "daily" ? 1 : 0, 3650);
    L.policy = p;
    entry(L, "GFS", Object.values(p).join(" / "));
  }
  function keep(L) {
    const reasons = {},
      buckets = {};
    function mark(p, label) {
      (reasons[p.id] ??= []).push(label);
    }
    for (const p of L.points) {
      if (locked(L, p)) mark(p, p.hold ? "Gel" : "Verrou");
      if (L.now - p.time < L.policy.daily * day) mark(p, "Fenêtre quotidienne");
      if (!p.full) continue;
      let d = new Date(epoch + p.time * 60000);
      for (const [field, bucket] of Object.entries({
        weekly: Math.floor((p.time + 1.5 * day) / 10080),
        monthly: date(p.time).slice(0, 7),
        yearly: d.getUTCFullYear(),
      })) {
        const key = [p.job, p.repo, field].join("/");
        let set = (buckets[key] ??= new Set());
        if (set.size < L.policy[field] && !set.has(bucket)) {
          set.add(bucket);
          mark(p, field);
        }
      }
    }
    for (const p of L.points)
      if (reasons[p.id])
        for (const x of chain(L, p).slice(0, -1))
          if (!reasons[x.id]) mark(x, "Dépendance de " + p.id);
    return reasons;
  }
  function purge(L) {
    const reasons = keep(L);
    let count = L.points.length;
    L.points = L.points.filter((p) => reasons[p.id] || !ready(L, p.repo));
    entry(L, "Purge", count - L.points.length + " point(s) supprimé(s)");
  }
  function rotate(L) {
    let k = "K" + (Object.keys(L.key.versions).length + 1);
    L.key.versions[k] = { available: true, tested: false, escrow: false };
    L.key.active = k;
    entry(L, "Rotation", k);
  }
  function keys(L, id, action) {
    const k = L.key.versions[id];
    requireState(k, "Version inconnue");
    if (action === "escrow") {
      requireState(k.available, "Clé absente");
      k.escrow = true;
    } else if (action === "test") {
      requireState(k.escrow, "Dépose la clé sous séquestre.");
      k.tested = true;
      k.available = true;
    } else if (action === "disable") {
      requireState(k.escrow, "Sans séquestre, perte irréversible.");
      k.available = false;
    } else throw Error("Opération inconnue");
    entry(L, "Clés", id + " · " + action);
  }
  function budget(L, data) {
    let rpo = number(data.rpo, 1, 10080),
      rto = number(data.rto, 1, 10080),
      mtd = number(data.mtd, rto + 1, 43200);
    Object.assign(L.plan, { rpo, rto, mtd, owner: data.owner });
    entry(L, "PRA", "Objectifs en minutes · " + [rpo, rto, mtd].join(" / "));
  }
  function step(L, id) {
    const a = L.plan,
      s = stages[id];
    requireState(a.isolated, "Prépare une zone isolée.");
    requireState(
      !a.started.includes(id) && s.needs.every((k) => a.started.includes(k)),
      "Dépendances manquantes ou étape déjà validée.",
    );
    if (a.incident && id === "base")
      requireState(
        a.clean &&
          L.tests.some(
            (t) =>
              t.job === "sql" &&
              t.passed &&
              t.target === "Enclave" &&
              t.object === "Tout",
          ),
        "Assainis les accès et valide la base restaurée.",
      );
    a.started.push(id);
    a.elapsed += s.minutes;
    entry(L, "PRA", s.check + " · +" + s.minutes + " min");
  }
  function advance(L, minutes) {
    let end = L.now + number(minutes, 1, 43200);
    let count = 0;
    while (L.now < end) {
      const jobs = Object.values(L.jobs).filter((j) => j.enabled && !L.plan.incident);
      let next = Math.min(
        end,
        ...jobs.map((j) => j.next),
        L.schedule.interval ? L.schedule.next : Infinity,
      );
      if (++count > 500) throw Error("Limite de 500 échéances atteinte. Réduis le pas.");
      L.now = next;
      for (const j of jobs)
        if (j.next <= next) {
          j.next = next + j.interval;
          try {
            run(L, j.id);
          } catch {}
        }
      if (L.schedule.interval && L.schedule.next <= next) {
        entry(L, "Exercices", "Recette manuelle attendue", "À faire");
        L.schedule.next += L.schedule.interval * day;
      }
    }
    entry(L, "Horloge", date(L.now));
  }
  function seed(L, id, time, repo = "local", infected = false) {
    let s = sources[id];
    return put(
      L,
      {
        job: id,
        time,
        repo,
        method: s.method,
        type: "Complète",
        full: true,
        size: s.size,
        read: s.size,
        key: "K1",
        parent: "",
        objects: s.objects.slice(),
        consistent: true,
        infected,
        damaged: false,
        log: id === "sql" ? 15 : 0,
      },
      repo,
    );
  }
  Object.assign(B, {
    backupName,
    base,
    clone,
    date,
    day,
    entry,
    sources,
    stages,
    getPoint,
    used,
    ready,
    hardened,
    sshRestricted,
    maintenanceReady,
    locked,
    chain,
    reason,
    latest,
    config,
    setRepo,
    layout,
    copy,
    run,
    scan,
    verify,
    restore,
    accept,
    report,
    schedule,
    retention,
    keep,
    purge,
    rotate,
    keys,
    budget,
    step,
    advance,
    seed,
    number,
    requireState,
  });

  const groups = {
      access: {
        id: "access",
        title: "Identités de secours",
        owner: "Quentin",
        caseText:
          "En pleine panne de forêt, tu dois administrer le coffre depuis un poste sain.",
        label: "Identité",
        items: ["realm", "second", "rights", "approval", "session", "rescue"],
      },
      network: {
        id: "network",
        title: "Flux et isolement",
        owner: "Sofiane",
        caseText:
          "Le siège est inaccessible et la boutique doit restaurer une copie sans interroger les serveurs compromis.",
        label: "Réseau",
        items: ["admin", "relay", "zone", "dns", "clock", "link"],
      },
      storage: {
        id: "storage",
        title: "Supports et rotation",
        owner: "Léa",
        caseText:
          "Une panne électrique touche toutes les baies du siège et rend indisponible le catalogue local.",
        label: "Stockage",
        items: ["failure", "medium", "reader", "reserve", "index", "seal"],
      },
      object: {
        id: "object",
        title: "Versions objet",
        owner: "Quentin",
        caseText:
          "L’équipe cloud doit prouver que le coffre distant survivra à une suppression logique de la clé objet.",
        label: "Objet",
        items: ["versions", "retention", "bypass", "hold", "billing", "remoteKey"],
      },
      application: {
        id: "application",
        title: "Cohérence des charges",
        owner: "Sofiane",
        caseText:
          "Les machines démarrent en recette mais la dernière transaction de billetterie reste introuvable.",
        label: "Applications",
        items: ["writer", "sqlModel", "lsn", "directory", "changed", "freeze"],
      },
      saas: {
        id: "saas",
        title: "Locataire et périmètre",
        owner: "Hugo",
        caseText:
          "Un nouveau site commercial et plusieurs boîtes partagées sont apparus depuis la dernière revue.",
        label: "SaaS",
        items: ["discovery", "consent", "throttle", "sharing", "mapping", "secrets"],
      },
      drill: {
        id: "drill",
        title: "Preuves et exercices",
        owner: "Léa",
        caseText:
          "Karim demande de justifier la durée annoncée à la direction avec une preuve reproductible.",
        label: "Recette",
        items: ["start", "end", "sample", "witness", "evidence", "follow"],
      },
      crisis: {
        id: "crisis",
        title: "Sortie de crise",
        owner: "Karim",
        caseText:
          "Un chiffrement de masse a été signalé après plusieurs jours d’activité anormale sur le réseau.",
        label: "Crise",
        items: ["time", "forensic", "scanner", "gold", "renew", "open"],
      },
    },
    fields = {
      realm: {
        id: "realm",
        title: "Annuaire du coffre",
        group: "access",
        choices: ["AD de production", "Annuaire indépendant", "Compte partagé"],
        initial: "AD de production",
        expected: "Annuaire indépendant",
        risk: "Une indisponibilité de la forêt coupe aussi les connexions fédérées.",
        action: "Ouvrir une session locale de secours en coupant la liaison au domaine.",
        evidence: "Journal de connexion sans dépendance AD",
      },
      second: {
        id: "second",
        title: "Second facteur",
        group: "access",
        choices: ["SMS", "Clé matérielle", "Absent"],
        initial: "SMS",
        expected: "Clé matérielle",
        risk: "Un accès privilégié mérite une authentification résistante à l’hameçonnage.",
        action:
          "Contrôler le facteur de repli et conserver deux clés attribuées séparément.",
        evidence: "Inventaire des clés et test de connexion",
      },
      rights: {
        id: "rights",
        title: "Rôle de collecte",
        group: "access",
        choices: ["Administrateur", "Lecture des sources", "Operator global"],
        initial: "Administrateur",
        expected: "Lecture des sources",
        risk: "Un agent qui lit les sources n’a généralement pas à administrer les rétentions.",
        action: "Comparer les autorisations effectives avec la matrice des charges.",
        evidence: "Export des droits par source",
      },
      approval: {
        id: "approval",
        title: "Effacement exceptionnel",
        group: "access",
        choices: ["Opérateur seul", "Double validation", "Aucun contrôle"],
        initial: "Opérateur seul",
        expected: "Double validation",
        risk: "Une erreur humaine peut supprimer simultanément catalogue et copies modifiables.",
        action: "Faire refuser une demande sans second approbateur sur un lot témoin.",
        evidence: "Ticket nominatif et refus horodaté",
      },
      session: {
        id: "session",
        title: "Durée de session (min)",
        group: "access",
        choices: ["120", "60", "15", "480"],
        initial: "120",
        expected: "15",
        risk: "Un poste oublié prolonge la fenêtre d’utilisation du jeton.",
        action:
          "Vérifier la fin de session sur le bastion et la demande de réauthentification.",
        evidence: "Heures de début et de fin de session",
      },
      rescue: {
        id: "rescue",
        title: "Procédure d’urgence",
        group: "access",
        choices: ["Wiki interne", "Pli scellé hors site", "Boîte M365"],
        initial: "Wiki interne",
        expected: "Pli scellé hors site",
        risk: "Le wiki et la messagerie dépendent parfois du service à reconstruire.",
        action: "Faire retirer le pli par les deux gardiens lors d’un exercice annoncé.",
        evidence: "Bordereau de retrait puis renouvellement",
      },
      admin: {
        id: "admin",
        title: "Chemin de gestion",
        group: "network",
        choices: ["Réseau bureautique", "Bastion dédié", "Internet direct"],
        initial: "Réseau bureautique",
        expected: "Bastion dédié",
        risk: "Les postes du quotidien ne doivent pas joindre le plan de gestion.",
        action:
          "Vérifier les journaux de filtrage depuis une zone bureautique et le bastion.",
        evidence: "Matrice de flux approuvée par exploitation",
      },
      relay: {
        id: "relay",
        title: "Transport des blocs",
        group: "network",
        choices: ["Clair", "TLS vérifié", "TLS sans validation"],
        initial: "Clair",
        expected: "TLS vérifié",
        risk: "Le chiffrement sans validation du pair laisse planer un doute sur le destinataire.",
        action:
          "Simuler un certificat expiré en recette et constater l’arrêt de la copie.",
        evidence: "Chaîne de confiance et trace du refus",
      },
      zone: {
        id: "zone",
        title: "Accès du clone",
        group: "network",
        choices: ["Production", "Enclave sans route", "VLAN invité"],
        initial: "Production",
        expected: "Enclave sans route",
        risk: "Un clone peut annoncer un ancien nom DNS ou envoyer des commandes réelles.",
        action:
          "Vérifier les tables de routage et utiliser des services factices en enclave.",
        evidence: "Plan d’adressage et tests de non-connectivité",
      },
      dns: {
        id: "dns",
        title: "Résolution initiale",
        group: "network",
        choices: ["DNS de production", "Résolveur de secours", "DNS public seul"],
        initial: "DNS de production",
        expected: "Résolveur de secours",
        risk: "Le serveur de sauvegarde doit résoudre ses dépendances privées avant AD.",
        action: "Résoudre le nom du coffre et du gestionnaire de clés en mode dégradé.",
        evidence: "Résultat DNS avec horodatage",
      },
      clock: {
        id: "clock",
        title: "Temps de référence",
        group: "network",
        choices: ["Horloge manuelle", "Sources NTP surveillées", "Heure du poste"],
        initial: "Horloge manuelle",
        expected: "Sources NTP surveillées",
        risk: "Une dérive complique la comparaison des preuves et des échéances de verrou.",
        action:
          "Comparer les écarts entre dépôts et alerter sur une perte de synchronisation.",
        evidence: "Historique des écarts en UTC",
      },
      link: {
        id: "link",
        title: "Lien de secours",
        group: "network",
        choices: ["Même fourreau", "Route indépendante", "Aucun"],
        initial: "Même fourreau",
        expected: "Route indépendante",
        risk: "Deux contrats peuvent emprunter le même chemin physique.",
        action: "Tester un transfert hors production sur la liaison secondaire.",
        evidence: "Débit utile observé et identifiant du trajet",
      },
      failure: {
        id: "failure",
        title: "Emplacement de secours",
        group: "storage",
        choices: ["Même baie", "Autre baie locale", "Autre site"],
        initial: "Même baie",
        expected: "Autre site",
        risk: "Séparer des volumes ne protège pas de la perte du bâtiment.",
        action: "Identifier l’alimentation et le site physique de chaque exemplaire.",
        evidence: "Inventaire des domaines de panne",
      },
      medium: {
        id: "medium",
        title: "Support secondaire",
        group: "storage",
        choices: ["Même volume", "Cartouche externe", "Snapshot local"],
        initial: "Même volume",
        expected: "Cartouche externe",
        risk: "Une cartouche éjectée résiste à une erreur de suppression distante.",
        action: "Effectuer une rotation et contrôler le numéro de série à réception.",
        evidence: "Bordereau de transport scellé",
      },
      reader: {
        id: "reader",
        title: "Lecteur de reprise",
        group: "storage",
        choices: ["Au siège", "Compatible hors site", "Non inventorié"],
        initial: "Au siège",
        expected: "Compatible hors site",
        risk: "Les générations de lecteurs ne lisent pas toutes les mêmes bandes.",
        action: "Monter un échantillon sur le lecteur du site de secours.",
        evidence: "Référence du lecteur et test de lecture",
      },
      reserve: {
        id: "reserve",
        title: "Marge libre cible (%)",
        group: "storage",
        choices: ["5", "10", "25", "0"],
        initial: "5",
        expected: "25",
        risk: "Une fusion ou une complète active peut consommer plus que le delta journalier.",
        action: "Confronter la marge au pic observé pendant une synthèse et une copie.",
        evidence: "Courbe du pic et espace réellement libre",
      },
      index: {
        id: "index",
        title: "Copie du catalogue",
        group: "storage",
        choices: ["Locale seulement", "Export séparé", "Aucune"],
        initial: "Locale seulement",
        expected: "Export séparé",
        risk: "Un dépôt intact reste coûteux à réindexer lorsque le catalogue disparaît.",
        action: "Importer le catalogue sur une machine vierge avec les bonnes clés.",
        evidence: "Durée de réimport et nombre de points",
      },
      seal: {
        id: "seal",
        title: "Chaîne de garde",
        group: "storage",
        choices: ["Sans registre", "Scellé numéroté", "Photo seule"],
        initial: "Sans registre",
        expected: "Scellé numéroté",
        risk: "Un support déplacé exige une responsabilité nominative du départ au retour.",
        action: "Comparer numéro du scellé, date et identité à la réception.",
        evidence: "Registre de remise signé",
      },
      versions: {
        id: "versions",
        title: "Lecture du catalogue",
        group: "object",
        choices: ["Clés courantes", "Toutes les versions", "Marqueurs seuls"],
        initial: "Clés courantes",
        expected: "Toutes les versions",
        risk: "Un marqueur de suppression masque la version courante sans détruire toutes les versions.",
        action:
          "Lister les identifiants de versions et accéder explicitement au contenu retenu.",
        evidence: "Identifiant de version et empreinte",
      },
      retention: {
        id: "retention",
        title: "Preuve de rétention",
        group: "object",
        choices: ["Défaut du bucket", "Métadonnée de version", "Date du fichier"],
        initial: "Défaut du bucket",
        expected: "Métadonnée de version",
        risk: "Le défaut ne donne pas la date effective des anciennes versions.",
        action:
          "Inspecter le mode et la date de rétention sur un échantillon ancien et récent.",
        evidence: "Relevé de rétention par version",
      },
      bypass: {
        id: "bypass",
        title: "Dérogation Governance",
        group: "object",
        choices: ["Rôle de collecte", "Rôle de crise séparé", "Tous les comptes"],
        initial: "Rôle de collecte",
        expected: "Rôle de crise séparé",
        risk: "Une dérogation autorisée affaiblit la garantie si elle appartient au producteur.",
        action: "Relire les politiques effectives avec un responsable distinct.",
        evidence: "Revue des rôles et restrictions",
      },
      hold: {
        id: "hold",
        title: "Gel juridique",
        group: "object",
        choices: ["Expiration fixe", "Levée contrôlée", "Purge normale"],
        initial: "Expiration fixe",
        expected: "Levée contrôlée",
        risk: "Un gel légal peut rester actif après l’échéance de rétention.",
        action:
          "Documenter le périmètre et faire approuver la levée par les personnes habilitées.",
        evidence: "Référence du dossier de conservation",
      },
      billing: {
        id: "billing",
        title: "Surveillance des coûts",
        group: "object",
        choices: ["Fin de trimestre", "Alerte quotidienne", "Aucune"],
        initial: "Fin de trimestre",
        expected: "Alerte quotidienne",
        risk: "Les versions verrouillées consomment de la capacité jusqu’à échéance.",
        action: "Comparer la croissance des versions avec le budget du mois.",
        evidence: "Projection du coût et seuil d’alerte",
      },
      remoteKey: {
        id: "remoteKey",
        title: "Clé du compte distant",
        group: "object",
        choices: ["Même rôle", "Administration séparée", "Clé locale unique"],
        initial: "Même rôle",
        expected: "Administration séparée",
        risk: "La perte du contrôle de la clé peut rendre illisible un objet intact.",
        action: "Réaliser un déchiffrement témoin en environnement de secours.",
        evidence: "Version utilisée et identité du gardien",
      },
      writer: {
        id: "writer",
        title: "Échec du rédacteur VSS",
        group: "application",
        choices: ["Continuer en Crash", "Arrêt et alerte", "Ignorer"],
        initial: "Continuer en Crash",
        expected: "Arrêt et alerte",
        risk: "Une réussite technique peut cacher un rédacteur applicatif en erreur.",
        action: "Examiner l’état des rédacteurs avant et après le gel.",
        evidence: "Événements VSS corrélés à la tâche",
      },
      sqlModel: {
        id: "sqlModel",
        title: "Modèle de récupération",
        group: "application",
        choices: ["Simple", "Complet", "Non recensé"],
        initial: "Simple",
        expected: "Complet",
        risk: "Le scénario exige la reprise fine par journaux et une chaîne initialisée.",
        action: "Valider le modèle puis la sauvegarde de données qui commence la chaîne.",
        evidence: "Historique des sauvegardes SQL",
      },
      lsn: {
        id: "lsn",
        title: "Continuité des journaux",
        group: "application",
        choices: ["Nom du fichier", "Contrôle des LSN", "Taille seule"],
        initial: "Nom du fichier",
        expected: "Contrôle des LSN",
        risk: "Un segment manquant bloque une reprise au-delà du trou.",
        action: "Rejouer les journaux dans l’ordre requis sur une base auxiliaire.",
        evidence: "Séquence restaurée et heure cible",
      },
      directory: {
        id: "directory",
        title: "Protection AD",
        group: "application",
        choices: ["Disque de données", "État système", "Export des comptes"],
        initial: "Disque de données",
        expected: "État système",
        risk: "La base annuaire seule ne couvre pas tous les composants de restauration.",
        action:
          "Vérifier la prise en charge du contrôleur et la procédure de récupération de forêt.",
        evidence: "Version du guide et inventaire SYSVOL",
      },
      changed: {
        id: "changed",
        title: "Suivi des blocs invalide",
        group: "application",
        choices: ["Ignorer le signal", "Relire la source", "Conserver le bitmap"],
        initial: "Ignorer le signal",
        expected: "Relire la source",
        risk: "Un historique de blocs invalide ne permet plus de déduire les changements.",
        action:
          "Suivre la procédure de réinitialisation de la plateforme puis comparer un clone.",
        evidence: "Journal de relecture et contrôle des données",
      },
      freeze: {
        id: "freeze",
        title: "Fin de gel",
        group: "application",
        choices: ["Sans contrôle", "Contrôle de reprise", "Prochaine nuit"],
        initial: "Sans contrôle",
        expected: "Contrôle de reprise",
        risk: "Un script arrêté avant la reprise peut laisser une application suspendue.",
        action: "Tester le chemin d’erreur et vérifier la reprise des écritures.",
        evidence: "Horodatages de gel et de dégel",
      },
      discovery: {
        id: "discovery",
        title: "Nouveaux objets",
        group: "saas",
        choices: ["Liste figée", "Rapprochement quotidien", "À la demande"],
        initial: "Liste figée",
        expected: "Rapprochement quotidien",
        risk: "Une tâche verte ne couvre pas les objets absents de sa sélection.",
        action: "Comparer inventaire du tenant et ressources effectivement copiées.",
        evidence: "Liste des écarts et exceptions approuvées",
      },
      consent: {
        id: "consent",
        title: "Autorisations API",
        group: "saas",
        choices: ["Globales par défaut", "Par charge", "Compte personnel"],
        initial: "Globales par défaut",
        expected: "Par charge",
        risk: "La collecte des messages ne justifie pas les droits de modification de l’annuaire.",
        action:
          "Distinguer les permissions de lecture et celles nécessaires à une réinjection.",
        evidence: "Consentements et identités applicatives",
      },
      throttle: {
        id: "throttle",
        title: "Réponse HTTP 429",
        group: "saas",
        choices: ["Boucle immédiate", "Attente indiquée", "Abandon silencieux"],
        initial: "Boucle immédiate",
        expected: "Attente indiquée",
        risk: "Une relance immédiate peut prolonger la limitation côté API.",
        action:
          "Respecter Retry-After lorsqu’il est fourni et reprendre au curseur validé.",
        evidence: "Journal des reprises et total final",
      },
      sharing: {
        id: "sharing",
        title: "Droits restaurés",
        group: "saas",
        choices: ["Héritage aveugle", "Revue avant ouverture", "Lien public"],
        initial: "Héritage aveugle",
        expected: "Revue avant ouverture",
        risk: "Un fichier peut être intact et exposé à une équipe incorrecte.",
        action: "Contrôler séparément le contenu, les groupes et les liens de partage.",
        evidence: "Comparaison des accès avant diffusion",
      },
      mapping: {
        id: "mapping",
        title: "Objets Entra recréés",
        group: "saas",
        choices: ["Nom uniquement", "Table de correspondance", "Ancien ID imposé"],
        initial: "Nom uniquement",
        expected: "Table de correspondance",
        risk: "Une recréation peut produire un identifiant différent et rompre une référence.",
        action:
          "Comparer les dépendances des stratégies avant leur activation progressive.",
        evidence: "Correspondance des identifiants et exclusions",
      },
      secrets: {
        id: "secrets",
        title: "Secrets applicatifs",
        group: "saas",
        choices: ["Export JSON", "Coffre distinct", "Courriel au support"],
        initial: "Export JSON",
        expected: "Coffre distinct",
        risk: "Un export de configuration ne rend pas les valeurs secrètes relisibles.",
        action:
          "Prévoir la réémission des secrets et tester la mise à jour des consommateurs.",
        evidence: "Registre des rotations sans valeur secrète",
      },
      start: {
        id: "start",
        title: "Début du chronomètre",
        group: "drill",
        choices: ["Début de copie", "Interruption constatée", "Arrivée du technicien"],
        initial: "Début de copie",
        expected: "Interruption constatée",
        risk: "La mobilisation consomme déjà une partie du budget métier.",
        action: "Noter l’heure de rupture puis les décisions intermédiaires.",
        evidence: "Frise UTC de l’exercice",
      },
      end: {
        id: "end",
        title: "Fin du chronomètre",
        group: "drill",
        choices: ["Démarrage VM", "Vente validée", "Fin de transfert"],
        initial: "Démarrage VM",
        expected: "Vente validée",
        risk: "Un serveur disponible peut répondre sans permettre de vendre.",
        action: "Exécuter la transaction témoin et vérifier son annulation.",
        evidence: "Ticket de vente témoin et visa métier",
      },
      sample: {
        id: "sample",
        title: "Échantillon",
        group: "drill",
        choices: ["Même point récent", "Rotation des âges", "Plus petit fichier"],
        initial: "Même point récent",
        expected: "Rotation des âges",
        risk: "Les vieilles chaînes et les archives peuvent échouer indépendamment des copies récentes.",
        action: "Alterner complète, incrément et exemplaire externalisé.",
        evidence: "Matrice des points testés",
      },
      witness: {
        id: "witness",
        title: "Responsable du visa",
        group: "drill",
        choices: ["Robot seul", "Métier désigné", "Opérateur seul"],
        initial: "Robot seul",
        expected: "Métier désigné",
        risk: "Le robot ne reconnaît pas toutes les incohérences fonctionnelles.",
        action: "Faire valider une opération représentative par son propriétaire.",
        evidence: "Visa nominatif avec résultat attendu",
      },
      evidence: {
        id: "evidence",
        title: "Conservation de la preuve",
        group: "drill",
        choices: ["Sur le clone", "Archive séparée", "Capture volatile"],
        initial: "Sur le clone",
        expected: "Archive séparée",
        risk: "La destruction du bac de test emporterait les seules traces du résultat.",
        action: "Exporter un dossier daté avec les écarts et les mesures brutes.",
        evidence: "Référence d’archive et durée de conservation",
      },
      follow: {
        id: "follow",
        title: "Traitement d’un écart",
        group: "drill",
        choices: ["Prochaine année", "Correction et nouvel essai", "Clôture automatique"],
        initial: "Prochaine année",
        expected: "Correction et nouvel essai",
        risk: "Une correction non rejouée reste une hypothèse.",
        action: "Attribuer un responsable, une échéance et un critère de succès.",
        evidence: "Deuxième résultat lié au ticket initial",
      },
      time: {
        id: "time",
        title: "Borne de confiance",
        group: "crisis",
        choices: [
          "Heure de chiffrement",
          "Premier indice crédible",
          "Fin du dernier job",
        ],
        initial: "Heure de chiffrement",
        expected: "Premier indice crédible",
        risk: "Le premier accès indésirable peut précéder de loin les symptômes.",
        action:
          "Recouper les journaux indépendants et conserver une marge d’incertitude.",
        evidence: "Chronologie validée par la cellule de crise",
      },
      forensic: {
        id: "forensic",
        title: "Conservation des traces",
        group: "crisis",
        choices: ["Réinstallation directe", "Copie sous contrôle", "Rotation ordinaire"],
        initial: "Réinstallation directe",
        expected: "Copie sous contrôle",
        risk: "La remise à zéro risque de détruire des éléments utiles à l’enquête.",
        action:
          "Coordonner la conservation avec la réponse à incident avant reconstruction.",
        evidence: "Inventaire des éléments préservés",
      },
      scanner: {
        id: "scanner",
        title: "Examen des points",
        group: "crisis",
        choices: ["Empreinte seule", "Analyse multicritère", "Taille stable"],
        initial: "Empreinte seule",
        expected: "Analyse multicritère",
        risk: "Une sauvegarde fidèle peut contenir des éléments indésirables.",
        action:
          "Croiser analyse hors ligne, indicateurs, chronologie et contrôle applicatif.",
        evidence: "Versions des outils et limites du verdict",
      },
      gold: {
        id: "gold",
        title: "Origine des systèmes",
        group: "crisis",
        choices: ["Ancien clone", "Image de confiance", "Cache de production"],
        initial: "Ancien clone",
        expected: "Image de confiance",
        risk: "L’intégrité des systèmes restaurés doit être réévaluée séparément des données.",
        action: "Reconstruire sur une base validée et à jour avant import.",
        evidence: "Référence de l’image et niveau de correctifs",
      },
      renew: {
        id: "renew",
        title: "Identifiants exposés",
        group: "crisis",
        choices: ["Conserver", "Rotation coordonnée", "Attendre expiration"],
        initial: "Conserver",
        expected: "Rotation coordonnée",
        risk: "Des accès compromis encore valides fragilisent la reprise.",
        action:
          "Coordonner la rotation depuis un plan sain et vérifier les services dépendants.",
        evidence: "Liste des accès renouvelés et sessions révoquées",
      },
      open: {
        id: "open",
        title: "Réouverture",
        group: "crisis",
        choices: ["Tout simultanément", "Par paliers surveillés", "Sans suivi"],
        initial: "Tout simultanément",
        expected: "Par paliers surveillés",
        risk: "Un retour progressif facilite la détection d’une anomalie résiduelle.",
        action: "Définir seuils de retour arrière et responsable avant le premier flux.",
        evidence: "Décision de reprise et tableau de surveillance",
      },
    };
  const controlRules = {
    realm: {
      severity: "Critique",
      related: ["admin", "second"],
      scope: "admin",
      valid: (value) =>
        ["AD de production", "Annuaire indépendant", "Compte partagé"].includes(value),
      compliant: (L) => L.controls.realm === "Annuaire indépendant",
      owner: "Quentin",
      deadline: 2,
    },
    second: {
      severity: "Majeur",
      related: ["relay", "rights"],
      scope: "admin",
      valid: (value) => ["SMS", "Clé matérielle", "Absent"].includes(value),
      compliant: (L) => L.controls.second === "Clé matérielle",
      owner: "Quentin",
      deadline: 7,
    },
    rights: {
      severity: "À surveiller",
      related: ["zone", "approval"],
      scope: "admin",
      valid: (value) =>
        ["Administrateur", "Lecture des sources", "Operator global"].includes(value),
      compliant: (L) => L.controls.rights === "Lecture des sources",
      owner: "Quentin",
      deadline: 30,
    },
    approval: {
      severity: "Critique",
      related: ["dns", "session"],
      scope: "admin",
      valid: (value) =>
        ["Opérateur seul", "Double validation", "Aucun contrôle"].includes(value),
      compliant: (L) => L.controls.approval === "Double validation",
      owner: "Quentin",
      deadline: 2,
    },
    session: {
      severity: "Majeur",
      related: ["clock", "rescue"],
      scope: "admin",
      valid: (value) => ["120", "60", "15", "480"].includes(value),
      compliant: (L) => L.controls.session === "15",
      owner: "Quentin",
      deadline: 7,
    },
    rescue: {
      severity: "À surveiller",
      related: ["link", "realm"],
      scope: "admin",
      valid: (value) =>
        ["Wiki interne", "Pli scellé hors site", "Boîte M365"].includes(value),
      compliant: (L) => L.controls.rescue === "Pli scellé hors site",
      owner: "Quentin",
      deadline: 30,
    },
    admin: {
      severity: "Critique",
      related: ["failure", "relay"],
      scope: "network",
      valid: (value) =>
        ["Réseau bureautique", "Bastion dédié", "Internet direct"].includes(value),
      compliant: (L) => L.controls.admin === "Bastion dédié",
      owner: "Sofiane",
      deadline: 2,
    },
    relay: {
      severity: "Majeur",
      related: ["medium", "zone"],
      scope: "network",
      valid: (value) => ["Clair", "TLS vérifié", "TLS sans validation"].includes(value),
      compliant: (L) => L.controls.relay === "TLS vérifié",
      owner: "Sofiane",
      deadline: 7,
    },
    zone: {
      severity: "À surveiller",
      related: ["reader", "dns"],
      scope: "network",
      valid: (value) =>
        ["Production", "Enclave sans route", "VLAN invité"].includes(value),
      compliant: (L) => L.controls.zone === "Enclave sans route",
      owner: "Sofiane",
      deadline: 30,
    },
    dns: {
      severity: "Critique",
      related: ["reserve", "clock"],
      scope: "network",
      valid: (value) =>
        ["DNS de production", "Résolveur de secours", "DNS public seul"].includes(value),
      compliant: (L) => L.controls.dns === "Résolveur de secours",
      owner: "Sofiane",
      deadline: 2,
    },
    clock: {
      severity: "Majeur",
      related: ["index", "link"],
      scope: "network",
      valid: (value) =>
        ["Horloge manuelle", "Sources NTP surveillées", "Heure du poste"].includes(value),
      compliant: (L) => L.controls.clock === "Sources NTP surveillées",
      owner: "Sofiane",
      deadline: 7,
    },
    link: {
      severity: "À surveiller",
      related: ["seal", "admin"],
      scope: "network",
      valid: (value) => ["Même fourreau", "Route indépendante", "Aucun"].includes(value),
      compliant: (L) => L.controls.link === "Route indépendante",
      owner: "Sofiane",
      deadline: 30,
    },
    failure: {
      severity: "Critique",
      related: ["versions", "medium"],
      scope: "storage",
      valid: (value) => ["Même baie", "Autre baie locale", "Autre site"].includes(value),
      compliant: (L) => L.controls.failure === "Autre site",
      owner: "Léa",
      deadline: 2,
    },
    medium: {
      severity: "Majeur",
      related: ["retention", "reader"],
      scope: "storage",
      valid: (value) =>
        ["Même volume", "Cartouche externe", "Snapshot local"].includes(value),
      compliant: (L) => L.controls.medium === "Cartouche externe",
      owner: "Léa",
      deadline: 7,
    },
    reader: {
      severity: "À surveiller",
      related: ["bypass", "reserve"],
      scope: "storage",
      valid: (value) =>
        ["Au siège", "Compatible hors site", "Non inventorié"].includes(value),
      compliant: (L) => L.controls.reader === "Compatible hors site",
      owner: "Léa",
      deadline: 30,
    },
    reserve: {
      severity: "Critique",
      related: ["hold", "index"],
      scope: "storage",
      valid: (value) => ["5", "10", "25", "0"].includes(value),
      compliant: (L) => L.controls.reserve === "25",
      owner: "Léa",
      deadline: 2,
    },
    index: {
      severity: "Majeur",
      related: ["billing", "seal"],
      scope: "storage",
      valid: (value) => ["Locale seulement", "Export séparé", "Aucune"].includes(value),
      compliant: (L) => L.controls.index === "Export séparé",
      owner: "Léa",
      deadline: 7,
    },
    seal: {
      severity: "À surveiller",
      related: ["remoteKey", "failure"],
      scope: "storage",
      valid: (value) =>
        ["Sans registre", "Scellé numéroté", "Photo seule"].includes(value),
      compliant: (L) => L.controls.seal === "Scellé numéroté",
      owner: "Léa",
      deadline: 30,
    },
    versions: {
      severity: "Critique",
      related: ["writer", "retention"],
      scope: "object",
      valid: (value) =>
        ["Clés courantes", "Toutes les versions", "Marqueurs seuls"].includes(value),
      compliant: (L) => L.controls.versions === "Toutes les versions",
      owner: "Quentin",
      deadline: 2,
    },
    retention: {
      severity: "Majeur",
      related: ["sqlModel", "bypass"],
      scope: "object",
      valid: (value) =>
        ["Défaut du bucket", "Métadonnée de version", "Date du fichier"].includes(value),
      compliant: (L) => L.controls.retention === "Métadonnée de version",
      owner: "Quentin",
      deadline: 7,
    },
    bypass: {
      severity: "À surveiller",
      related: ["lsn", "hold"],
      scope: "object",
      valid: (value) =>
        ["Rôle de collecte", "Rôle de crise séparé", "Tous les comptes"].includes(value),
      compliant: (L) => L.controls.bypass === "Rôle de crise séparé",
      owner: "Quentin",
      deadline: 30,
    },
    hold: {
      severity: "Critique",
      related: ["directory", "billing"],
      scope: "object",
      valid: (value) =>
        ["Expiration fixe", "Levée contrôlée", "Purge normale"].includes(value),
      compliant: (L) => L.controls.hold === "Levée contrôlée",
      owner: "Quentin",
      deadline: 2,
    },
    billing: {
      severity: "Majeur",
      related: ["changed", "remoteKey"],
      scope: "object",
      valid: (value) =>
        ["Fin de trimestre", "Alerte quotidienne", "Aucune"].includes(value),
      compliant: (L) => L.controls.billing === "Alerte quotidienne",
      owner: "Quentin",
      deadline: 7,
    },
    remoteKey: {
      severity: "À surveiller",
      related: ["freeze", "versions"],
      scope: "object",
      valid: (value) =>
        ["Même rôle", "Administration séparée", "Clé locale unique"].includes(value),
      compliant: (L) => L.controls.remoteKey === "Administration séparée",
      owner: "Quentin",
      deadline: 30,
    },
    writer: {
      severity: "Critique",
      related: ["discovery", "sqlModel"],
      scope: "application",
      valid: (value) =>
        ["Continuer en Crash", "Arrêt et alerte", "Ignorer"].includes(value),
      compliant: (L) => L.controls.writer === "Arrêt et alerte",
      owner: "Sofiane",
      deadline: 2,
    },
    sqlModel: {
      severity: "Majeur",
      related: ["consent", "lsn"],
      scope: "application",
      valid: (value) => ["Simple", "Complet", "Non recensé"].includes(value),
      compliant: (L) => L.controls.sqlModel === "Complet",
      owner: "Sofiane",
      deadline: 7,
    },
    lsn: {
      severity: "À surveiller",
      related: ["throttle", "directory"],
      scope: "application",
      valid: (value) =>
        ["Nom du fichier", "Contrôle des LSN", "Taille seule"].includes(value),
      compliant: (L) => L.controls.lsn === "Contrôle des LSN",
      owner: "Sofiane",
      deadline: 30,
    },
    directory: {
      severity: "Critique",
      related: ["sharing", "changed"],
      scope: "application",
      valid: (value) =>
        ["Disque de données", "État système", "Export des comptes"].includes(value),
      compliant: (L) => L.controls.directory === "État système",
      owner: "Sofiane",
      deadline: 2,
    },
    changed: {
      severity: "Majeur",
      related: ["mapping", "freeze"],
      scope: "application",
      valid: (value) =>
        ["Ignorer le signal", "Relire la source", "Conserver le bitmap"].includes(value),
      compliant: (L) => L.controls.changed === "Relire la source",
      owner: "Sofiane",
      deadline: 7,
    },
    freeze: {
      severity: "À surveiller",
      related: ["secrets", "writer"],
      scope: "application",
      valid: (value) =>
        ["Sans contrôle", "Contrôle de reprise", "Prochaine nuit"].includes(value),
      compliant: (L) => L.controls.freeze === "Contrôle de reprise",
      owner: "Sofiane",
      deadline: 30,
    },
    discovery: {
      severity: "Critique",
      related: ["start", "consent"],
      scope: "tenant",
      valid: (value) =>
        ["Liste figée", "Rapprochement quotidien", "À la demande"].includes(value),
      compliant: (L) => L.controls.discovery === "Rapprochement quotidien",
      owner: "Hugo",
      deadline: 2,
    },
    consent: {
      severity: "Majeur",
      related: ["end", "throttle"],
      scope: "tenant",
      valid: (value) =>
        ["Globales par défaut", "Par charge", "Compte personnel"].includes(value),
      compliant: (L) => L.controls.consent === "Par charge",
      owner: "Hugo",
      deadline: 7,
    },
    throttle: {
      severity: "À surveiller",
      related: ["sample", "sharing"],
      scope: "tenant",
      valid: (value) =>
        ["Boucle immédiate", "Attente indiquée", "Abandon silencieux"].includes(value),
      compliant: (L) => L.controls.throttle === "Attente indiquée",
      owner: "Hugo",
      deadline: 30,
    },
    sharing: {
      severity: "Critique",
      related: ["witness", "mapping"],
      scope: "tenant",
      valid: (value) =>
        ["Héritage aveugle", "Revue avant ouverture", "Lien public"].includes(value),
      compliant: (L) => L.controls.sharing === "Revue avant ouverture",
      owner: "Hugo",
      deadline: 2,
    },
    mapping: {
      severity: "Majeur",
      related: ["evidence", "secrets"],
      scope: "tenant",
      valid: (value) =>
        ["Nom uniquement", "Table de correspondance", "Ancien ID imposé"].includes(value),
      compliant: (L) => L.controls.mapping === "Table de correspondance",
      owner: "Hugo",
      deadline: 7,
    },
    secrets: {
      severity: "À surveiller",
      related: ["follow", "discovery"],
      scope: "tenant",
      valid: (value) =>
        ["Export JSON", "Coffre distinct", "Courriel au support"].includes(value),
      compliant: (L) => L.controls.secrets === "Coffre distinct",
      owner: "Hugo",
      deadline: 30,
    },
    start: {
      severity: "Critique",
      related: ["time", "end"],
      scope: "tests",
      valid: (value) =>
        ["Début de copie", "Interruption constatée", "Arrivée du technicien"].includes(
          value,
        ),
      compliant: (L) => L.controls.start === "Interruption constatée",
      owner: "Léa",
      deadline: 2,
    },
    end: {
      severity: "Majeur",
      related: ["forensic", "sample"],
      scope: "tests",
      valid: (value) =>
        ["Démarrage VM", "Vente validée", "Fin de transfert"].includes(value),
      compliant: (L) => L.controls.end === "Vente validée",
      owner: "Léa",
      deadline: 7,
    },
    sample: {
      severity: "À surveiller",
      related: ["scanner", "witness"],
      scope: "tests",
      valid: (value) =>
        ["Même point récent", "Rotation des âges", "Plus petit fichier"].includes(value),
      compliant: (L) => L.controls.sample === "Rotation des âges",
      owner: "Léa",
      deadline: 30,
    },
    witness: {
      severity: "Critique",
      related: ["gold", "evidence"],
      scope: "tests",
      valid: (value) =>
        ["Robot seul", "Métier désigné", "Opérateur seul"].includes(value),
      compliant: (L) => L.controls.witness === "Métier désigné",
      owner: "Léa",
      deadline: 2,
    },
    evidence: {
      severity: "Majeur",
      related: ["renew", "follow"],
      scope: "tests",
      valid: (value) =>
        ["Sur le clone", "Archive séparée", "Capture volatile"].includes(value),
      compliant: (L) => L.controls.evidence === "Archive séparée",
      owner: "Léa",
      deadline: 7,
    },
    follow: {
      severity: "À surveiller",
      related: ["open", "start"],
      scope: "tests",
      valid: (value) =>
        ["Prochaine année", "Correction et nouvel essai", "Clôture automatique"].includes(
          value,
        ),
      compliant: (L) => L.controls.follow === "Correction et nouvel essai",
      owner: "Léa",
      deadline: 30,
    },
    time: {
      severity: "Critique",
      related: ["realm", "forensic"],
      scope: "response",
      valid: (value) =>
        [
          "Heure de chiffrement",
          "Premier indice crédible",
          "Fin du dernier job",
        ].includes(value),
      compliant: (L) => L.controls.time === "Premier indice crédible",
      owner: "Karim",
      deadline: 2,
    },
    forensic: {
      severity: "Majeur",
      related: ["second", "scanner"],
      scope: "response",
      valid: (value) =>
        ["Réinstallation directe", "Copie sous contrôle", "Rotation ordinaire"].includes(
          value,
        ),
      compliant: (L) => L.controls.forensic === "Copie sous contrôle",
      owner: "Karim",
      deadline: 7,
    },
    scanner: {
      severity: "À surveiller",
      related: ["rights", "gold"],
      scope: "response",
      valid: (value) =>
        ["Empreinte seule", "Analyse multicritère", "Taille stable"].includes(value),
      compliant: (L) => L.controls.scanner === "Analyse multicritère",
      owner: "Karim",
      deadline: 30,
    },
    gold: {
      severity: "Critique",
      related: ["approval", "renew"],
      scope: "response",
      valid: (value) =>
        ["Ancien clone", "Image de confiance", "Cache de production"].includes(value),
      compliant: (L) => L.controls.gold === "Image de confiance",
      owner: "Karim",
      deadline: 2,
    },
    renew: {
      severity: "Majeur",
      related: ["session", "open"],
      scope: "response",
      valid: (value) =>
        ["Conserver", "Rotation coordonnée", "Attendre expiration"].includes(value),
      compliant: (L) => L.controls.renew === "Rotation coordonnée",
      owner: "Karim",
      deadline: 7,
    },
    open: {
      severity: "À surveiller",
      related: ["rescue", "time"],
      scope: "response",
      valid: (value) =>
        ["Tout simultanément", "Par paliers surveillés", "Sans suivi"].includes(value),
      compliant: (L) => L.controls.open === "Par paliers surveillés",
      owner: "Karim",
      deadline: 30,
    },
  };
  function audit(L, id) {
    const f = fields[id],
      rule = controlRules[id],
      value = L.controls[id],
      exception = L.exceptions[id],
      compliant = rule.compliant(L);
    const last = L.reviews.find((r) => r.id === id);
    const verified =
      !!last && last.value === value && last.pass && L.now - last.time <= 90 * day;
    return {
      id,
      value,
      compliant,
      verified,
      owner: rule.owner,
      priority: rule.severity,
      deadline: rule.deadline,
      waiver: !compliant && exception?.until > L.now ? exception : null,
      status: !compliant
        ? exception?.until > L.now
          ? "Dérogation"
          : "Écart"
        : verified
          ? "Éprouvé"
          : "À tester",
      related: rule.related.map((k) => ({ id: k, ok: controlRules[k].compliant(L) })),
      last,
    };
  }
  function changeControl(L, id, value) {
    let rule = controlRules[id];
    requireState(rule && rule.valid(value), "Choix non prévu par le profil Aurora.");
    if (L.controls[id] === value) return;
    L.controls[id] = value;
    delete L.exceptions[id];
    L.reviews.unshift({
      time: L.now,
      id,
      value,
      pass: false,
      note: "Configuration modifiée",
      owner: rule.owner,
    });
    entry(L, "Politique", fields[id].title + " · " + value);
  }
  function review(L, id, owner, note, pass) {
    let a = audit(L, id);
    requireState(owner === a.owner, "Responsable attendu · " + a.owner);
    requireState(
      note.trim().length >= 8,
      "Renseigne la référence de la preuve ou du ticket (8 caractères minimum).",
    );
    requireState(
      !pass || a.compliant,
      "Corrige la configuration avant de valider la revue.",
    );
    L.reviews.unshift({ id, value: a.value, owner, note, pass, time: L.now });
    entry(L, "Revue", id + " · " + note, pass ? "OK" : "Écart");
  }
  function waive(L, id, days, reason) {
    const a = audit(L, id);
    requireState(!a.compliant, "Le contrôle est déjà conforme.");
    requireState(
      reason.trim().length >= 12,
      "Documente le risque accepté et la mesure compensatoire.",
    );
    L.exceptions[id] = { until: L.now + number(days, 1, a.deadline) * day, reason };
    entry(L, "Dérogation", id + " · " + reason);
  }
  function score(L, group) {
    const list = (group ? groups[group].items : Object.keys(fields)).map((k) =>
      audit(L, k),
    );
    const grouped = {};
    for (const item of list) (grouped[item.status] ??= []).push(item.id);
    return {
      list,
      grouped,
      count: list.length,
      ok: list.filter((a) => a.compliant).length,
      verified: list.filter((a) => a.verified).length,
      urgent: list.filter((a) => !a.compliant && !a.waiver && a.priority === "Critique")
        .length,
    };
  }
  function exportAudit(L, group) {
    const data = score(L, group);
    const record = {
      id: "A" + ++L.seq,
      time: L.now,
      group,
      owner: groups[group].owner,
      items: clone(data.list),
      ok: data.ok,
      verified: data.verified,
    };
    L.exports.unshift(record);
    entry(L, "Bilan", record.id + " · " + groups[group].title);
    return record;
  }
  Object.assign(B, {
    fields,
    groups,
    controlRules,
    audit,
    changeControl,
    review,
    waive,
    score,
    exportAudit,
  });

  function forecast(L, id, days) {
    const j = L.jobs[id],
      s = sources[id],
      count = Math.floor((number(days, 1, 365) * day) / j.interval);
    let total = 0,
      read = 0,
      full = 0,
      max = 0,
      copies = 0;
    const series = [];
    for (let i = 0; i < count; i++) {
      const position = i % j.cycle;
      const isFull = j.mode === "Complète" || position === 0;
      const size = isFull
        ? s.size
        : Math.min(s.size, s.delta * (j.mode === "Différentielle" ? position : 1));
      const sourceRead =
        !j.cbt || (isFull && (j.mode !== "Synthétique" || !i)) ? s.size : s.delta;
      total += size;
      read += sourceRead;
      max = Math.max(max, size);
      full += Number(isFull);
      if (j.copy) copies += s.size;
      if (i < 90) series.push({ index: i + 1, size, sourceRead, total, isFull });
    }
    return {
      total,
      read,
      full,
      max,
      copies,
      count,
      series,
      free: L.repo[j.repo].limit - used(L, j.repo) - total,
    };
  }
  function transfer(size, rate, efficiency, setup, review) {
    size = number(size, 1, 1000000);
    rate = number(rate, 1, 100000);
    efficiency = number(efficiency, 1, 100);
    setup = number(setup, 0, 1440);
    review = number(review, 0, 1440);
    const bytes = size * 1024 ** 3,
      seconds = (bytes * 8) / ((rate * 1e6 * efficiency) / 100),
      minutes = Math.ceil(seconds / 60);
    return {
      size,
      rate,
      efficiency,
      setup,
      review,
      minutes,
      total: minutes + setup + review,
    };
  }
  function exposure(L, id) {
    let j = L.jobs[id],
      points = L.points.filter((p) => p.job === id),
      valid = points.filter((p) => !reason(L, p)),
      safe = valid.filter(
        (p) =>
          p.verified &&
          p.scan === "Sans détection" &&
          p.consistent &&
          (!L.plan.incident || p.time < L.plan.cutoff),
      );
    let age = valid.length ? L.now - Math.max(...valid.map((p) => p.time)) : null;
    const latestSafe = safe.length
      ? safe.reduce((a, b) => (a.time > b.time ? a : b))
      : null;
    const targets = [...new Set(points.map((p) => p.repo))],
      sites = [...new Set(targets.map((r) => L.repo[r].site))];
    const immutable = points.filter(
      (p) => chain(L, p).length && chain(L, p).every((q) => locked(L, q)),
    );
    const evidence = L.reports.filter((t) => t.job === id);
    return {
      id,
      enabled: j.enabled,
      points: points.length,
      valid: valid.length,
      safe: safe.length,
      age,
      latestSafe,
      targets,
      sites,
      immutable: immutable.length,
      evidence: evidence.length,
      within: age !== null && age <= L.plan.rpo,
      lag: j.enabled ? j.next - L.now : null,
    };
  }
  function drill(L, repo, key) {
    const state = clone(L);
    if (repo) state.repo[repo].online = false;
    if (key) state.key.versions[key].available = false;
    return Object.keys(sources).map((id) => {
      const before = exposure(L, id),
        after = exposure(state, id);
      return {
        id,
        before,
        after,
        lost: before.valid - after.valid,
        reason: reason(state, latest(state, id)),
      };
    });
  }
  function tasks(L) {
    let results = [];
    function add(ok, level, subject, message, route) {
      if (!ok) results.push({ level, subject, message, route });
    }
    for (const [id, j] of Object.entries(L.jobs)) {
      const s = sources[id],
        p = latest(L, id, j.repo),
        a = exposure(L, id);
      if (!j.enabled && !p) continue;
      add(j.enabled, "Attention", s.label, "Plus aucune collecte planifiée.", "jobs");
      add(
        a.within,
        "Urgent",
        s.label,
        "Dernier point accessible absent ou trop ancien.",
        "points",
      );
      add(
        j.method === s.method,
        "Urgent",
        s.label,
        "La tâche ne demande pas le traitement applicatif prévu.",
        "jobs",
      );
      add(
        a.sites.length >= 2,
        "Attention",
        s.label,
        "Une panne de site menace toutes les copies.",
        "repos",
      );
      add(
        a.immutable,
        "Urgent",
        s.label,
        "Aucune chaîne entièrement verrouillée.",
        "repos",
      );
      add(
        a.safe,
        "Attention",
        s.label,
        "Vérifie une chaîne cohérente puis complète son analyse.",
        "points",
      );
      add(
        a.evidence,
        "Attention",
        s.label,
        "Aucun procès-verbal de reprise signé.",
        "tests",
      );
      add(
        j.crypto,
        "Attention",
        s.label,
        "Les prochaines écritures ne demandent pas le chiffrement.",
        "jobs",
      );
      add(
        !j.enabled || j.interval <= L.plan.rpo,
        "Attention",
        s.label,
        "Cadence supérieure à la perte de données visée.",
        "jobs",
      );
      if (p) add(!reason(L, p), "Urgent", s.label, reason(L, p), "points");
    }
    for (const [id, r] of Object.entries(L.repo)) {
      add(
        id === "tape" || ready(L, id),
        "Urgent",
        r.label,
        "Accès interrompu à ce dépôt.",
        "repos",
      );
      add(
        used(L, id) < r.limit * 0.8,
        "Attention",
        r.label,
        "Occupation supérieure ou égale à 80 %.",
        "capacity",
      );
    }
    for (const [id, key] of Object.entries(L.key.versions)) {
      add(key.available, "Urgent", id, "Une clé ne répond plus.", "keys");
      add(key.tested, "Attention", id, "Récupération du secret non éprouvée.", "keys");
    }
    add(
      hardened(L),
      "Attention",
      "repo01",
      "Durcissement incomplet sur le serveur Linux.",
      "host",
    );
    add(
      L.schedule.interval,
      "Attention",
      "Exercices",
      "Aucun rappel de restauration configuré.",
      "tests",
    );
    return results;
  }
  Object.assign(B, { forecast, transfer, exposure, drill, tasks });
  function authorize(L, id, allowed) {
    requireState(Object.hasOwn(L.scopes, id), "Connecteur inconnu.");
    L.scopes[id] = allowed;
    entry(L, "Consentement", sources[id].label + (allowed ? " · Accordé" : " · Révoqué"));
  }
  function isolate(L) {
    L.plan.isolated = true;
    entry(L, "Réseau", "Enclave ouverte sans route vers le réseau de production");
  }
  function sanitize(L) {
    requireState(L.plan.isolated, "Prépare l’enclave avant de reconstruire les accès.");
    L.plan.clean = true;
    entry(L, "Identités", "Poste sain, sessions révoquées et secrets renouvelés");
  }
  function approve(L) {
    const a = L.plan;
    requireState(
      a.started.includes("vente") && a.owner === "Karim",
      "Termine le parcours de vente et désigne Karim.",
    );
    requireState(a.elapsed <= a.rto, "Objectif de reprise dépassé.");
    if (a.incident) {
      const r = L.reports.find(
        (r) =>
          r.job === "sql" &&
          r.steps.includes("vente") &&
          r.target === "Enclave" &&
          r.object === "Tout" &&
          r.sourceTime < a.cutoff,
      );
      requireState(
        r && a.clean && r.age <= a.rpo,
        "Il manque un rapport SQL complet après la vente dans la fenêtre RPO.",
      );
    }
    a.approved = true;
    entry(L, "Décision", "Karim autorise une ouverture progressive sous surveillance");
  }
  function hold(L, id, active) {
    const p = getPoint(L, id);
    requireState(
      p && p.repo === "cloud" && p.mode !== "Aucun",
      "Le gel exige une version sous Object Lock.",
    );
    p.hold = active;
    entry(
      L,
      "Gel",
      id +
        (active ? " · Conservation jusqu’à levée" : " · Fin du gel, rétention maintenue"),
    );
  }
  function project(L, minutes) {
    const state = clone(L),
      seq = state.seq;
    advance(state, minutes);
    const runs = state.runs.slice(0, state.runs.length - L.runs.length);
    return {
      end: state.now,
      runs,
      changes: state.ev.filter((e) => e.seq > seq),
      storage: Object.keys(L.repo).map((repo) => ({
        repo,
        initial: used(L, repo),
        final: used(state, repo),
        remaining: state.repo[repo].limit - used(state, repo),
      })),
      alerts: tasks(state),
    };
  }
  function note(L, scope, owner, body) {
    requireState(body.trim().length >= 8, "Saisis une observation précise.");
    requireState(owner.trim(), "Identifie le rédacteur.");
    const n = {
      id: "N" + ++L.seq,
      time: L.now,
      scope,
      owner,
      body: body.trim(),
      closed: false,
    };
    L.notes.unshift(n);
    entry(L, "Consigne", n.id + " · " + scope);
    return n;
  }
  function closeNote(L, id, reason) {
    let n = L.notes.find((t) => t.id === id);
    requireState(n && !n.closed, "Consigne absente ou déjà traitée.");
    requireState(reason.trim().length >= 8, "Documente la décision.");
    Object.assign(n, { closed: true, reason, at: L.now });
    entry(L, "Clôture", id + " · " + reason);
  }
  Object.assign(B, {
    authorize,
    isolate,
    sanitize,
    approve,
    hold,
    project,
    note,
    closeNote,
  });
})(typeof window !== "undefined" ? window : globalThis);
