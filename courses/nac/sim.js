(function (G) {
  "use strict";
  const N = (G.NAC = {}),
    clone = (x) => JSON.parse(JSON.stringify(x));
  const serverName = "srv-nps01.aurora.local",
    host = "sw-acces",
    secret = "Pilote-26",
    radio = "wlc01";
  const list = (L) => Object.values(L.devices),
    port = (L, d) => L.ports[d.port],
    nas = (L, d) => L.clients[d.wifi ? radio : host];
  const clock = (L) =>
    new Date(Date.UTC(2026, 11, 15, 7, 30) + L.time * 1000)
      .toISOString()
      .slice(0, 19)
      .replace("T", " ");
  function record(L, type, data) {
    const entry = { id: ++L.serial, time: L.time, date: clock(L), type, ...clone(data) };
    L.ev.push(entry);
    if (L.ev.length > 800) L.ev.splice(0, 100);
    return entry;
  }
  function client(name, ip, key) {
    return { name, ip, key, enabled: true, coa: true, integrity: true, account: true };
  }
  function accessPort(number) {
    return {
      number,
      name: "Gi1/0/" + number,
      up: true,
      description: "Pilote " + number,
      auto: true,
      pae: true,
      mab: false,
      order: "dot1x mab",
      mode: "monitor",
      vlan: 10,
      voice: 0,
      domain: "single-host",
      periodic: false,
      interval: 3600,
      tx: 10,
      retries: 2,
      critical: 0,
      pre: "BOOT",
      priority: "dot1x mab",
    };
  }
  function endpoint(id, name, kind, group, method, number, service, owner) {
    const voice = kind === "Téléphone",
      wifi = number === 0;
    return {
      id,
      name,
      kind,
      group,
      method,
      port: number,
      service,
      owner,
      voice,
      wifi,
      mac: "02:26:12:15:00:" + String(id).padStart(2, "0"),
      identity:
        method === "Utilisateur" || method === "PEAP"
          ? name.toLowerCase() + "@aurora-sport.fr"
          : "host/" + name.toLowerCase() + ".aurora.local",
      online: true,
      managed: method !== "Aucun",
      profile: kind,
      dhcp: kind,
      lldp: voice ? "Telephone" : "Station",
      registered: false,
      expires: 30,
      approvedPort: number,
      enabled: true,
      supplicant: method !== "Aucun",
      trust: true,
      expected: serverName,
      validate: true,
      cert: true,
      key: true,
      eku: true,
      days: 90,
      revoked: false,
      mapped: true,
      password: true,
      userCert: true,
      userGroup: "Ventes",
      pmf: true,
      wpa3: true,
      ssid: "Aurora-Interne",
      scope: method === "Utilisateur" ? "Utilisateur" : "Machine",
      lease: true,
    };
  }
  function policy(id, name, group, method, vlan, acl, tag, media = "LAN") {
    return {
      id,
      name,
      enabled: true,
      group,
      method,
      media,
      vlan,
      acl,
      tag,
      action: "Accept",
      timeout: 3600,
      profile: "*",
      nas: "*",
      start: 0,
      end: 24,
    };
  }
  function initial() {
    const devices = [
      endpoint(1, "adm-ql01", "Poste", "Infra", "TLS", 1, "Admin", "Quentin"),
      endpoint(2, "LT-Thomas", "Poste", "Ventes", "TLS", 2, "CRM", "Thomas"),
      endpoint(3, "PRN-BIL", "Imprimante", "Parc", "Aucun", 3, "Impression", "Hugo"),
      endpoint(4, "TEL-04", "Téléphone", "Parc", "Aucun", 4, "Voix", "Sofiane"),
      endpoint(5, "PC-04", "Poste", "Ventes", "TLS", 4, "CRM", "Léa"),
      endpoint(
        6,
        "POS-06",
        "Caisse",
        "Boutique",
        "TLS",
        6,
        "Paiement",
        "Équipe boutique"
      ),
      endpoint(7, "Inconnu", "Inconnu", "Externe", "Aucun", 7, "Admin", "Non attribué"),
      endpoint(8, "lea", "Tablette", "Support", "Utilisateur", 0, "Tickets", "Léa"),
      endpoint(9, "thomas", "Poste", "Ventes", "PEAP", 9, "CRM", "Thomas"),
      endpoint(10, "LT-Double", "Poste", "Infra", "TEAP", 10, "CRM", "Thomas"),
    ];
    const L = {
      serial: 0,
      time: 0,
      version: 0,
      ev: [],
      seen: {},
      ui: { route: "home" },
      R: {},
      sessions: {},
      files: {},
      backups: [],
      next: 20,
      switch: {
        address: "10.20.0.11",
        source: "Vlan20",
        radius: "10.20.0.21",
        key: secret,
        auth: 1812,
        acct: 1813,
        aaa: true,
        system: true,
        login: true,
        authorize: true,
        account: true,
        update: 10,
        coa: true,
        coaKey: secret,
        timeout: 3,
        retransmit: 2,
        debug: [],
        vlans: [10, 20, 30, 40, 50, 60, 70, 80, 90, 999],
        trunk: [10, 20, 30, 40, 50, 60, 70, 80, 90],
        dacl: true,
        sgt: true,
      },
      server: {
        ip: "10.20.0.21",
        up: true,
        auth: 1812,
        acct: 1813,
        account: true,
        dynamic: true,
        platform: "NAC",
        integrity: true,
        ad: true,
        cert: true,
        days: 120,
        eku: true,
        name: serverName,
        issuer: true,
        crl: true,
        tls: true,
        peap: false,
        teap: true,
        mab: true,
        strict: true,
        interim: 10,
      },
      network: {
        auth: true,
        account: true,
        coa: true,
        route: true,
        dns: true,
        dhcp: true,
        ntp: true,
        ad: true,
        crl: true,
        payment: true,
        voice: true,
        print: true,
        crm: true,
        tickets: true,
        admin: true,
      },
      wifi: {
        address: "10.20.0.12",
        key: "Radio-26",
        radius: "10.20.0.21",
        ssid: "Aurora-Interne",
        enabled: true,
        pmf: true,
        enterprise: true,
        override: true,
        vlan: 10,
        coa: true,
        account: true,
      },
      clients: {
        [host]: client(host, "10.20.0.11", secret),
        [radio]: client(radio, "10.20.0.12", "Radio-26"),
      },
      devices: Object.fromEntries(devices.map((d) => [d.id, d])),
      ports: Object.fromEntries(
        [0, 1, 2, 3, 4, 6, 7, 9, 10].map((i) => [i, accessPort(i)])
      ),
      policies: [
        policy(1, "Administration", "Infra", "TLS", 20, "ADMIN", 20),
        policy(2, "Bureautique", "Ventes", "TLS", 30, "OFFICE", 30),
        policy(3, "Impression", "Parc", "MAB", 40, "PRINT", 40),
        policy(4, "Téléphonie", "Parc", "MAB", 50, "VOICE", 50),
        policy(5, "Monétique", "Boutique", "TLS", 60, "POS", 60),
        policy(6, "Assistance mobile", "Support", "Utilisateur", 70, "HELP", 70, "WLAN"),
        policy(7, "Migration PEAP", "Ventes", "PEAP", 30, "OFFICE", 30),
        policy(8, "Double preuve", "Infra", "TEAP", 30, "OFFICE", 30),
      ],
      acls: {
        NONE: ["*"],
        BOOT: ["DHCP", "DNS", "Temps", "PKI"],
        ADMIN: ["DHCP", "DNS", "Temps", "PKI", "Admin"],
        OFFICE: ["DHCP", "DNS", "Temps", "PKI", "CRM"],
        PRINT: ["DHCP", "DNS", "Temps", "Impression"],
        VOICE: ["DHCP", "DNS", "Temps", "Voix"],
        POS: ["DHCP", "DNS", "Temps", "PKI", "Paiement"],
        HELP: ["DHCP", "DNS", "Temps", "PKI", "Tickets"],
        DENY: [],
      },
      segments: {
        10: ["*"],
        20: ["Admin"],
        30: ["CRM"],
        40: ["Impression"],
        50: ["Voix"],
        60: ["Paiement"],
        70: ["Tickets"],
        80: ["PKI"],
        90: [],
        999: [],
      },
      tags: {
        0: ["*"],
        20: ["Admin"],
        30: ["CRM"],
        40: ["Impression"],
        50: ["Voix"],
        60: ["Paiement"],
        70: ["Tickets"],
        90: [],
      },
      notes: [],
      checks: [],
      draft: null,
    };
    L.policies[2].profile = "Imprimante";
    L.policies[3].profile = "Téléphone";
    L.ports[0].name = "WLAN1";
    L.ports[0].mode = "closed";
    L.ports[4].domain = "multi-domain";
    L.ports[4].voice = 50;
    L.policies[6].profile = "Ancien";
    L.devices[9].profile = "Ancien";
    L.policies[6].group = "Héritage";
    L.devices[9].group = "Héritage";
    L.policies[7].group = "Double";
    L.devices[10].group = "Double";
    return L;
  }
  function effectiveMethod(L, d) {
    const p = port(L, d);
    if (d.wifi) return d.supplicant ? d.method : "Silence";
    if (p.mab && p.order === "mab dot1x") return "MAB";
    if (p.pae && d.supplicant && d.method !== "Aucun") return d.method;
    return p.mab ? "MAB" : "Silence";
  }
  function registered(L, d) {
    return (
      d.registered &&
      d.expires * 86400 > L.time &&
      d.approvedPort === d.port &&
      d.owner.trim() &&
      d.profile === d.dhcp &&
      d.profile !== "Inconnu" &&
      (d.profile !== "Téléphone" || d.lldp === "Telephone")
    );
  }
  function matchRules(L, d, method = effectiveMethod(L, d)) {
    const hour = new Date(Date.UTC(2026, 11, 15, 7, 30) + L.time * 1000).getUTCHours();
    let selected = false;
    return L.policies.map((rule) => {
      const conditions = {
        Activée: rule.enabled,
        Support: rule.media === "*" || rule.media === (d.wifi ? "WLAN" : "LAN"),
        NAS: rule.nas === "*" || rule.nas === nas(L, d).name,
        Groupe: rule.group === "*" || rule.group === d.group,
        Empreinte: rule.profile === "*" || rule.profile === d.profile,
        "Plage UTC": hour >= rule.start && hour < rule.end,
      };
      const matches = Object.values(conditions).every(Boolean),
        winner = matches && !selected;
      selected = selected || matches;
      return {
        rule,
        conditions,
        matches,
        winner,
        methodOK: rule.method === method || rule.method === "*",
      };
    });
  }
  const radiusSource = (L, wifi) =>
    wifi ? L.wifi.address : L.switch.source === "Vlan20" ? L.switch.address : "10.10.0.11";

  function radiusPath(L, wifi = false) {
    const w = L.switch, a = wifi ? L.wifi : w, c = L.clients[wifi ? radio : host];
    const s = L.server, n = L.network;
    return [
      ["Route vers le serveur", n.route && a.radius === s.ip, "ROUTE"],
      ["Service RADIUS", s.up, "DOWN"],
      ["Port UDP", n.auth && (wifi ? 1812 : w.auth) === s.auth, "UDP"],
      ["Client déclaré", c.enabled && radiusSource(L, wifi) === c.ip, "CLIENT"],
      ["Secret partagé", a.key === c.key, "SECRET"],
      ["Intégrité", !s.integrity || c.integrity, "INTEGRITY"],
    ];
  }

  function radiusTest(L) {
    const reason = radiusPath(L).find(([, ok]) => !ok)?.[2];
    const reply = reason ? "Timeout" : "Access-Reject";
    const src = radiusSource(L), code = reason || "ACCOUNT";
    record(L, "Test AAA", { nas: host, src, reply, reason: code });
    if (L.switch.debug.includes("radius"))
      L.R[host]?.out.push("RADIUS " + src + " -> " + L.switch.radius + " " + reply + " (" + code + ")");
    return reply;
  }

  function evaluate(L, d) {
    const p = port(L, d),
      c = nas(L, d),
      s = L.server,
      w = L.switch,
      a = d.wifi ? L.wifi : w,
      n = L.network,
      method = effectiveMethod(L, d);
    const src = radiusSource(L, d.wifi);
    const result = {
      device: d.id,
      mac: d.mac,
      port: p.name,
      nas: c.name,
      src,
      method,
      identity: method === "MAB" ? d.mac : d.identity,
      domain: d.voice ? "VOICE" : "DATA",
      mode: p.mode,
      rule: "—",
      ruleId: 0,
      reply: "Aucun",
      reason: "",
      steps: [],
      authorized: false,
      vlan: 0,
      acl: "DENY",
      tag: 0,
      assigned: null,
      timeout: 0,
      request: false,
      account: false,
    };
    function stop(reason, reply = "Aucun") {
      result.reason = reason;
      result.reply = reply;
      if (!d.wifi && !["LINK", "DOMAIN", "VOICE", "FORCED"].includes(reason)) {
        if (reason === "BYPASS" || p.mode === "monitor") {
          result.vlan = d.voice ? p.voice : p.vlan;
          result.acl = "NONE";
        } else if (reply === "Timeout" && p.critical) {
          result.vlan = p.critical;
          result.acl = "BOOT";
        } else if (p.mode === "low") {
          result.vlan = p.vlan;
          result.acl = p.pre;
        }
      }
      return result;
    }
    function check(stage, ok, code, reply) {
      result.steps.push({ stage, ok: !!ok, code });
      return ok ? null : stop(code, reply);
    }
    let fail;
    if ((fail = check("Lien", d.online && p.up, "LINK"))) return fail;
    if (d.wifi) {
      if (
        (fail = check(
          "Association",
          a.enabled && d.ssid === a.ssid && a.enterprise && d.wpa3,
          "SSID"
        ))
      )
        return fail;
      if ((fail = check("Protection des trames", a.pmf && d.pmf, "PMF"))) return fail;
    } else {
      if ((fail = check("Contrôle actif", w.aaa && w.system && p.auto, "BYPASS")))
        return fail;
      if ((fail = check("Domaine voix", !d.voice || p.voice > 0, "VOICE"))) return fail;
      if (
        (fail = check(
          "Capacité du port",
          p.domain !== "single-host" ||
            !list(L).some((x) => x.port === d.port && x.id < d.id && x.online),
          "DOMAIN"
        ))
      )
        return fail;
    }
    if ((fail = check("Méthode", method !== "Silence", "SILENT"))) return fail;
    result.request = true;
    for (const [stage, ok, code] of [
      ["Liste AAA", d.wifi || w.login, "AAA"],
      ...radiusPath(L, d.wifi),
    ])
      if ((fail = check(stage, ok, code, "Timeout"))) return fail;
    const reject = (stage, ok, code) => check(stage, ok, code, "Access-Reject");
    if (method === "MAB") {
      if ((fail = reject("Service MAC", s.mab && s.platform === "NAC", "MAB")))
        return fail;
      if ((fail = reject("Inventaire", d.registered, "UNKNOWN"))) return fail;
      if ((fail = reject("Échéance", d.expires * 86400 > L.time, "EXPIRED"))) return fail;
      if ((fail = reject("Emplacement", d.port === d.approvedPort, "MOVE"))) return fail;
      if ((fail = reject("Concordance des indices", registered(L, d), "PROFILE")))
        return fail;
    } else {
      if (
        (fail = reject(
          "Méthode EAP",
          method === "TEAP"
            ? s.teap && s.platform === "NAC"
            : method === "PEAP"
            ? s.peap
            : s.tls,
          "METHOD"
        ))
      )
        return fail;
      for (const [stage, ok, code] of [
        ["Horloge", n.ntp, "TIME"],
        ["Certificat de service", s.cert && s.issuer, "SERVER"],
        ["Validité serveur", s.days * 86400 > L.time, "SDATE"],
        ["Usage serveur", s.eku, "SEKU"],
        ["Validation imposée", d.validate || !s.strict, "VALIDATION"],
        ["Autorité du serveur", !d.validate || d.trust, "CA"],
        [
          "Nom attendu",
          !d.validate || d.expected.toLowerCase() === s.name.toLowerCase(),
          "NAME",
        ],
      ])
        if ((fail = check(stage, ok, code, "Abandon TLS"))) return fail;
      if (method !== "PEAP") {
        for (const [stage, ok, code] of [
          ["Certificat présenté", d.cert, "CERT"],
          ["Clé privée", d.key, "KEY"],
          ["Usage client", d.eku, "EKU"],
          ["Validité client", d.days * 86400 > L.time, "DATE"],
          ["État de révocation", s.crl && n.crl, "CRL"],
          ["Liste de révocation", !d.revoked, "REVOKED"],
          ["Liaison forte", d.mapped, "MAP"],
          [
            "Contexte",
            d.scope === (method === "Utilisateur" ? "Utilisateur" : "Machine"),
            "SCOPE",
          ],
        ])
          if ((fail = reject(stage, ok, code))) return fail;
      }
      if ((fail = reject("Annuaire", s.ad && n.ad && n.dns, "AD"))) return fail;
      if ((fail = reject("Compte", d.enabled && d.identity.trim(), "ACCOUNT")))
        return fail;
      if (method === "PEAP" && (fail = reject("Preuve interne", d.password, "PASSWORD")))
        return fail;
      if (
        method === "TEAP" &&
        (fail = reject("Chaînage", d.userCert && d.userGroup === "Ventes", "CHAIN"))
      )
        return fail;
    }
    const row = matchRules(L, d, method).find((x) => x.winner);
    if ((fail = reject("Conditions", row, "POLICY"))) return fail;
    const r = row.rule;
    result.rule = r.name;
    result.ruleId = r.id;
    if ((fail = reject("Décision", r.action === "Accept", "DENIED"))) return fail;
    if ((fail = reject("Contrainte de méthode", row.methodOK, "CONSTRAINT"))) return fail;
    result.assigned = { vlan: r.vlan, acl: r.acl, tag: r.tag };
    result.timeout = r.timeout;
    for (const [stage, ok, code] of [
      ["Application des attributs", d.wifi ? a.override : w.authorize, "OVERRIDE"],
      ["VLAN local", w.vlans.includes(r.vlan), "VLAN"],
      ["VLAN voix", !d.voice || r.vlan === p.voice, "VOICEID"],
      [
        "Filtre téléchargeable",
        r.acl === "NONE" ||
          (w.dacl && s.platform === "NAC" && Object.hasOwn(L.acls, r.acl)),
        "DACL",
      ],
      [
        "Groupe de sécurité",
        !r.tag || (w.sgt && s.platform === "NAC" && Object.hasOwn(L.tags, r.tag)),
        "SGT",
      ],
    ])
      if ((fail = check(stage, ok, code, "Access-Accept"))) return fail;
    Object.assign(result, result.assigned, {
      authorized: true,
      reason: "OK",
      reply: "Access-Accept",
      account: accountable(L, d),
    });
    return result;
  }
  function accountingPath(L, d) {
    const a = d.wifi ? L.wifi : L.switch,
      s = L.server,
      c = nas(L, d),
      source = d.wifi || L.switch.source === "Vlan20" ? a.address : "10.10.0.11",
      destination = d.wifi ? 1813 : a.acct;
    return [
      ["Émission du NAS", a.account, "Active la comptabilité sur le NAS qui tient la session."],
      ["Collecte du serveur", s.account, "L’accord d’accès et l’écriture comptable se règlent séparément."],
      ["Collecte admise pour le client", c.account, "Vérifie la configuration de la déclaration du NAS."],
      ["Routage et destination", L.network.route && a.radius === s.ip, "Compare le chemin de gestion et l’adresse d’écoute."],
      ["Disponibilité du service", s.up, "Confirme la disponibilité du moteur au moment du Start."],
      ["Port UDP", L.network.account && destination === s.acct, "Vérifie le filtrage sur le trajet comptable et les deux numéros de port."],
      ["Déclaration de la source", c.enabled && source === c.ip, "Identifie le client par la source effectivement observée."],
      ["Secret partagé", a.key === c.key, "Compare la configuration de la relation sans publier le secret."],
      ["Intégrité de la requête", !s.integrity || c.integrity, "Contrôle la compatibilité du NAS avec la politique d’intégrité du laboratoire."]
    ].map(([label, ok, detail]) => ({label, ok: !!ok, detail}));
  }
  function accountable(L, d) {
    return accountingPath(L, d).every(x => x.ok);
  }
  function accountingTransport(L, d) {
    const path = accountingPath(L, d);
    const session = L.sessions[d.id];
    const records = L.ev.filter(e =>
      e.type === "Accounting" && e.nas === nas(L, d).name &&
      e.device === d.id && e.session === session?.sid);
    return {
      path,
      session,
      firstBreak: path.find(x => !x.ok)?.label,
      started: records.some(e => e.status === "Start"),
      updates: records.filter(e => e.status === "Interim-Update").length,
      last: records.at(-1),
    };
  }
  const services = {
    DHCP: "dhcp",
    DNS: "dns",
    Temps: "ntp",
    PKI: "crl",
    Admin: "admin",
    CRM: "crm",
    Impression: "print",
    Voix: "voice",
    Paiement: "payment",
    Tickets: "tickets",
  };
  function flow(L, d, service = d.service, session = L.sessions[d.id]) {
    const path = [];
    function step(name, value, pass) {
      path.push({ name, value, pass: !!pass });
      return pass;
    }
    const allow = (arr) => !!arr && (arr.includes("*") || arr.includes(service));
    const base = ["DHCP", "DNS", "Temps", "PKI"].includes(service);
    if (
      step("Liaison", d.name, d.online && port(L, d).up) &&
      step("Admission", session?.vlan || "Bloqué", session?.vlan) &&
      step("Transport", session.vlan, L.switch.trunk.includes(session.vlan)) &&
      step("Filtre", session.acl, allow(L.acls[session.acl])) &&
      step(
        "Bail",
        d.lease ? "Disponible" : "Absent",
        service === "DHCP" || (d.lease && L.network.dhcp)
      ) &&
      step("Résolution", "DNS", base || L.network.dns) &&
      step("Routage", session.vlan, base || allow(L.segments[session.vlan])) &&
      step("Matrice", session.tag, base || allow(L.tags[session.tag]))
    )
      step("Destination", service, L.network[services[service]]);
    const blocker = path.find((x) => !x.pass);
    return { service, path, ok: !blocker, blocker: blocker?.name || "Livré" };
  }
  function accounting(L, d, session, status, cause) {
    if (!session?.authorized || !accountable(L, d)) return;
    record(L, "Accounting", {
      device: d.id,
      mac: d.mac,
      nas: session.nas,
      session: session.sid,
      status,
      cause,
      duration: L.time - session.start,
      vlan: session.vlan,
      identity: session.identity,
    });
  }
  function disconnect(L, d, cause = "Admin-Reset") {
    const old = L.sessions[d.id];
    if (old) {
      accounting(L, d, old, "Stop", cause);
      delete L.sessions[d.id];
      record(L, "Fin", { device: d.id, session: old.sid, cause });
    }
  }
  function auth(L, d, cause = "Port") {
    disconnect(L, d, cause);
    const r = evaluate(L, d);
    r.start = L.time;
    r.sid = "AU" + String(L.serial + 1).padStart(6, "0");
    r.last = L.time;
    L.sessions[d.id] = r;
    record(L, "Admission", { ...r, cause });
    accounting(L, d, r, "Start", cause);
    const debug = L.switch.debug;
    if (!d.wifi && debug.length && L.R[host]) {
      const q = L.R[host].out;
      if (debug.includes("dot1x"))
        q.push("DOT1X " + r.port + " " + r.method + " " + r.domain);
      if (debug.includes("radius") && r.request)
        q.push(
          "RADIUS " +
            r.src +
            " -> " +
            L.switch.radius +
            " " +
            r.reply +
            " (" +
            r.reason +
            ")"
        );
      if (debug.includes("authentication"))
        q.push("AUTHMGR " + r.sid + " " + (r.authorized ? "Authorized" : "Unauthorized"));
    }
    L.version++;
    return r;
  }
  function retry(L, number) {
    list(L)
      .filter((d) => number === undefined || d.port === number)
      .forEach((d) => auth(L, d, "Réévaluation"));
  }
  function coa(L, d, operation = "reauth") {
    const session = L.sessions[d.id],
      c = nas(L, d),
      a = d.wifi ? L.wifi : L.switch;
    const code =
      !L.server.up || !L.server.dynamic || L.server.platform !== "NAC"
        ? "Indisponible"
        : !L.network.coa ||
          !c.coa ||
          !a.coa ||
          !c.enabled ||
          c.key !== (d.wifi ? a.key : a.coaKey)
        ? "Timeout"
        : !session?.authorized
        ? "NAK 503"
        : "ACK";
    record(L, "CoA", { device: d.id, session: session?.sid || "—", operation, code });
    if (code === "ACK") {
      if (operation === "disconnect") disconnect(L, d);
      else auth(L, d, "CoA");
    }
    return code;
  }
  function advance(L, seconds) {
    L.time += seconds;
    for (const d of list(L)) {
      const r = L.sessions[d.id];
      if (!r?.authorized) continue;
      const p = port(L, d),
        interval = p.periodic
          ? Math.min(r.timeout || Infinity, p.interval)
          : r.timeout || Infinity;
      if (L.time - r.start >= interval) {
        auth(L, d, "Session-Timeout");
        continue;
      }
      if (L.switch.update && L.time - r.last >= L.switch.update * 60) {
        accounting(L, d, r, "Interim-Update", "Périodique");
        r.last = L.time;
      }
    }
    record(L, "Horloge", { seconds });
    L.version++;
  }
  Object.assign(N, {
    initial,
    port,
    nas,
    clock,
    services,
    host,
    radio,
    clone,
    record,
    list,
    policy,
    evaluate,
    matchRules,
    registered,
    flow,
    accountable,
    accountingTransport,
    auth,
    retry,
    advance,
    coa,
    disconnect,
    effectiveMethod,
  });

  const faults = {
    LINK: {
      code: "LINK",
      probe: 1,
      changes: [{ path: ["ports", "1", "up"], value: false }],
      title: "Lien indisponible",
      category: "Interfaces",
      analysis:
        "Le commutateur ne voit aucune porteuse utilisable. Un voyant PoE peut rester allumé sur un téléphone alors que la paire de données est coupée.",
      fix: "Compare l’état administratif avec le branchement du terminal. Vérifie le panneau de brassage avant de modifier AAA.",
      test: "Léa reconnecte le poste puis contrôle que le compteur de sessions augmente sur la bonne prise.",
    },
    BYPASS: {
      code: "BYPASS",
      probe: 1,
      changes: [{ path: ["switch", "system"], value: false }],
      title: "Contrôle contourné",
      category: "Commutateur",
      analysis:
        "Le poste communique sur le réseau local sans nouvelle preuve. Une ligne absente du journal peut donc cacher une exposition réelle.",
      fix: "Rapproche AAA, le contrôle global et le mode automatique du port. Une commande sur la seule interface ne suffit pas.",
      test: "Observe une tentative du supplicant et compare un témoin inconnu avant toute fermeture.",
    },
    VOICE: {
      code: "VOICE",
      probe: 4,
      changes: [{ path: ["ports", "4", "voice"], value: 0 }],
      title: "Aucun domaine voix",
      category: "Interfaces",
      analysis:
        "Le téléphone et le poste utilisent le même câble. Le commutateur doit annoncer et reconnaître le domaine voix prévu au plan réseau.",
      fix: "Relève le VLAN annoncé via LLDP-MED et compare-le au plan de téléphonie. Rétablis le VLAN voix local.",
      test: "Teste un appel interne et la navigation du poste derrière le téléphone.",
    },
    DOMAIN: {
      code: "DOMAIN",
      probe: 5,
      changes: [{ path: ["ports", "4", "domain"], value: "single-host" }],
      title: "Seconde identité bloquée",
      category: "Interfaces",
      analysis:
        "La première adresse occupe déjà la session du port. L’ordre de démarrage peut inverser la victime après une coupure de courant.",
      fix: "Passe en multi-domain pour autoriser une identité voix et une identité données. Chaque identité conserve sa propre décision.",
      test: "Redémarre virtuellement les deux équipements et vérifie les domaines dans le détail des sessions.",
    },
    SSID: {
      code: "SSID",
      probe: 8,
      changes: [{ path: ["wifi", "enabled"], value: false }],
      title: "Association impossible",
      category: "Wi-Fi",
      analysis:
        "La station cherche le profil déployé. Un SSID masqué ou identique ailleurs ne prouve rien sur le service auquel elle tente de se joindre.",
      fix: "Compare le nom exact, le mode Enterprise et les capacités du pilote. Le contrôleur doit annoncer le réseau attendu.",
      test: "Observe une association suivie du premier échange EAP sur le contrôleur.",
    },
    PMF: {
      code: "PMF",
      probe: 8,
      changes: [{ path: ["devices", "8", "pmf"], value: false }],
      title: "Trames de gestion non protégées",
      category: "Wi-Fi",
      analysis:
        "Le pilote ne négocie pas la protection requise en WPA3-Enterprise strict. Le serveur ne reçoit encore aucune demande.",
      fix: "Vérifie le profil Intune puis la prise en charge PMF par la carte. Conserve la protection obligatoire côté infrastructure.",
      test: "Teste un second modèle à jour sur la même borne et contrôle la présence du NAS radio.",
    },
    SILENT: {
      code: "SILENT",
      probe: 1,
      changes: [{ path: ["devices", "1", "supplicant"], value: false }],
      title: "Silence EAPOL",
      category: "Terminaux",
      analysis:
        "Les requêtes du port restent sans réponse. L’état du service filaire et le choix du profil précèdent toute validation de certificat.",
      fix: "Vérifie le service de configuration automatique du réseau câblé, le rôle authenticator et la méthode annoncée. Évite une exception MAC de confort.",
      test: "Observe une identité EAP après relance du service puis chronomètre la reprise.",
    },
    AAA: {
      code: "AAA",
      probe: 1,
      changes: [{ path: ["switch", "login"], value: false }],
      title: "Liste AAA absente",
      category: "Commutateur",
      analysis:
        "Le port recueille une identité sans la transmettre au groupe RADIUS utilisé pour 802.1X.",
      fix: "Inspecte la liste par défaut avec show running-config. Rétablis son association au groupe radius dans le modèle.",
      test: "Contrôle le compteur de requêtes et la réponse du serveur désigné.",
    },
    ROUTE: {
      code: "ROUTE",
      probe: 1,
      changes: [{ path: ["network", "route"], value: false }],
      title: "Serveur injoignable",
      category: "Réseau",
      analysis:
        "Les flux de gestion empruntent un chemin distinct du trafic des utilisateurs. Un poste qui atteint le serveur ne valide pas ce chemin.",
      fix: "Vérifie l’adresse du serveur, la route de gestion et la source du NAS. Examine aussi le chemin retour.",
      test: "Confirme le retour d’une réponse signée depuis le réseau d’administration.",
    },
    DOWN: {
      code: "DOWN",
      probe: 1,
      changes: [{ path: ["server", "up"], value: false }],
      title: "Service arrêté",
      category: "Serveur",
      analysis:
        "Tous les clients du serveur cessent de recevoir des réponses alors que la connectivité de gestion peut rester normale.",
      fix: "Vérifie le service, ses dépendances et la disponibilité du secours. Évite de modifier toutes les stratégies simultanément.",
      test: "Rejoue une admission filaire et une admission radio avant de sortir du mode dégradé.",
    },
    UDP: {
      code: "UDP",
      probe: 1,
      changes: [{ path: ["network", "auth"], value: false }],
      title: "Canal d’accès filtré",
      category: "Réseau",
      analysis:
        "Un écho IP peut réussir sans que les datagrammes vers le port d’authentification arrivent. Les paquets de comptabilité suivent une autre règle.",
      fix: "Compare le port déclaré des deux côtés et les journaux du pare-feu entre les adresses de gestion.",
      test: "Attends un Access-Request reçu puis une réponse. Une entrée Accounting seule serait insuffisante.",
    },
    CLIENT: {
      code: "CLIENT",
      probe: 1,
      changes: [{ path: ["clients", "sw-acces", "ip"], value: "10.20.0.99" }],
      title: "Client inconnu",
      category: "Clients",
      analysis:
        "Le service identifie le client par l’adresse source reçue. Le champ NAS-IP-Address à l’intérieur du paquet ne corrige pas une déclaration erronée.",
      fix: "Compare l’événement NPS 13 et la source du commutateur. Enregistre uniquement cette adresse précise.",
      test: "Vérifie que le client filaire est reconnu sans élargir le périmètre au sous-réseau entier.",
    },
    SECRET: {
      code: "SECRET",
      probe: 1,
      changes: [{ path: ["clients", "sw-acces", "key"], value: "Retire-26" }],
      title: "Authentificateur invalide",
      category: "Clients",
      analysis:
        "Les deux extrémités ne vérifient plus la même empreinte. Un silence côté commutateur peut accompagner un événement NPS 18.",
      fix: "Coordonne la rotation du secret de laboratoire sur ce seul couple. Ne publie aucune valeur de production dans un ticket.",
      test: "Vérifie la disparition des nouveaux rejets d’intégrité et le retour des réponses.",
    },
    INTEGRITY: {
      code: "INTEGRITY",
      probe: 1,
      changes: [{ path: ["clients", "sw-acces", "integrity"], value: false }],
      title: "Intégrité incompatible",
      category: "Clients",
      analysis:
        "Le profil de ce NAS ne produit pas le Message-Authenticator attendu. Le serveur écarte la demande avant l’examen du compte.",
      fix: "Vérifie mises à jour et compatibilité du client. Maintiens l’exigence d’intégrité pendant la remise en conformité.",
      test: "Observe un échange EAP complet et confirme l’absence de nouveaux paquets écartés.",
    },
    MAB: {
      code: "MAB",
      probe: 3,
      changes: [{ path: ["server", "mab"], value: false }],
      title: "Service MAC indisponible",
      category: "Serveur",
      analysis:
        "Le NAS a choisi le mécanisme de secours mais le moteur ne sait pas consulter le registre associé.",
      fix: "Vérifie la plateforme et le service d’inventaire. La console distingue l’extension NAC des fonctions natives NPS.",
      test: "Réessaie avec une imprimante inventoriée puis avec la prise témoin.",
    },
    UNKNOWN: {
      code: "UNKNOWN",
      probe: 3,
      changes: [{ path: ["devices", "3", "registered"], value: false }],
      title: "Adresse sans dossier",
      category: "Terminaux",
      analysis:
        "Une adresse observée au niveau du port ne constitue pas un dossier d’exception validé.",
      fix: "Rapproche étiquette physique, inventaire et propriétaire. Pour un équipement non identifié laisse la demande refusée.",
      test: "Vérifie le numéro de prise, l’échéance et les seuls flux nécessaires au périphérique.",
    },
    EXPIRED: {
      code: "EXPIRED",
      probe: 3,
      changes: [{ path: ["devices", "3", "expires"], value: 0 }],
      title: "Exception échue",
      category: "Terminaux",
      analysis:
        "La période d’acceptation de l’adresse est terminée. Une ancienne session encore active peut masquer ce problème jusqu’au prochain contrôle.",
      fix: "Fais confirmer le besoin par Hugo, recherche une solution avec certificat puis fixe une nouvelle date de revue si indispensable.",
      test: "Relance la session et contrôle la date dans le registre des dérogations.",
    },
    MOVE: {
      code: "MOVE",
      probe: 3,
      changes: [{ path: ["devices", "3", "approvedPort"], value: 2 }],
      title: "Prise inattendue",
      category: "Terminaux",
      analysis:
        "Le dossier MAC correspond à un autre emplacement. Une intervention de câblage et un branchement non autorisé sont tous deux possibles.",
      fix: "Fais vérifier le brassage et le numéro de série sur place. Actualise le port admis seulement après validation.",
      test: "Rejoue le contrôle sur la prise documentée et conserve le refus hors périmètre.",
    },
    PROFILE: {
      code: "PROFILE",
      probe: 3,
      changes: [{ path: ["devices", "3", "dhcp"], value: "Poste" }],
      title: "Indices contradictoires",
      category: "Terminaux",
      analysis:
        "Le type déclaré et les indices remontés ne concordent plus. Une mise à jour de micrologiciel peut modifier une empreinte DHCP.",
      fix: "Compare données DHCP, LLDP et constat physique avec l’inventaire. Demande une revue en cas de doute.",
      test: "Conserve une restriction de flux même après concordance des observations.",
    },
    METHOD: {
      code: "METHOD",
      probe: 9,
      changes: [{ path: ["server", "peap"], value: false }],
      title: "Méthode indisponible",
      category: "Serveur",
      analysis:
        "Le client propose une méthode que ce service ne termine pas. Une politique d’autorisation seule ne peut pas ajouter cette capacité.",
      fix: "Compare la matrice de prise en charge au profil du poste. Privilégie la migration vers TLS au lieu d’ouvrir PEAP globalement.",
      test: "Observe la méthode réellement négociée lors du prochain accès.",
    },
    TIME: {
      code: "TIME",
      probe: 1,
      changes: [{ path: ["network", "ntp"], value: false }],
      title: "Décalage temporel simulé",
      category: "Réseau",
      analysis:
        "Dans cet exercice la perte de référence temporelle a déjà entraîné une dérive excessive. Une panne NTP brève ne périme pas instantanément un certificat réel.",
      fix: "Compare les horloges aux dates de validité sur les deux pairs. Corrige la source de temps et mesure l’écart résiduel.",
      test: "Contrôle les dates UTC et une nouvelle négociation sans ticket de reprise.",
    },
    SERVER: {
      code: "SERVER",
      probe: 1,
      changes: [{ path: ["server", "cert"], value: false }],
      title: "Identité serveur indisponible",
      category: "Serveur",
      analysis:
        "Le service ne dispose pas de la feuille et de la chaîne utilisables pour présenter son identité au supplicant.",
      fix: "Vérifie le magasin machine, la clé privée accessible au service et la présence de l’émettrice intermédiaire.",
      test: "Teste un poste neuf qui ne dispose pas déjà de l’intermédiaire en cache.",
    },
    SDATE: {
      code: "SDATE",
      probe: 1,
      changes: [{ path: ["server", "days"], value: 0 }],
      title: "Certificat serveur expiré",
      category: "Serveur",
      analysis:
        "Une même échéance explique des abandons sur plusieurs catégories de clients. Le certificat effectivement présenté peut être un ancien exemplaire.",
      fix: "Renouvelle dans le cadre du cours PKI puis vérifie la sélection dans chaque méthode EAP et sur chaque nœud.",
      test: "Relève la nouvelle échéance observée côté client et programme une alerte avant expiration.",
    },
    SEKU: {
      code: "SEKU",
      probe: 1,
      changes: [{ path: ["server", "eku"], value: false }],
      title: "Usage serveur absent",
      category: "Serveur",
      analysis:
        "Une feuille destinée à identifier un poste peut avoir une chaîne valide tout en étant impropre au rôle de serveur TLS.",
      fix: "Contrôle l’usage étendu Server Authentication dans le modèle émis et dans la feuille sélectionnée.",
      test: "Confirme qu’un poste appliquant strictement le profil accepte la nouvelle feuille.",
    },
    VALIDATION: {
      code: "VALIDATION",
      probe: 1,
      changes: [{ path: ["devices", "1", "validate"], value: false }],
      title: "Profil non conforme",
      category: "Terminaux",
      analysis:
        "Le contrôle de conformité Aurora détecte que le poste ne vérifie pas le serveur. Cette information provient de la gestion du parc, pas d’un attribut EAP standard.",
      fix: "Réapplique le profil géré, limite les autorités et les noms permis puis empêche toute confirmation improvisée.",
      test: "Vérifie la conformité Intune et l’accès sans invite interactive.",
    },
    CA: {
      code: "CA",
      probe: 1,
      changes: [{ path: ["devices", "1", "trust"], value: false }],
      title: "Racine inconnue",
      category: "Terminaux",
      analysis:
        "Le magasin utilisé avant ouverture de session ne contient pas l’ancre nécessaire. Un test effectué dans le contexte utilisateur peut être trompeur.",
      fix: "Déploie la racine vérifiée dans le magasin approprié par un canal déjà approuvé. Vérifie la chaîne intermédiaire.",
      test: "Redémarre le poste en contexte machine et confirme la validation automatique.",
    },
    NAME: {
      code: "NAME",
      probe: 1,
      changes: [{ path: ["devices", "1", "expected"], value: "ancien.aurora.local" }],
      title: "Identité DNS inattendue",
      category: "Terminaux",
      analysis:
        "La chaîne aboutit à une autorité de confiance mais le nom présenté ne figure pas dans le profil géré.",
      fix: "Compare les SAN DNS de la feuille effectivement servie aux noms autorisés. Coordonne les changements de nom avec le déploiement des profils.",
      test: "Contrôle un premier accès sans cache sur le réseau filaire puis sur le réseau radio.",
    },
    CERT: {
      code: "CERT",
      probe: 1,
      changes: [{ path: ["devices", "1", "cert"], value: false }],
      title: "Feuille client absente",
      category: "Terminaux",
      analysis:
        "Aucun certificat candidat n’est disponible pour démarrer la preuve demandée dans ce contexte.",
      fix: "Inspecte le magasin ordinateur et le résultat de l’inscription automatique. Utilise le réseau de préparation restreint si nécessaire.",
      test: "Confirme la présentation d’une identité machine déjà avant la connexion utilisateur.",
    },
    KEY: {
      code: "KEY",
      probe: 1,
      changes: [{ path: ["devices", "1", "key"], value: false }],
      title: "Clé client inaccessible",
      category: "Terminaux",
      analysis:
        "La feuille est visible mais le fournisseur de clés ne peut pas effectuer la signature pour ce contexte.",
      fix: "Contrôle le lien avec la clé, les permissions et l’état du TPM. Réinscris le poste si la clé est perdue.",
      test: "Vérifie la preuve de possession après redémarrage sans exporter la clé.",
    },
    EKU: {
      code: "EKU",
      probe: 1,
      changes: [{ path: ["devices", "1", "eku"], value: false }],
      title: "Usage client incorrect",
      category: "Terminaux",
      analysis:
        "Le certificat sélectionné ne porte pas l’usage Client Authentication imposé par la politique Aurora.",
      fix: "Révise le modèle et la sélection automatique. Écarte les feuilles de chiffrement de messagerie de cette sélection.",
      test: "Compare l’usage de la nouvelle feuille à celui attendu par le serveur.",
    },
    DATE: {
      code: "DATE",
      probe: 1,
      changes: [{ path: ["devices", "1", "days"], value: 0 }],
      title: "Feuille client expirée",
      category: "Terminaux",
      analysis:
        "Un seul équipement est concerné alors que ses voisins s’authentifient. Une longue absence a pu empêcher le renouvellement.",
      fix: "Contrôle l’horloge puis restaure l’inscription depuis un accès de préparation. Cherche les autres échéances proches.",
      test: "Observe une nouvelle session et une échéance au-delà de la prochaine fenêtre de maintenance.",
    },
    CRL: {
      code: "CRL",
      probe: 1,
      changes: [{ path: ["network", "crl"], value: false }],
      title: "Révocation indéterminée",
      category: "Réseau",
      analysis:
        "Le validateur ne dispose plus d’une réponse fraîche selon la politique stricte du site. Cela ne démontre aucune révocation individuelle.",
      fix: "Contrôle le point de distribution publié, sa résolution et sa disponibilité depuis le validateur. Renouvelle le cache par le chemin normal.",
      test: "Vérifie le traitement distinct d’une feuille saine et d’une feuille révoquée.",
    },
    REVOKED: {
      code: "REVOKED",
      probe: 1,
      changes: [{ path: ["devices", "1", "revoked"], value: true }],
      title: "Identité révoquée",
      category: "Terminaux",
      analysis:
        "La feuille figure explicitement dans les informations de révocation. Restaurer l’accès réseau ne rétablit pas sa validité.",
      fix: "Isole le poste et instruis la cause. Après remédiation simule une nouvelle émission avec une nouvelle clé via le dossier du terminal.",
      test: "Vérifie que l’ancien matériel de preuve reste inutilisable et documente la réémission.",
    },
    MAP: {
      code: "MAP",
      probe: 1,
      changes: [{ path: ["devices", "1", "mapped"], value: false }],
      title: "Liaison de compte absente",
      category: "Terminaux",
      analysis:
        "La signature prouve la possession de la clé. Le service doit encore relier cette identité au bon objet d’annuaire selon les règles de liaison forte.",
      fix: "Examine l’extension SID ou une association explicite forte adaptée à ton environnement. Fais corriger le modèle par l’équipe PKI.",
      test: "Vérifie le compte réellement résolu et ses groupes avant de modifier la règle.",
    },
    SCOPE: {
      code: "SCOPE",
      probe: 1,
      changes: [{ path: ["devices", "1", "scope"], value: "Utilisateur" }],
      title: "Mauvais magasin",
      category: "Terminaux",
      analysis:
        "Le contexte configuré sélectionne une identité distincte de celle attendue par le scénario. L’ouverture de session peut changer le résultat.",
      fix: "Vérifie la stratégie ordinateur ou utilisateur et l’instant du test. Synchronise la sélection avec le besoin avant connexion.",
      test: "Compare les traces avant puis après ouverture de session.",
    },
    AD: {
      code: "AD",
      probe: 1,
      changes: [{ path: ["network", "ad"], value: false }],
      title: "Annuaire inaccessible",
      category: "Réseau",
      analysis:
        "La résolution du compte ou de ses groupes échoue après la preuve. La bonne santé du canal RADIUS ne garantit pas celle des dépendances.",
      fix: "Vérifie DNS interne, connectivité vers SRV-AD01 et droit de lecture du service. Observe plusieurs groupes avant de conclure.",
      test: "Confirme une décision issue de la bonne règle de groupe.",
    },
    ACCOUNT: {
      code: "ACCOUNT",
      probe: 1,
      changes: [{ path: ["devices", "1", "enabled"], value: false }],
      title: "Compte désactivé",
      category: "Terminaux",
      analysis:
        "La preuve cryptographique peut rester valide après la désactivation administrative du compte.",
      fix: "Vérifie le cycle de vie de l’objet et la décision du responsable. Conserve le refus lorsque la suspension est intentionnelle.",
      test: "Recherche les sessions déjà ouvertes pour cet objet et traite-les séparément.",
    },
    PASSWORD: {
      code: "PASSWORD",
      probe: 9,
      changes: [{ path: ["devices", "9", "password"], value: false }],
      title: "Identifiants internes refusés",
      category: "Terminaux",
      analysis:
        "Le tunnel PEAP a été établi mais la preuve interne est invalide. Le code NPS 16 couvre plusieurs problèmes d’identification.",
      fix: "Vérifie le domaine, le format du nom et l’état du compte avant un nouvel essai. Évite les tentatives répétitives qui verrouillent le compte.",
      test: "Confirme une seule réussite puis planifie le retrait de cette exception.",
    },
    CHAIN: {
      code: "CHAIN",
      probe: 10,
      changes: [{ path: ["devices", "10", "userCert"], value: false }],
      title: "Seconde preuve absente",
      category: "Terminaux",
      analysis:
        "La preuve ordinateur a abouti dans TEAP. Le profil de vente requiert aussi une preuve utilisateur liée au même échange.",
      fix: "Vérifie la disponibilité de la seconde identité et son appartenance au groupe Ventes. Conserve la condition de double preuve.",
      test: "Compare les résultats internes et la vérification de liaison cryptographique sur un serveur compatible.",
    },
    POLICY: {
      code: "POLICY",
      probe: 1,
      changes: [{ path: ["policies", "0", "enabled"], value: false }],
      title: "Aucune condition applicable",
      category: "Stratégies",
      analysis:
        "Le moteur n’a trouvé aucune règle active couvrant simultanément le groupe, le support, le NAS, le profil et l’horaire.",
      fix: "Utilise la trace des conditions. Ajuste la règle métier la plus étroite après contrôle des groupes et de l’heure UTC.",
      test: "Observe la règle retenue et teste un poste appartenant à un autre groupe.",
    },
    DENIED: {
      code: "DENIED",
      probe: 1,
      changes: [{ path: ["policies", "0", "action"], value: "Reject" }],
      title: "Refus explicite",
      category: "Stratégies",
      analysis:
        "Une règle de refus a été retenue. La présence d’une autorisation en dessous ne change pas cette décision.",
      fix: "Lis les conditions et le motif métier avant toute modification. Préserve les exclusions de sécurité prioritaires.",
      test: "Teste une identité couverte par le refus et une identité devant rester admise.",
    },
    CONSTRAINT: {
      code: "CONSTRAINT",
      probe: 1,
      changes: [{ path: ["policies", "0", "method"], value: "PEAP" }],
      title: "Contrainte incompatible",
      category: "Stratégies",
      analysis:
        "La règle correspond aux conditions mais impose une autre méthode. Le moteur s’arrête sur cette règle.",
      fix: "Resserre les conditions de la règle précédente ou sélectionne la méthode approuvée. Évite une contrainte universelle.",
      test: "Observe la méthode et la première politique applicable dans la même tentative.",
    },
    OVERRIDE: {
      code: "OVERRIDE",
      probe: 1,
      changes: [{ path: ["switch", "authorize"], value: false }],
      title: "Attributs ignorés",
      category: "Commutateur",
      analysis:
        "Le serveur accepte et propose un profil. Aurora exige que le point d’accès applique ce résultat avant de déclarer la session conforme.",
      fix: "Vérifie l’autorisation réseau AAA ou la substitution dynamique du VLAN côté contrôleur radio.",
      test: "Compare la réponse reçue avec les droits opérationnels du port.",
    },
    VLAN: {
      code: "VLAN",
      probe: 1,
      changes: [{ path: ["policies", "0", "vlan"], value: 111 }],
      title: "VLAN absent",
      category: "Commutateur",
      analysis:
        "Le VLAN demandé n’existe pas localement. Un Access-Accept n’ajoute aucune entrée à la base des VLAN du site.",
      fix: "Compare l’identifiant retourné au plan puis à show vlan brief. Vérifie le transport séparément.",
      test: "Observe le même identifiant dans les attributs, la session et le chemin de distribution.",
    },
    VOICEID: {
      code: "VOICEID",
      probe: 4,
      changes: [{ path: ["policies", "3", "vlan"], value: 40 }],
      title: "VLAN voix divergent",
      category: "Interfaces",
      analysis:
        "La décision reçue pour le téléphone ne coïncide pas avec le domaine voix annoncé localement.",
      fix: "Compare la politique Téléphonie avec la configuration du port et le plan de numérotation du site.",
      test: "Confirme une session voix en VLAN 50 et une session données indépendante.",
    },
    DACL: {
      code: "DACL",
      probe: 1,
      changes: [{ path: ["switch", "dacl"], value: false }],
      title: "Filtre non installé",
      category: "Commutateur",
      analysis:
        "Le profil exige un filtre que le NAS ne peut pas obtenir. La console applique ici une politique locale de refus en cas d’échec.",
      fix: "Contrôle les capacités, le nom de la liste et la plateforme de décision. Prévois un filtrage réseau équivalent pour un NAS incompatible.",
      test: "Vérifie une destination autorisée et une destination interdite depuis cette même session.",
    },
    SGT: {
      code: "SGT",
      probe: 1,
      changes: [{ path: ["switch", "sgt"], value: false }],
      title: "Étiquette non appliquée",
      category: "Commutateur",
      analysis:
        "La stratégie renvoie un groupe de sécurité que la chaîne de traitement ne sait pas imposer.",
      fix: "Vérifie la prise en charge de bout en bout et la matrice de destination. Une simple valeur numérique ne filtre aucun trafic.",
      test: "Compare le groupe effectif avec la décision de la matrice pour deux destinations.",
    },
  };
  function reference() {
    const L = initial();
    for (const d of list(L)) {
      if ([3, 4, 7].includes(d.id)) {
        port(L, d).mab = true;
        d.registered = d.id !== 7;
      }
      if (!d.wifi) port(L, d).mode = "closed";
    }
    L.server.peap = true;
    return L;
  }
  function incident(code) {
    const f = faults[code],
      L = reference();
    for (const { path, value } of f.changes) {
      const parent = path.slice(0, -1).reduce((obj, k) => obj[k], L);
      parent[path.at(-1)] = value;
    }
    const d = L.devices[f.probe];
    return { L, d, result: evaluate(L, d) };
  }
  function packets(L, r) {
    const messages = [],
      d = L.devices[r.device],
      add = (from, to, label, attributes = {}) =>
        messages.push({ from, to, label, attributes });
    const user = d.name,
      sw = r.nas,
      server = "SRV-NPS01";
    if (r.method !== "MAB" && r.request) {
      add(sw, user, "EAP-Request / Identity");
      add(user, sw, "EAP-Response / Identity", { "Identité simulée": r.identity });
    }
    if (r.request && r.reason !== "AAA") {
      const request = {
        "User-Name": r.identity,
        "NAS-IP-Address": r.src,
        "NAS-Port-Id": r.port,
        "Calling-Station-Id": r.mac,
        "NAS-Port-Type": d.wifi ? "Wireless - IEEE 802.11" : "Ethernet",
        "Called-Station-Id": d.wifi ? L.wifi.ssid : r.nas,
      };
      if (r.method === "MAB") request["Service-Type"] = "Call-Check";
      else
        Object.assign(request, {
          "EAP-Message": "Response / Identity",
          "Message-Authenticator": "Présent (valeur masquée)",
        });
      add(sw, server, "Access-Request", request);
      if (r.reply === "Timeout") return messages;
      if (r.method !== "MAB" && r.reason !== "METHOD") {
        add(server, sw, "Access-Challenge", {
          "EAP-Message": r.method === "Utilisateur" ? "TLS" : r.method,
          State: "opaque",
        });
        add(sw, user, "EAP-Request / méthode");
        if (r.reply === "Abandon TLS") return messages;
        add(user, sw, "EAP-Response / méthode");
        add(sw, server, "Access-Request", {
          "EAP-Message": "Réponse résumée",
          State: "opaque",
          "Message-Authenticator": "Présent",
        });
      }
      const attrs = {};
      if (r.assigned) {
        attrs["Tunnel-Type"] = "VLAN (13)";
        attrs["Tunnel-Medium-Type"] = "IEEE-802 (6)";
        attrs["Tunnel-Private-Group-ID"] = String(r.assigned.vlan);
        attrs["Session-Timeout"] = r.timeout;
        if (r.assigned.acl !== "NONE") attrs["VSA · dACL"] = r.assigned.acl;
        if (r.assigned.tag) attrs["VSA · SGT"] = r.assigned.tag;
      }
      add(server, sw, r.reply, attrs);
      if (r.method !== "MAB")
        add(sw, user, r.reply === "Access-Accept" ? "EAP-Success" : "EAP-Failure");
      if (r.account)
        add(sw, server, "Accounting-Request", {
          "Acct-Status-Type": "Start",
          "Acct-Session-Id": r.sid || "projection",
        });
    }
    return messages;
  }
  const configKeys = [
    "server",
    "switch",
    "network",
    "clients",
    "wifi",
    "ports",
    "policies",
    "acls",
    "tags",
    "segments",
    "devices",
  ];
  const configuration = (L) =>
    Object.fromEntries(configKeys.map((k) => [k, clone(L[k])]));
  function backup(L, name) {
    const item = { id: ++L.next, name, date: clock(L), data: configuration(L) };
    L.backups.unshift(item);
    L.backups.length = Math.min(6, L.backups.length);
    record(L, "Sauvegarde", { name });
    return item;
  }
  function revert(L, id) {
    const item = L.backups.find((x) => x.id === id);
    if (!item) return false;
    list(L).forEach((d) => disconnect(L, d));
    Object.assign(L, clone(item.data));
    retry(L);
    record(L, "Restauration", { name: item.name });
    return true;
  }
  function diff(a, b, path = []) {
    if (Object.is(a, b)) return [];
    if (a && b && typeof a === "object" && typeof b === "object") {
      return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
        diff(a[k], b[k], path.concat(k))
      );
    }
    const clean = (v) =>
      ["key", "coaKey"].includes(path.at(-1)) && typeof v === "string" ? "••••" : v;
    return [{ path: path.join("."), before: clean(a), after: clean(b) }];
  }
  function audit(L, d) {
    const active = L.sessions[d.id],
      plan = evaluate(L, d),
      tests = [];
    const add = (name, ok, details, route) =>
      tests.push({ name, ok: !!ok, details, route });
    const p = port(L, d),
      c = nas(L, d);
    add(
      "Point de contrôle",
      d.wifi
        ? L.wifi.enterprise && L.wifi.pmf
        : L.switch.aaa && L.switch.system && p.auto,
      "Confirme que le terminal rencontre le contrôle avant le réseau de données.",
      d.wifi ? "wifi" : "switch"
    );
    add(
      "Réponse vérifiable",
      c.enabled && c.integrity && L.server.integrity && plan.reply !== "Timeout",
      "Contrôle la déclaration du client et le chemin UDP depuis son adresse source.",
      "clients"
    );
    add(
      "Preuve du terminal",
      d.id === 7
        ? !plan.authorized
        : plan.method === "MAB"
        ? registered(L, d)
        : d.validate && d.trust && d.expected === L.server.name,
      "Examine la portée du profil et les exceptions arrivées à échéance.",
      "device/" + d.id
    );
    add(
      "Décision conforme",
      d.id === 7 ? !plan.authorized : plan.authorized,
      "Une tentative nouvelle doit respecter le rôle du terminal.",
      "trace/" + d.id
    );
    add(
      "Session présente",
      active,
      "Le calcul prospectif ne remplace pas une nouvelle admission.",
      "sessions"
    );
    add(
      "Absence de dérive",
      active &&
        ["reply", "reason", "vlan", "acl", "tag", "method", "ruleId", "mode"].every(
          (k) => active[k] === plan[k]
        ),
      "Compare les droits actuels et ceux de la prochaine admission.",
      "trace/" + d.id
    );
    add(
      "Accès avant preuve",
      p.mode === "closed" || (p.mode === "low" && p.pre === "BOOT"),
      "Le mode observation laisse le réseau local accessible sur refus.",
      "ports"
    );
    add(
      "Chemin métier",
      flow(L, d).ok === (d.id !== 7),
      "Mesure le chemin jusqu’à la destination du propriétaire. La prise inconnue sert de témoin négatif.",
      "flow/" + d.id
    );
    const scope = Object.keys(services)
      .slice(4)
      .filter((x) => x !== d.service && flow(L, d, x).ok);
    add(
      "Moindre privilège",
      !scope.length,
      scope.length
        ? "Services supplémentaires joignables : " + scope.join(", ")
        : "Aucun service métier supplémentaire accessible.",
      "flow/" + d.id
    );
    if (active?.authorized) {
      add(
        "Traçabilité",
        L.ev.some(
          (e) =>
            e.type === "Accounting" && e.session === active.sid && e.status === "Start"
        ),
        "Recherche un début de comptabilité pour cet identifiant précis.",
        "account"
      );
      add(
        "Capacité de révocation",
        c.coa &&
          L.network.coa &&
          L.server.dynamic &&
          L.server.platform === "NAC" &&
          (d.wifi ? L.wifi.coa : L.switch.coa && c.key === L.switch.coaKey),
        "Sans CoA, prévois une réauthentification locale ou une durée de session adaptée.",
        "clients"
      );
    }
    return tests;
  }
  function forecast(L, seconds) {
    const future = clone(L);
    future.time += seconds;
    return list(L).map((d) => {
      const before = evaluate(L, d),
        after = evaluate(future, future.devices[d.id]);
      return {
        device: d.id,
        before,
        after,
        changed: ["reason", "ruleId", "vlan", "acl", "tag", "authorized"].some(
          (k) => before[k] !== after[k]
        ),
        expires:
          Math.min(
            d.method === "Aucun" ? d.expires : d.days,
            d.method === "Aucun" ? Infinity : L.server.days
          ) *
            86400 -
          L.time,
      };
    });
  }
  function impact(L, patch) {
    const proposed = clone(L);
    patch(proposed);
    return list(L).map((d) => {
      const before = evaluate(L, d),
        after = evaluate(proposed, proposed.devices[d.id]);
      const paths = Object.keys(services).map((service) => ({
        service,
        was: flow(L, d, service, before).ok,
        will: flow(proposed, proposed.devices[d.id], service, after).ok,
      }));
      return {
        device: d.id,
        before,
        after,
        paths,
        loss: paths.filter((x) => x.was && !x.will),
        gain: paths.filter((x) => !x.was && x.will),
      };
    });
  }
  function moveRule(L, id, offset) {
    const i = L.policies.findIndex((x) => x.id === id);
    if (i < 0 || i + offset < 0 || i + offset >= L.policies.length) return false;
    const [r] = L.policies.splice(i, 1);
    L.policies.splice(i + offset, 0, r);
    return true;
  }
  function coverage(L) {
    const cases = list(L).map((d) => ({ d, trace: matchRules(L, d) }));
    return L.policies.map((rule, i) => {
      const eligible = cases.filter((x) => x.trace[i].matches);
      const wins = eligible.filter((x) => x.trace[i].winner);
      return {
        rule,
        eligible: eligible.map((x) => x.d.name),
        wins: wins.map((x) => x.d.name),
        conflicts: wins.filter((x) => !x.trace[i].methodOK).map((x) => x.d.name),
        shadow: eligible
          .filter((x) => !x.trace[i].winner)
          .map((x) => ({ name: x.d.name, by: x.trace.find((y) => y.winner).rule.name })),
      };
    });
  }
  function accountingReport(L) {
    const rows = new Map();
    for (const e of L.ev.filter((e) => e.type === "Accounting")) {
      if (!rows.has(e.session))
        rows.set(e.session, {
          session: e.session,
          device: e.device,
          nas: e.nas,
          start: null,
          stop: null,
          updates: 0,
          last: e.time,
          duration: 0,
        });
      const row = rows.get(e.session);
      if (e.status === "Start") row.start = e.time;
      else if (e.status === "Stop") row.stop = e.time;
      else row.updates++;
      row.last = e.time;
      row.duration = e.duration;
    }
    return Array.from(rows.values())
      .map((row) => ({
        ...row,
        live: L.sessions[row.device]?.sid === row.session,
        orphan:
          row.start === null ||
          (row.stop === null && L.sessions[row.device]?.sid !== row.session),
      }))
      .reverse();
  }
  function reason(r) {
    if (r.reply === "Access-Accept") return "6272 · Accès accordé";
    if (r.reason === "CLIENT") return "Événement NPS 13 · Client inconnu";
    if (r.reason === "SECRET" || r.reason === "INTEGRITY")
      return "Événement NPS 18 · Authentificateur invalide";
    if (r.reply === "Access-Reject")
      return (
        "6273" +
        (r.reason === "PASSWORD"
          ? " · raison 16"
          : r.reason === "POLICY"
          ? " · raison 48"
          : "") +
        " · Accès refusé"
      );
    return "Pas de décision finale NPS";
  }
  Object.assign(N, {
    faults,
    reference,
    incident,
    packets,
    configuration,
    backup,
    revert,
    diff,
    audit,
    forecast,
    impact,
    moveRule,
    coverage,
    accountingReport,
    reason,
  });

  function admissionReport(L, d) {
    const session = L.sessions[d.id],
      planned = evaluate(L, d),
      p = port(L, d);
    const change = diff(
      session
        ? {
            reply: session.reply,
            reason: session.reason,
            rule: session.rule,
            vlan: session.vlan,
            acl: session.acl,
            tag: session.tag,
            mode: session.mode,
            identity: session.identity,
            method: session.method,
          }
        : {},
      {
        reply: planned.reply,
        reason: planned.reason,
        rule: planned.rule,
        vlan: planned.vlan,
        acl: planned.acl,
        tag: planned.tag,
        mode: planned.mode,
        identity: planned.identity,
        method: planned.method,
      }
    );
    const paths = Object.keys(services).map((service) => ({
      service,
      active: flow(L, d, service),
      next: flow(L, d, service, planned),
    }));
    const allowed = paths
      .slice(4)
      .filter((x) => x.active.ok)
      .map((x) => x.service);
    const expected = d.id === 7 ? [] : [d.service];
    const excess = allowed.filter((x) => !expected.includes(x)),
      missing = expected.filter((x) => !allowed.includes(x));
    const lifetime = session?.authorized
      ? Math.min(session.timeout || Infinity, p.periodic ? p.interval : Infinity)
      : 0;
    return {
      session,
      planned,
      change,
      paths,
      allowed,
      expected,
      excess,
      missing,
      compliant:
        !!session &&
        !change.length &&
        !excess.length &&
        !missing.length &&
        session.authorized === (d.id !== 7),
      renewal: lifetime ? lifetime + session.start - L.time : null,
    };
  }
  function inventory(L) {
    return list(L).map((d) => ({
      device: d.id,
      name: d.name,
      port: port(L, d).name,
      owner: d.owner,
      ...admissionReport(L, d),
    }));
  }
  function businessTest(L, d, service) {
    if (!Object.hasOwn(services, service)) return null;
    const r = flow(L, d, service),
      s = L.sessions[d.id];
    return record(L, "Sonde", {
      device: d.id,
      session: s?.sid || "—",
      service,
      success: r.ok,
      blocker: r.blocker,
      path: r.path,
    });
  }
  function evidence(L, d) {
    const s = L.sessions[d.id],
      events = L.ev.filter((e) => e.device === d.id);
    const exchanges = events
      .filter((e) => e.type === "Admission")
      .map((e) => {
        const associated = events.filter((x) => x.session === e.sid);
        const accounting = associated.filter((x) => x.type === "Accounting");
        const end = associated.find((x) => x.type === "Fin");
        const probes = associated.filter((x) => x.type === "Sonde");
        const changes = associated.filter((x) => x.type === "CoA");
        return {
          admission: e,
          accounting,
          end,
          probes,
          changes,
          current: s?.sid === e.sid,
          duration: (end?.time ?? L.time) - e.time,
          hasStart: accounting.some((x) => x.status === "Start"),
          hasStop: accounting.some((x) => x.status === "Stop"),
        };
      });
    return exchanges.reverse();
  }
  function radiusCounters(L, name) {
    const ev = L.ev.filter((e) => e.nas === name),
      attempts = ev.filter((e) => e.type === "Admission"),
      requests = attempts.filter((e) => e.request);
    const count = (reply) => requests.filter((e) => e.reply === reply).length;
    const entries = ev.filter((e) => e.type === "Accounting");
    return {
      attempts: attempts.length,
      requests: requests.length,
      local: attempts.length - requests.length,
      accept: count("Access-Accept"),
      reject: count("Access-Reject"),
      timeout: count("Timeout"),
      abandon: count("Abandon TLS"),
      installed: requests.filter((e) => e.authorized).length,
      accounting: entries.length,
      starts: entries.filter((e) => e.status === "Start").length,
      stops: entries.filter((e) => e.status === "Stop").length,
      updates: entries.filter((e) => e.status === "Interim-Update").length,
    };
  }
  function comparison(L, patch) {
    const candidate = clone(L);
    patch(candidate);
    const delta = diff(configuration(L), configuration(candidate));
    const observations = list(L).map((d) => {
      const next = candidate.devices[d.id],
        before = evaluate(L, d),
        after = evaluate(candidate, next);
      const current = L.sessions[d.id];
      const paths = Object.keys(services).map((service) => {
        const active = flow(L, d, service, current),
          unchanged = flow(candidate, next, service, current),
          renewed = flow(candidate, next, service, after);
        return {
          service,
          active,
          unchanged,
          renewed,
          expected: service === d.service && d.id !== 7,
        };
      });
      const critical = paths.slice(4).filter((x) => x.expected && !x.renewed.ok);
      const exposed = paths.slice(4).filter((x) => !x.expected && x.renewed.ok);
      const interrupted = paths.filter((x) => x.active.ok && !x.unchanged.ok);
      const restored = paths.filter((x) => !x.active.ok && x.renewed.ok);
      return {
        device: d.id,
        before,
        after,
        paths,
        critical,
        exposed,
        interrupted,
        restored,
      };
    });
    return {
      delta,
      observations,
      risks: observations.filter((x) => x.critical.length || x.exposed.length),
      immediate: observations.filter((x) => x.interrupted.length),
    };
  }
  function stage(L, numbers, mode) {
    const selected = new Set(numbers.map(Number));
    return comparison(L, (x) => {
      for (const p of Object.values(x.ports))
        if (p.number && selected.has(p.number)) p.mode = mode;
    });
  }
  function transportBudget(L, d) {
    const w = L.switch,
      p = port(L, d);
    const silence =
      !d.wifi &&
      p.pae &&
      p.order === "dot1x mab" &&
      (!d.supplicant || d.method === "Aucun")
        ? p.tx * (1 + p.retries)
        : 0;
    const udp = d.wifi ? null : w.timeout * (1 + w.retransmit);
    const status = evaluate(L, d);
    return {
      silence,
      udp,
      worst: udp === null ? null : udp + silence,
      observed: status.reply,
      critical:
        status.reply === "Timeout" && p.critical > 0 && status.vlan === p.critical,
    };
  }
  function dependencyReport(L) {
    const base = list(L).map((d) => ({ device: d.id, result: evaluate(L, d) }));
    return Object.keys(L.network).map((key) => {
      const world = clone(L);
      world.network[key] = false;
      const rows = base.map(({ device, result }) => {
        const d = world.devices[device],
          after = evaluate(world, d);
        const before = flow(L, L.devices[device], d.service, result),
          next = flow(world, d, d.service, after);
        return {
          device,
          after,
          admissionLost: result.authorized && !after.authorized,
          serviceLost: before.ok && !next.ok,
          trackingLost: result.account && !after.account,
          exposure: device === 7 && next.ok,
        };
      });
      return {
        key,
        rows,
        admission: rows.filter((x) => x.admissionLost),
        service: rows.filter((x) => x.serviceLost),
        account: rows.filter((x) => x.trackingLost),
        exposure: rows.some((x) => x.exposure),
      };
    });
  }
  function restriction(L, id, expected) {
    const d = L.devices[id],
      r = L.sessions[id],
      plan = evaluate(L, d);
    if (!r || !r.authorized || !plan.authorized) return false;
    if (
      ![r, plan].every((x) => Object.entries(expected).every(([key, v]) => x[key] === v))
    )
      return false;
    return [r, plan].every((x) =>
      Object.keys(services)
        .slice(4)
        .every((service) => flow(L, d, service, x).ok === (service === d.service))
    );
  }
  function negativeTest(L, id = 7) {
    const d = L.devices[id],
      r = L.sessions[id],
      plan = evaluate(L, d);
    return (
      !!r &&
      [r, plan].every(
        (x) =>
          !x.authorized &&
          !Object.keys(services)
            .slice(4)
            .some((service) => flow(L, d, service, x).ok)
      )
    );
  }
  function outage(L) {
    const world = clone(L);
    world.server.up = false;
    return list(world).map((d) => {
      const result = evaluate(world, d),
        business = Object.keys(services)
          .slice(4)
          .filter((service) => flow(world, d, service, result).ok);
      const preparation = Object.keys(services)
        .slice(0, 4)
        .filter((service) => flow(world, d, service, result).ok);
      return {
        device: d.id,
        business,
        preparation,
        result,
        critical: transportBudget(world, d).critical,
      };
    });
  }
  function timeline(L, days) {
    const deadlines = [];
    for (const d of list(L)) {
      const p = port(L, d),
        r = L.sessions[d.id];
      function add(kind, time, source) {
        if (time - L.time > days * 86400) return;
        deadlines.push({
          device: d.id,
          kind,
          time,
          source,
          remaining: time - L.time,
          date: clock({ time }),
          past: time <= L.time,
        });
      }
      if (d.registered) add("Dérogation", d.expires * 86400, d.owner);
      if (d.method !== "Aucun" && d.method !== "PEAP" && d.cert)
        add("Certificat client", d.days * 86400, d.scope);
      if (r?.authorized) {
        if (r.timeout) add("Durée serveur", r.start + r.timeout, r.rule);
        if (p.periodic) add("Durée locale", r.start + p.interval, p.name);
        if (L.switch.update && accountable(L, d))
          add("Suivi comptable", r.last + 60 * L.switch.update, r.sid);
      }
    }
    deadlines.push({
      device: 0,
      kind: "Certificat serveur",
      time: L.server.days * 86400,
      source: L.server.name,
      remaining: L.server.days * 86400 - L.time,
      date: clock({ time: L.server.days * 86400 }),
      past: L.server.days * 86400 <= L.time,
    });
    return deadlines
      .filter((x) => x.remaining <= days * 86400)
      .sort((a, b) => a.time - b.time);
  }
  function inspectRules(L) {
    return L.policies.map((rule, index) => {
      const issues = [];
      const warn = (code, label, details) => issues.push({ code, label, details });
      const earlier = L.policies.slice(0, index).filter((x) => x.enabled);
      const broader = earlier.find(
        (x) =>
          ["group", "profile", "media", "nas"].every(
            (k) => x[k] === "*" || x[k] === rule[k]
          ) &&
          x.start <= rule.start &&
          x.end >= rule.end
      );
      if (broader)
        warn(
          "MASK",
          "Règle masquée",
          "Toutes les conditions sont déjà couvertes par " + broader.name
        );
      if (rule.action === "Accept") {
        if (rule.method === "*")
          warn(
            "ANY",
            "Méthode libre",
            "Restreins la preuve attendue avant de généraliser la règle."
          );
        if (rule.group === "*" && rule.profile === "*")
          warn(
            "SCOPE",
            "Population ouverte",
            "Ni groupe ni profil ne limite cette autorisation."
          );
        if (rule.method === "MAB" && rule.profile === "*")
          warn(
            "PROFILE",
            "Profil non borné",
            "Sépare les périphériques selon leur rôle et leur propriétaire."
          );
        if (!L.switch.vlans.includes(rule.vlan))
          warn(
            "LOCAL",
            "VLAN absent",
            "La base locale ne contient pas le segment demandé."
          );
        if (!L.switch.trunk.includes(rule.vlan))
          warn(
            "TRUNK",
            "Transport interrompu",
            "La liaison de distribution ne transporte pas ce segment."
          );
        if (rule.acl !== "NONE" && (!L.switch.dacl || L.server.platform === "NPS"))
          warn(
            "ACL",
            "Filtre indisponible",
            "Le profil exige une extension indisponible dans cette combinaison."
          );
        if (rule.tag && (!L.switch.sgt || L.server.platform === "NPS"))
          warn(
            "TAG",
            "Étiquette non transmise",
            "Vérifie les capacités combinées du moteur et du NAS."
          );
        if (rule.method === "TEAP" && (!L.server.teap || L.server.platform === "NPS"))
          warn(
            "TEAP",
            "Chaînage indisponible",
            "Choisis un serveur qui termine la méthode demandée."
          );
        if (rule.method === "PEAP" && !L.server.peap)
          warn(
            "PEAP",
            "Méthode retirée",
            "Une exception reste configurée alors que le service ne la propose plus."
          );
        if (rule.method === "MAB" && (!L.server.mab || L.server.platform === "NPS"))
          warn(
            "MAC",
            "Registre inaccessible",
            "Vérifie le service qui valide les exceptions matérielles."
          );
      }
      return { id: rule.id, rule, issues, active: rule.enabled };
    });
  }
  function exercise(L, code) {
    const f = faults[code];
    if (!f) return null;
    const world = clone(L);
    for (const change of f.changes) {
      const parent = change.path.slice(0, -1).reduce((a, k) => a?.[k], world);
      if (!parent) return null;
      parent[change.path.at(-1)] = change.value;
    }
    const d = world.devices[f.probe],
      before = evaluate(L, L.devices[f.probe]),
      after = evaluate(world, d);
    return {
      before,
      after,
      expected: code,
      reproduced: after.reason === code,
      service: flow(world, d, d.service, after),
      messages: packets(world, after),
    };
  }
  function regression(L) {
    return Object.values(faults).map((f) => {
      const sample = incident(f.code);
      const actual = exercise(L, f.code);
      return {
        code: f.code,
        title: f.title,
        category: f.category,
        probe: f.probe,
        baseline: sample.result.reason,
        current: actual?.after.reason,
        valid: sample.result.reason === f.code,
        reproduced: actual?.reproduced,
      };
    });
  }
  Object.assign(N, {
    admissionReport,
    radiusTest,
    inventory,
    businessTest,
    evidence,
    radiusCounters,
    comparison,
    stage,
    transportBudget,
    dependencyReport,
    restriction,
    negativeTest,
    outage,
    timeline,
    inspectRules,
    exercise,
    regression,
  });
})(typeof window !== "undefined" ? window : globalThis);
