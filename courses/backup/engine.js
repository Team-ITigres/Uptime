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
      "vaultctl status|list|alerts|jobs|run JOB|verify POINT|scan POINT|show POINT|lock DAYS|policy|report|keyring|schedule DAYS|capacity|events",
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
    file(
      "/etc/passwd",
      "root:x:0:0:root:/root:/bin/bash\nquentin:x:1000:1000:Quentin:" +
        home +
        ":/bin/bash\nvault:x:990:990:Dépôt:/srv/vault:/usr/sbin/nologin\n",
    );
    file("/etc/group", "root:x:0:\nsudo:x:27:quentin\nvault:x:990:\nquentin:x:1000:\n");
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
    if (!p.startsWith(home + "/") && !p.startsWith("/tmp/"))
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
        if (++i === line.length) fail("bash: unexpected end of file", 2);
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
      [action = "status", id] = args;
    switch (action) {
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
      ssh: ["ssh", "sshBoot"],
      "systemd-timesyncd": ["sync", "sync"],
    };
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
        if (!["root", "quentin", "vault"].includes(user))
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
      case "ss":
        return (
          "State Recv-Q Send-Q Local Address:Port Peer Address:Port\n" +
          (h.ssh ? "LISTEN 0 128 10.40.8.12:22 0.0.0.0:*\n" : "") +
          (h.service ? "LISTEN 0 128 10.40.8.12:7443 0.0.0.0:*" : "")
        );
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
          if ([owner, group].some((x) => x && !["vault", "quentin", "root"].includes(x)))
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
        if (cmd === "mkdir" && has("p")) {
          let s = "";
          for (const part of resolve(S, path).slice(1).split("/")) {
            s += "/" + part;
            if (!filesystem(L)[s]) write(S, s, "", false, admin, true);
          }
        } else write(S, path, "", true, admin, cmd === "mkdir");
        return "";
      case "tee":
        for (const file of rest) write(S, file, input, has("a"), admin);
        return input;
      case "cp":
      case "mv":
      case "rm": {
        if (!path) fail(cmd + ": missing operand");
        const p = resolve(S, path);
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
