(function (G) {
  "use strict";
  const N = G.NAC;
  const commands = [
    { mode: "exec", syntax: "test aaa group radius <username> <secret> new-code", action: "testRadius",
      help: "Teste RADIUS avec un compte fictif absent du serveur." },
    { mode: "exec", syntax: "lab mab approve <device> interface <interface> expires <days>", action: "mabApprove",
      help: "Enregistre une dérogation confirmée par le propriétaire, avec échéance en J+n." },
    { mode: "exec", syntax: "lab lldp <device> telephone", action: "labLldp",
      help: "Simule une annonce LLDP de type téléphone observée sur la prise." },
    { mode: "exec", syntax: "lab segmentation <layer> <object> services <services>", action: "labSegmentation",
      help: "Modifie les services d’un objet de segmentation du laboratoire." },
    { mode: "exec", syntax: "lab policy <policy> session-timeout <seconds>", action: "labTimeout",
      help: "Règle Session-Timeout dans une stratégie du serveur de laboratoire." },
    { mode: "exec", syntax: "lab dhcp renew <device>", action: "labDhcp",
      help: "Relance l’obtention d’un bail DHCP sur le terminal simulé." },
    {
      mode: "exec",
      syntax: "show authentication sessions",
      action: "sessions",
      help: "Liste les sessions par interface, adresse et domaine.",
    },
    {
      mode: "exec",
      syntax: "show authentication sessions details",
      action: "details",
      help: "Affiche le résultat complet et les attributs installés.",
    },
    {
      mode: "exec",
      syntax: "show authentication sessions interface <interface>",
      action: "portSessions",
      help: "Isole les identités qui partagent une prise.",
    },
    {
      mode: "exec",
      syntax: "show authentication sessions interface <interface> details",
      action: "portDetails",
      help: "Compare les domaines et les décisions d’une même prise.",
    },
    {
      mode: "exec",
      syntax: "show authentication sessions mac <mac> details",
      action: "macDetails",
      help: "Recherche une identité physique dans la table courante.",
    },
    {
      mode: "exec",
      syntax: "show access-session",
      action: "sessions",
      help: "Affiche le résumé des accès sous la forme access-session.",
    },
    {
      mode: "exec",
      syntax: "show access-session interface <interface> details",
      action: "portDetails",
      help: "Inspecte l’autorisation effective du port sélectionné.",
    },
    {
      mode: "exec",
      syntax: "show dot1x all",
      action: "dot",
      help: "Affiche le rôle PAE et les méthodes actives.",
    },
    {
      mode: "exec",
      syntax: "show dot1x interface <interface> details",
      action: "dotPort",
      help: "Contrôle les délais et la présence du supplicant.",
    },
    {
      mode: "exec",
      syntax: "show dot1x all statistics",
      action: "dotStats",
      help: "Compte les tentatives et les résultats 802.1X par prise.",
    },
    {
      mode: "exec",
      syntax: "show radius statistics",
      action: "radiusStats",
      help: "Sépare les réponses, abandons, délais et enregistrements.",
    },
    {
      mode: "exec",
      syntax: "show aaa servers",
      action: "servers",
      help: "Vérifie le serveur et les ports déclarés.",
    },
    {
      mode: "exec",
      syntax: "show aaa method-lists",
      action: "methods",
      help: "Affiche les listes d’authentification, d’autorisation et de comptabilité réseau.",
    },
    {
      mode: "exec",
      syntax: "show running-config",
      action: "running",
      help: "Relit la configuration active avec les clés masquées.",
    },
    {
      mode: "exec",
      syntax: "show running-config interface <interface>",
      action: "runningPort",
      help: "Affiche uniquement les commandes de cette interface.",
    },
    {
      mode: "exec",
      syntax: "show startup-config",
      action: "startup",
      help: "Compare la dernière sauvegarde locale à l’état courant.",
    },
    {
      mode: "exec",
      syntax: "show interfaces status",
      action: "status",
      help: "Recherche une liaison coupée ou administrativement désactivée.",
    },
    {
      mode: "exec",
      syntax: "show interfaces trunk",
      action: "trunk",
      help: "Vérifie les VLAN autorisés et actifs vers la distribution.",
    },
    {
      mode: "exec",
      syntax: "show interfaces <interface> switchport",
      action: "switchport",
      help: "Compare données, voix et mode administratif.",
    },
    {
      mode: "exec",
      syntax: "show vlan brief",
      action: "vlans",
      help: "Liste les segments créés sur le commutateur.",
    },
    {
      mode: "exec",
      syntax: "show vlan id <vlan>",
      action: "vlan",
      help: "Contrôle l’existence d’un seul segment.",
    },
    {
      mode: "exec",
      syntax: "show mac address-table",
      action: "macs",
      help: "Repère les adresses présentes sur chaque prise.",
    },
    {
      mode: "exec",
      syntax: "show mac address-table interface <interface>",
      action: "macPort",
      help: "Filtre les équipements visibles derrière une prise.",
    },
    {
      mode: "exec",
      syntax: "show lldp neighbors detail",
      action: "lldp",
      help: "Identifie les annonces des équipements raccordés.",
    },
    {
      mode: "exec",
      syntax: "show ip access-lists",
      action: "acls",
      help: "Relit les filtres locaux et les profils installés.",
    },
    {
      mode: "exec",
      syntax: "show ip access-lists <acl>",
      action: "acl",
      help: "Inspecte les services autorisés et le refus implicite.",
    },
    {
      mode: "exec",
      syntax: "show cts role-based sgt-map all",
      action: "tags",
      help: "Contrôle les groupes associés aux sessions.",
    },
    {
      mode: "exec",
      syntax: "show logging",
      action: "log",
      help: "Relit les événements du commutateur par ordre chronologique.",
    },
    {
      mode: "exec",
      syntax: "show debugging",
      action: "debugging",
      help: "Vérifie quelles familles de traces sont actives.",
    },
    {
      mode: "exec",
      syntax: "show clock",
      action: "clock",
      help: "Affiche l’heure UTC utilisée pour la corrélation.",
    },
    {
      mode: "exec",
      syntax: "show history",
      action: "history",
      help: "Relit les dernières commandes sans divulguer les secrets.",
    },
    {
      mode: "exec",
      syntax: "show version",
      action: "version",
      help: "Affiche le périmètre et les limites du modèle IOS.",
    },
    {
      mode: "exec",
      syntax: "show ip interface brief",
      action: "ip",
      help: "Compare les adresses disponibles pour la source RADIUS.",
    },
    {
      mode: "exec",
      syntax: "show ip route <ip>",
      action: "route",
      help: "Contrôle la route de gestion vers une adresse du laboratoire.",
    },
    {
      mode: "exec",
      syntax: "ping <ip>",
      action: "ping",
      help: "Teste la connectivité de gestion indépendamment du port UDP.",
    },
    {
      mode: "exec",
      syntax: "ping <ip> source <source>",
      action: "ping",
      help: "Vérifie la connectivité depuis une interface source imposée.",
    },
    {
      mode: "exec",
      syntax: "configure terminal",
      action: "configure",
      help: "Entre dans le mode de configuration globale.",
    },
    {
      mode: "exec",
      syntax: "write memory",
      action: "save",
      help: "Sauvegarde la configuration du NAS et des ports.",
    },
    {
      mode: "exec",
      syntax: "copy running-config startup-config",
      action: "save",
      help: "Prépare le retour à la configuration enregistrée.",
    },
    {
      mode: "exec",
      syntax: "copy startup-config running-config",
      action: "merge",
      help: "Réapplique les paramètres enregistrés du laboratoire.",
    },
    {
      mode: "exec",
      syntax: "clear authentication sessions interface <interface>",
      action: "refresh",
      help: "Relance toutes les identités de la prise, voix comprise.",
    },
    {
      mode: "exec",
      syntax: "clear authentication sessions mac <mac>",
      action: "refreshMac",
      help: "Relance uniquement la session du terminal indiqué.",
    },
    {
      mode: "exec",
      syntax: "clear access-session interface <interface>",
      action: "refresh",
      help: "Réévalue les équipements présents sur cette interface.",
    },
    {
      mode: "exec",
      syntax: "dot1x re-authenticate interface <interface>",
      action: "reauth",
      help: "Sollicite une nouvelle preuve des supplicants sur une prise.",
    },
    {
      mode: "exec",
      syntax: "debug radius authentication",
      action: "debugRadius",
      help: "Trace les échanges d’accès avec le serveur.",
    },
    {
      mode: "exec",
      syntax: "debug dot1x all",
      action: "debugDot",
      help: "Affiche les changements de méthode et de domaine.",
    },
    {
      mode: "exec",
      syntax: "debug authentication all",
      action: "debugAuth",
      help: "Observe les identifiants de session et leur état.",
    },
    {
      mode: "exec",
      syntax: "undebug all",
      action: "quiet",
      help: "Arrête toutes les traces du commutateur.",
    },
    {
      mode: "exec",
      syntax: "no debug all",
      action: "quiet",
      help: "Désactive la production de traces asynchrones.",
    },
    {
      mode: "exec",
      syntax: "terminal length <lines>",
      action: "length",
      help: "Choisit le nombre de lignes souhaité pour la sortie simulée.",
    },
    {
      mode: "exec",
      syntax: "lab wait <seconds>",
      action: "wait",
      help: "Avance l’horloge et déclenche les échéances franchies.",
    },
    {
      mode: "exec",
      syntax: "lab probe <device> <service>",
      action: "probe",
      help: "Teste un service depuis une session existante.",
    },
    {
      mode: "exec",
      syntax: "lab trace <device>",
      action: "trace",
      help: "Reconstitue les étapes attendues de la prochaine admission.",
    },
    {
      mode: "exec",
      syntax: "lab packets <device>",
      action: "packets",
      help: "Décode un échange synthétique sans provoquer de nouvelle session.",
    },
    {
      mode: "exec",
      syntax: "lab audit <device>",
      action: "audit",
      help: "Évalue les contrôles Aurora sur un terminal.",
    },
    {
      mode: "exec",
      syntax: "lab coa <device>",
      action: "coa",
      help: "Demande au serveur enrichi une réauthentification ciblée.",
    },
    {
      mode: "exec",
      syntax: "lab disconnect <device>",
      action: "disconnect",
      help: "Demande une déconnexion dynamique du terminal.",
    },
    {
      mode: "exec",
      syntax: "lab outage",
      action: "outage",
      help: "Projette les droits en cas de perte du serveur.",
    },
    {
      mode: "exec",
      syntax: "lab forecast <seconds>",
      action: "forecast",
      help: "Compare les décisions futures sans avancer l’horloge.",
    },
    {
      mode: "exec",
      syntax: "lab coverage",
      action: "coverage",
      help: "Détecte les stratégies masquées pour la population pilote.",
    },
    {
      mode: "exec",
      syntax: "lab accounting",
      action: "accounting",
      help: "Rapproche les débuts, mises à jour et fins de session.",
    },
    {
      mode: "exec",
      syntax: "lab timeline <days>",
      action: "timeline",
      help: "Classe les événements à venir par heure UTC.",
    },
    {
      mode: "exec",
      syntax: "lab backup <name>",
      action: "backup",
      help: "Crée un point de restauration de la configuration complète.",
    },
    {
      mode: "exec",
      syntax: "lab diff <index>",
      action: "diff",
      help: "Affiche les différences depuis le point choisi.",
    },
    {
      mode: "exec",
      syntax: "lab backups",
      action: "backups",
      help: "Liste les derniers points de retour du laboratoire.",
    },
    {
      mode: "exec",
      syntax: "lab restore <index>",
      action: "restore",
      help: "Restaure le point choisi et relance les sessions.",
    },
    {
      mode: "exec",
      syntax: "lab matrix",
      action: "matrix",
      help: "Compare les droits métier réels de tous les terminaux.",
    },
    {
      mode: "exec",
      syntax: "lab budget <interface>",
      action: "budget",
      help: "Estime l’attente EAPOL puis le budget RADIUS.",
    },
    {
      mode: "exec",
      syntax: "lab dependencies",
      action: "dependencies",
      help: "Mesure l’impact de la perte de chaque dépendance.",
    },
    {
      mode: "exec",
      syntax: "lab incident <fault>",
      action: "incident",
      help: "Rejoue une panne sur une configuration de référence isolée.",
    },
    {
      mode: "exec",
      syntax: "lab explain <fault>",
      action: "explain",
      help: "Consulte la fiche de diagnostic du motif.",
    },
    {
      mode: "exec",
      syntax: "lab policies <device>",
      action: "policies",
      help: "Examine les conditions et la première règle applicable.",
    },
    {
      mode: "exec",
      syntax: "lab test <device>",
      action: "test",
      help: "Relance uniquement le terminal désigné par son numéro de dossier.",
    },
    {
      mode: "exec",
      syntax: "lab inventory",
      action: "inventory",
      help: "Affiche les identifiants utilisés par les commandes pédagogiques.",
    },
    {
      mode: "exec",
      syntax: "dir flash:",
      action: "dir",
      help: "Liste les captures de sortie enregistrées localement.",
    },
    {
      mode: "exec",
      syntax: "more <file>",
      action: "more",
      help: "Relit une capture texte de la console.",
    },
    {
      mode: "exec",
      syntax: "enable",
      action: "enable",
      help: "Retrouve le mode privilégié du laboratoire.",
    },
    {
      mode: "exec",
      syntax: "disable",
      action: "disable",
      help: "Quitte le niveau privilégié.",
    },
    {
      mode: "config",
      syntax: "aaa new-model",
      action: "switch.aaa",
      help: "Active le modèle AAA sur le commutateur.",
    },
    {
      mode: "config",
      syntax: "aaa authentication dot1x default group radius",
      action: "switch.login",
      help: "Sélectionne RADIUS pour la preuve 802.1X.",
    },
    {
      mode: "config",
      syntax: "aaa authorization network default group radius",
      action: "switch.authorize",
      help: "Autorise le traitement des attributs de réseau.",
    },
    {
      mode: "config",
      syntax: "aaa accounting dot1x default start-stop group radius",
      action: "switch.account",
      help: "Envoie les débuts et fins des sessions dot1x.",
    },
    {
      mode: "config",
      syntax: "aaa accounting update periodic <minutes>",
      action: "switch.update",
      help: "Règle l’intervalle des mises à jour intermédiaires.",
    },
    {
      mode: "config",
      syntax: "dot1x system-auth-control",
      action: "switch.system",
      help: "Active le contrôle global des prises automatiques.",
    },
    {
      mode: "config",
      syntax: "ip radius source-interface <source>",
      action: "switch.source",
      help: "Fixe la source utilisée par les demandes d’accès.",
    },
    {
      mode: "config",
      syntax: "radius server NPS01",
      action: "radius",
      help: "Entre dans le profil du serveur RADIUS.",
    },
    {
      mode: "config",
      syntax: "aaa server radius dynamic-author",
      action: "dynamic",
      help: "Configure le client autorisé à envoyer des changements dynamiques.",
    },
    {
      mode: "config",
      syntax: "interface <interface>",
      action: "interface",
      help: "Sélectionne une interface physique du pilote.",
    },
    {
      mode: "config",
      syntax: "interface range <interface> - <number>",
      action: "range",
      help: "Sélectionne les prises du pilote incluses dans cet intervalle.",
    },
    {
      mode: "config",
      syntax: "interface GigabitEthernet1/0/24",
      action: "uplink",
      help: "Ouvre la liaison montante vers la distribution.",
    },
    {
      mode: "config",
      syntax: "vlan <vlan>",
      action: "addVlan",
      help: "Crée un VLAN local sans modifier le transport.",
    },
    {
      mode: "config",
      syntax: "radius-server timeout <delay>",
      action: "switch.timeout",
      help: "Ajuste l’attente de chaque réponse RADIUS.",
    },
    {
      mode: "config",
      syntax: "radius-server retransmit <retries>",
      action: "switch.retransmit",
      help: "Modifie le nombre de tentatives supplémentaires.",
    },
    {
      mode: "interface",
      syntax: "authentication port-control auto",
      action: "port.auto",
      help: "Confie le contrôle du port au mécanisme d’admission.",
    },
    {
      mode: "interface",
      syntax: "dot1x pae authenticator",
      action: "port.pae",
      help: "Place le port dans le rôle de relais des échanges EAP.",
    },
    {
      mode: "interface",
      syntax: "authentication open",
      action: "open",
      help: "Laisse passer les données avant la décision sous réserve du filtre préalable.",
    },
    {
      mode: "interface",
      syntax: "mab",
      action: "port.mab",
      help: "Active le recours à l’adresse MAC.",
    },
    {
      mode: "interface",
      syntax: "authentication order dot1x mab",
      action: "dotFirst",
      help: "Privilégie EAP avant l’identification par adresse.",
    },
    {
      mode: "interface",
      syntax: "authentication order mab dot1x",
      action: "macFirst",
      help: "Présente d’abord l’adresse au moteur de décision.",
    },
    {
      mode: "interface",
      syntax: "authentication priority dot1x mab",
      action: "dotPriority",
      help: "Conserve la priorité de l’identité forte pour les reprises.",
    },
    {
      mode: "interface",
      syntax: "authentication host-mode <domain>",
      action: "port.domain",
      help: "Choisit le partage de la prise entre plusieurs identités.",
    },
    {
      mode: "interface",
      syntax: "authentication periodic",
      action: "port.periodic",
      help: "Programme une nouvelle preuve locale.",
    },
    {
      mode: "interface",
      syntax: "authentication timer reauthenticate <seconds>",
      action: "port.interval",
      help: "Règle le délai avant réauthentification.",
    },
    {
      mode: "interface",
      syntax: "dot1x timeout tx-period <period>",
      action: "port.tx",
      help: "Règle l’intervalle des sollicitations EAPOL.",
    },
    {
      mode: "interface",
      syntax: "dot1x max-reauth-req <attempts>",
      action: "port.retries",
      help: "Configure le nombre de relances du supplicant silencieux.",
    },
    {
      mode: "interface",
      syntax: "switchport access vlan <vlan>",
      action: "port.vlan",
      help: "Définit le segment local de données.",
    },
    {
      mode: "interface",
      syntax: "switchport voice vlan <vlan>",
      action: "port.voice",
      help: "Associe le domaine du téléphone au VLAN voix.",
    },
    {
      mode: "interface",
      syntax: "authentication event server dead action authorize vlan <vlan>",
      action: "port.critical",
      help: "Réserve un VLAN de continuité aux indisponibilités du service.",
    },
    {
      mode: "interface",
      syntax: "ip access-group <acl> in",
      action: "pre",
      help: "Applique le filtre préalable sur une prise ouverte du pilote.",
    },
    {
      mode: "interface",
      syntax: "description <text>",
      action: "port.description",
      help: "Documente le repère de brassage de la prise.",
    },
    {
      mode: "interface",
      syntax: "shutdown",
      action: "shutdown",
      help: "Désactive administrativement toutes les prises sélectionnées.",
    },
    {
      mode: "radius",
      syntax: "address ipv4 <ip> auth-port <udp> acct-port <account>",
      action: "address",
      help: "Déclare l’adresse du serveur et les deux ports UDP.",
    },
    {
      mode: "radius",
      syntax: "key <secret>",
      action: "switch.key",
      help: "Configure la valeur partagée avec le serveur du laboratoire.",
    },
    {
      mode: "radius",
      syntax: "timeout <delay>",
      action: "switch.timeout",
      help: "Fixe le délai par tentative pour NPS01.",
    },
    {
      mode: "radius",
      syntax: "retransmit <retries>",
      action: "switch.retransmit",
      help: "Règle le budget de renvois sur ce serveur.",
    },
    {
      mode: "dynamic",
      syntax: "client <ip> server-key <secret>",
      action: "dynamicClient",
      help: "Autorise le serveur déclaré à envoyer des CoA.",
    },
    {
      mode: "uplink",
      syntax: "switchport trunk allowed vlan add <list>",
      action: "trunkAdd",
      help: "Ajoute les segments au transport existant.",
    },
    {
      mode: "uplink",
      syntax: "switchport trunk allowed vlan remove <list>",
      action: "trunkRemove",
      help: "Retire seulement les segments indiqués.",
    },
    {
      mode: "uplink",
      syntax: "switchport trunk allowed vlan <list>",
      action: "trunkSet",
      help: "Remplace la liste complète des VLAN transportés.",
    },
  ];

  const limits = {
    vlan: [1, 4094],
    udp: [1, 65535],
    account: [1, 65535],
    lines: [0, 512],
    number: [1, 10],
    index: [1, 999999],
    minutes: [1, 1440],
    seconds: [1, 86400],
    delay: [1, 60],
    period: [1, 65535],
    retries: [0, 10],
    attempts: [1, 10],
    days: [1, 3650],
  };
  const suffix = {
    exec: "",
    config: "(config)",
    interface: "(config-if)",
    radius: "(config-radius-server)",
    dynamic: "(config-locsvr-da-radius)",
    uplink: "(config-if)",
  };
  const prompt = (S) => N.host + suffix[S.mode] + (S.privileged ? "# " : "> ");
  function session(L, name = N.host) {
    L.R[name] ??= { out: [] };
    return {
      L,
      name,
      mode: "exec",
      privileged: true,
      selection: [],
      history: [],
      lines: 0,
      variables: {},
      status: 0,
    };
  }
  function display(rows) {
    if (!rows.length) return "% No matching entries";
    const widths = rows[0].map((_, i) =>
      Math.max(...rows.map((row) => String(row[i] ?? "—").length))
    );
    return rows
      .map((row) =>
        row
          .map((v, i) => String(v ?? "—").padEnd(widths[i]))
          .join("  ")
          .trimEnd()
      )
      .join("\n");
  }
  function records(obj) {
    return Object.entries(obj)
      .map(([k, v]) => k.padEnd(27) + " : " + (v ?? "—"))
      .join("\n");
  }
  const headings = (cols, rows) => display([cols.split("|"), ...rows]);
  // Affichage IOS : adresse MAC pointée, méthode en minuscules, champ aligné à droite avant « : »
  const dotted = (mac) => {
    const h = String(mac).replace(/[.:-]/g, "").toLowerCase();
    return h.slice(0, 4) + "." + h.slice(4, 8) + "." + h.slice(8, 12);
  };
  const methodName = (m) => (m === "MAB" ? "mab" : m === "Aucun" || !m ? "none" : "dot1x");
  const longName = (port) => String(port).replace(/^Gi(?=\d)/, "GigabitEthernet");
  const fieldsRight = (obj, width = 22) =>
    Object.entries(obj)
      .map(([k, v]) => k.padStart(width) + ":  " + (v ?? "—"))
      .join("\n");
  const column = (rows, widths) =>
    rows
      .map((row) => row.map((v, i) => String(v ?? "").padEnd(widths[i] || 0)).join("").trimEnd())
      .join("\n");
  const fail = (message) => {
    throw new Error("% " + message);
  };
  function tokenize(input) {
    const tokens = [];
    let word = "",
      quote = "",
      escape = false;
    const flush = () => {
      if (word) tokens.push(word);
      word = "";
    };
    for (let i = 0; i < input.length; i++) {
      const c = input[i];
      if (escape) {
        word += c;
        escape = false;
        continue;
      }
      if (c === "\\" && quote !== "'") {
        escape = true;
        continue;
      }
      if (quote) {
        if (c === quote) quote = "";
        else word += c;
        continue;
      }
      if (c === '"' || c === "'") {
        quote = c;
        continue;
      }
      if (/\s/.test(c)) {
        flush();
        continue;
      }
      if (input.startsWith("2>&1", i)) {
        flush();
        tokens.push("2>&1");
        i += 3;
        continue;
      }
      if (";|><&".includes(c)) {
        flush();
        if (input[i + 1] === c) {
          tokens.push(c + c);
          i++;
        } else tokens.push(c);
        continue;
      }
      word += c;
    }
    if (quote || escape) fail("Unterminated quoted string");
    flush();
    return tokens;
  }
  function choices(L, name) {
    const allowed = {
      layer: ["acls", "segments", "tags"],
      username: ["sonde-inconnue"],
      source: ["Vlan20", "Vlan10"],
      domain: ["single-host", "multi-domain", "multi-auth"],
      interface: Object.values(L.ports)
        .filter((p) => p.number)
        .map((p) => p.name),
      acl: Object.keys(L.acls),
      device: N.list(L).flatMap((d) => [d.name, String(d.id)]),
      service: Object.keys(N.services),
      mac: N.list(L).map((d) => dotted(d.mac)),
      fault: Object.keys(N.faults),
      file: Object.keys(L.files),
    };
    return allowed[name];
  }
  const normalizeMac = (x) => x.replace(/[.:-]/g, "").toLowerCase();
  function parameter(L, name, value) {
    if (limits[name]) {
      const [min, max] = limits[name];
      if (!/^\d+$/.test(value) || +value < min || +value > max)
        fail("Expected " + name + " in range " + min + ".." + max);
      return +value;
    }
    if (
      name === "ip" &&
      !(
        value.split(".").length === 4 &&
        value.split(".").every((x) => /^(0|[1-9]\d{0,2})$/.test(x) && +x <= 255)
      )
    )
      fail("Invalid IPv4 address");
    if (name === "interface") {
      const match = /^(?:gi|gigabitethernet)1\/0\/(\d+)$/i.exec(value);
      if (!match || !+match[1] || !L.ports[match[1]])
        fail("Invalid interface type and number");
      return +match[1];
    }
    if (name === "device") {
      const match = N.list(L).find(
        (d) => String(d.id) === value || d.name.toLowerCase() === value.toLowerCase()
      );
      if (!match) fail("Unknown device. Use lab inventory for names and IDs.");
      return match.id;
    }
    if (name === "mac") {
      const d = N.list(L).find((x) => normalizeMac(x.mac) === normalizeMac(value));
      if (!d) fail("MAC address not found");
      return d.mac;
    }
    if (name === "policy") {
      const row = L.policies.find((p) => p.name.toLowerCase() === value.toLowerCase());
      if (!row) fail("Unknown RADIUS policy");
      return row.id;
    }
    if (name === "services") {
      const services = value.split(",").map((part) =>
        Object.keys(N.services).find((service) => service.toLowerCase() === part.toLowerCase())
      );
      if (services.some((service) => !service)) fail("Unknown service");
      return [...new Set(services)];
    }
    if (name === "list") {
      const numbers = new Set();
      for (const s of value.split(",")) {
        const m = /^(\d+)(?:-(\d+))?$/.exec(s);
        if (!m || +m[1] < 1 || +(m[2] || m[1]) > 4094 || +m[2] < +m[1])
          fail("Invalid VLAN list");
        for (let n = +m[1]; n <= +(m[2] || m[1]); n++) numbers.add(n);
      }
      return [...numbers];
    }
    if (name === "secret" && (value.length < 4 || value.length > 80))
      fail("Use a laboratory key of 4 to 80 characters");
    const set = choices(L, name);
    if (set) {
      const v = set.find((x) => x.toLowerCase() === value.toLowerCase());
      if (!v) fail("Invalid " + name + ". Expected " + set.join(", "));
      return v;
    }
    if (value.length > 160) fail("Argument too long");
    return value;
  }
  function grammar(S, words) {
    const args = [...words];
    let mode = S.mode;
    if (mode !== "exec" && args[0]?.toLowerCase() === "do") {
      args.shift();
      mode = "exec";
    }
    const no = mode !== "exec" && args[0]?.toLowerCase() === "no";
    if (no) args.shift();
    const options = commands.filter(
      (x) =>
        x.mode === mode &&
        (!no ||
          /^(port\.|switch\.|pre$|shutdown$|open$|addVlan$|dynamicClient$)/.test(
            x.action
          ))
    );
    return { mode, no, args, options };
  }
  function scan(S, words, partial = false) {
    const { mode, no, args, options } = grammar(S, words);
    const matches = [];
    let error = "",
      incomplete = false;
    for (const entry of options) {
      const pattern = entry.syntax.split(" "),
        values = {};
      let score = 0,
        ok = true;
      for (let i = 0; i < args.length; i++) {
        const token = pattern[i],
          actual = args[i];
        if (!token) {
          ok = false;
          break;
        }
        if (token.startsWith("<")) {
          const key = token.slice(1, -1);
          try {
            values[key] = parameter(
              S.L,
              key,
              key === "text" ? args.slice(i).join(" ") : actual
            );
          } catch (e) {
            if (!error) error = e.message;
            ok = false;
            break;
          }
          if (key === "text") break;
        } else if (token.toLowerCase() === actual.toLowerCase()) score += 2;
        else if (token.toLowerCase().startsWith(actual.toLowerCase())) score++;
        else {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      if (!partial && args.length < pattern.length) {
        incomplete = true;
        continue;
      }
      matches.push({ entry, values, score, no, mode, next: pattern[args.length] });
    }
    if (partial) return matches;
    if (!matches.length)
      fail(
        incomplete
          ? "Incomplete command."
          : error
          ? error.slice(2)
          : "Invalid input detected. Use ? for context help."
      );
    matches.sort((a, b) => b.score - a.score);
    if (matches[1]?.score === matches[0].score)
      fail("Ambiguous command: " + args.join(" "));
    return matches[0];
  }
  function suggestions(S, line) {
    const words = tokenize(line),
      tail = /\s$/.test(line) ? "" : words.pop() || "";
    const rows = scan(S, words, true),
      out = new Map();
    for (const r of rows) {
      const token = r.next || "<cr>",
        values = token.startsWith("<") ? choices(S.L, token.slice(1, -1)) : null;
      for (const v of values || [token])
        if (v.toLowerCase().startsWith(tail.toLowerCase())) out.set(v, r.entry.help);
    }
    if (!words.length)
      for (const v of S.mode === "exec" ? ["help", "exit"] : ["end", "exit", "do", "no"])
        if (v.startsWith(tail)) out.set(v, "Navigation IOS");
    return { out, tail };
  }
  function complete(S, line) {
    try {
      const { out, tail } = suggestions(S, line),
        items = [...out.keys()].filter((x) => !x.startsWith("<"));
      if (!items.length) return null;
      let prefix = items[0];
      while (prefix && !items.every((v) => v.startsWith(prefix)))
        prefix = prefix.slice(0, -1);
      if (!prefix || (prefix.length <= tail.length && items.length > 1)) return null;
      return (
        line.slice(0, line.length - tail.length) +
        prefix +
        (items.length === 1 ? " " : "")
      );
    } catch {
      return null;
    }
  }
  function help(S, line = "") {
    try {
      const items = suggestions(S, line.replace(/\?$/, "")).out;
      return (
        [...items].map(([key, v]) => "  " + key.padEnd(24) + v).join("\n") ||
        "% No matching keyword"
      );
    } catch (e) {
      return e.message;
    }
  }
  const building = (text) =>
    "Building configuration...\n\nCurrent configuration : " + (text.length + 1) + " bytes\n!\n" + text;
  function interfaceConfig(p) {
    return [
      "interface " + longName(p.name),
      " description " + p.description,
      " switchport mode access",
      " switchport access vlan " + p.vlan,
      p.voice && " switchport voice vlan " + p.voice,
      p.auto && " authentication port-control auto",
      p.pae && " dot1x pae authenticator",
      p.mode !== "closed" && " authentication open",
      p.mode === "low" && " ip access-group " + p.pre + " in",
      p.mab && " mab",
      " authentication order " + p.order,
      " authentication priority " + p.priority,
      " authentication host-mode " + p.domain,
      p.periodic && " authentication periodic",
      " authentication timer reauthenticate " + p.interval,
      " dot1x timeout tx-period " + p.tx,
      " dot1x max-reauth-req " + p.retries,
      p.critical &&
        " authentication event server dead action authorize vlan " + p.critical,
      !p.up && " shutdown",
      "!",
    ]
      .filter(Boolean)
      .join("\n");
  }
  function config(L) {
    const w = L.switch;
    return [
      "hostname " + N.host,
      w.aaa && "aaa new-model",
      w.login && "aaa authentication dot1x default group radius",
      w.authorize && "aaa authorization network default group radius",
      w.account && "aaa accounting dot1x default start-stop group radius",
      w.update && "aaa accounting update periodic " + w.update,
      w.system && "dot1x system-auth-control",
      "ip radius source-interface " + w.source,
      "radius server NPS01",
      " address ipv4 " + w.radius + " auth-port " + w.auth + " acct-port " + w.acct,
      " timeout " + w.timeout,
      " retransmit " + w.retransmit,
      " key ********",
      w.coa &&
        "aaa server radius dynamic-author\n client " + w.radius + " server-key ********",
      "vlan " + w.vlans.join(","),
      ...Object.values(L.ports)
        .filter((p) => p.number)
        .map(interfaceConfig),
      "interface GigabitEthernet1/0/24",
      " switchport mode trunk",
      " switchport trunk allowed vlan " + w.trunk.join(","),
      "end",
    ]
      .filter(Boolean)
      .join("\n");
  }
  function detail(r) {
    const dot = methodName(r.method) === "dot1x",
      ok = r.reply === "Access-Accept";
    return [
      fieldsRight({
        Interface: longName(r.port),
        "MAC Address": dotted(r.mac),
        "User-Name": r.identity,
        Status: r.authorized ? "Authorized" : "Unauthorized",
        Domain: r.domain,
        "Oper control dir": "both",
        "Session timeout": r.timeout ? r.timeout + "s (server)" : "N/A",
        "Common Session ID": r.sid,
      }),
      "",
      "Server Policies:",
      fieldsRight({
        "Vlan Group": r.assigned?.vlan ? "Vlan: " + r.assigned.vlan : "—",
        "ACS ACL": r.acl,
        SGT: r.tag != null ? String(r.tag).padStart(4, "0") + "-00" : "—",
      }),
      "",
      "Method status list:",
      "       Method           State",
      "        " + (dot ? "dot1x" : "mab").padEnd(16) + (ok ? "Authc Success" : "Authc Failed"),
      "",
      "Lab diagnostics (simulateur Aurora):",
      fieldsRight({
        "Oper control": r.mode,
        "RADIUS response": r.reply,
        "Local result": r.reason,
        Policy: r.rule,
        "Requested VLAN": r.assigned?.vlan,
        "Operational VLAN": r.vlan || "Blocked",
        "Accounting at start": r.account ? "Yes" : "No",
      }),
    ].join("\n");
  }
  function executeCommand(S, parsed) {
    const { entry, values: v, no, mode } = parsed,
      action = entry.action,
      L = S.L,
      w = L.switch;
    const wired = N.list(L).filter((d) => !d.wifi),
      ports = Object.values(L.ports).filter((p) => p.number),
      p = L.ports[v.interface];
    const chosen = S.selection.map((i) => L.ports[i]),
      group = wired.filter(
        (d) => (!p || d.port === p.number) && (!v.mac || v.mac === d.mac)
      );
    const sessions = group.map((d) => L.sessions[d.id]).filter(Boolean);
    const device = L.devices[v.device],
      lines = (arr) => arr.join("\n");
    const view = (name, data) => {
      L.seen[name] = true;
      return data;
    };
    const modify = (fn) => {
      fn();
      L.version++;
      N.record(L, "CLI", {
        command: (no ? "no " : "") + entry.syntax,
        ports: S.selection,
      });
      return "";
    };
    if (!S.privileged && !/^(show |enable|ping|terminal )/.test(entry.syntax))
      fail("Privilege level too low");
    if (action.startsWith("switch.") || action.startsWith("port.")) {
      const [target, key] = action.split("."),
        objects = target === "switch" ? [w] : chosen;
      const defaults = target === "switch" ? N.initial().switch : N.initial().ports[1];
      return modify(() =>
        objects.forEach((o) => {
          const value = Object.values(v)[0];
          o[key] = no
            ? typeof o[key] === "boolean"
              ? false
              : ["voice", "critical", "update"].includes(key)
              ? 0
              : defaults[key]
            : value ?? true;
        })
      );
    }
    switch (action) {
      case "sessions":
      case "portSessions":
        return view(
          "sessions",
          sessions.length
            ? column(
                [
                  ["Interface", "MAC Address", "Method", "Domain", "Status", "Fg", "Session ID"],
                ],
                [25, 15, 8, 8, 7, 4]
              ) +
              "\n" + "-".repeat(76) + "\n" +
              column(
                sessions.map((r) => [
                  r.port,
                  dotted(r.mac),
                  methodName(r.method),
                  r.domain,
                  r.authorized ? "Auth" : "Unauth",
                  "",
                  r.sid,
                ]),
                [25, 15, 8, 8, 7, 4]
              ) +
              "\n\nKey to Session Events Blocked Status Flags:\n\n  A - Applying Policy (multi-line status for details)\n  D - Awaiting Deletion\n  F - Final Removal in progress\n  I - Awaiting IIF ID allocation\n  P - Pushed Session\n  R - Removing User Profile (multi-line status for details)\n  U - Applying User Profile (multi-line status for details)\n  X - Unknown Blocker\n\nRunnable methods list:\n   Handle  Priority  Name\n     13       5      dot1x\n     14      20      mab"
            : "No sessions match supplied criteria."
        );
      case "details":
      case "macDetails":
      case "portDetails":
        sessions.forEach((r) => (L.seen["detail" + r.device] = r.sid));
        return sessions.map(detail).join("\n\n") || "No sessions match supplied criteria.";
      case "dot":
      case "dotPort":
        return (
          (p ? "" : "Sysauthcontrol              " + (w.system ? "Enabled" : "Disabled") + "\nDot1x Protocol Version            3\n\n") +
          ports
            .filter((x) => !p || x === p)
            .map((x) => {
              const title = "Dot1x Info for " + longName(x.name);
              const clients = group.filter((d) => d.port === x.number && d.supplicant && d.online);
              return (
                title + "\n" + "-".repeat(title.length) + "\n" +
                [
                  ["PAE", x.pae ? "AUTHENTICATOR" : "NONE"],
                  ["PortControl", x.auto ? "AUTO" : "FORCE_AUTHORIZED"],
                  ["ControlDirection", "Both"],
                  ["HostMode", x.domain.toUpperCase().replace("-", "_")],
                  ["QuietPeriod", 60],
                  ["ServerTimeout", 0],
                  ["SuppTimeout", 30],
                  ["ReAuthMax", 2],
                  ["MaxReq", x.retries],
                  ["TxPeriod", x.tx],
                ]
                  .map(([k, v]) => k.padEnd(26) + "= " + v)
                  .join("\n") +
                (action === "dotPort"
                  ? "\n\nDot1x Authenticator Client List\n-------------------------------\n" +
                    (clients
                      .map((d) => {
                        const r = L.sessions[d.id];
                        return [
                          ["EAP Method", r?.method === "PEAP" ? "PEAP" : r?.method === "TEAP" ? "TEAP" : "TLS"],
                          ["Supplicant", dotted(d.mac)],
                          ["Session ID", r?.sid || "—"],
                          ["Auth SM State", r?.authorized ? "AUTHENTICATED" : "HELD"],
                          ["Auth BEND SM State", "IDLE"],
                        ]
                          .map(([k, v]) => "    " + k.padEnd(22) + "= " + v)
                          .join("\n");
                      })
                      .join("\n\n") || "    No supplicant on this port")
                  : "")
              );
            })
            .join("\n\n")
        );
      case "dotStats":
        return ports
          .map((x) => {
            const logs = L.ev.filter(
              (e) => e.type === "Admission" && e.port === x.name && e.method !== "MAB"
            );
            const answered = logs.filter((e) => e.request).length,
              silent = logs.filter((e) => e.reason === "SILENT").length,
              last = N.list(L).find((d) => d.port === x.number && d.supplicant);
            const title = "Dot1x Authenticator Port Statistics for " + longName(x.name);
            return (
              title + "\n" + "-".repeat(title.length) + "\n" +
              "RxStart = 0     RxLogoff = 0    RxResp = " + answered + "      RxRespID = " + answered + "\n" +
              "RxInvalid = 0   RxLenErr = 0    RxTotal = " + 2 * answered + "\n" +
              "TxReq = " + answered + "       TxReqID = " + (answered + silent * (x.retries + 1)) + "     TxTotal = " + (2 * answered + silent * (x.retries + 1)) + "\n" +
              "RxVersion = 3   LastRxSrcMAC = " + (answered && last ? dotted(last.mac) : "0000.0000.0000")
            );
          })
          .join("\n\n");
      case "radiusStats": {
        const c = N.radiusCounters(L, N.host);
        const row = (label, auth, acct) =>
          label.padStart(30) + ": " + String(auth).padStart(9) + String(acct).padStart(11) + String(typeof auth === "number" && typeof acct === "number" ? auth + acct : "NA").padStart(11);
        return view(
          "stats",
          [
            " ".repeat(34) + "Auth.      Acct.       Both",
            row("Total responses seen", c.accept + c.reject, c.accounting),
            row("Packets with responses", c.accept + c.reject, c.accounting),
            row("Packets without responses", c.timeout, 0),
            "Access Rejects".padStart(30) + ": " + String(c.reject).padStart(9),
            "Access Accepts".padStart(30) + ": " + String(c.accept).padStart(9),
            row("Number of Radius timeouts", c.timeout * (w.retransmit + 1), 0),
            row("Duplicate ID detects", 0, 0),
            row("Buffer Allocation Failures", 0, 0),
            "",
            "Source port range: [1645 - 1646] / RADIUS packets sent locally: " + c.requests,
            "Lab counters: local decisions " + c.local + ", TLS abandoned " + c.abandon + ", sessions installed " + c.installed,
            "Accounting records: Start " + c.starts + ", Interim " + c.updates + ", Stop " + c.stops,
          ].join("\n")
        );
      }
      case "servers": {
        const last = L.ev
          .filter((e) => e.type === "Admission" && e.nas === N.host && e.request)
          .at(-1);
        const c = N.radiusCounters(L, N.host);
        const up = !last || last.reply !== "Timeout";
        return [
          "RADIUS: id 1, priority 1, host " + w.radius + ", auth-port " + w.auth + ", acct-port " + w.acct + ", hostname NPS01",
          "     State: current " + (up ? "UP" : "DEAD") + ", duration " + (up ? 3600 : 0) + "s, previous duration 0s",
          "     Dead: total time " + (up ? 0 : 30) + "s, count " + (up ? 0 : 1),
          "     Quarantined: No",
          "     Authen: request " + c.requests + ", timeouts " + c.timeout + ", failover 0, retransmission " + c.timeout * w.retransmit,
          "             Response: accept " + c.accept + ", reject " + c.reject + ", challenge 0",
          "             Response: unexpected 0, server error 0, incorrect 0, time 0ms",
          "             Transaction: success " + (c.accept + c.reject) + ", failure " + c.timeout,
          "             Throttled: transaction 0, timeout 0, failure 0",
          "     Author: request 0, timeouts 0, failover 0, retransmission 0",
          "     Account: request " + c.accounting + ", timeouts 0, failover 0, retransmission 0",
          "             Request: start " + c.starts + ", interim " + c.updates + ", stop " + c.stops,
          "     Elapsed time since counters last cleared: 0m",
          "     Estimated Outstanding Access Transactions: 0",
          "     Requests per minute past hour:",
          "             high - 0 hours, 0 minutes ago: " + c.requests,
          "     Last reply: " + (last?.reply || "none") + " (timeout " + w.timeout + "s, retransmit " + w.retransmit + ")",
        ].join("\n");
      }
      case "methods": {
        const ml = (queue, set, kind) =>
          queue + "\n  name=default valid=" + (set && w.aaa ? "TRUE" : "FALSE") + " id=0 :state=ALIVE : " + (set ? kind : "(not configured)");
        if (!w.aaa) return "% AAA is not enabled (no aaa new-model)";
        return [
          ml("authen queue=AAA_ML_AUTHEN_DOT1X", w.login, "SERVER_GROUP radius"),
          ml("author queue=AAA_ML_AUTHOR_NET", w.authorize, "SERVER_GROUP radius"),
          ml("acct queue=AAA_ML_ACCT_DOT1X", w.account, "[START-STOP] SERVER_GROUP radius"),
          "",
          "permanent lists",
          "  name=Permanent Enable None valid=TRUE id=0 :state=ALIVE : ENABLE  NONE",
        ].join("\n");
      }
      case "running":
        return view("running", building(config(L)));
      case "runningPort":
        return building(interfaceConfig(p));
      case "startup":
        return L.startup
          ? config(L.startup)
          : "% Non-volatile configuration memory is not present";
      case "status":
        return column(
          [
            ["Port", "Name", "Status", "Vlan", "Duplex", "Speed", "Type"],
            ...ports.map((x) => {
              const st = !x.up
                ? "disabled"
                : wired.some((d) => d.online && d.port === x.number)
                ? "connected"
                : "notconnect";
              return [
                x.name,
                x.description.slice(0, 18),
                st,
                x.vlan,
                st === "connected" ? "a-full" : "auto",
                st === "connected" ? "a-1000" : "auto",
                "10/100/1000BaseTX",
              ];
            }),
          ],
          [10, 19, 13, 11, 7, 7]
        );
      case "trunk": {
        const pr = (h, v) => "Port        " + h + "\nGi1/0/24    " + v;
        return [
          "Port        Mode             Encapsulation  Status        Native vlan",
          "Gi1/0/24    on               802.1q         trunking      1",
          "",
          pr("Vlans allowed on trunk", w.trunk.join(",")),
          "",
          pr("Vlans allowed and active in management domain", w.trunk.filter((i) => w.vlans.includes(i)).join(",") || "none"),
          "",
          pr("Vlans in spanning tree forwarding state and not pruned", w.trunk.filter((i) => w.vlans.includes(i)).join(",") || "none"),
        ].join("\n");
      }
      case "switchport":
        return records({
          Name: p.name,
          Switchport: "Enabled",
          "Administrative Mode": "static access",
          "Access Mode VLAN": p.vlan,
          "Voice VLAN": p.voice || "none",
          "Host Mode": p.domain,
        });
      case "vlans":
      case "vlan": {
        const shown = w.vlans.filter((n) => !v.vlan || n === v.vlan);
        if (v.vlan && !shown.length) return "VLAN id " + v.vlan + " not found in current VLAN database";
        return column(
          [
            ["VLAN", "Name", "Status", "Ports"],
            ["----", "--------------------------------", "---------", "-------------------------------"],
            ...shown.flatMap((n) => {
              const names = ports.filter((x) => x.vlan === n || x.voice === n).map((x) => x.name);
              const chunks = [];
              for (let i = 0; i < names.length; i += 4) chunks.push(names.slice(i, i + 4).join(", ") + (i + 4 < names.length ? "," : ""));
              return [[n, "VLAN" + String(n).padStart(4, "0"), "active", chunks[0] || ""], ...chunks.slice(1).map((c) => ["", "", "", c])];
            }),
          ],
          [5, 33, 10]
        );
      }
      case "macs":
      case "macPort": {
        const rows = group
          .filter((d) => d.online && N.port(L, d).up && L.sessions[d.id]?.vlan)
          .map((d) => [String(L.sessions[d.id].vlan).padStart(4), dotted(d.mac), "STATIC", N.port(L, d).name]);
        return (
          "          Mac Address Table\n-------------------------------------------\n\n" +
          column([["Vlan", "Mac Address", "Type", "Ports"], ["----", "-----------", "--------", "-----"], ...rows], [8, 18, 12]) +
          "\nTotal Mac Addresses for this criterion: " + rows.length
        );
      }
      case "lldp": {
        const rows = group.filter((d) => d.online && N.port(L, d).up);
        return (
          rows
            .map((d) =>
              "------------------------------------------------\n" +
              [
                "Local Intf: " + N.port(L, d).name,
                "Chassis id: " + dotted(d.mac),
                "Port id: " + dotted(d.mac),
                "Port Description: " + (d.lldp === "Telephone" ? "SW PORT" : "LAN"),
                "System Name: " + d.name,
                "",
                "System Capabilities: " + (d.lldp === "Telephone" ? "B,T" : "W"),
                "Enabled Capabilities: " + (d.lldp === "Telephone" ? "T" : "W"),
              ].join("\n")
            )
            .join("\n\n") + "\n\nTotal entries displayed: " + rows.length
        );
      }
      case "acl":
      case "acls": {
        const ace = (svc) =>
          svc === "*" ? "permit ip any any"
          : svc === "DHCP" ? "permit udp any eq bootpc any eq bootps"
          : svc === "DNS" ? "permit udp any any eq domain"
          : svc === "Temps" ? "permit udp any any eq ntp"
          : svc === "PKI" ? "permit tcp any any eq www"
          : "permit ip any object-group SVC-" + svc.toUpperCase().normalize("NFD").replace(/[^A-Z0-9]/g, "");
        return lines(
          Object.entries(L.acls)
            .filter(([name]) =>
              v.acl
                ? v.acl === name
                : sessions.some((r) => r.acl === name) ||
                  ports.some((x) => x.pre === name)
            )
            .map(
              ([name, items]) =>
                "Extended IP access list " + name + "\n" +
                lines([...items.map((x) => ace(x)), "deny ip any any"].map((t, i) => "    " + 10 * (i + 1) + " " + t))
            )
        );
      }
      case "tags": {
        const rows = sessions.filter((r) => r.authorized);
        return (
          "Active IPv4-SGT Bindings Information\n\n" +
          column([["IP Address / MAC", "SGT", "Source"], ["================", "===", "======"], ...rows.map((r) => [dotted(r.mac) + " (" + r.port + ")", r.tag, "LOCAL"])], [36, 8]) +
          "\n\nIP-SGT Active Bindings Summary\n============================================\nTotal number of LOCAL  bindings = " + rows.length + "\nTotal number of active bindings = " + rows.length
        );
      }
      case "log": {
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const stamp = (e) => {
          const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2})/.exec(e.date || "");
          return m ? "*" + months[+m[2] - 1] + " " + +m[3] + " " + m[4] + ".000: " : "*";
        };
        const msg = (e) => {
          const d = L.devices[e.device], who = d ? "(" + dotted(d.mac) + ")" : "";
          const tail = " on Interface " + (e.port || "?") + " AuditSessionID " + (e.sid || e.session || "-");
          if (e.type === "CLI") return "%SYS-5-CONFIG_I: Configured from console by admin on vty0 (" + (e.command || "") + ")";
          if (e.type === "Admission") {
            if (e.reply === "Timeout") return "%RADIUS-4-RADIUS_DEAD: RADIUS server " + w.radius + ":" + w.auth + "," + w.acct + " is not responding. [lab " + e.reason + "]";
            if (e.authorized) return "%SESSION_MGR-5-SUCCESS: Authorization succeeded for client " + who + tail;
            return "%" + (e.method === "MAB" ? "MAB" : "DOT1X") + "-5-FAIL: Authentication failed for client " + who + tail + " [lab " + (e.reason || e.reply) + "]";
          }
          if (e.type === "Accounting") return "%AAA-6-ACCT: " + e.status + " record for client " + who + tail;
          return "%AURORA-6-" + String(e.type).toUpperCase().normalize("NFD").replace(/[^A-Z]/g, "") + ": " + [e.port, e.sid || e.session, e.reply, e.reason, e.status].filter(Boolean).join(" ");
        };
        return (
          "Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)\n    Buffer logging:  level debugging\n\nLog Buffer (8192 bytes):\n" +
          lines(L.ev.filter((e) => e.nas === N.host || e.type === "CLI").map((e) => stamp(e) + msg(e)))
        );
      }
      case "debugging":
        return w.debug.join(", ") || "All debugging is off";
      case "clock":
        return N.clock(L) + " UTC";
      case "history":
        return lines(S.history);
      case "version":
        return "IOS simulé Aurora, commutateur d’accès 48 ports, mode IBNS 1.0 (commandes authentication classiques)\n\nsw-acces uptime is 3 weeks, 2 days, 4 hours, 12 minutes\nSystem returned to ROM by Reload Command\nSystem image file is \"flash:packages.conf\"\n\nSous-ensemble pédagogique : les commandes lab sont des extensions locales de l’atelier.\nLes changements de profil prennent effet à la prochaine admission.";
      case "ip":
        return column(
          [
            ["Interface", "IP-Address", "OK?", "Method", "Status", "Protocol"],
            ["Vlan10", "10.10.0.11", "YES", "NVRAM", "up", "up"],
            ["Vlan20", w.address, "YES", "NVRAM", "up", "up"],
            ...ports.map((x) => [longName(x.name), "unassigned", "YES", "unset", x.up ? "up" : "administratively down", x.up ? "up" : "down"]),
            ["GigabitEthernet1/0/24", "unassigned", "YES", "unset", "up", "up"],
          ],
          [23, 16, 4, 7, 22]
        );
      case "route":
        return L.network.route && v.ip === L.server.ip
          ? "Routing entry for " + v.ip + "/32 via Vlan20"
          : "% Network not in table";
      case "ping": {
        const ok = L.network.route && [L.server.ip, L.wifi.address, w.address].includes(v.ip);
        const src = v.source ? (v.source === "Vlan20" ? w.address : "10.10.0.11") : "";
        return [
          "Type escape sequence to abort.",
          "Sending 5, 100-byte ICMP Echos to " + v.ip + ", timeout is 2 seconds:",
          src && "Packet sent with a source address of " + src,
          ok ? "!!!!!" : ".....",
          ok ? "Success rate is 100 percent (5/5), round-trip min/avg/max = 1/1/2 ms" : "Success rate is 0 percent (0/5)",
        ]
          .filter(Boolean)
          .join("\n");
      }
      case "configure":
        S.mode = "config";
        return "Enter configuration commands, one per line. End with CNTL/Z.";
      case "save":
        L.startup = N.clone({ switch: w, ports: L.ports });
        return "Building configuration...\n[OK]";
      case "merge":
        if (!L.startup) fail("No startup configuration");
        Object.assign(L, N.clone(L.startup));
        N.retry(L);
        return "[OK]";
      case "refresh":
      case "refreshMac":
      case "reauth":
        group
          .filter((d) => action !== "reauth" || d.supplicant)
          .forEach((d) => N.auth(L, d, "CLI"));
        return "";
      case "debugRadius":
      case "debugDot":
      case "debugAuth": {
        const family = {
          debugRadius: "radius",
          debugDot: "dot1x",
          debugAuth: "authentication",
        }[action];
        if (!w.debug.includes(family)) w.debug.push(family);
        return family + " debugging is on";
      }
      case "quiet":
        w.debug = [];
        return "All possible debugging has been turned off";
      case "length":
        S.lines = v.lines;
        return "";
      case "wait":
        N.advance(L, v.seconds);
        return N.clock(L) + " UTC";
      case "testRadius": {
        if (!w.aaa) fail("AAA is not enabled");
        const reply = N.radiusTest(L);
        return reply === "Timeout"
          ? "User authentication request was not answered."
          : "User rejected by server (Access-Reject).";
      }
      case "mabApprove":
        if (device.wifi || device.supplicant || device.profile === "Inconnu" ||
            device.port !== v.interface || !device.owner.trim())
          fail("MAB exception requires a verified device on its assigned interface");
        if (v.days * 86400 <= L.time) fail("The exception expiry must be in the future");
        return modify(() => Object.assign(device, {
          registered: true, approvedPort: v.interface, expires: v.days,
        }));
      case "labLldp":
        if (!device.voice || !device.online) fail("No active phone on this interface");
        return modify(() => { device.lldp = "Telephone"; });
      case "labSegmentation":
        if (!Object.hasOwn(L[v.layer], v.object)) fail("Unknown segmentation object");
        return modify(() => { L[v.layer][v.object] = v.services; });
      case "labTimeout":
        return modify(() => { L.policies.find((p) => p.id === v.policy).timeout = v.seconds; });
      case "labDhcp":
        if (!N.flow(L, device, "DHCP").ok) fail("DHCP request timed out");
        return modify(() => { device.lease = true; });
      case "probe": {
        const r = N.businessTest(L, device, v.service);
        return lines(
          r.path.map((x) => (x.pass ? "OK " : "FAIL ") + x.name + " " + x.value)
        );
      }
      case "trace":
        return lines(
          N.evaluate(L, device).steps.map(
            (x) => (x.ok ? "OK " : "FAIL " + x.code + " ") + x.stage
          )
        );
      case "packets":
        return N.packets(L, N.evaluate(L, device))
          .map(
            (x) => x.from + " → " + x.to + " " + x.label + "\n" + records(x.attributes)
          )
          .join("\n");
      case "audit":
        return lines(
          N.audit(L, device).map(
            (x) => (x.ok ? "OK " : "FAIL ") + x.name + " — " + x.details
          )
        );
      case "coa":
      case "disconnect":
        return N.coa(L, device, action === "coa" ? "reauth" : "disconnect");
      case "outage":
        return headings(
          "Device|Reason|VLAN|Preparation|Business",
          N.outage(L).map((x) => [
            L.devices[x.device].name,
            x.result.reason,
            x.result.vlan,
            x.preparation.join(","),
            x.business.join(","),
          ])
        );
      case "forecast":
        return headings(
          "Device|Now|Future|Changed",
          N.forecast(L, v.seconds).map((x) => [
            L.devices[x.device].name,
            x.before.reason,
            x.after.reason,
            x.changed,
          ])
        );
      case "coverage":
        return headings(
          "Policy|Selected|Shadowed",
          N.coverage(L).map((x) => [
            x.rule.name,
            x.wins.join(","),
            x.shadow.map((r) => r.name).join(","),
          ])
        );
      case "accounting":
        return headings(
          "Session|Device|Start|Stop|Updates|Orphan",
          N.accountingReport(L).map((x) => [
            x.session,
            x.device,
            x.start,
            x.stop,
            x.updates,
            x.orphan,
          ])
        );
      case "timeline":
        return headings(
          "UTC|Device|Event|Source",
          N.timeline(L, v.days).map((x) => [x.date, x.device, x.kind, x.source])
        );
      case "backup":
        return "Saved #" + N.backup(L, v.name).id;
      case "diff": {
        const b = L.backups.find((x) => x.id === v.index);
        if (!b) fail("Unknown checkpoint");
        return headings(
          "Path|Before|After",
          N.diff(b.data, N.configuration(L)).map((x) => [x.path, x.before, x.after])
        );
      }
      case "backups":
        return headings(
          "ID|UTC|Name",
          L.backups.map((x) => [x.id, x.date, x.name])
        );
      case "restore":
        if (!N.revert(L, v.index)) fail("Unknown checkpoint");
        return "[OK]";
      case "matrix":
        return headings(
          "Device|Expected|Allowed|Excess|Missing",
          N.inventory(L).map((x) => [x.name, x.expected, x.allowed, x.excess, x.missing])
        );
      case "budget":
        return group
          .map((d) => d.name + "\n" + records(N.transportBudget(L, d)))
          .join("\n");
      case "dependencies":
        return headings(
          "Dependency|Admission lost|Service lost|Accounting lost",
          N.dependencyReport(L).map((x) => [
            x.key,
            x.admission.length,
            x.service.length,
            x.account.length,
          ])
        );
      case "incident":
        return detail(N.incident(v.fault).result);
      case "explain": {
        const f = N.faults[v.fault];
        return lines([f.title, f.analysis, f.fix, f.test]);
      }
      case "policies":
        return headings(
          "Policy|Matches|Winner|Method|Missing conditions",
          N.matchRules(L, device).map((x) => [
            x.rule.name,
            x.matches,
            x.winner,
            x.methodOK,
            Object.keys(x.conditions)
              .filter((k) => !x.conditions[k])
              .join(","),
          ])
        );
      case "test":
        return detail(N.auth(L, device, "Sonde CLI"));
      case "inventory":
        return headings(
          "ID|Name|MAC|Port|Owner|Service",
          N.list(L).map((d) => [
            d.id,
            d.name,
            d.mac,
            N.port(L, d).name,
            d.owner,
            d.service,
          ])
        );
      case "dir":
        return headings(
          "File|Bytes",
          Object.entries(L.files).map(([path, data]) => [path, data.length])
        );
      case "more":
        return L.files[v.file];
      case "enable":
      case "disable":
        S.privileged = action === "enable";
        return "";
      case "dynamic":
      case "radius":
      case "uplink":
        S.mode = action;
        return "";
      case "interface":
      case "range":
        if (v.number && v.number < v.interface) fail("Invalid interface range");
        S.selection = ports
          .filter((x) => x.number >= v.interface && x.number <= (v.number || v.interface))
          .map((x) => x.number);
        S.mode = "interface";
        return "";
      case "addVlan":
        return modify(
          () =>
            (w.vlans = no
              ? w.vlans.filter((n) => n !== v.vlan)
              : [...new Set([...w.vlans, v.vlan])].sort((a, b) => a - b))
        );
      case "open":
        return modify(() => chosen.forEach((x) => (x.mode = no ? "closed" : "monitor")));
      case "dotFirst":
      case "macFirst":
        return modify(() =>
          chosen.forEach(
            (x) => (x.order = action === "dotFirst" ? "dot1x mab" : "mab dot1x")
          )
        );
      case "dotPriority":
        return modify(() => chosen.forEach((x) => (x.priority = "dot1x mab")));
      case "pre":
        return modify(() =>
          chosen.forEach((x) => {
            x.pre = no ? "NONE" : v.acl;
            if (x.mode !== "closed") x.mode = no ? "monitor" : "low";
          })
        );
      case "shutdown":
        return modify(() =>
          chosen.forEach((x) => {
            x.up = no;
            N.retry(L, x.number);
          })
        );
      case "address":
        return modify(() =>
          Object.assign(w, { radius: v.ip, auth: v.udp, acct: v.account })
        );
      case "dynamicClient":
        if (v.ip !== w.radius) fail("Unknown dynamic authorization server");
        return modify(() => {
          w.coa = !no;
          w.coaKey = v.secret;
        });
      case "trunkAdd":
      case "trunkRemove":
      case "trunkSet":
        return modify(
          () =>
            (w.trunk = (
              action === "trunkSet"
                ? v.list
                : action === "trunkAdd"
                ? [...new Set([...w.trunk, ...v.list])]
                : w.trunk.filter((n) => !v.list.includes(n))
            ).sort((a, b) => a - b))
        );
      default:
        fail("Unsupported command");
    }
  }

  function pipeline(S, tokens) {
    const first = tokens.findIndex((x) => ["|", ">", ">>", "2>&1"].includes(x));
    const words = first < 0 ? tokens : tokens.slice(0, first),
      rest = first < 0 ? [] : tokens.slice(first);
    if (!words.length) return "";
    if (words[0] === "help") return help(S, words.slice(1).join(" ") + " ");
    if (words[0] === "exit" || words[0] === "end") {
      S.mode =
        words[0] === "end" || ["config", "exec"].includes(S.mode) ? "exec" : "config";
      S.selection = [];
      return "";
    }
    if (words[0] === "set" && words.length === 3 && /^\w+$/.test(words[1])) {
      S.variables[words[1]] = words[2];
      return "";
    }
    const parsed = scan(S, words);
    if (rest.length && !/^(show |lab |more )/.test(parsed.entry.syntax))
      fail("Output filters require a display command");
    let out = executeCommand(S, parsed) || "";
    while (rest.length) {
      const op = rest.shift();
      if (op === "2>&1") continue;
      if (op === ">" || op === ">>") {
        const path = rest.shift();
        if (!path || !/^flash:[a-zA-Z0-9._-]+$/.test(path) || rest.length)
          fail("Expected flash:filename");
        const data = (op === ">>" ? S.L.files[path] || "" : "") + out + "\n";
        if (data.length > 100000) fail("Not enough space on flash:");
        S.L.files[path] = data;
        return "";
      }
      const filter = rest.shift(),
        pattern = [];
      while (rest.length && !["|", ">", ">>", "2>&1"].includes(rest[0]))
        pattern.push(rest.shift());
      const needle = pattern.join(" "),
        rows = out.split("\n");
      const test = (x) =>
        needle.startsWith("^") ? x.startsWith(needle.slice(1)) : x.includes(needle);
      if (filter === "count") out = String(rows.filter(test).length);
      else if (filter === "include" || filter === "exclude")
        out = rows.filter((x) => test(x) === (filter === "include")).join("\n");
      else if (filter === "begin") {
        const start = rows.findIndex(test);
        out = start < 0 ? "" : rows.slice(start).join("\n");
      } else if (filter === "section") {
        let active = false;
        out = rows
          .filter((x) => {
            if (!x.startsWith(" ")) active = test(x);
            return active;
          })
          .join("\n");
      } else if (filter === "redirect" || filter === "append") {
        if (!/^flash:[\w.-]+$/.test(needle)) fail("Expected flash:filename");
        S.L.files[needle] =
          (filter === "append" ? S.L.files[needle] || "" : "") + out + "\n";
        out = "";
      } else fail("Expected include, exclude, count, begin, section, append or redirect");
    }
    if (S.lines && out.split("\n").length > S.lines)
      out =
        out.split("\n").slice(0, S.lines).join("\n") +
        "\n% Output limited by terminal length";
    return out;
  }
  function exec(S, line) {
    try {
      if (S.pending) {
        const pending = S.pending;
        delete S.pending;
        if (!line) return { out: "% Cancelled" };
        return { out: pipeline(S, [...pending, line]) };
      }
      if (S.block) {
        if (line !== S.block.end) {
          S.block.lines.push(line);
          return { ask: "... " };
        }
        const b = S.block;
        delete S.block;
        S.L.files[b.path] = b.lines.join("\n") + "\n";
        return { out: "" };
      }
      const input = String(line).trim();
      if (!input || input.startsWith("!")) return { out: "" };
      const tokens = tokenize(input);
      if (
        tokens[0] === "capture" &&
        /^flash:[\w.-]+$/.test(tokens[1]) &&
        tokens[2] === "<<" &&
        tokens[3]
      ) {
        S.block = { path: tokens[1], end: tokens[3], lines: [] };
        return { ask: "... " };
      }
      if (
        (S.mode === "radius" && input === "key") ||
        (S.mode === "dynamic" && tokens.at(-1) === "server-key")
      ) {
        S.pending = tokens;
        return { ask: "Shared key: ", secret: true };
      }
      const sensitive = tokens.some((token, i) =>
        /^(?:k|ke|key|server-key)$/i.test(token) ||
        (/^t(?:e(?:s(?:t)?)?)?$/i.test(token) && /^a(?:a(?:a)?)?$/i.test(tokens[i + 1] || ""))
      );
      S.history.push(sensitive ? "[secret redacted]" : input);
      if (S.history.length > 60) S.history.shift();
      let batch = [],
        operator = ";",
        output = [];
      for (const token of [...tokens, ";"]) {
        if (![";", "&&", "||"].includes(token)) {
          batch.push(token);
          continue;
        }
        if (
          operator === ";" ||
          (operator === "&&" && !S.status) ||
          (operator === "||" && S.status)
        ) {
          try {
            const result = pipeline(
              S,
              batch.map((x) =>
                x.replace(/\$(\w+|\?)/g, (_, name) =>
                  name === "?"
                    ? String(S.status)
                    : Object.hasOwn(S.variables, name)
                    ? S.variables[name]
                    : ""
                )
              )
            );
            if (result) output.push(result);
            S.status = 0;
          } catch (e) {
            S.status = 1;
            output.push(e.message);
          }
        }
        batch = [];
        operator = token;
      }
      return { out: output.join("\n"), code: S.status };
    } catch (e) {
      S.status = 1;
      return { out: e.message, code: 1 };
    }
  }
  function createLab(lab) {
    const L = N.reference();
    L.labId = lab.id;
    lab.setup?.(L, N);
    N.retry(L);
    L.baseline = N.configuration(L);
    L.initialSerial = L.serial;
    return L;
  }
  function restore(lab, snap) {
    const L = typeof snap === "string" ? JSON.parse(snap) : N.clone(snap);
    if (L.labId !== lab.id) return createLab(lab);
    return L;
  }
  N.cli = { session, exec, commands, config, interfaceConfig, help, complete };
  G.ENGINE = {
    api: N,
    createLab,
    restore,
    snapshot: (L) => JSON.stringify(L),
    session,
    exec,
    prompt,
    help,
    complete,
    classify: (line) =>
      /^(%|FAIL)|Access-Reject|Unauthorized/.test(line)
        ? "err"
        : /Authorized|Access-Accept|^OK|\[OK\]/.test(line)
        ? "okk"
        : /^(AUTHMGR|RADIUS|DOT1X)/.test(line)
        ? "sys"
        : null,
    tabInfo: (L) => ({
      ok: L.switch.aaa && L.switch.system,
      label: L.switch.aaa && L.switch.system ? "802.1X actif" : "Contrôle suspendu",
    }),
    consoles: (L) => [
      {
        id: "radius",
        label: "SRV-NPS01 · Accès réseau",
        url: "https://srv-nps01.aurora.local/" + L.ui.route,
        mount: N.mount,
      },
    ],
  };
})(typeof window !== "undefined" ? window : globalThis);
