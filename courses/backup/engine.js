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
      "systemctl status|is-active|is-enabled|start|stop|restart|enable|disable [--now] vault-agent|ssh|systemd-timesyncd",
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
    vaultctl:
      "vaultctl status|list|alerts|jobs|run JOB|verify POINT|scan POINT|show POINT|lock DAYS|policy|report|keyring|schedule DAYS|capacity|events\n" +
      "vaultctl configure JOB --enable --encrypt --method METHOD --mode MODE --interval MIN [--cycle N --cbt --log-interval MIN --copy REPO]\n" +
      "vaultctl advance MIN | set-policy DAYS WEEKS MONTHS YEARS | key escrow|test KEY | key rotate | media tape online|offline | copy POINT REPO\nshow, verify, scan et copy acceptent --latest JOB REPO à la place de POINT",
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
      "/etc/vault/repository.conf",
      [
        "[repository]",
        "root=" + root,
        "retention_days=" + L.repo.local.days,
        "mode=" + L.repo.local.mode,
        "owner=" + h.owner,
        "agent=" + h.service,
      ].join("\n") + "\n",
    );
    file(
      "/var/log/vault.log",
      L.ev
        .slice()
        .reverse()
        .map((e) => B.date(e.time) + " " + e.status + " " + e.category + " " + e.detail)
        .join("\n") + "\n",
    );
    file(
      home + "/README",
      "Dépôt repo01 · console locale de maintenance\nsudo systemctl status vault-agent\nsudo stat /srv/vault\nvaultctl status\nConsulte help puis man vaultctl.\n",
      "644",
      "quentin",
    );
    if (h.mounted)
      for (const p of L.points.filter((p) => p.repo === "local"))
        file(
          root + "/" + p.id + ".manifest",
          JSON.stringify(p, null, 2) + "\n",
          "600",
          "vault",
          p.size * 1024 ** 3,
          B.locked(L, p),
        );
    return Object.assign(fs, L.files);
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
  function vault(S, args, admin) {
    const L = S.L,
      [action = "status", selector] = args;
    let id = selector, values = args.slice(2);
    if (selector === "--latest" && ["show", "verify", "scan", "copy"].includes(action)) {
      id = B.latest(L, values[0], values[1])?.id;
      if (!id) fail("vaultctl: no matching recovery point");
      values = values.slice(2);
    }
    switch (action) {
      case "configure": {
        if (!B.sources[id]) fail("vaultctl: unknown job");
        const fields = {
          "--interval": ["interval", Number], "--cycle": ["cycle", Number],
          "--log-interval": ["log", Number], "--method": ["method", String],
          "--copy": ["copy", String], "--repository": ["repo", String],
          "--mode": ["mode", String], "--enable": ["enabled", () => true],
          "--encrypt": ["crypto", () => true], "--cbt": ["cbt", () => true],
        };
        const patch = {};
        for (let i = 0; i < values.length; i++) {
          const field = fields[values[i]];
          if (!field) fail("vaultctl: invalid option " + values[i]);
          const [key, parse] = field;
          patch[key] = parse.length ? parse(values[++i]) : parse();
          if (patch[key] === "undefined" || Number.isNaN(patch[key]))
            fail("vaultctl: missing value for " + key);
        }
        B.config(L, id, patch);
        return "";
      }
      case "advance":
        B.advance(L, id);
        return B.date(L.now);
      case "set-policy":
        B.retention(L, { daily: id, weekly: values[0], monthly: values[1], yearly: values[2] });
        return "";
      case "key":
        if (id === "rotate") B.rotate(L);
        else B.keys(L, values[0], id);
        return L.key.active;
      case "media":
        if (id !== "tape" || !["online", "offline"].includes(values[0]))
          fail("Usage: vaultctl media tape online|offline");
        B.setRepo(L, id, { online: values[0] === "online" });
        return "";
      case "copy":
        return B.copy(L, id, values[0]).id;
      case "status":
        return Object.entries({
          ...L.host,
          ready: B.ready(L, "local"),
          hardened: B.hardened(L),
          retention: L.repo.local.days,
        })
          .map(([k, v]) => k + "=" + v)
          .join("\n");
      case "list":
        return [
          "ID JOB REPO SIZE LOCK UNTIL UTC",
          ...L.points.map((p) =>
            [
              p.id,
              p.job,
              p.repo,
              p.size + "G",
              p.mode,
              p.until ? B.date(p.until) : "-",
            ].join(" "),
          ),
        ].join("\n");
      case "alerts":
        return B.tasks(L)
          .map((v) => [v.level, v.subject, v.message].join(" "))
          .join("\n");
      case "jobs":
        return Object.values(L.jobs)
          .map((j) =>
            [
              j.id,
              j.enabled ? "enabled" : "disabled",
              j.interval + "m",
              j.mode,
              j.repo,
              j.copy,
            ].join(" "),
          )
          .join("\n");
      case "run":
        if (!B.sources[id]) fail("vaultctl: unknown job");
        return B.run(L, id).id;
      case "show":
        if (!B.getPoint(L, id)) fail("vaultctl: point not found");
        return JSON.stringify(B.getPoint(L, id), null, 2);
      case "scan":
        return B.scan(L, id);
      case "verify":
        B.verify(L, id);
        return "OK " + id;
      case "lock":
        if (!admin) fail("vaultctl: permission denied");
        B.setRepo(L, "local", { days: id, mode: +id ? "Linux" : "Aucun" });
        return "OK";
      case "schedule":
        B.schedule(L, id);
        return "OK";
      case "policy":
        return JSON.stringify(L.policy, null, 2);
      case "report":
        return JSON.stringify(L.reports, null, 2);
      case "keyring":
        return JSON.stringify(L.key, null, 2);
      case "capacity":
        return Object.entries(L.repo)
          .map(([k, r]) => k + " " + B.used(L, k) + " / " + r.limit + " GiB")
          .join("\n");
      case "events":
        return filesystem(L)["/var/log/vault.log"].body;
      default:
        fail("vaultctl: unknown subcommand. See man vaultctl", 2);
    }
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
      "vault-agent": ["service", "boot"],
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
      if (name === "vault-agent" && op !== "stop" && !h.mounted)
        fail("Job for vault-agent.service failed. See journalctl -u vault-agent");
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
    if (cmd.startsWith("status")) return "Status: " + (fw.enabled ? "active\nDefault: " + fw.incoming +
      " (incoming), allow (outgoing)\n" + fw.rules.map(({ from, port }) => port + "/tcp ALLOW IN " + from).join("\n") : "inactive");
    if (cmd === "default deny incoming") fw.incoming = "deny";
    else if (cmd === "enable" && args.includes("--force")) fw.enabled = true;
    else if (cmd === "disable") fw.enabled = false;
    else {
      const match = /^allow from (\d+\.\d+\.\d+\.\d+(?:\/\d+)?) to any port (\d+) proto tcp$/.exec(cmd);
      if (!match || Number(match[2]) < 1 || Number(match[2]) > 65535 ||
          match[1].split("/")[0].split(".").some((part) => Number(part) > 255) ||
          Number(match[1].split("/")[1]) > 32) fail("ERROR: Bad rule");
      const [, from, port] = match;
      if (!fw.rules.some((rule) => rule.from === from && rule.port === Number(port)))
        fw.rules.push({ from, port: Number(port) });
    }
    return "Rules updated";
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
      case "date":
        return B.date(L.now) + " UTC";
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
      case "vaultctl":
        return vault(S, args, admin);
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
                (unit === "vault-agent" && e.category !== "systemd") ||
                e.detail.includes(unit + ".service"),
            )
            .slice(0, +option("-n", 100))
            .reverse()
            .map((e) => B.date(e.time) + " repo01 " + e.category + ": " + e.detail)
            .join("\n") || "-- No entries --"
        );
      }
      case "ss": {
        const sockets = [
          ...(h.ssh ? [[22, "sshd", 612]] : []),
          ...(h.service ? [[7443, "vault-agent", 721]] : []),
        ];
        return ["State Recv-Q Send-Q Local Address:Port Peer Address:Port" + (has("p") ? " Process" : ""),
          ...sockets.map(([port, name, pid]) => "LISTEN 0 128 10.40.8.12:" + port + " 0.0.0.0:*" +
            (admin && has("p") ? ' users:(("' + name + '",pid=' + pid + ',fd=3))' : "")),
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
        return (
          "TARGET SOURCE FSTYPE OPTIONS\n" +
          (!path ? "/ /dev/vda1 ext4 rw\n" : "") +
          (h.mounted ? root + " /dev/vdb1 xfs rw,nodev,nosuid,noexec" : "")
        );
      case "mount":
      case "umount":
        if (!path && cmd === "mount") return read("/proc/mounts");
        auth();
        if (path !== root) fail(cmd + ": " + path + ": not in /etc/fstab");
        if (cmd === "umount" && h.service) fail("umount: /srv/vault: target is busy.");
        h.mounted = cmd === "mount";
        return modify(cmd + " " + root);
      case "df": {
        let used = B.used(L, "local"),
          size = L.repo.local.limit,
          unit = has("h") ? "G" : "",
          mult = unit ? 1 : 1048576;
        return (
          "Filesystem " +
          (has("T") ? "Type " : "") +
          "Size Used Avail Use% Mounted on\n" +
          (h.mounted
            ? "/dev/vdb1 " +
              (has("T") ? "xfs " : "") +
              [size, used, size - used].map((x) => x * mult + unit).join(" ") +
              " " +
              Math.ceil((100 * used) / size) +
              "% " +
              root
            : "/dev/vda1 " + (has("T") ? "ext4 " : "") + "32G 8G 24G 25% /")
        );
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
        return list
          .filter((k) => has("a") || !basename(k).startsWith("."))
          .map((k) => {
            let f = fs[k];
            return (
              (has("l")
                ? [
                    permissions(f),
                    1,
                    f.owner,
                    f.group,
                    has("h") && f.size >= 1024 ** 3
                      ? f.size / 1024 ** 3 + "G"
                      : f.size || 4096,
                    B.date(L.now),
                  ].join(" ") + " "
                : "") + basename(k)
            );
          })
          .join(has("l") ? "\n" : "  ");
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
    else if (words[0] === "vaultctl") {
      if (words.length === 1)
        choices =
          "status list alerts jobs run verify scan show lock policy report keyring schedule capacity events".split(
            " ",
          );
      else if (words[1] === "run") choices = Object.keys(S.L.jobs);
      else if (["verify", "scan", "show"].includes(words[1]))
        choices = S.L.points.map((p) => p.id);
    } else if (words[0] === "systemctl")
      choices =
        words.length === 1
          ? "status is-active is-enabled start stop restart enable disable list-units".split(
              " ",
            )
          : ["vault-agent", "ssh", "systemd-timesyncd"];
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
      return {
        L,
        name,
        cwd: home,
        vars: { HOME: home, PWD: home },
        history: [],
        status: 0,
      };
    },
    prompt: (S) =>
      "quentin@repo01:" +
      (S.cwd.startsWith(home) ? "~" + S.cwd.slice(home.length) : S.cwd) +
      "$ ",
    exec: execute,
    complete,
    help: () => "Utilise help ou man COMMANDE.",
    noHelpKey: true,
    classify: (line) =>
      /error|failed|denied|unknown|not found/i.test(line) ? "err" : null,
    tabInfo: () => ({ ok: true, label: "repo01 · dépôt Linux" }),
    consoles: (L) =>
      B.mount
        ? [
            {
              id: "backup",
              label: "Sauvegardes Aurora",
              url: "backup.aurora.local/home",
              mount: (el, ctx) => B.mount(el, ctx),
            },
          ]
        : [],
  };
})(typeof window !== "undefined" ? window : globalThis);
