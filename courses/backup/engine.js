(function (G) {
  "use strict";
  const B = G.BKP;
  const home = "/home/quentin",
    root = "/srv/vault";
  const manual = {
    help: "help [command] — commandes du laboratoire",
    man: "man COMMAND — synopsis disponible",
    clear: "clear — effacer la vue",
    history: "history [N] — dernières lignes",
    pwd: "pwd — répertoire courant",
    cd: "cd [DIR] — changer de dossier",
    ls: "ls [-alhd] [PATH] — contenu et permissions",
    stat: "stat [-c FORMAT] FILE — propriétaire, groupe et mode",
    cat: "cat [-n] FILE… — lire un fichier",
    head: "head [-n N] [FILE]",
    tail: "tail [-n N] [FILE]",
    grep: "grep [-inEvFc] PATTERN [FILE]",
    wc: "wc [-lwc] [FILE]",
    sort: "sort [-nru] [FILE]",
    uniq: "uniq [-c] [FILE]",
    cut: "cut -d DELIM -f FIELDS [FILE]",
    tr: "tr FROM TO",
    echo: "echo [-n] TEXT",
    printf: "printf FORMAT [VALUE…]",
    id: "id [quentin|vault|root]",
    whoami: "whoami",
    hostname: "hostname [-f]",
    uname: "uname [-a|-r]",
    date: "date [-u|--iso-8601=seconds]",
    uptime: "uptime",
    df: "df [-hT] [/srv/vault]",
    du: "du [-sh] [PATH]",
    lsblk: "lsblk [-f]",
    findmnt: "findmnt [TARGET]",
    mount: "mount /srv/vault",
    umount: "umount /srv/vault",
    systemctl:
      "systemctl status|is-active|is-enabled|start|stop|restart|enable|disable [--now] veeamtransport|ssh|systemd-timesyncd",
    journalctl: "journalctl [-u UNIT] [-n COUNT] [--no-pager]",
    timedatectl: "timedatectl [status|set-ntp true|false]",
    ss: "ss [-lntp]",
    ip: "ip addr|route|link",
    chmod: "chmod MODE PATH",
    chown: "chown USER[:GROUP] PATH",
    chgrp: "chgrp GROUP PATH",
    useradd: "useradd -r -U -s SHELL USER",
    passwd: "passwd -l USER",
    xfs_info: "xfs_info /srv/vault",
    chattr: "chattr +i|-i FILE",
    ufw: "ufw status [verbose] | default deny incoming | allow from CIDR to any port PORT proto tcp | --force enable",
    aws: "aws s3 ls | s3api get-bucket-versioning|get-object-lock-configuration|put-object-lock-configuration|list-object-versions|get-object-retention [--endpoint-url URL]",
    sha256sum: "sha256sum FILE… | sha256sum -c MANIFEST",
    tar: "tar -cf ARCHIVE -C DIR FILE… | tar -tf ARCHIVE | tar -xf ARCHIVE -C DIR FILE…",
    cmp: "cmp FILE FILE",
    lsattr: "lsattr [PATH]",
    find: "find PATH [-name PATTERN] [-type f|d]",
    mkdir: "mkdir [-p] DIR",
    touch: "touch FILE",
    cp: "cp SOURCE DEST",
    mv: "mv SOURCE DEST",
    rm: "rm [-f] FILE",
    sudo: "sudo COMMAND — élévation déléguée dans le laboratoire",
    tee: "tee [-a] FILE",
    export: "export NAME=VALUE",
    unset: "unset NAME",
    true: "true",
    false: "false",
    read: "read [-s] NAME",
    pwsh: "Les cmdlets Veeam s'exécutent sur vbr01 (onglet du terminal PowerShell), jamais sur le dépôt durci.",
  };
  function resolve(S, path = ".") {
    if (path === "~" || path.startsWith("~/")) path = home + path.slice(1);
    let parts = [];
    for (const part of (path.startsWith("/") ? path : S.cwd + "/" + path).split("/")) {
      if (part === "..") parts.pop();
      else if (part && part !== ".") parts.push(part);
    }
    return "/" + parts.join("/");
  }
  const dirname = (p) => p.slice(0, p.lastIndexOf("/")) || "/";
  const basename = (p) => p.split("/").pop() || "/";
  function filesystem(L) {
    const h = L.host,
      fs = {};
    function directory(path, owner = "root", mode = "755", group = owner) {
      fs[path] = { dir: true, owner, mode, group };
    }
    function file(
      path,
      body,
      mode = "644",
      owner = "root",
      size = body.length,
      immutable = false,
    ) {
      fs[path] = { body, mode, owner, group: owner, size, immutable };
    }
    for (const p of [
      "/",
      "/home",
      "/etc",
      "/etc/vault",
      "/srv",
      "/var",
      "/var/log",
      "/proc",
      "/dev",
    ])
      directory(p);
    directory("/tmp", "root", "1777");
    directory(home, "quentin", "750");
    directory(root, h.owner, h.mode, h.group);
    file("/dev/null", "");
    file("/etc/hostname", "repo01\n");
    const account = h.vaultAccount !== false;
    file(
      "/etc/passwd",
      "root:x:0:0:root:/root:/bin/bash\nquentin:x:1000:1000:Quentin:" +
        home +
        ":/bin/bash\n" + (account ? "vault:x:990:990:Dépôt:/srv/vault:" + (h.vaultShell || "/usr/sbin/nologin") + "\n" : ""),
    );
    file("/etc/group", "root:x:0:\nsudo:x:27:quentin\nquentin:x:1000:\n" + (account ? "vault:x:990:\n" : ""));
    file(
      "/etc/fstab",
      "UUID=af02-128e /srv/vault xfs defaults,nodev,nosuid,noexec 0 2\n",
    );
    file(
      "/proc/mounts",
      "/dev/vda1 / ext4 rw,relatime 0 0\n" +
        (h.mounted ? "/dev/vdb1 /srv/vault xfs rw,nosuid,nodev,noexec 0 0\n" : ""),
    );
    file(
      "/etc/VeeamTransport.ini",
      [
        "[Repository]",
        "Path=" + root,
        "ImmutabilityDays=" + (L.repo.local.mode === "Linux" ? L.repo.local.days : 0),
        "ServicePort=6162",
        "DataPorts=2500-3300",
      ].join("\n") + "\n",
    );
    directory("/var/log/VeeamBackup", "root", "750");
    file(
      "/var/log/VeeamBackup/VeeamTransport.log",
      L.ev
        .slice()
        .reverse()
        .map((e) => "[" + B.date(e.time) + "] <" + e.status + "> " + e.category + " | " + e.detail)
        .join("\n") + "\n",
      "640",
    );
    file(
      home + "/README",
      "repo01 · dépôt Linux durci (Veeam Data Mover)\nConsole locale de maintenance : SSH n'est utilisé que pour le déploiement initial.\n" +
        "sudo systemctl status veeamtransport\nstat /srv/vault\nsudo ls -l /srv/vault\n" +
        "Les tâches, les dépôts et l'immuabilité se pilotent depuis vbr01 (console ou PowerShell).\n",
      "644",
      "quentin",
    );
    if (h.mounted) {
      const stamp = (t) => B.date(t).replace(/[-: ]/g, (c) => (c === " " ? "T" : "")).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)$/, "$1-$2-$3T$4$5") + "00";
      for (const id of new Set(L.points.filter((p) => p.repo === "local").map((p) => p.job))) {
        const job = B.sources[id].job, dir = root + "/" + job;
        directory(dir, "vault", "700");
        const pts = L.points.filter((p) => p.repo === "local" && p.job === id);
        file(dir + "/" + job + ".vbm", "<BackupMeta Job=\"" + job + "\" Points=\"" + pts.length + "\"/>\n", "600", "vault", 48 * 1024);
        for (const p of pts) {
          const host = B.sources[id].label.split(" ")[0];
          const ext = p.full ? ".vbk" : ".vib";
          file(dir + "/" + host + "D" + stamp(p.time) + "_" + p.id + ext, "", "600", "vault", p.size * 1024 ** 3, B.locked(L, p));
          fs[dir + "/" + host + "D" + stamp(p.time) + "_" + p.id + ext].time = p.time;
        }
      }
    }
    return Object.assign(fs, L.files);
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function lsDate(t) {
    const d = new Date(Date.UTC(2026, 11, 15, 12) + t * 60000);
    return months[d.getUTCMonth()] + " " + String(d.getUTCDate()).padStart(2) + " " + String(d.getUTCHours()).padStart(2, "0") + ":" + String(d.getUTCMinutes()).padStart(2, "0");
  }
  function agentEvent(L, e) {
    if (!["Écriture", "Intégrité", "Dépôt", "Purge", "Restauration"].includes(e.category)) return false;
    const id = /^P\d+/.exec(e.detail)?.[0], p = id && B.getPoint(L, id);
    if (p) return p.repo === "local";
    return e.category !== "Dépôt" || e.detail.startsWith(L.repo.local.label);
  }
  function agentLine(L, e) {
    const id = /^P\d+/.exec(e.detail)?.[0], p = id && B.getPoint(L, id);
    const job = p ? B.sources[p.job].job + " (" + B.sources[p.job].label.split(" ")[0] + ")" : "";
    if (e.category === "Écriture" && p) return "[" + job + "] Writing " + (p.full ? "full" : "incremental") + " restore point " + id + " to " + (p.repo === "local" ? "/srv/vault/" + B.sources[p.job].job : L.repo[p.repo].label) + " (" + p.size + " GB)" + (p.until ? ", immutable until " + B.date(p.until) + " UTC" : "");
    if (e.category === "Intégrité" && p) return "[" + job + "] Health check: " + id + " chain read successfully";
    if (e.category === "Restauration") return "Restore session: " + e.detail;
    if (e.category === "Dépôt") return "Repository settings updated: " + e.detail;
    return e.category + ": " + e.detail;
  }
  function journalDate(t) {
    const d = new Date(Date.UTC(2026, 11, 15, 12) + t * 60000);
    return lsDate(t).slice(0, 6) + " " + d.toISOString().slice(11, 19);
  }
  function permissions(n) {
    return (
      (n.dir ? "d" : "-") +
      n.mode
        .slice(-3)
        .split("")
        .map((v) => (v & 4 ? "r" : "-") + (v & 2 ? "w" : "-") + (v & 1 ? "x" : "-"))
        .join("")
    );
  }
  function fail(message, code = 1) {
    let e = new Error(message);
    e.code = code;
    throw e;
  }
  function access(S, path, admin, cmd) {
    const p = resolve(S, path),
      fs = filesystem(S.L),
      n = fs[p];
    if (
      !admin &&
      ((p.startsWith(root + "/") && S.L.host.mode === "700") ||
        (n && n.owner !== "quentin" && !(Number(n.mode.slice(-1)) & 4) && !n.dir))
    )
      fail(cmd + ": " + path + ": Permission denied");
    if (!n) fail(cmd + ": " + path + ": No such file or directory");
    return [p, n, fs];
  }
  function write(S, path, value, append, admin, dir = false) {
    const p = resolve(S, path);
    if (p === "/dev/null") return;
    const fs = filesystem(S.L),
      old = fs[p];
    if (!fs[dirname(p)]?.dir) fail(path + ": No such file or directory");
    if (old?.immutable) fail(path + ": Operation not permitted");
    if (old?.dir) fail(path + ": Is a directory");
    if (!p.startsWith(home + "/") && !p.startsWith("/tmp/") && !(admin && S.L.host.mounted && p.startsWith(root + "/")))
      fail(path + ": Read-only file system");
    if (old && old.owner !== "quentin" && !admin) fail(path + ": Permission denied");
    const body = (append && old ? old.body : "") + value;
    if (body.length > 65536) fail(path + ": File too large");
    S.L.files[p] = {
      body,
      dir,
      size: body.length,
      owner: old?.owner || (admin ? "root" : "quentin"),
      group: old?.group || (admin ? "root" : "quentin"),
      mode: old?.mode || (dir ? "755" : "644"),
    };
  }
  function lex(line) {
    let result = [],
      word = "",
      active = false,
      q = "";
    const end = () => {
      if (active) result.push({ word });
      word = "";
      active = false;
    };
    for (let i = 0; i < line.length; i++) {
      let c = line[i];
      if (c === "\\" && q !== "'") {
        if (q === '"' && !['$', '"', '`', "\\", "\n"].includes(line[i + 1])) {
          word += c;
          continue;
        }
        if (++i === line.length) fail("bash: unexpected end of file", 2);
        if (line[i] === "\n") continue;
        word += line[i] === "$" ? "\u0001" : line[i];
        active = true;
        continue;
      }
      if (q) {
        if (c === q) q = "";
        else word += q === "'" && c === "$" ? "\u0001" : c;
        continue;
      }
      if (c === "'" || c === '"') {
        q = c;
        active = true;
        continue;
      }
      if (c === "#" && !active) break;
      if (/\s/.test(c)) {
        end();
        continue;
      }
      let op = ["2>&1", "&&", "||", ">>", "<<", ">", "<", "|", ";"].find((v) =>
        line.startsWith(v, i),
      );
      if (op) {
        end();
        result.push({ op });
        i += op.length - 1;
        continue;
      }
      word += c;
      active = true;
    }
    if (q) fail("bash: unexpected EOF while looking for matching quote", 2);
    end();
    return result;
  }
  function expand(S, w) {
    return w
      .replace(/\$(?:\{(\w+)\}|(\w+|\?))/g, (_, a, b) =>
        (a || b) === "?" ? S.status : (S.vars[a || b] ?? ""),
      )
      .replace(/\u0001/g, "$");
  }
  function system(S, args, admin) {
    let L = S.L,
      h = L.host,
      op = args[0],
      name = (args.slice(1).find((x) => !x.startsWith("-")) || "").replace(
        /\.service$/,
        "",
      );
    const units = {
      veeamtransport: ["service", "boot"],
      sshd: ["ssh", "sshBoot"],
      "systemd-timesyncd": ["sync", "sync"],
    };
    if (name === "ssh") name = "sshd";
    if (op === "list-units" || !op)
      return Object.entries(units)
        .map(
          ([u, [a]]) =>
            u + ".service loaded " + (h[a] ? "active running" : "inactive dead"),
        )
        .join("\n");
    if (!Object.hasOwn(units, name))
      fail("Unit " + name + ".service could not be found.", 4);
    let [active, boot] = units[name],
      state = h[active] ? "active" : "inactive",
      start = h[boot] ? "enabled" : "disabled";
    if (op === "status" || op === "is-active") {
      if (!h[active]) S.status = 3;
      return op === "status"
        ? "● " +
            name +
            ".service\n   Loaded: loaded (" +
            start +
            ")\n   Active: " +
            state +
            (h[active] ? " (running)" : " (dead)")
        : state;
    }
    if (op === "is-enabled") {
      if (!h[boot]) S.status = 1;
      return start;
    }
    if (!admin) fail("Failed to manage " + name + ".service: Access denied");
    if (name === "sshd" && (["start", "restart"].includes(op) || (op === "enable" && args.includes("--now"))) && L.n === 3) {
      if (!h.ssh && B.sshRestricted(L)) h.maintenanceSsh = true;
    }
    if (op === "enable" || op === "disable") {
      h[boot] = op === "enable";
      if (args.includes("--now")) h[active] = h[boot];
    } else if (["start", "restart", "stop"].includes(op)) {
      if (name === "veeamtransport" && op !== "stop" && !h.mounted)
        fail("Job for veeamtransport.service failed because the control process exited with error code.\nSee \"systemctl status veeamtransport.service\" and \"journalctl -xeu veeamtransport.service\" for details.");
      h[active] = op !== "stop";
    } else fail("Unknown command verb " + op);
    B.entry(L, "systemd", name + ".service " + op);
    return "";
  }
  // FIPS 180-4, version synchrone pour le contrat ENGINE.exec.
  const hashWords = [], hashRounds = [], hashPrimes = [];
  for (let n = 2; hashRounds.length < 64; n++) {
    if (hashPrimes.some((prime) => n % prime === 0)) continue;
    hashPrimes.push(n);
    if (hashWords.length < 8) hashWords.push((Math.sqrt(n) % 1) * 2 ** 32 | 0);
    hashRounds.push((Math.cbrt(n) % 1) * 2 ** 32 | 0);
  }
  function sha256(body) {
    const bytes = encodeURIComponent(body).replace(/%([a-f0-9]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    const size = bytes.length * 8;
    const padded = bytes + "\x80" + "\x00".repeat((55 - bytes.length % 64 + 64) % 64) +
      String.fromCharCode(0, 0, 0, 0, size >>> 24, size >>> 16 & 255, size >>> 8 & 255, size & 255);
    const hash = hashWords.slice();
    const rotate = (value, bits) => value >>> bits | value << (32 - bits);
    for (let block = 0; block < padded.length; block += 64) {
      const words = [];
      for (let i = 0; i < 16; i++) {
        const offset = block + i * 4;
        words.push(padded.charCodeAt(offset) << 24 | padded.charCodeAt(offset + 1) << 16 |
          padded.charCodeAt(offset + 2) << 8 | padded.charCodeAt(offset + 3));
      }
      for (let i = 16; i < 64; i++) {
        const x = words[i - 15], y = words[i - 2];
        words.push((words[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ x >>> 3) +
          words[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ y >>> 10)) | 0);
      }
      let [a, b, c, d, e, f, g, h] = hash;
      for (let i = 0; i < 64; i++) {
        const t1 = h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) +
          (e & f ^ ~e & g) + hashRounds[i] + words[i];
        const t2 = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + (a & b ^ a & c ^ b & c);
        [a, b, c, d, e, f, g, h] = [(t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g];
      }
      [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = (hash[i] + value) | 0; });
    }
    return hash.map((value) => (value >>> 0).toString(16).padStart(8, "0")).join("");
  }
  function archive(S, args, admin) {
    const [mode, file, ...operands] = args;
    if (!["-cf", "-tf", "-xf"].includes(mode) || !file)
      fail("tar: specify -cf, -tf or -xf and an archive file", 2);
    const dir = operands[0] === "-C" ? resolve(S, operands[1]) : S.cwd;
    const names = operands[0] === "-C" ? operands.slice(2) : operands;
    if (mode === "-cf") {
      if (!names.length) fail("tar: Cowardly refusing to create an empty archive", 2);
      const entries = names.map((name) => {
        if (!/^[\w.-]+$/.test(name) || name === "." || name === "..")
          fail("tar: use a regular file name relative to -C", 2);
        const [, node] = access(S, dir + "/" + name, admin, "tar");
        if (node.dir) fail("tar: " + name + ": directory archiving is outside this exercise", 2);
        return { name, body: node.body, mode: node.mode };
      });
      write(S, file, "USTAR-SIM\n" + JSON.stringify(entries), false, admin);

      return "";
    }
    const [, node] = access(S, file, admin, "tar");
    let entries;
    try {
      if (node.body?.startsWith("USTAR-SIM\n")) entries = JSON.parse(node.body.slice("USTAR-SIM\n".length));
    } catch {}
    if (!Array.isArray(entries) || !entries.every((item) =>
      item && /^[\w.-]+$/.test(item.name) && ![".", ".."].includes(item.name) &&
      typeof item.body === "string" && /^[0-7]{3}$/.test(item.mode)))
      fail("tar: This does not look like a tar archive", 2);
    if (mode === "-tf") return entries.map((item) => item.name).join("\n");
    if (!filesystem(S.L)[dir]?.dir) fail("tar: " + dir + ": Cannot open: No such file or directory", 2);
    if (names.some((name) => !entries.some((item) => item.name === name)))
      fail("tar: requested member not found in archive", 2);
    for (const item of entries.filter((entry) => !names.length || names.includes(entry.name))) {
      const destination = dir + "/" + item.name;
      write(S, destination, item.body, false, admin);
      S.L.files[destination].mode = item.mode;
    }
    return "";
  }
  function firewall(L, args) {
    const fw = L.host.firewall ||= { enabled: false, incoming: "allow", rules: [] };
    const cmd = args.filter((arg) => arg !== "--force").join(" ");
    if (cmd.startsWith("status")) {
      if (!fw.enabled) return "Status: inactive";
      const rows = fw.rules.map(({ from, port }) => (String(port).includes(":") ? port + "/tcp" : port + "/tcp").padEnd(27) + "ALLOW IN    " + from);
      return "Status: active" + (cmd.includes("verbose") ? "\nLogging: on (low)\nDefault: " + fw.incoming + " (incoming), allow (outgoing), disabled (routed)\nNew profiles: skip" : "") +
        "\n\nTo                         Action      From\n--                         ------      ----\n" + rows.join("\n");
    }
    if (cmd === "default deny incoming") { fw.incoming = "deny"; return "Default incoming policy changed to 'deny'\n(be sure to update your rules accordingly)"; }
    if (cmd === "enable" && args.includes("--force")) { fw.enabled = true; return "Firewall is active and enabled on system startup"; }
    if (cmd === "enable") fail("Command may disrupt existing ssh connections. Proceed with operation (y|n)? Aborted");
    if (cmd === "disable") { fw.enabled = false; return "Firewall stopped and disabled on system startup"; }
    const match = /^allow from (\d+\.\d+\.\d+\.\d+(?:\/\d+)?) to any port (\d+)(?::(\d+))? proto tcp$/.exec(cmd);
    if (!match || [match[2], match[3] ?? match[2]].some((x) => Number(x) < 1 || Number(x) > 65535) ||
        Number(match[3] ?? match[2]) < Number(match[2]) ||
        match[1].split("/")[0].split(".").some((part) => Number(part) > 255) ||
        Number(match[1].split("/")[1]) > 32) fail("ERROR: Bad port");
    const [, from, low, high] = match;
    const port = high ? low + ":" + high : Number(low);
    if (fw.rules.some((rule) => rule.from === from && rule.port === port)) return "Skipping adding existing rule";
    fw.rules.push({ from, port });
    return "Rule added";
  }
  const bucket = "aurora-backup-paris";
  const endpoint = "https://s3-paris.aurora.local";
  function aws(S, args) {
    const value = (key) => args[args.indexOf(key) + 1];
    const [service, operation] = args;
    const L = S.L, repo = L.repo.cloud;
    const json = (object) => JSON.stringify(object, null, 2);
    if (!args.includes("--endpoint-url") || value("--endpoint-url") !== endpoint || !repo.online)
      fail("Could not connect to the endpoint URL: " + endpoint, 255);
    if (service === "s3" && operation === "ls") {
      if (args[2] !== "s3://" + bucket) fail("An error occurred (NoSuchBucket) when calling the ListObjectsV2 operation", 254);
      return L.points.filter((p) => p.repo === "cloud").map((p) =>
        B.date(p.time) + " " + p.size * 1024 ** 3 + " " + p.id + ".backup").join("\n");
    }
    if (service !== "s3api") fail("aws: error: invalid choice", 252);
    if (value("--bucket") !== bucket)
      fail("An error occurred (NoSuchBucket): The specified bucket does not exist", 254);
    const configuration = {
      ObjectLockEnabled: "Enabled",
      ...(repo.days ? { Rule: { DefaultRetention: { Mode: repo.mode.toUpperCase(), Days: repo.days } } } : {}),
    };
    switch (operation) {
      case "get-bucket-versioning":
        return json({ Status: "Enabled" });
      case "get-object-lock-configuration":
        return json({ ObjectLockConfiguration: configuration });
      case "put-object-lock-configuration": {
        let config;
        try { config = JSON.parse(value("--object-lock-configuration")); }
        catch { fail("Error parsing parameter '--object-lock-configuration': Invalid JSON", 252); }
        const rule = config?.Rule?.DefaultRetention;
        if (config?.ObjectLockEnabled !== "Enabled" ||
            (config.Rule && (!["COMPLIANCE", "GOVERNANCE"].includes(rule?.Mode) ||
              !Number.isInteger(rule.Days) || rule.Days <= 0 || rule.Days > 3650)))
          fail("An error occurred (InvalidRequest) when calling the PutObjectLockConfiguration operation", 254);
        const mode = rule?.Mode === "COMPLIANCE" ? "Compliance" : rule ? "Governance" : "Aucun";
        B.setRepo(L, "cloud", { mode, days: rule?.Days || 0 });
        return "";
      }
      case "list-object-versions":
        return json({ Versions: L.points.filter((p) => p.repo === "cloud").map((p) =>
          ({ Key: p.id + ".backup", VersionId: "v-" + p.id, IsLatest: true })) });
      case "get-object-retention": {
        const point = L.points.find((p) => p.repo === "cloud" && p.id + ".backup" === value("--key"));
        if (!point || (args.includes("--version-id") && value("--version-id") !== "v-" + point.id))
          fail("An error occurred (NoSuchVersion) when calling the GetObjectRetention operation", 254);
        return json({ Retention: point.until ? {
          Mode: point.mode.toUpperCase(), RetainUntilDate: B.date(point.until).replace(" ", "T") + ":00Z",
        } : {} });
      }
      default:
        fail("aws: error: invalid choice", 252);
    }
  }
  function command(S, words, input, admin = false) {
    let [cmd, ...args] = words,
      L = S.L,
      h = L.host;
    if (!cmd) return "";
    const flags = args
        .filter((x) => /^-[^-]/.test(x))
        .join("")
        .replace(/-/g, ""),
      rest = args.filter((x) => !x.startsWith("-")),
      has = (c) => flags.includes(c);
    const auth = () => {
      if (!admin) fail(cmd + ": Operation not permitted");
    };
    const option = (flag, d) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : d);
    const read = (path) => {
      const [, n] = access(S, path, admin, cmd);
      if (n.dir) fail(cmd + ": " + path + ": Is a directory");
      return n.body;
    };
    const data = (paths) => (paths.length ? paths.map(read).join("") : input);
    const lines = (str) => (str ? str.replace(/\n$/, "").split("\n") : []);
    const modify = (detail) => {
      B.entry(L, "repo01", detail);
      return "";
    };
    const path = rest[0];
    if (/^[A-Za-z_]\w*=/.test(cmd)) {
      let i = cmd.indexOf("=");
      S.vars[cmd.slice(0, i)] = cmd.slice(i + 1);
      return command(S, args, input, admin);
    }
    switch (cmd) {
      case "sudo":
        if (!args.length) fail("usage: sudo command [arg ...]");
        return command(S, args, input, true);
      case "help":
      case "man":
        return path
          ? manual[path] || "No manual entry for " + path
          : "Commandes disponibles · man COMMANDE\n" +
              Object.keys(manual).sort().join("  ") +
              "\nPipes |, redirections > >> < <<, &&, || et ; disponibles. Fichiers de travail dans ~ et /tmp.";
      case "history":
        return S.history
          .map((s, i) => "  " + (i + 1) + "  " + s)
          .slice(-(Number(path) || 100))
          .join("\n");
      case "true":
        return "";
      case "false":
        S.status = 1;
        return "";
      case "clear":
        S.clear = true;
        return "";
      case "pwd":
        return S.cwd;
      case "cd": {
        const [p, n] = access(S, path || home, admin, cmd);
        if (!n.dir) fail("bash: cd: " + path + ": Not a directory");
        if (!admin && p === root && h.mode === "700")
          fail("bash: cd: " + path + ": Permission denied");
        S.cwd = S.vars.PWD = p;
        return "";
      }
      case "echo":
        return args.slice(args[0] === "-n" ? 1 : 0).join(" ");
      case "printf": {
        let i = 1;
        return (args[0] || "").replace(/%[sd%]|\\[nt]/g, (m) =>
          m === "%%" ? "%" : m === "\\n" ? "\n" : m === "\\t" ? "\t" : args[i++] || "",
        );
      }
      case "export":
        for (let x of args) {
          let i = x.indexOf("=");
          if (i > 0) S.vars[x.slice(0, i)] = x.slice(i + 1);
        }
        return "";
      case "unset":
        for (let x of args) delete S.vars[x];
        return "";
      case "read":
        S.pending = { kind: "read", name: path || "REPLY", secret: has("s") };
        return "";
      case "hostname":
        return has("f") ? "repo01.aurora.local" : "repo01";
      case "whoami":
        return admin ? "root" : "quentin";
      case "id": {
        let user = path || (admin ? "root" : "quentin");
        if (!["root", "quentin", "vault"].includes(user) || (user === "vault" && h.vaultAccount === false))
          fail("id: '" + user + "': no such user");
        let id = user === "root" ? 0 : user === "vault" ? 990 : 1000;
        return has("u")
          ? String(id)
          : "uid=" +
              id +
              "(" +
              user +
              ") gid=" +
              id +
              "(" +
              user +
              ") groups=" +
              id +
              "(" +
              user +
              ")" +
              (id === 1000 ? ",27(sudo)" : "");
      }
      case "date": {
        const d = new Date(Date.UTC(2026, 11, 15, 12) + L.now * 60000);
        if (args.some((a) => a.startsWith("--iso-8601"))) return d.toISOString().slice(0, 19) + "+00:00";
        return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()] + " " + lsDate(L.now).slice(0, 6) + " " + d.toISOString().slice(11, 19) + " UTC 2026";
      }
      case "uptime":
        return (
          B.date(L.now).slice(-5) +
          " up " +
          (14 + Math.floor(L.now / 1440)) +
          " days, 1 user"
        );
      case "uname":
        return has("a")
          ? "Linux repo01 6.12.0-amd64 x86_64 GNU/Linux"
          : has("r")
            ? "6.12.0-amd64"
            : "Linux";
      case "aws":
        return aws(S, args);
      case "ufw":
        auth();
        return firewall(L, args);
      case "useradd":
        auth();
        if (rest.at(-1) !== "vault" || !has("r") || !has("U") || !option("-s"))
          fail("Usage: useradd -r -U -s SHELL vault", 2);
        if (h.vaultAccount !== false) fail("useradd: user 'vault' already exists", 9);
        h.vaultAccount = true;
        h.vaultShell = option("-s");
        h.vaultPasswordLocked = true;
        return modify("Compte système vault créé");
      case "passwd":
        auth();
        if (!has("l") || path !== "vault" || h.vaultAccount === false)
          fail("passwd: user '" + path + "' does not exist or option unsupported");
        h.vaultPasswordLocked = true;
        return "passwd: password changed.";
      case "xfs_info":
        if (!h.mounted || path !== root) fail("xfs_info: " + path + " is not a mounted XFS filesystem");
        return "meta-data=/dev/vdb1              isize=512    agcount=4\ndata     =                       bsize=4096\nnaming   =version 2              bsize=4096    ftype=1\nrealtime =none\n         =                       reflink=1";
      case "chattr": {
        auth();
        const [p, node] = access(S, args[1], admin, cmd);
        if (!["+i", "-i"].includes(args[0]) || !L.files[p] || !p.startsWith(root + "/") || !h.mounted)
          fail("chattr: Operation not supported while setting flags on " + p);
        node.immutable = args[0] === "+i";
        return "";
      }
      case "sha256sum": {
        if (!has("c")) return rest.map((file) => sha256(read(file)) + "  " + file).join("\n");
        const records = lines(read(path)).map((line) => /^([0-9a-f]{64}) [ *](.+)$/.exec(line)).filter(Boolean);
        if (!records.length) fail("sha256sum: " + path + ": no properly formatted checksum lines found");
        return records.map(([, digest, file]) => {
          const node = filesystem(L)[resolve(S, file)];
          if (!node || node.dir || sha256(read(file)) !== digest) {
            S.status = 1;
            return file + ": FAILED" + (!node || node.dir ? " open or read" : "");
          }
          return file + ": OK";
        }).join("\n");
      }
      case "tar":
        return archive(S, args, admin);
      case "cmp":
        if (rest.length !== 2) fail("cmp: missing operand", 2);
        if (read(rest[0]) !== read(rest[1])) {
          S.status = 1;
          return rest.join(" ") + " differ";
        }
        return "";
      case "systemctl":
        return system(S, args, admin);
      case "timedatectl":
        if (path === "set-ntp") {
          auth();
          if (!["true", "false", "yes", "no", "1", "0"].includes(rest[1]))
            fail("Failed to parse boolean argument");
          h.sync = ["1", "true", "yes"].includes(rest[1]);
          return modify("NTP " + h.sync);
        }
        return (
          "Universal time: " +
          B.date(L.now) +
          " UTC\nSystem clock synchronized: " +
          (h.sync ? "yes" : "no") +
          "\nNTP service: " +
          (h.sync ? "active" : "inactive")
        );
      case "journalctl": {
        let unit = option("-u", "").replace(/\.service$/, "");
        return (
          L.ev
            .filter(
              (e) =>
                !unit ||
                (unit === "veeamtransport" && agentEvent(L, e)) ||
                e.detail.includes(unit + ".service"),
            )
            .slice(0, +option("-n", 100))
            .reverse()
            .map((e) => journalDate(e.time) + " repo01 " + (e.category === "systemd" ? "systemd[1]: " + e.detail : "veeamtransport[1187]: " + agentLine(L, e)))
            .join("\n") || "-- No entries --"
        );
      }
      case "ss": {
        const sockets = [
          ...(h.ssh ? [["0.0.0.0:22", "sshd", 612]] : []),
          ...(h.service ? [["0.0.0.0:6162", "veeamtransport", 1187]] : []),
        ];
        const pad = (x, n) => String(x).padEnd(n);
        return [pad("State", 7) + pad("Recv-Q", 7) + pad("Send-Q", 7) + pad("Local Address:Port", 20) + pad("Peer Address:Port", 18) + (has("p") ? "Process" : ""),
          ...sockets.map(([addr, name, pid]) => pad("LISTEN", 7) + pad(0, 7) + pad(128, 7) + pad(addr, 20) + pad("0.0.0.0:*", 18) +
            (has("p") ? (admin ? 'users:(("' + name + '",pid=' + pid + ',fd=3))' : "") : "")),
        ].join("\n");
      }
      case "ip":
        return path === "route"
          ? "10.40.8.0/24 dev ens18 proto kernel scope link src 10.40.8.12"
          : "1: lo: <LOOPBACK,UP>\n    inet 127.0.0.1/8\n2: ens18: <BROADCAST,MULTICAST,UP>\n    inet 10.40.8.12/24";
      case "lsblk":
        return (
          "NAME   FSTYPE SIZE MOUNTPOINTS\nvda           32G\n└─vda1 ext4   32G /\nvdb           " +
          L.repo.local.limit +
          "G\n└─vdb1 xfs    " +
          L.repo.local.limit +
          "G " +
          (h.mounted ? root : "")
        );
      case "findmnt":
        if (path && (path !== root || !h.mounted)) { S.status = 1; return ""; }
        return [["TARGET", "SOURCE", "FSTYPE", "OPTIONS"], ...(!path ? [["/", "/dev/vda1", "ext4", "rw,relatime"]] : []),
          ...(h.mounted ? [[root, "/dev/vdb1", "xfs", "rw,nosuid,nodev,noexec,relatime,attr2,inode64,logbufs=8,logbsize=32k,noquota"]] : [])]
          .map((r) => r[0].padEnd(11) + r[1].padEnd(10) + r[2].padEnd(7) + r[3]).join("\n");
      case "mount":
      case "umount":
        if (!path && cmd === "mount") return read("/proc/mounts");
        auth();
        if (path !== root) fail(cmd + ": " + path + ": not in /etc/fstab");
        if (cmd === "umount" && h.service) fail("umount: /srv/vault: target is busy.");
        h.mounted = cmd === "mount";
        return modify(cmd + " " + root);
      case "df": {
        const used = B.used(L, "local"), size = L.repo.local.limit, T = has("T");
        const fmt = (g) => (has("h") ? (g >= 1024 ? (g / 1024).toFixed(1) + "T" : g + "G") : String(g * 1048576));
        const rows = [["Filesystem", ...(T ? ["Type"] : []), has("h") ? "Size" : "1K-blocks", "Used", "Avail", "Use%", "Mounted on"],
          h.mounted && (!path || path.startsWith(root))
            ? ["/dev/vdb1", ...(T ? ["xfs"] : []), fmt(size), fmt(used), fmt(size - used), Math.ceil((100 * used) / size) + "%", root]
            : ["/dev/vda1", ...(T ? ["ext4"] : []), fmt(32), fmt(8), fmt(24), "25%", "/"]];
        const w = rows[0].map((_, i) => Math.max(...rows.map((r) => String(r[i]).length)));
        return rows.map((r) => r.map((x, i) => (i === 0 || i === r.length - 1 || (T && i === 1) ? String(x).padEnd(w[i]) : String(x).padStart(w[i]))).join(" ").trimEnd()).join("\n");
      }
      case "chmod":
      case "chown":
      case "chgrp": {
        if (rest.length < 2) fail(cmd + ": missing operand");
        const [p, n] = access(S, rest[1], admin, cmd);
        if (n.immutable) fail(cmd + ": Operation not permitted");
        if (!admin && (cmd !== "chmod" || n.owner !== "quentin")) auth();
        if (p !== root && !L.files[p]) fail(cmd + ": Read-only file system");
        const target = p === root ? h : n;
        if (cmd === "chmod") {
          if (!/^0?[0-7]{3}$/.test(path)) fail("chmod: invalid mode: '" + path + "'");
          target.mode = path.slice(-3);
        } else {
          let [owner, group] = cmd === "chgrp" ? ["", path] : path.split(":");
          if ([owner, group].some((x) => x && (!["vault", "quentin", "root"].includes(x) || (x === "vault" && h.vaultAccount === false))))
            fail(cmd + ": invalid user or group");
          if (owner) target.owner = owner;
          if (group) target.group = group;
        }
        return modify(cmd + " " + path + " " + p);
      }
      case "stat": {
        const fmt = option("-c", ""),
          [p, n] = access(S, rest.at(-1), admin, cmd);
        const vars = {
          "%n": p,
          "%U": n.owner,
          "%G": n.group,
          "%a": n.mode,
          "%A": permissions(n),
          "%s": n.size || 4096,
        };
        return fmt
          ? fmt.replace(/%[nUGaAs]/g, (v) => vars[v])
          : "  File: " +
              p +
              "\n  Size: " +
              vars["%s"] +
              "\nAccess: (0" +
              n.mode +
              "/" +
              permissions(n) +
              ") Uid: " +
              n.owner +
              " Gid: " +
              n.group;
      }
      case "ls":
      case "find":
      case "du":
      case "lsattr": {
        const [p, n, fs] = access(S, path || ".", admin, cmd);
        if (p === root && !admin && h.mode === "700" && !(cmd === "ls" && has("d")))
          fail(cmd + ": " + p + ": Permission denied");
        let list = Object.keys(fs)
          .filter(
            (k) =>
              k !== p &&
              (cmd === "ls" || cmd === "lsattr"
                ? dirname(k) === p
                : k.startsWith(p === "/" ? "/" : p + "/")),
          )
          .sort();
        if (!n.dir || (cmd === "ls" && has("d"))) list = [p];
        if (cmd === "du") {
          let bytes = list.reduce((s, k) => s + (fs[k].size || 0), 0);
          return (
            (has("h") ? (bytes / 1024 ** 3).toFixed(1) + "G" : Math.ceil(bytes / 1024)) +
            "\t" +
            p
          );
        }
        if (cmd === "find") {
          let name = option("-name", "*"),
            type = option("-type", "");
          const re = new RegExp(
            "^" +
              name
                .split("*")
                .map((x) => x.replace(/[^\w-]/g, "\\$&"))
                .join(".*") +
              "$",
          );
          return [...new Set([p, ...list])]
            .filter(
              (k) => re.test(basename(k)) && (!type || (fs[k].dir ? "d" : "f") === type),
            )
            .join("\n");
        }
        if (cmd === "lsattr")
          return list
            .map((k) => (fs[k].immutable ? "----i---------" : "--------------") + " " + k)
            .join("\n");
        const shown = list.filter((k) => has("a") || !basename(k).startsWith("."));
        if (!has("l")) return shown.map(basename).join("  ");
        const human = (n) => n >= 1024 ** 3 ? Math.round(n / 1024 ** 3) + "G" : n >= 1024 ** 2 ? Math.round(n / 1024 ** 2) + "M" : n >= 1024 ? Math.round(n / 1024) + "K" : String(n);
        const rows = shown.map((k) => {
          const f = fs[k], size = f.dir ? 4096 : f.size || 0;
          return [permissions(f), f.dir ? 2 : 1, f.owner, f.group, has("h") ? human(size) : String(size), lsDate(f.time ?? L.now), basename(k)];
        });
        const width = (i) => Math.max(0, ...rows.map((r) => String(r[i]).length));
        const total = Math.ceil(shown.reduce((n, k) => n + (fs[k].dir ? 4096 : fs[k].size || 0), 0) / 1024);
        return (n.dir && !(cmd === "ls" && has("d")) ? "total " + (has("h") ? human(total * 1024) : total) + "\n" : "") +
          rows.map((r) => [r[0], String(r[1]).padStart(width(1)), r[2].padEnd(width(2)), r[3].padEnd(width(3)), r[4].padStart(width(4)), r[5], r[6]].join(" ")).join("\n");
      }
      case "mkdir":
      case "touch":
        if (!path) fail(cmd + ": missing operand");
        for (const operand of rest) {
          if (cmd === "mkdir" && has("p")) {
            let current = "";
            for (const part of resolve(S, operand).slice(1).split("/")) {
              current += "/" + part;
              const node = filesystem(L)[current];
              if (node && !node.dir) fail("mkdir: cannot create directory '" + current + "': File exists");
              if (!node) write(S, current, "", false, admin, true);
            }
          } else write(S, operand, "", true, admin, cmd === "mkdir");
        }
        return "";
      case "tee":
        for (const file of rest) write(S, file, input, has("a"), admin);
        return input;
      case "cp":
      case "mv":
      case "rm": {
        if (!path) fail(cmd + ": missing operand");
        const p = resolve(S, path);
        if (cmd !== "cp" && L.files[p]?.immutable)
          fail(cmd + ": cannot " + (cmd === "rm" ? "remove" : "move") + " '" + path + "': Operation not permitted");
        if (cmd !== "cp" && !L.files[p]) {
          if (cmd === "rm" && has("f") && !filesystem(L)[p]) return "";
          fail(cmd + ": " + path + ": Operation not permitted");
        }
        if (cmd !== "rm") {
          if (!rest[1]) fail(cmd + ": missing destination");
          write(S, rest[1], read(path), false, admin);
        }
        if (cmd !== "cp") delete L.files[p];
        return "";
      }
      case "cat":
        return has("n")
          ? lines(data(rest))
              .map((l, i) => i + 1 + "\t" + l)
              .join("\n")
          : data(rest);
      case "head":
      case "tail": {
        let count = +option("-n", 10),
          src = lines(data(args.includes("-n") ? rest.slice(1) : rest));
        if (!Number.isInteger(count) || count < 0)
          fail(cmd + ": invalid number of lines");
        return (
          cmd === "head" ? src.slice(0, count) : count ? src.slice(-count) : []
        ).join("\n");
      }
      case "wc": {
        const txt = data(rest),
          parts = [];
        if (!flags || has("l")) parts.push((txt.match(/\n/g) || []).length);
        if (!flags || has("w")) parts.push((txt.match(/\S+/g) || []).length);
        if (!flags || has("c"))
          parts.push(encodeURIComponent(txt).replace(/%../g, "x").length);
        return parts.join(" ") + (path ? " " + path : "");
      }
      case "grep": {
        if (path == null) fail("Usage: grep [OPTION]... PATTERNS [FILE]...", 2);
        let pattern = has("F") ? path.replace(/[^\w ]/g, "\\$&") : path;
        if (pattern.length > 180 || /\)[+*{]/.test(pattern))
          fail("grep: unsupported pattern", 2);
        let regex = new RegExp(pattern, has("i") ? "i" : "");
        let rows = lines(data(rest.slice(1)))
          .map((v, i) => ({ v, i }))
          .filter((x) => regex.test(x.v) !== has("v"));
        if (!rows.length) S.status = 1;
        return has("c")
          ? String(rows.length)
          : rows.map((x) => (has("n") ? x.i + 1 + ":" : "") + x.v).join("\n");
      }
      case "sort": {
        let a = lines(data(rest)).sort(
          has("n") ? (a, b) => parseFloat(a) - parseFloat(b) : undefined,
        );
        if (has("r")) a.reverse();
        return (has("u") ? [...new Set(a)] : a).join("\n");
      }
      case "uniq": {
        let groups = [];
        for (let s of lines(data(rest)))
          if (groups.at(-1)?.s === s) groups.at(-1).n++;
          else groups.push({ s, n: 1 });
        return groups.map((x) => (has("c") ? x.n + " " : "") + x.s).join("\n");
      }
      case "cut": {
        let delim = option("-d", "\t"),
          keys = option("-f", "1").split(",").map(Number);
        return lines(input)
          .map((l) => keys.map((k) => l.split(delim)[k - 1] ?? "").join(delim))
          .join("\n");
      }
      case "tr":
        if (args[0] === "a-z" && args[1] === "A-Z") return input.toUpperCase();
        if (args[0] === "A-Z" && args[1] === "a-z") return input.toLowerCase();
        return input
          .split("")
          .map((c) => {
            let i = args[0].indexOf(c);
            return i < 0 ? c : args[1][i] || "";
          })
          .join("");
      default:
        fail("bash: " + cmd + ": command not found", 127);
    }
  }

  function complete(S, line) {
    const m = line.match(/[^\s|;&]*$/),
      prefix = m[0],
      start = line.slice(0, m.index);
    let words = start.split(/[|;&]/).pop().trim().split(/\s+/).filter(Boolean);
    if (words[0] === "sudo") words.shift();
    let choices = [];
    if (!words.length || ["man", "help"].includes(words[0]))
      choices = Object.keys(manual);
    else if (words[0] === "systemctl")
      choices =
        words.length === 1
          ? "status is-active is-enabled start stop restart enable disable list-units".split(
              " ",
            )
          : ["veeamtransport", "ssh", "systemd-timesyncd"];
    else {
      const base = prefix.slice(0, prefix.lastIndexOf("/") + 1),
        dir = resolve(S, base || ".");
      choices = Object.entries(filesystem(S.L))
        .filter(
          ([p, n]) => p !== "/" && dirname(p) === dir && (words[0] !== "cd" || n.dir),
        )
        .map(([p, n]) => base + basename(p) + (n.dir ? "/" : ""));
    }
    const matches = choices.filter((x) => x.startsWith(prefix));
    if (!matches.length) return null;
    let common = matches[0];
    while (!matches.every((x) => x.startsWith(common))) common = common.slice(0, -1);
    return start + common + (matches.length === 1 && !common.endsWith("/") ? " " : "");
  }
  function execute(S, line) {
    try {
      if (S.pending) {
        const p = S.pending;
        if (p.kind === "read") {
          S.vars[p.name] = line;
          S.pending = null;
          return { out: "" };
        }
        if (line !== p.end) {
          p.body += (p.literal ? line : expand(S, line)) + "\n";
          if (p.body.length > 65536) {
            S.pending = null;
            fail("bash: here-document too large");
          }
          return { ask: "> " };
        }
        S.pending = null;
        return pipeline(S, p.tokens, p.body);
      }
      S.history.push(line);
      const tokens = lex(line),
        index = tokens.findIndex((t) => t.op === "<<");
      if (index >= 0) {
        const end = tokens[index + 1]?.word;
        if (!end) fail("bash: syntax error near unexpected token newline", 2);
        tokens.splice(index, 2);
        S.pending = {
          kind: "document",
          end,
          tokens,
          body: "",
          literal: /<<\s*['"]/.test(line),
        };
        return { ask: "> " };
      }
      return pipeline(S, tokens, "");
    } catch (e) {
      S.status = e.code || 2;
      return { out: e.message };
    }
  }
  function pipeline(S, tokens, stdin) {
    const output = [];
    let gate = ";",
      pipe = [],
      part = [];
    function executeGroup() {
      if (!part.length) fail("bash: syntax error near unexpected token", 2);
      pipe.push(part);
      part = [];
      if (!((gate === "&&" && S.status !== 0) || (gate === "||" && S.status === 0))) {
        let input = stdin;
        for (const chunk of pipe) {
          const args = [];
          let dest = "",
            append = false,
            merge = false;
          for (let i = 0; i < chunk.length; i++) {
            const t = chunk[i];
            if (!t.op) {
              args.push(expand(S, t.word));
              continue;
            }
            if (t.op === "2>&1") {
              merge = true;
              continue;
            }
            const target = chunk[++i];
            if (!target || target.op)
              fail("bash: syntax error near unexpected token newline", 2);
            const path = expand(S, target.word);
            if (t.op === "<") {
              const [, node] = access(S, path, false, "bash");
              if (node.dir) fail("bash: " + path + ": Is a directory");
              input = node.body;
            } else {
              dest = path;
              append = t.op === ">>";
            }
          }
          S.status = 0;
          let stdout = "";
          try {
            stdout = command(S, args, input) || "";
          } catch (e) {
            S.status = e.code || 1;
            if (merge) stdout = e.message;
            else output.push(e.message);
          }
          input =
            stdout +
            (stdout &&
            !stdout.endsWith("\n") &&
            !(args[0] === "echo" && args[1] === "-n") &&
            args[0] !== "printf"
              ? "\n"
              : "");
          if (dest) {
            write(S, dest, input, append, false);
            input = "";
          }
        }
        if (input) output.push(input.replace(/\n$/, ""));
      }
      pipe = [];
      stdin = "";
    }
    for (const t of tokens) {
      if (t.op === "|") {
        if (!part.length) fail("bash: unexpected |", 2);
        pipe.push(part);
        part = [];
      } else if ([";", "&&", "||"].includes(t.op)) {
        executeGroup();
        gate = t.op;
      } else part.push(t);
    }
    if (part.length || pipe.length) executeGroup();
    else if (gate !== ";") fail("bash: unexpected end of input", 2);
    const result = { out: output.join("\n") };
    if (S.clear) {
      result.clear = true;
      S.clear = false;
    }
    if (S.pending) {
      result.ask = "> ";
      result.secret = S.pending.secret;
    }
    return result;
  }
  // ---------------------------------------------------------------- vbr01 · PowerShell 7 + module Veeam
  // Serveur Veeam Backup & Replication (Windows Server 2022, culture fr-FR). Seules des cmdlets réelles
  // du module Veeam.Backup.PowerShell, de SecretManagement et la CLI AWS sont interprétées.
  const VALIDATOR = "C:\\Program Files\\Veeam\\Backup and Replication\\Backup";
  const psHome = "C:\\Users\\quentin";
  const VAULT = "SequestreAurora";
  const repoType = { local: "LinuxLocal (Hardened)", cloud: "AmazonS3Compatible", tape: "Tape" };
  const repoPath = { local: "/srv/vault", cloud: "aurora-backup-paris/veeam", tape: "Ondalis · ONDA01L9" };
  const psDate = (t) => {
    const d = new Date(Date.UTC(2026, 11, 15, 12) + t * 60000).toISOString();
    return d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) + " " + d.slice(11, 19);
  };
  const psFail = (cmd, msg) => fail((cmd ? cmd + ": " : "") + msg, 1);
  const jobLabel = (id) => B.sources[id].job;
  const copyLabel = (L, id) => B.backupName(L, id, L.jobs[id].copy || "cloud");
  const tapeJobName = "TJ-FICHIERS01-Ondalis";
  const backupName = (L, job, repo) => B.backupName(L, job, repo);
  function backups(L) {
    const seen = [];
    for (const p of L.points.slice().reverse())
      if (!seen.some((b) => b.job === p.job && b.repo === p.repo)) seen.push({ T: "backup", job: p.job, repo: p.repo });
    return seen;
  }
  const wildcard = (pattern) => new RegExp("^" + String(pattern).split("*").map((x) => x.replace(/[^\w]/g, "\\$&")).join(".*") + "$", "i");
  function table(rows, cols) {
    if (!rows.length) return "";
    const cells = rows.map((r) => cols.map(([, f]) => String(f(r) ?? "")));
    const width = cols.map(([h], i) => Math.max(h.length, ...cells.map((c) => c[i].length)));
    const line = (xs) => xs.map((x, i) => (i === xs.length - 1 ? x : x.padEnd(width[i]))).join(" ").trimEnd();
    return "\n" + [line(cols.map(([h]) => h)), line(cols.map(([h]) => "-".repeat(h.length))), ...cells.map(line)].join("\n") + "\n";
  }
  function listView(rows, props) {
    const w = Math.max(...props.map(([h]) => h.length));
    return "\n" + rows.map((r) => props.map(([h, f]) => h.padEnd(w) + " : " + (f(r) ?? "")).join("\n")).join("\n\n") + "\n";
  }
  function lastRun(L, id) { return L.runs.find((r) => r.job === id); }
  const result = (r) => !r ? "None" : r.status === "OK" ? "Success" : r.status === "Partiel" ? "Warning" : "Failed";
  // Vues par défaut (Format-Table) de chaque type d'objet
  const views = {
    job: [["Job Name", (o, L) => jobLabel(o.id)], ["Type", (o) => ["mail", "entra"].includes(o.id) ? "Cloud Backup" : "VMware Backup"], ["State", () => "Stopped"], ["Last Result", (o, L) => result(lastRun(L, o.id))], ["Description", (o, L) => (L.jobs[o.id].enabled ? "" : "[Disabled] ") + B.sources[o.id].label]],
    copyjob: [["Name", (o, L) => copyLabel(L, o.id)], ["Mode", () => "Immediate"], ["Source", (o) => jobLabel(o.id)], ["Target", (o, L) => L.repo[L.jobs[o.id].copy]?.label]],
    tapejob: [["Name", () => tapeJobName], ["Type", () => "BackupToTape"], ["Source", () => jobLabel("files")], ["Media Pool", () => "Ondalis-Hebdo"]],
    repo: [["Name", (o, L) => L.repo[o.id].label], ["Type", (o) => repoType[o.id]], ["Host", (o) => o.id === "local" ? "repo01.aurora.local" : o.id === "cloud" ? "s3-paris.aurora.local" : "vbr01"], ["FriendlyPath", (o) => repoPath[o.id]], ["Description", (o, L) => L.repo[o.id].online ? "" : "Unavailable"]],
    backup: [["Job Name", (o, L) => backupName(L, o.job, o.repo)], ["Type", (o) => o.repo === "tape" ? "Tape" : o.job === "mail" || o.job === "entra" ? "Cloud" : "VMware Backup"], ["Creation Time", (o, L) => psDate(L.points.filter((p) => p.job === o.job && p.repo === o.repo).pop()?.time ?? 0)], ["VM count", () => 1]],
    rp: [["VM Name", (o, L) => B.sources[B.getPoint(L, o.id).job].label.split(" ")[0]], ["Creation Time", (o, L) => psDate(B.getPoint(L, o.id).time)], ["Type", (o, L) => B.getPoint(L, o.id).full ? "Full" : "Increment"], ["Id", (o) => o.id]],
    key: [["Description", (o) => o.id], ["ModificationDate", (o, L) => psDate(L.key.versions[o.id].created ?? -43200)], ["Active", (o, L) => o.id === L.key.active ? "True" : "False"]],
    session: [["Job Name", (o) => o.name], ["State", () => "Stopped"], ["Start Time", (o) => psDate(o.r.time)], ["End Time", (o) => psDate(o.r.time)], ["Result", (o) => result(o.r)]],
    tape: [["Name", () => "ONDA01L9"], ["Barcode", () => "ONDA01L9"], ["Location", (o, L) => L.repo.tape.online ? "Slot 3 (MSL-Ondalis)" : "Vault: Ondalis"], ["MediaPool", () => "Ondalis-Hebdo"], ["Free", (o, L) => Math.max(0, L.repo.tape.limit - B.used(L, "tape")) + " GB"]],
    lib: [["Name", () => "MSL-Ondalis"], ["Type", () => "Automated"], ["State", () => "Online"], ["Drives", () => 1], ["Slots", () => 24]],
    vault: [["Name", () => VAULT], ["ModuleName", () => "SecretManagement.KeePass"], ["IsDefaultVault", () => "False"]],
    secretinfo: [["Name", (o) => o.id], ["Type", () => "SecureString"], ["VaultName", () => VAULT]],
    secure: [["", () => "System.Security.SecureString"]],
    opts: null, vss: null, text: null,
  };
  function render(S, items, mode) {
    const L = S.L;
    if (!items.length) return "";
    if (items.every((x) => typeof x !== "object" || x === null || x.T === "text"))
      return items.map((x) => (x && x.T === "text" ? x.v : x === true ? "True" : x === false ? "False" : String(x ?? ""))).join("\n");
    if (items[0].T === "secure") return items.map(() => "System.Security.SecureString").join("\n");
    if (["opts", "vss"].includes(items[0].T) || mode === "list") return listView(items, props(items[0]).map(([h, f]) => [h, (o) => fmtValue(f(o, L))]));
    const v = views[items[0].T];
    return table(items, v.map(([h, f]) => [h, (o) => f(o, L)]));
  }
  const fmtValue = (v) => (v === true ? "True" : v === false ? "False" : v && typeof v === "object" ? "{" + Object.entries(v).map(([k, x]) => k + "=" + x).join("; ") + "}" : v);
  function props(o) {
    if (o.T === "opts") return [["BackupStorageOptions", (x) => x.BackupStorageOptions], ["GenerationPolicy", (x) => x.GenerationPolicy]];
    if (o.T === "vss") return [["Enabled", (x) => x.Enabled], ["GuestFSIndexingType", () => "None"], ["SqlBackupOptions", (x) => x.SqlBackupOptions]];
    if (o.T === "job") return [["Name", (x) => jobLabel(x.id)], ["JobType", () => "Backup"], ["Description", (x) => B.sources[x.id].label], ["IsScheduleEnabled", (x, L) => L.jobs[x.id].enabled], ["TargetRepository", (x, L) => L.repo[L.jobs[x.id].repo].label], ["ScheduleOptions", (x, L) => L.jobs[x.id].interval === 1440 ? "Daily at 22:00" : "Periodically every " + L.jobs[x.id].interval + " minutes"], ["NextRun", (x, L) => L.jobs[x.id].enabled ? psDate(L.jobs[x.id].next) : ""], ["EncryptionEnabled", (x, L) => L.jobs[x.id].crypto], ["ChangeTracking", (x, L) => L.jobs[x.id].cbt], ["ApplicationAware", (x, L) => L.jobs[x.id].method !== "Crash"], ["Algorithm", (x, L) => L.jobs[x.id].mode === "Complète" ? "Incremental (active full every run)" : L.jobs[x.id].mode === "Incrémentale" ? "Incremental" : L.jobs[x.id].mode]];
    if (o.T === "repo") return [["Name", (x, L) => L.repo[x.id].label], ["Type", (x) => repoType[x.id]], ["FriendlyPath", (x) => repoPath[x.id]], ["IsImmutabilityEnabled", (x, L) => L.repo[x.id].mode !== "Aucun"], ["ImmutabilityPeriod", (x, L) => L.repo[x.id].days], ["ImmutabilityMode", (x, L) => x.id === "cloud" ? L.repo.cloud.mode : x.id === "local" ? "RepositorySettings" : ""], ["IsUnavailable", (x, L) => !B.ready(L, x.id)], ["CapacityGB", (x, L) => L.repo[x.id].limit], ["FreeSpaceGB", (x, L) => L.repo[x.id].limit - B.used(L, x.id)]];
    if (o.T === "rp") return [["Name", (x, L) => B.sources[B.getPoint(L, x.id).job].label.split(" ")[0]], ["Id", (x) => x.id], ["CreationTime", (x, L) => psDate(B.getPoint(L, x.id).time)], ["Type", (x, L) => B.getPoint(L, x.id).full ? "Full" : "Increment"], ["IsConsistent", (x, L) => B.getPoint(L, x.id).consistent], ["IsCorrupted", (x, L) => !!B.reason(L, B.getPoint(L, x.id))], ["EncryptionKey", (x, L) => B.getPoint(L, x.id).key || ""], ["ImmutableTillUtc", (x, L) => B.getPoint(L, x.id).until ? psDate(B.getPoint(L, x.id).until) : ""], ["MalwareStatus", (x, L) => ({ "Sans détection": "Clean", Alerte: "Infected", "À analyser": "NotScanned" })[B.getPoint(L, x.id).scan]]];
    const v = views[o.T] || [];
    return v.map(([h, f]) => [h, f]);
  }
  // ---- analyse lexicale PowerShell (chaînes, variables, paramètres, sous-expressions)
  function psLex(line) {
    const out = [];
    let i = 0;
    while (i < line.length) {
      const c = line[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "#") break;
      if (c === "'" || c === '"') {
        let j = i + 1, v = "";
        while (j < line.length && line[j] !== c) { if (c === '"' && line[j] === "`" && j + 1 < line.length) j++; v += line[j++]; }
        if (j >= line.length) fail("ParserError: The string is missing the terminator: " + c + ".", 1);
        out.push({ s: v, q: c }); i = j + 1; continue;
      }
      if (c === "(") {
        let depth = 0, j = i;
        for (; j < line.length; j++) { if (line[j] === "(") depth++; else if (line[j] === ")" && !--depth) break; }
        if (j >= line.length) fail("ParserError: Missing closing ')' in expression.", 1);
        out.push({ sub: line.slice(i + 1, j) }); i = j + 1; continue;
      }
      if ("|;=,".includes(c)) { out.push({ op: c }); i++; continue; }
      let j = i;
      while (j < line.length && !/[\s|;=,()'"]/.test(line[j])) j++;
      // /backup:"Nom" : argument natif avec guillemets collés
      if (line[j] === '"' && /:$/.test(line.slice(i, j))) {
        let k = j + 1; while (k < line.length && line[k] !== '"') k++;
        out.push({ w: line.slice(i, j) + line.slice(j + 1, k) }); i = k + 1; continue;
      }
      out.push({ w: line.slice(i, j) }); i = j;
    }
    return out;
  }
  function value(S, t) {
    if (t.sub !== undefined) { const r = psPipeline(S, psLex(t.sub)); return r.length === 1 ? r[0] : r; }
    if (t.q === '"') return t.s.replace(/\$(\w+)/g, (_, n) => { const v = S.vars[n.toLowerCase()]; return v && typeof v === "object" ? "" : v ?? ""; });
    if (t.q) return t.s;
    const w = t.w;
    if (/^\$true$/i.test(w)) return true;
    if (/^\$false$/i.test(w)) return false;
    if (/^\$null$/i.test(w)) return null;
    if (w.startsWith("$")) {
      const [name, ...path] = w.slice(1).split(".");
      if (!Object.hasOwn(S.vars, name.toLowerCase())) return null;
      let v = S.vars[name.toLowerCase()];
      for (const p of path) {
        if (v == null) return null;
        if (v.T && v.T !== "opts" && v.T !== "vss") { const pr = props(v).find(([h]) => h.toLowerCase() === p.toLowerCase()); v = pr ? pr[1](v, S.L) : null; }
        else { const k = Object.keys(v).find((x) => x.toLowerCase() === p.toLowerCase()); v = k ? v[k] : null; }
      }
      return v;
    }
    if (/^-?\d+$/.test(w)) return Number(w);
    return w;
  }
  // ---- cmdlets
  const known = {
    "Get-VBRJob": ["Name"], "Get-VBRTapeJob": ["Name"], "Get-VBRBackupCopyJob": ["Name"],
    "Enable-VBRJob": ["Job"], "Disable-VBRJob": ["Job"], "Start-VBRJob": ["Job", "FullBackup", "RunAsync"],
    "Enable-VBRJobSchedule": ["Job"], "Disable-VBRJobSchedule": ["Job"],
    "Set-VBRJobSchedule": ["Job", "Daily", "At", "DailyKind", "Periodicaly", "FullPeriod", "PeriodicallyKind"],
    "Set-VBRJobAdvancedStorageOptions": ["Job", "EnableEncryption", "EncryptionKey", "CompressionLevel", "EnableDeduplication"],
    "Set-VBRJobAdvancedBackupOptions": ["Job", "Algorithm"],
    "Set-VBRJobAdvancedViOptions": ["Job", "EnableChangeTracking", "UseChangeTracking"],
    "Enable-VBRJobVSSIntegration": ["Job"], "Disable-VBRJobVSSIntegration": ["Job"],
    "Get-VBRJobVSSOptions": ["Job"], "Set-VBRJobVssOptions": ["Job", "Options"],
    "Get-VBRJobOptions": ["Job"], "Set-VBRJobOptions": ["Job", "Options"],
    "Add-VBRBackupCopyJob": ["Name", "Mode", "BackupJob", "TargetRepository", "Description"],
    "Get-VBRBackupRepository": ["Name"], "Get-VBRObjectStorageRepository": ["Name"],
    "Set-VBRBackupRepository": ["Repository", "EnableBackupImmutability", "ImmutabilityPeriod", "Force"],
    "Get-VBRBackup": ["Name"], "Get-VBRRestorePoint": ["Backup", "Name"],
    "Copy-VBRBackup": ["Backup", "Repository", "RunAsync", "Force"],
    "Start-VBRScanBackup": ["Object", "RestorePoint", "ScanMode", "EnableAntivirusScan", "EnableYARAScan", "YARARule", "RunAsync"],
    "Get-VBRBackupSession": ["Name"],
    "Get-VBREncryptionKey": ["Description"], "Add-VBREncryptionKey": ["Password", "Description"],
    "Get-VBRTapeLibrary": ["Name"], "Get-VBRTapeMedium": ["Name"], "Import-VBRTapeMedium": ["Library", "Wait"],
    "Export-VBRTapeMedium": ["Medium", "Wait"], "Start-VBRTapeInventory": ["Library", "Medium", "Wait"],
    "Get-SecretVault": ["Name"], "Get-SecretInfo": ["Vault", "Name"], "Set-Secret": ["Name", "Vault", "SecureStringSecret", "Secret"],
    "Get-Secret": ["Name", "Vault", "AsPlainText"], "Read-Host": ["Prompt", "AsSecureString"],
    "Start-Sleep": ["Seconds", "Minutes", "s"], "Get-Date": ["Format", "AsUTC"],
    "Format-List": ["Property"], "Format-Table": ["Property", "AutoSize"], "Select-Object": ["First", "Last", "Property"],
    "Measure-Object": [], "Out-Null": [], "Write-Output": ["InputObject"], "Write-Host": ["Object"],
    "Get-Command": ["Module", "Name", "Noun"], "Get-Help": ["Name"], "Get-Module": ["ListAvailable"],
    "Set-Location": ["Path"], "Get-Location": [], "Get-ChildItem": ["Path"], "Clear-Host": [], "Get-History": [],
  };
  const alias = { cd: "Set-Location", sl: "Set-Location", pwd: "Get-Location", gl: "Get-Location", dir: "Get-ChildItem", ls: "Get-ChildItem", gci: "Get-ChildItem", cls: "Clear-Host", clear: "Clear-Host", fl: "Format-List", ft: "Format-Table", select: "Select-Object", echo: "Write-Output", write: "Write-Output", sleep: "Start-Sleep", measure: "Measure-Object", h: "Get-History", history: "Get-History", gcm: "Get-Command", help: "Get-Help", man: "Get-Help" };
  const synopsis = {
    "Get-VBRJob": "Returns jobs configured in Veeam Backup & Replication.", "Start-VBRJob": "Starts a job (use -FullBackup for an active full).",
    "Set-VBRJobSchedule": "Sets schedule: -Daily -At \"22:00\" | -Periodicaly -FullPeriod <n> -PeriodicallyKind Minutes|Hours.",
    "Set-VBRBackupRepository": "Modifies a backup repository (-EnableBackupImmutability -ImmutabilityPeriod 7..9999).",
    "Start-VBRScanBackup": "Starts a malware scan of backups: -Object <backup> -ScanMode MostRecent -EnableAntivirusScan.",
    "Add-VBRBackupCopyJob": "Creates a backup copy job: -Name -Mode Immediate -BackupJob <job> -TargetRepository <repo>.",
    "Copy-VBRBackup": "Copies a backup to another repository: -Backup <backup> -Repository <repo>.",
    "Set-VBRJobOptions": "Applies options returned by Get-VBRJobOptions (retention, GFS).",
    "Set-VBRJobVssOptions": "Applies guest processing options returned by Get-VBRJobVSSOptions.",
    "Start-Sleep": "Suspends the activity. Dans le laboratoire, l'attente fait avancer l'horloge simulée.",
  };
  function bind(cmd, toks, S) {
    const allowed = known[cmd];
    const named = {}, positional = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.w && /^-[A-Za-z]/.test(t.w) && !/^-?\d/.test(t.w)) {
        let [name, inline] = t.w.slice(1).split(":");
        const match = allowed.filter((a) => a.toLowerCase().startsWith(name.toLowerCase()));
        const exact = match.find((a) => a.toLowerCase() === name.toLowerCase());
        if (!match.length) psFail(cmd, "A parameter cannot be found that matches parameter name '" + name + "'.");
        if (match.length > 1 && !exact) psFail(cmd, "Parameter cannot be processed because the parameter name '" + name + "' is ambiguous. Possible matches include: -" + match.join(" -") + ".");
        name = exact || match[0];
        const next = toks[i + 1];
        const switches = ["FullBackup", "RunAsync", "Daily", "Periodicaly", "EnableBackupImmutability", "Force", "EnableAntivirusScan", "EnableYARAScan", "AsSecureString", "AsPlainText", "Wait", "AutoSize", "AsUTC", "ListAvailable"];
        if (inline !== undefined) named[name] = value(S, { w: inline });
        else if (switches.includes(name)) named[name] = true;
        else {
          if (!next || next.op === "|" || next.op === ";") psFail(cmd, "Missing an argument for parameter '" + name + "'. Specify a parameter of type 'System.Object' and try again.");
          i++;
          const vals = [value(S, next)];
          while (toks[i + 1]?.op === "," && toks[i + 2]) { vals.push(value(S, toks[i + 2])); i += 2; }
          named[name] = vals.length > 1 ? vals : vals[0];
        }
      } else if (!t.op) positional.push(value(S, t));
    }
    return { named, positional };
  }
  const one = (x) => (Array.isArray(x) ? x[0] : x);
  function needJob(cmd, j, kinds = ["job"]) {
    j = one(j);
    if (!j || !kinds.includes(j.T)) psFail(cmd, "Cannot validate argument on parameter 'Job'. The argument is null or empty. Provide an argument that is not null or empty, and then try the command again.");
    return j;
  }
  function needRepo(cmd, r, param = "Repository") {
    r = one(r);
    if (!r || r.T !== "repo") psFail(cmd, "Cannot validate argument on parameter '" + param + "'. The argument is null or empty. Provide an argument that is not null or empty, and then try the command again.");
    return r;
  }
  function needBackup(cmd, b, param = "Backup") {
    b = one(b);
    if (!b || b.T !== "backup") psFail(cmd, "Cannot validate argument on parameter '" + param + "'. The argument is null or empty. Provide an argument that is not null or empty, and then try the command again.");
    return b;
  }
  function guard(cmd, fn) {
    try { return fn(); } catch (e) { if (e.code) throw e; psFail(cmd, e.message); }
  }
  function cmdlet(S, name, toks, input) {
    const L = S.L;
    const canon = alias[name.toLowerCase()] || Object.keys(known).find((k) => k.toLowerCase() === name.toLowerCase());
    if (!canon) {
      if (/veeam\.backup\.validator(\.exe)?$/i.test(name)) {
        const full = /^[a-z]:\\/i.test(name) && name.toLowerCase() === (VALIDATOR + "\\Veeam.Backup.Validator.exe").toLowerCase();
        if (full || (name.startsWith(".\\") && S.cwd === VALIDATOR)) return validator(S, toks);
        psFail(name, "The term '" + name + "' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again." +
          (S.cwd === VALIDATOR && !name.startsWith(".") ? "\n\nSuggestion [3,General]: The command \"" + name + "\" was not found, but does exist in the current location. PowerShell does not load commands from the current location by default. If you trust this command, instead type: \".\\" + name + "\"." : ""));
      }
      if (name.toLowerCase() === "aws") return [{ T: "text", v: aws(S, toks.map((t) => String(value(S, t)))) }];
      if (/^(hostname|whoami)$/i.test(name)) return [{ T: "text", v: name.toLowerCase() === "hostname" ? "vbr01" : "aurora\\quentin" }];
      psFail(name, "The term '" + name + "' is not recognized as a name of a cmdlet, function, script file, or executable program.\nCheck the spelling of the name, or if a path was included, verify that the path is correct and try again.");
    }
    const { named: a, positional: pos } = bind(canon, toks, S);
    const piped = input.length ? input : null;
    const jobArg = () => a.Job ?? piped?.[0] ?? pos[0];
    const byName = (list, label) => {
      const n = a.Name ?? pos[0];
      if (n == null) return list;
      const names = [].concat(n), res = list.filter((o) => names.some((x) => wildcard(x).test(label(o))));
      return res;
    };
    const jobs = () => Object.keys(B.sources).map((id) => ({ T: "job", id }));
    const repos = () => Object.keys(L.repo).filter((k) => k !== "tape").map((id) => ({ T: "repo", id }));
    const cfg = (cmd, j, patch) => guard(cmd, () => B.config(L, j.id, patch));
    switch (canon) {
      case "Get-VBRJob": return byName(jobs(), (o) => jobLabel(o.id));
      case "Get-VBRTapeJob": return byName([{ T: "tapejob" }], () => tapeJobName);
      case "Get-VBRBackupCopyJob": return byName(Object.keys(L.jobs).filter((id) => L.jobs[id].copy).map((id) => ({ T: "copyjob", id })), (o) => copyLabel(L, o.id));
      case "Enable-VBRJob": case "Disable-VBRJob": {
        const j = needJob(canon, jobArg());
        cfg(canon, j, { enabled: canon === "Enable-VBRJob" });
        return [];
      }
      case "Enable-VBRJobSchedule": case "Disable-VBRJobSchedule": needJob(canon, jobArg()); return [];
      case "Start-VBRJob": {
        const j = needJob(canon, jobArg(), ["job", "tapejob"]);
        if (j.T === "tapejob") {
          const src = B.latest(L, "files", "local");
          if (!src) psFail(canon, "No restore points found for source backup " + jobLabel("files") + ".");
          if (!L.repo.tape.online) psFail(canon, "Tape job " + tapeJobName + " failed: no media available in media pool Ondalis-Hebdo. Import a tape into the library.");
          const p = guard(canon, () => B.copy(L, src.id, "tape"));
          return [{ T: "session", name: tapeJobName, r: { time: L.now, status: "OK", point: p.id } }];
        }
        const p = guard(canon, () => B.run(L, j.id, a.FullBackup ? "Complète" : undefined));
        return [{ T: "session", name: jobLabel(j.id) + (p.full ? "" : " (Incremental)"), r: L.runs[0] }];
      }
      case "Set-VBRJobSchedule": {
        const j = needJob(canon, jobArg());
        let interval;
        if (a.Periodicaly) {
          const n = Number(a.FullPeriod), kind = String(a.PeriodicallyKind || "Hours");
          if (!Number.isInteger(n) || n < 1) psFail(canon, "Cannot validate argument on parameter 'FullPeriod'.");
          if (!/^(Hours|Minutes)$/i.test(kind)) psFail(canon, "Cannot bind parameter 'PeriodicallyKind'. Cannot convert value \"" + kind + "\" to type \"Veeam.Backup.PowerShell.Infos.VBRPeriodicallyKinds\". Error: \"Unable to match the identifier name " + kind + " to a valid enumerator name. Specify one of the following enumerator names and try again:\nHours, Minutes, Continuously\"");
          interval = /^h/i.test(kind) ? n * 60 : n;
        } else if (a.Daily) {
          if (a.At != null && !/^\d{1,2}:\d{2}$/.test(String(a.At))) psFail(canon, "Cannot bind parameter 'At'. Cannot convert value \"" + a.At + "\" to type \"System.DateTime\".");
          interval = 1440;
        } else psFail(canon, "Parameter set cannot be resolved using the specified named parameters.");
        cfg(canon, j, { interval });
        return [];
      }
      case "Set-VBRJobAdvancedStorageOptions": {
        const j = needJob(canon, jobArg());
        if (a.EncryptionKey != null && one(a.EncryptionKey)?.T !== "key") psFail(canon, "Cannot bind parameter 'EncryptionKey'. Cannot convert the value to type \"Veeam.Backup.PowerShell.Infos.PSCryptoKey\".");
        if (a.EnableEncryption === true && a.EncryptionKey == null) psFail(canon, "Encryption key is not specified. Use Get-VBREncryptionKey to obtain a key.");
        if (a.EnableEncryption != null) cfg(canon, j, { crypto: a.EnableEncryption === true });
        return [];
      }
      case "Set-VBRJobAdvancedBackupOptions": {
        const j = needJob(canon, jobArg());
        const alg = String(a.Algorithm || "");
        if (!/^(Incremental)$/i.test(alg)) psFail(canon, "Cannot bind parameter 'Algorithm'. Cannot convert value \"" + alg + "\" to type \"Veeam.Backup.Model.EAlgorithm\". Specify one of the following enumerator names and try again:\nIncremental, Syntethic");
        cfg(canon, j, { mode: "Incrémentale" });
        return [];
      }
      case "Set-VBRJobAdvancedViOptions": {
        const j = needJob(canon, jobArg());
        if (["mail", "entra"].includes(j.id)) psFail(canon, "Changed block tracking is not applicable to job " + jobLabel(j.id) + ".");
        cfg(canon, j, { cbt: a.EnableChangeTracking !== false });
        return [];
      }
      case "Enable-VBRJobVSSIntegration": case "Disable-VBRJobVSSIntegration": {
        const j = needJob(canon, jobArg());
        if (["mail", "entra"].includes(j.id)) psFail(canon, "Guest processing is not supported for job " + jobLabel(j.id) + ".");
        cfg(canon, j, canon.startsWith("Enable") ? { method: B.sources[j.id].method } : { method: "Crash", log: 0 });
        return [];
      }
      case "Get-VBRJobVSSOptions": {
        const j = needJob(canon, jobArg()), job = L.jobs[j.id];
        return [{ T: "vss", job: j.id, Enabled: job.method !== "Crash", SqlBackupOptions: { TransactionLogsProcessing: job.log ? "Backup" : "TruncateOnlyOnSuccessJob", BackupLogsFrequencyMin: job.log || 15 } }];
      }
      case "Set-VBRJobVssOptions": {
        const j = needJob(canon, jobArg()), o = one(a.Options);
        if (!o || o.T !== "vss") psFail(canon, "Cannot validate argument on parameter 'Options'. The argument is null or empty.");
        if (["mail", "entra"].includes(j.id)) psFail(canon, "Guest processing is not supported for job " + jobLabel(j.id) + ".");
        const logs = o.Enabled && String(o.SqlBackupOptions.TransactionLogsProcessing).toLowerCase() === "backup";
        if (logs && j.id !== "sql") psFail(canon, "Transaction log backup requires a Microsoft SQL Server workload.");
        cfg(canon, j, { method: o.Enabled ? B.sources[j.id].method : "Crash", log: logs ? Number(o.SqlBackupOptions.BackupLogsFrequencyMin) : 0 });
        return [];
      }
      case "Get-VBRJobOptions": {
        const j = needJob(canon, jobArg()), p = L.policy;
        return [{ T: "opts", job: j.id, BackupStorageOptions: { RetainCycles: L.jobs[j.id].cycle, RetainDaysToKeep: p.daily }, GenerationPolicy: { GFSWeeklyBackups: p.weekly, GFSMonthlyBackups: p.monthly, GFSYearlyBackups: p.yearly } }];
      }
      case "Set-VBRJobOptions": {
        const j = needJob(canon, jobArg()), o = one(a.Options);
        if (!o || o.T !== "opts") psFail(canon, "Cannot validate argument on parameter 'Options'. The argument is null or empty.");
        cfg(canon, j, { cycle: Number(o.BackupStorageOptions.RetainCycles) });
        const g = o.GenerationPolicy, next = { daily: Number(o.BackupStorageOptions.RetainDaysToKeep), weekly: Number(g.GFSWeeklyBackups), monthly: Number(g.GFSMonthlyBackups), yearly: Number(g.GFSYearlyBackups) };
        if (Object.keys(next).some((k) => next[k] !== L.policy[k])) guard(canon, () => B.retention(L, next));
        return [];
      }
      case "Add-VBRBackupCopyJob": {
        const j = needJob(canon, a.BackupJob), r = needRepo(canon, a.TargetRepository, "TargetRepository");
        if (!a.Name) psFail(canon, "Cannot bind argument to parameter 'Name' because it is null.");
        if (String(a.Mode || "") !== "Immediate") psFail(canon, "Cannot bind parameter 'Mode'. Specify one of the following enumerator names and try again:\nImmediate, Periodic");
        cfg(canon, j, { copy: r.id });
        L.jobs[j.id].copyName = String(a.Name);
        return [{ T: "copyjob", id: j.id }];
      }
      case "Get-VBRBackupRepository": return byName(repos(), (o) => L.repo[o.id].label);
      case "Get-VBRObjectStorageRepository": return byName([{ T: "repo", id: "cloud" }], () => L.repo.cloud.label);
      case "Set-VBRBackupRepository": {
        const r = needRepo(canon, a.Repository);
        if (!a.EnableBackupImmutability) return [];
        const days = Number(a.ImmutabilityPeriod ?? 7);
        if (!Number.isInteger(days) || days < 7 || days > 9999) psFail(canon, "Cannot validate argument on parameter 'ImmutabilityPeriod'. The " + days + " argument is less than the minimum allowed range of 7. Supply an argument that is greater than or equal to 7 and then try the command again.");
        if (r.id === "local" && !B.hardened(L)) psFail(canon, "Failed to enable immutability: the repository server repo01 does not meet hardened repository requirements (service account, permissions, time synchronization, Data Mover service, SSH).");
        guard(canon, () => B.setRepo(L, r.id, { mode: r.id === "local" ? "Linux" : "Compliance", days }));
        return [];
      }
      case "Get-VBRBackup": return byName(backups(L), (o) => backupName(L, o.job, o.repo));
      case "Get-VBRRestorePoint": {
        const list = [].concat(a.Backup ?? piped ?? pos[0] ?? backups(L)).filter(Boolean);
        return list.flatMap((b) => L.points.filter((p) => p.job === b.job && p.repo === b.repo).map((p) => ({ T: "rp", id: p.id })));
      }
      case "Copy-VBRBackup": {
        const b = needBackup(canon, a.Backup ?? piped?.[0]), r = needRepo(canon, a.Repository);
        const p = B.latest(L, b.job, b.repo);
        const q = guard(canon, () => B.copy(L, p.id, r.id));
        L.jobs[b.job].copyName ||= "BCJ-" + jobLabel(b.job).slice(3) + "-" + L.repo[r.id].label;
        return [{ T: "rp", id: q.id }];
      }
      case "Start-VBRScanBackup": {
        const b = needBackup(canon, a.Object ?? piped?.[0], "Object");
        if (!/^(MostRecent|FirstInInterval|AllInInterval)$/i.test(String(a.ScanMode || ""))) psFail(canon, "Cannot bind parameter 'ScanMode'. Specify one of the following enumerator names and try again:\nAllInInterval, FirstInInterval, MostRecent");
        if (!a.EnableAntivirusScan && !a.EnableYARAScan) psFail(canon, "Specify at least one scan engine: -EnableAntivirusScan or -EnableYARAScan.");
        const rp = one(a.RestorePoint);
        const p = rp?.T === "rp" ? B.getPoint(L, rp.id) : B.latest(L, b.job, b.repo);
        if (!p || p.job !== b.job || p.repo !== b.repo) psFail(canon, "The restore point does not belong to backup " + backupName(L, b.job, b.repo) + ".");
        const verdict = guard(canon, () => B.scan(L, p.id));
        return [{ T: "text", v: "\nScan Backup " + backupName(L, b.job, b.repo) + " — " + psDate(p.time) + " (" + p.id + ")\nEngine   : " + (a.EnableAntivirusScan ? "Antivirus (Microsoft Defender)" : "YARA") + "\nResult   : " + (verdict === "Alerte" ? "Infected — 3 suspicious files, restore point marked as Infected" : "Clean") + "\n" }];
      }
      case "Get-VBRBackupSession": {
        const rows = L.runs.map((r) => ({ T: "session", name: jobLabel(r.job) + (r.detail === "Incrémentale" ? " (Incremental)" : ""), r }));
        return a.Name ? rows.filter((o) => [].concat(a.Name).some((n) => wildcard(n).test(o.name))) : rows;
      }
      case "Get-VBREncryptionKey": return byName(Object.keys(L.key.versions).map((id) => ({ T: "key", id })), (o) => o.id).filter((o) => !a.Description || [].concat(a.Description).some((d) => wildcard(d).test(o.id)));
      case "Add-VBREncryptionKey": {
        if (one(a.Password)?.T !== "secure") psFail(canon, "Cannot bind parameter 'Password'. Cannot convert the value of type \"System.String\" to type \"System.Security.SecureString\".");
        guard(canon, () => B.rotate(L));
        L.key.versions[L.key.active].created = L.now;
        return [{ T: "key", id: L.key.active }];
      }
      case "Read-Host": {
        S.pendingPs = { secure: !!a.AsSecureString };
        return { ask: (a.Prompt ?? pos[0] ?? "") + ": ", secret: !!a.AsSecureString };
      }
      case "Get-SecretVault": return [{ T: "vault" }];
      case "Get-SecretInfo": return Object.keys(L.key.versions).filter((k) => L.key.versions[k].escrow).map((id) => ({ T: "secretinfo", id }));
      case "Set-Secret": case "Get-Secret": {
        const id = String(a.Name ?? pos[0] ?? "");
        if (String(a.Vault ?? VAULT) !== VAULT) psFail(canon, "Vault " + a.Vault + " does not exist in registry.");
        if (!L.key.versions[id]) psFail(canon, canon === "Get-Secret" ? "The secret " + id + " was not found." : "Secret name " + id + " does not match a Veeam encryption key description (K1, K2…).");
        if (canon === "Set-Secret") {
          if (one(a.SecureStringSecret ?? a.Secret)?.T !== "secure") psFail(canon, "Cannot bind parameter 'SecureStringSecret'. Provide a SecureString from Read-Host -AsSecureString.");
          guard(canon, () => B.keys(L, id, "escrow"));
          return [];
        }
        if (!L.key.versions[id].escrow) psFail(canon, "The secret " + id + " was not found.");
        guard(canon, () => B.keys(L, id, "test"));
        return a.AsPlainText ? [{ T: "text", v: "••••••••••••  (affichage masqué dans le laboratoire)" }] : [{ T: "secure" }];
      }
      case "Get-VBRTapeLibrary": return [{ T: "lib" }];
      case "Get-VBRTapeMedium": return [{ T: "tape" }];
      case "Import-VBRTapeMedium": {
        if (one(a.Library ?? piped?.[0])?.T !== "lib") psFail(canon, "Cannot validate argument on parameter 'Library'. The argument is null or empty.");
        guard(canon, () => B.setRepo(L, "tape", { online: true }));
        return [];
      }
      case "Export-VBRTapeMedium": {
        if (one(a.Medium ?? piped?.[0])?.T !== "tape") psFail(canon, "Cannot validate argument on parameter 'Medium'. The argument is null or empty.");
        guard(canon, () => B.setRepo(L, "tape", { online: false }));
        return [];
      }
      case "Start-VBRTapeInventory": return [{ T: "text", v: "Inventory completed: 1 tape (ONDA01L9) · " + (L.repo.tape.online ? "Slot 3" : "not in library") }];
      case "Start-Sleep": {
        const sec = a.Minutes != null ? Number(a.Minutes) * 60 : Number(a.Seconds ?? a.s ?? pos[0]);
        if (!Number.isFinite(sec) || sec < 60) return [];
        guard(canon, () => B.advance(L, Math.round(sec / 60)));
        return [];
      }
      case "Get-Date": return [{ T: "text", v: psDate(L.now) }];
      case "Format-List": return piped ? [{ T: "text", v: render(S, piped, "list") }] : [];
      case "Format-Table": return piped ? [{ T: "text", v: render(S, piped) }] : [];
      case "Select-Object": {
        if (!piped) return [];
        if (a.First != null) return piped.slice(0, Number(a.First));
        if (a.Last != null) return piped.slice(-Number(a.Last));
        if (a.Property) { const names = [].concat(a.Property); return [{ T: "text", v: table(piped, names.map((n) => [n, (o) => { const pr = props(o).find(([h]) => h.toLowerCase() === String(n).toLowerCase()); return pr ? fmtValue(pr[1](o, L)) : ""; }])) }]; }
        return piped;
      }
      case "Measure-Object": return [{ T: "text", v: "\nCount             : " + (piped?.length || 0) + "\nAverage           :\nSum               :\nMaximum           :\nMinimum           :\nProperty          :\n" }];
      case "Out-Null": return [];
      case "Write-Output": case "Write-Host": return [{ T: "text", v: [a.InputObject ?? a.Object, ...pos].filter((x) => x != null).map(String).join(" ") }];
      case "Get-Command": {
        const names = Object.keys(known).filter((k) => /VBR/.test(k) && (!a.Name || wildcard(a.Name).test(k)) && (!a.Noun || wildcard(a.Noun).test(k.split("-")[1])));
        return [{ T: "text", v: table(names.map((n) => ({ n })), [["CommandType", () => "Cmdlet"], ["Name", (o) => o.n], ["Version", () => "13.0.0.4967"], ["Source", () => "Veeam.Backup.PowerShell"]]) }];
      }
      case "Get-Help": {
        const n = String(a.Name ?? pos[0] ?? "");
        const c = Object.keys(known).find((k) => k.toLowerCase() === n.toLowerCase());
        if (!c) return [{ T: "text", v: "Get-Help <cmdlet> — ex. Get-Help Set-VBRJobSchedule\nCmdlets Veeam disponibles : Get-Command -Module Veeam.Backup.PowerShell" }];
        return [{ T: "text", v: "\nNAME\n    " + c + "\n\nSYNOPSIS\n    " + (synopsis[c] || "") + "\n\nSYNTAX\n    " + c + " " + known[c].map((p) => "[-" + p + "]").join(" ") + "\n" }];
      }
      case "Get-Module": return [{ T: "text", v: table([{}], [["ModuleType", () => "Binary"], ["Version", () => "13.0.0.4967"], ["Name", () => "Veeam.Backup.PowerShell"]]) }];
      case "Set-Location": {
        const p = String(a.Path ?? pos[0] ?? psHome);
        if (p.toLowerCase() === VALIDATOR.toLowerCase() || p.toLowerCase() === "c:\\users\\quentin" || p === "~") { S.cwd = p === "~" ? psHome : p.toLowerCase() === VALIDATOR.toLowerCase() ? VALIDATOR : psHome; return []; }
        psFail(canon, "Cannot find path '" + p + "' because it does not exist.");
      }
      case "Get-Location": return [{ T: "text", v: "\nPath\n----\n" + S.cwd + "\n" }];
      case "Get-ChildItem": return [{ T: "text", v: S.cwd === VALIDATOR ? "\n    Directory: " + VALIDATOR + "\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n-a---          02/12/2026    09:14        1843712 Veeam.Backup.Validator.exe\n-a---          02/12/2026    09:14         291328 Veeam.Backup.Manager.exe\n" : "\n    Directory: " + S.cwd + "\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\nd----          14/12/2026    18:02                Documents\n" }];
      case "Clear-Host": S.clear = true; return [];
      case "Get-History": return [{ T: "text", v: S.history.map((h, i) => String(i + 1).padStart(4) + " " + h).join("\n") }];
    }
    return [];
  }
  function validator(S, toks) {
    const L = S.L;
    const args = toks.map((t) => String(value(S, t)));
    const opt = (k) => args.find((x) => x.toLowerCase().startsWith("/" + k + ":"))?.slice(k.length + 2);
    const name = opt("backup");
    if (!name) return [{ T: "text", v: "Veeam Backup Validator\nUsage: Veeam.Backup.Validator.exe /backup:<backup_name> [/vmname:<vm_name>] [/date:<date>] [/time:<time>] [/silence] [/report:<path>] [/format:html|xml]" }];
    const b = backups(L).find((x) => backupName(L, x.job, x.repo).toLowerCase() === name.toLowerCase());
    if (!b) return S.status = 1, [{ T: "text", v: "Veeam Backup Validator\nError: Backup \"" + name + "\" was not found." }];
    const p = B.latest(L, b.job, b.repo), err = B.reason(L, p);
    const head = "Veeam Backup Validator\nCopyright (c) Veeam Software Group GmbH. All rights reserved.\n\nBackup: " + backupName(L, b.job, b.repo) + "\nRestore point: " + psDate(p.time) + " (" + p.id + ")\n";
    if (err) { S.status = 1; return [{ T: "text", v: head + "Validation failed: " + err }]; }
    B.verify(L, p.id);
    const files = B.chain(L, p).map((q) => "  [" + q.id + "] " + (q.full ? "full backup file (.vbk)" : "incremental file (.vib)") + " ... Success");
    return [{ T: "text", v: head + "Validating " + files.length + " file(s):\n" + files.join("\n") + "\nResult: Success. All blocks match their checksums." }];
  }
  function psPipeline(S, toks) {
    const segs = [[]];
    for (const t of toks) { if (t.op === "|") segs.push([]); else segs[segs.length - 1].push(t); }
    let input = [];
    for (const seg of segs) {
      if (!seg.length) fail("ParserError: An empty pipe element is not allowed.", 1);
      let [head, ...rest] = seg;
      if (head.w === "&") { head = rest.shift(); if (!head) fail("ParserError: Missing expression after '&'.", 1); }
      const literal = head.q !== undefined || /^-?\d+(\.\d+)?$/.test(head.w ?? "");
      if (head.sub !== undefined || (head.w && head.w.startsWith("$")) || (literal && !rest.length && segs[0] === seg)) {
        if (rest.length) fail("ParserError: Unexpected token '" + (rest[0].w ?? rest[0].s ?? "") + "' in expression or statement.", 1);
        input = [].concat(value(S, head) ?? []);
        continue;
      }
      const name = head.q ? head.s : head.w ?? "";
      const out = cmdlet(S, name, rest, input);
      if (out && out.ask) return out;
      input = out || [];
    }
    return input;
  }
  function psExecute(S, line) {
    S.status = 0;
    try {
      if (S.pendingPs) {
        const p = S.pendingPs; S.pendingPs = null;
        const v = p.secure ? { T: "secure" } : { T: "text", v: line };
        if (p.target) S.vars[p.target] = v;
        else return { out: render(S, [v]) };
        return { out: "" };
      }
      if (line.trim()) S.history.push(line);
      const out = [];
      for (const stmt of splitStatements(psLex(line))) {
        if (!stmt.length) continue;
        const eq = stmt.findIndex((t) => t.op === "=");
        if (eq === 1 && stmt[0].w?.startsWith("$")) {
          const [name, ...path] = stmt[0].w.slice(1).split(".");
          const res = psPipeline(S, stmt.slice(2));
          if (res && res.ask) { S.pendingPs.target = name.toLowerCase(); return { out: out.join("\n"), ask: res.ask, secret: res.secret }; }
          const v = res.length === 1 ? res[0] : res;
          if (!path.length) { S.vars[name.toLowerCase()] = v; continue; }
          let o = S.vars[name.toLowerCase()];
          if (!o || typeof o !== "object") fail("InvalidOperation: The property '" + path.join(".") + "' cannot be found on this object. Verify that the property exists and can be set.", 1);
          for (const p of path.slice(0, -1)) { const k = Object.keys(o).find((x) => x.toLowerCase() === p.toLowerCase()); o = k ? o[k] : null; if (!o) fail("InvalidOperation: The property '" + p + "' cannot be found on this object.", 1); }
          const last = path[path.length - 1], k = Object.keys(o).find((x) => x.toLowerCase() === last.toLowerCase());
          if (!k) fail("InvalidOperation: The property '" + last + "' cannot be found on this object. Verify that the property exists and can be set.", 1);
          o[k] = typeof o[k] === "number" ? Number(one(v)) : one(v);
          continue;
        }
        const res = psPipeline(S, stmt);
        if (res && res.ask) return { out: out.join("\n"), ask: res.ask, secret: res.secret };
        const txt = render(S, res);
        if (txt) out.push(txt.replace(/\n+$/, "\n"));
      }
      const r = { out: out.join("\n").replace(/\n$/, "") };
      if (S.clear) { r.clear = true; S.clear = false; }
      return r;
    } catch (e) {
      S.status = 1;
      return { out: e.message };
    }
  }
  function splitStatements(toks) {
    const out = [[]];
    for (const t of toks) { if (t.op === ";") out.push([]); else out[out.length - 1].push(t); }
    return out;
  }
  function psComplete(S, line) {
    const m = line.match(/[^\s|;(]*$/), prefix = m[0], start = line.slice(0, m.index);
    const words = start.split(/[|;(]/).pop().trim().split(/\s+/).filter(Boolean);
    let choices;
    if (!words.length) choices = [...Object.keys(known), "aws", ".\\Veeam.Backup.Validator.exe"];
    else if (prefix.startsWith("-")) {
      const c = Object.keys(known).find((k) => k.toLowerCase() === (alias[words[0].toLowerCase()] || words[0]).toLowerCase());
      choices = c ? known[c].map((p) => "-" + p) : [];
    } else if (/^-(Name|Job)$/i.test(words[words.length - 1] || "")) choices = [...Object.values(B.sources).map((s) => s.job), ...Object.values(S.L.repo).map((r) => r.label)].map((n) => '"' + n + '"');
    else if (prefix.startsWith("$")) choices = Object.keys(S.vars).map((v) => "$" + v);
    else choices = [];
    const matches = choices.filter((x) => x.toLowerCase().startsWith(prefix.toLowerCase()));
    if (!matches.length) return null;
    let common = matches[0];
    while (!matches.every((x) => x.toLowerCase().startsWith(common.toLowerCase()))) common = common.slice(0, -1);
    return start + common + (matches.length === 1 ? " " : "");
  }
  G.ENGINE = {
    api: B,
    createLab: (spec) => {
      const L = B.base(spec.n);
      spec.setup?.(L);
      L.spec = spec;
      return L;
    },
    snapshot: (L) => JSON.stringify(L),
    restore: (spec, snap) => {
      const L = typeof snap === "string" ? JSON.parse(snap) : B.clone(snap);
      L.spec = spec;
      return L;
    },
    session: (L, name) => {
      L.R[name] ||= { out: [] };
      if (name === "vbr01") return { L, name, ps: true, cwd: psHome, vars: {}, history: [], status: 0 };
      return {
        L,
        name,
        cwd: home,
        vars: { HOME: home, PWD: home },
        history: [],
        status: 0,
      };
    },
    prompt: (S) => S.ps ? "PS " + S.cwd + "> " :
      "quentin@repo01:" +
      (S.cwd.startsWith(home) ? "~" + S.cwd.slice(home.length) : S.cwd) +
      "$ ",
    exec: (S, line) => (S.ps ? psExecute(S, line) : execute(S, line)),
    complete: (S, line) => (S.ps ? psComplete(S, line) : complete(S, line)),
    help: () => "Utilise help ou man COMMANDE.",
    noHelpKey: true,
    classify: (line) =>
      /error|failed|denied|unknown|not found|not recognized|^[A-Z][a-z]+-[A-Za-z]+: |^ParserError|^InvalidOperation/i.test(line) && !/^Result: Success/.test(line) ? "err" : null,
    tabInfo: (L, r) => (r === "vbr01" ? { ok: true, label: "vbr01 · PowerShell Veeam" } : { ok: !!L.host?.service, label: "repo01 · Linux durci" }),
    consoles: (L) =>
      B.mount
        ? [
            {
              id: "backup",
              label: "Backup & Replication",
              url: "vbr01.aurora.local/console",
              mount: (el, ctx) => B.mount(el, ctx),
            },
          ]
        : [],
  };
})(typeof window !== "undefined" ? window : globalThis);
