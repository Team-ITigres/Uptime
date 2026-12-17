(function (G) {
  'use strict';
  const V = G.VMGT;

  /* =========================================================================
   *  1. PARSEUR SHELL (guillemets, chaînes && / || / ;, pipes |, redirections)
   * ========================================================================= */

  function tokenize(line) {
    const out = [];
    let cur = '';
    let q = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === q) {
          q = null;
        } else if (ch === '\\' && q === '"' && i + 1 < line.length) {
          cur += line[++i];
        } else {
          cur += ch;
        }
      } else if (ch === '"' || ch === "'") {
        q = ch;
      } else if (ch === '#' && !cur && !out.length) {
        break;
      } else if (/\s/.test(ch)) {
        if (cur) {
          out.push(cur);
          cur = '';
        }
      } else {
        cur += ch;
      }
    }
    if (q) throw new Error(`syntax error: unexpected EOF while looking for matching \`${q}'`);
    if (cur) out.push(cur);
    return out;
  }

  function splitStatements(line) {
    const stmts = [];
    let cur = '';
    let q = null;
    let nextOp = ';';
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === q) q = null;
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        q = ch;
        cur += ch;
      } else if (ch === ';') {
        if (cur.trim()) stmts.push({ op: nextOp, raw: cur.trim() });
        cur = '';
        nextOp = ';';
      } else if (ch === '&' && line[i + 1] === '&') {
        if (cur.trim()) stmts.push({ op: nextOp, raw: cur.trim() });
        cur = '';
        nextOp = '&&';
        i++;
      } else if (ch === '|' && line[i + 1] === '|') {
        if (cur.trim()) stmts.push({ op: nextOp, raw: cur.trim() });
        cur = '';
        nextOp = '||';
        i++;
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) stmts.push({ op: nextOp, raw: cur.trim() });
    return stmts;
  }

  function splitPipeline(stmt) {
    const stages = [];
    let cur = '';
    let q = null;
    for (let i = 0; i < stmt.length; i++) {
      const ch = stmt[i];
      if (q) {
        if (ch === q) q = null;
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        q = ch;
        cur += ch;
      } else if (ch === '|') {
        stages.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) stages.push(cur.trim());
    return stages;
  }

  function extractRedir(stage) {
    let q = null;
    for (let i = 0; i < stage.length; i++) {
      const ch = stage[i];
      if (q) {
        if (ch === q) q = null;
      } else if (ch === '"' || ch === "'") {
        q = ch;
      } else if (ch === '>') {
        const append = stage[i + 1] === '>';
        const left = stage.slice(0, i).trim();
        const right = stage.slice(i + (append ? 2 : 1)).trim().replace(/^["']|["']$/g, '');
        return { cmdStr: left, redir: { append, path: right } };
      }
    }
    return { cmdStr: stage, redir: null };
  }

  function parseFlags(args, valueFlags = []) {
    const flags = {};
    const pos = [];
    for (let i = 0; i < args.length; i++) {
      const tok = args[i];
      if (tok === '--') {
        pos.push(...args.slice(i + 1));
        break;
      }
      if (tok.startsWith('--')) {
        const eq = tok.indexOf('=');
        if (eq > 0) {
          flags[tok.slice(2, eq)] = tok.slice(eq + 1);
        } else {
          const name = tok.slice(2);
          if (valueFlags.includes(name) && i + 1 < args.length) {
            flags[name] = args[++i];
          } else {
            flags[name] = true;
          }
        }
      } else if (tok.startsWith('-') && tok.length > 1 && !/^-\d/.test(tok)) {
        const short = tok.slice(1);
        if (valueFlags.includes(short) && i + 1 < args.length) {
          flags[short] = args[++i];
        } else if (short.length > 1 && !valueFlags.includes(short)) {
          for (const ch of short) {
            if (valueFlags.includes(ch) && i + 1 < args.length) {
              flags[ch] = args[++i];
            } else {
              flags[ch] = true;
            }
          }
        } else {
          flags[short] = true;
        }
      } else {
        pos.push(tok);
      }
    }
    return { flags, pos };
  }

  /* =========================================================================
   *  2. SYSTÈME DE FICHIERS VIRTUEL & ÉTAT PARTAGÉ L
   * ========================================================================= */

  function hostFiles(L, host) {
    if (!L.files) L.files = {};
    if (!L.files[host]) L.files[host] = {};
    return L.files[host];
  }

  function hostJobs(L, host) {
    if (!L.jobs) L.jobs = {};
    if (!L.jobs[host]) {
      L.jobs[host] = [
        { id: 101, type: 'Commit', status: 'FIN', result: 'OK', detail: 'Initial baseline policy loaded', at: -24 },
        { id: 102, type: 'AutoCom', status: 'FIN', result: 'OK', detail: 'HA peer state sync completed', at: -12 }
      ];
    }
    return L.jobs[host];
  }

  function addJob(L, host, type, result, detail) {
    const jobs = hostJobs(L, host);
    const id = jobs.length ? jobs[jobs.length - 1].id + 1 : 101;
    const job = { id, type, status: 'FIN', result, detail, at: L.now };
    jobs.push(job);
    return job;
  }

  function defaultLinuxFile(L, a, path) {
    const c = V.catalog[a.component];
    if (path === '/etc/os-release') {
      return [
        'PRETTY_NAME="Ubuntu 24.04.2 LTS"',
        'NAME="Ubuntu"',
        'VERSION_ID="24.04"',
        'VERSION="24.04.2 LTS (Noble Numbat)"',
        'VERSION_CODENAME=noble',
        'ID=ubuntu',
        'ID_LIKE=debian',
        'HOME_URL="https://www.ubuntu.com/"',
        'UBUNTU_CODENAME=noble'
      ].join('\n');
    }
    if (path === '/etc/hostname') return a.id;
    if (path === '/etc/hosts') {
      return [
        '127.0.0.1 localhost',
        `127.0.1.1 ${a.id}.aurora.local ${a.id}`,
        `${a.ip} ${a.id}.aurora.local ${a.id}`,
        '10.14.0.11 mon01.aurora.local mon01',
        '10.10.0.10 web01.aurora.local web01',
        '10.15.0.16 gw-boutique.aurora.local gw-boutique'
      ].join('\n');
    }
    if (path === '/etc/apt/sources.list' || path === '/etc/apt/sources.list.d/aurora.list') {
      return [
        '# Aurora Sport internal signed APT mirror',
        'deb [signed-by=/usr/share/keyrings/aurora-archive-keyring.gpg] https://repo.aurora.local/ubuntu noble main restricted universe',
        'deb [signed-by=/usr/share/keyrings/aurora-archive-keyring.gpg] https://repo.aurora.local/ubuntu noble-updates main restricted universe',
        'deb [signed-by=/usr/share/keyrings/aurora-archive-keyring.gpg] https://repo.aurora.local/ubuntu noble-security main restricted universe'
      ].join('\n');
    }
    if (path === '/etc/apt/apt.conf.d/20auto-upgrades') {
      return [
        `APT::Periodic::Update-Package-Lists "${a.automatic ? 1 : 0}";`,
        `APT::Periodic::Unattended-Upgrade "${a.automatic ? 1 : 0}";`
      ].join('\n');
    }
    if (path === '/etc/apt/apt.conf.d/50unattended-upgrades') {
      return [
        'Unattended-Upgrade::Allowed-Origins {',
        '        "${distro_id}:${distro_codename}";',
        '        "${distro_id}:${distro_codename}-security";',
        '        "Aurora:${distro_codename}-security";',
        '};',
        'Unattended-Upgrade::Package-Blacklist {',
        a.hold ? `        "${c.pkg}";` : '        // none',
        '};',
        'Unattended-Upgrade::AutoFixInterruptedDpkg "true";',
        'Unattended-Upgrade::MinimalSteps "true";',
        `Unattended-Upgrade::Automatic-Reboot "${c.reload === 'boot' ? 'false' : 'false'}";`,
        'Unattended-Upgrade::Mail "secops@aurora-sport.fr";'
      ].join('\n');
    }
    if (path === '/var/run/reboot-required') {
      if (a.pending && c.reload === 'boot') return '*** System restart required ***';
      return null;
    }
    if (path === '/var/run/reboot-required.pkgs') {
      if (a.pending && c.reload === 'boot') return `${c.pkg}\nlinux-image-6.8.0-49-generic`;
      return null;
    }
    if (path === '/proc/uptime') return '1221120.42 4862100.18';
    if (path === 'README-aurora.txt' || path === '/home/quentin/README-aurora.txt') {
      return [
        `Host        : ${a.id} (${a.service} · ${a.site})`,
        `Component   : ${c.name} (${c.pkg})`,
        `Maintainer  : ${a.owner || 'UNASSIGNED'}`,
        `Advisory    : ${c.ref} (${c.cwe})`,
        'Run `vigie-cli status` or `debsecan` for vulnerability details.'
      ].join('\n');
    }
    if (path === 'patch-notes.log' || path === '/home/quentin/patch-notes.log') {
      return [
        `[${V.date(-48)}] baseline inventory check ok (${c.pkg}=${a.active})`,
        `[${V.date(-12)}] vigie-agent heartbeat ok`,
        `[${V.date(L.now)}] current state: installed=${a.installed} active=${a.active} pending=${a.pending}`
      ].join('\n');
    }
    return null;
  }

  function readLinuxFile(L, a, path) {
    const norm = path.startsWith('~/') ? '/home/quentin/' + path.slice(2) : path;
    const files = hostFiles(L, a.id);
    if (Object.prototype.hasOwnProperty.call(files, norm)) return files[norm];
    return defaultLinuxFile(L, a, norm);
  }

  function writeLinuxFile(L, a, path, content, append) {
    const norm = path.startsWith('~/') ? '/home/quentin/' + path.slice(2) : path;
    const files = hostFiles(L, a.id);
    const prev = append ? (readLinuxFile(L, a, norm) || '') : '';
    const next = append ? (prev ? prev + '\n' + content : content) : content;
    files[norm] = next;
    syncLinuxConfigToState(L, a, norm, next);
  }

  function syncLinuxConfigToState(L, a, path, content) {
    if (path === '/etc/apt/apt.conf.d/20auto-upgrades') {
      const m = content.match(/Unattended-Upgrade\s+"([01])"/i);
      if (m) {
        const enabled = m[1] === '1';
        V.edit(L, a.id, {
          automatic: enabled,
          channel: enabled ? 'unattended-upgrades' : 'APT'
        });
      }
    }
    if (path === '/etc/apt/apt.conf.d/50unattended-upgrades') {
      const hasSec = /-security/i.test(content);
      if (hasSec && !a.automatic) {
        V.log(L, a.id, 'Config APT', '50unattended-upgrades mis à jour');
      }
    }
  }

  /* =========================================================================
   *  3. COMPARAISON DE VERSIONS DEBIAN (dpkg --compare-versions)
   * ========================================================================= */

  function compareDebVersions(a, b) {
    const parse = (v) => {
      const s = String(v || '0');
      const [up, rev = '0'] = s.split('-');
      const parts = up.split('.').map((p) => (/\d+/.test(p) ? Number(p) : p));
      const rParts = rev.split('.').map((p) => (/\d+/.test(p) ? Number(p) : p));
      return { parts, rParts };
    };
    const cmpArr = (x, y) => {
      const n = Math.max(x.length, y.length);
      for (let i = 0; i < n; i++) {
        const xi = x[i] === undefined ? 0 : x[i];
        const yi = y[i] === undefined ? 0 : y[i];
        if (xi === yi) continue;
        if (typeof xi === 'number' && typeof yi === 'number') return xi < yi ? -1 : 1;
        return String(xi) < String(yi) ? -1 : 1;
      }
      return 0;
    };
    const pa = parse(a);
    const pb = parse(b);
    const c1 = cmpArr(pa.parts, pb.parts);
    return c1 !== 0 ? c1 : cmpArr(pa.rParts, pb.rParts);
  }

  /* =========================================================================
   *  4. FILTRES DE PIPELINE (Unix & PowerShell)
   * ========================================================================= */

  function applyUnixPipe(input, cmd, args) {
    const lines = String(input || '').split('\n');
    if (cmd === 'grep' || cmd === 'egrep') {
      const { flags, pos } = parseFlags(args, []);
      if (!pos.length) throw new Error('Usage: grep [OPTION]... PATTERNS [FILE]...');
      const pat = pos[0];
      let re;
      try {
        re = new RegExp(pat, flags.i ? 'i' : '');
      } catch (_) {
        throw new Error(`grep: Invalid regular expression: ${pat}`);
      }
      const matched = [];
      lines.forEach((ln, idx) => {
        const hit = re.test(ln);
        if (flags.v ? !hit : hit) {
          matched.push(flags.n ? `${idx + 1}:${ln}` : ln);
        }
      });
      if (flags.c) return { out: String(matched.length), code: matched.length ? 0 : 1 };
      return { out: matched.join('\n'), code: matched.length ? 0 : 1 };
    }
    if (cmd === 'head') {
      const { flags, pos } = parseFlags(args, ['n']);
      const n = Number(flags.n || pos[0] || 10);
      if (Number.isNaN(n) || n < 0) throw new Error(`head: invalid number of lines: '${flags.n || pos[0]}'`);
      return { out: lines.slice(0, n).join('\n'), code: 0 };
    }
    if (cmd === 'tail') {
      const { flags, pos } = parseFlags(args, ['n']);
      const n = Number(flags.n || pos[0] || 10);
      if (Number.isNaN(n) || n < 0) throw new Error(`tail: invalid number of lines: '${flags.n || pos[0]}'`);
      return { out: lines.slice(-n).join('\n'), code: 0 };
    }
    if (cmd === 'wc') {
      const { flags } = parseFlags(args, []);
      const nonEmpty = input ? lines.length : 0;
      const words = input.trim() ? input.trim().split(/\s+/).length : 0;
      const bytes = input.length;
      if (flags.l) return { out: String(nonEmpty), code: 0 };
      if (flags.w) return { out: String(words), code: 0 };
      if (flags.c) return { out: String(bytes), code: 0 };
      return { out: `${String(nonEmpty).padStart(7)} ${String(words).padStart(7)} ${String(bytes).padStart(7)}`, code: 0 };
    }
    if (cmd === 'sort') {
      const { flags } = parseFlags(args, []);
      const sorted = [...lines].sort((a, b) => (flags.r ? b.localeCompare(a) : a.localeCompare(b)));
      return { out: sorted.join('\n'), code: 0 };
    }
    if (cmd === 'uniq') {
      const out = [];
      for (const ln of lines) {
        if (!out.length || out[out.length - 1] !== ln) out.push(ln);
      }
      return { out: out.join('\n'), code: 0 };
    }
    if (cmd === 'awk') {
      const prog = args.join(' ');
      const m = prog.match(/\$(\d+)/);
      if (m) {
        const col = Number(m[1]) - 1;
        return { out: lines.map((l) => l.trim().split(/\s+/)[col] || '').join('\n'), code: 0 };
      }
      return { out: input, code: 0 };
    }
    if (cmd === 'tee') {
      return { out: input, code: 0, teeArgs: args };
    }
    return null;
  }

  function applyPowerShellPipe(input, cmd, args) {
    const low = cmd.toLowerCase();
    const lines = String(input || '').split('\n');
    if (low === 'where-object' || low === 'where' || low === '?') {
      const expr = args.join(' ');
      const m = expr.match(/(?:-match|-like|-eq)\s+["']?([^"'}\s]+)["']?/i);
      const needle = m ? m[1].replace(/\*/g, '') : (args[0] || '');
      if (!needle) return { out: input, code: 0 };
      const re = new RegExp(needle, 'i');
      const header = lines.slice(0, 2);
      const body = lines.slice(2).filter((l) => re.test(l));
      const isTable = lines.length >= 2 && /^[- ]+$/.test(lines[1].trim());
      if (isTable) return { out: body.length ? [...header, ...body].join('\n') : '', code: 0 };
      return { out: lines.filter((l) => re.test(l)).join('\n'), code: 0 };
    }
    if (low === 'select-object' || low === 'select') {
      const joined = args.join(' ');
      const mFirst = joined.match(/-first\s+(\d+)/i);
      if (mFirst) {
        const n = Number(mFirst[1]);
        const isTable = lines.length >= 2 && /^[- ]+$/.test(lines[1].trim());
        if (isTable) return { out: [...lines.slice(0, 2), ...lines.slice(2, 2 + n)].join('\n'), code: 0 };
        return { out: lines.slice(0, n).join('\n'), code: 0 };
      }
      const props = args
        .filter((x) => !x.startsWith('-'))
        .join(',')
        .split(',')
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
      if (props.length) {
        const filtered = lines.filter((ln) => {
          const key = ln.split(':')[0].trim().toLowerCase();
          return props.some((p) => key.includes(p));
        });
        if (filtered.length) return { out: filtered.join('\n'), code: 0 };
      }
      return { out: input, code: 0 };
    }
    if (low === 'format-table' || low === 'ft') {
      return { out: input, code: 0 };
    }
    if (low === 'format-list' || low === 'fl') {
      const isTable = lines.length >= 2 && /^[- ]+$/.test(lines[1].trim());
      if (!isTable) return { out: input, code: 0 };
      const cols = lines[0].trim().split(/\s{2,}/);
      const out = [];
      for (const row of lines.slice(2)) {
        if (!row.trim()) continue;
        const vals = row.trim().split(/\s{2,}/);
        cols.forEach((c, i) => out.push(`${c.padEnd(16)} : ${vals[i] || ''}`));
        out.push('');
      }
      return { out: out.join('\n').trim(), code: 0 };
    }
    if (low === 'measure-object' || low === 'measure') {
      const isTable = lines.length >= 2 && /^[- ]+$/.test(lines[1].trim());
      const count = isTable ? lines.slice(2).filter((l) => l.trim()).length : lines.filter((l) => l.trim()).length;
      return { out: `Count    : ${count}\nAverage  :\nSum      :\nMaximum  :\nMinimum  :`, code: 0 };
    }
    if (low === 'sort-object' || low === 'sort') {
      const desc = args.some((a) => /^-desc/i.test(a));
      const isTable = lines.length >= 2 && /^[- ]+$/.test(lines[1].trim());
      if (isTable) {
        const body = lines.slice(2).sort((a, b) => (desc ? b.localeCompare(a) : a.localeCompare(b)));
        return { out: [...lines.slice(0, 2), ...body].join('\n'), code: 0 };
      }
      return { out: [...lines].sort((a, b) => (desc ? b.localeCompare(a) : a.localeCompare(b))).join('\n'), code: 0 };
    }
    return null;
  }

  /* =========================================================================
   *  5. VIGIE-CLI (CLIENT COMMUN DE LA CONSOLE VIGIE AURORA)
   * ========================================================================= */

  function fmtAssetStatus(L, a) {
    const f = V.finding(L, a);
    const c = V.catalog[a.component];
    return [
      `Actif        : ${a.id} (${a.platform} · ${a.service} · ${a.site})`,
      `IP / Série   : ${a.ip} / ${a.serial}`,
      `Responsable  : ${a.owner || 'NON AFFECTÉ'} (source: ${a.source})`,
      `Criticité    : ${a.criticality}/4 · Exposition: ${a.exposure} · Anneau: ${a.ring}`,
      `Canal        : ${a.channel} · En ligne: ${a.online ? 'Oui' : 'Non'} · Auth: ${a.credential ? 'Oui' : 'Non'}`,
      `Composant    : ${c.name} (${c.pkg}) · Hold: ${a.hold ? 'OUI' : 'Non'}`,
      `Version      : active=${a.active} | installée=${a.installed} | cible=${c.fixed}`,
      `Activation   : ${a.pending ? 'EN ATTENTE (' + c.reload + ')' : 'À jour'}`,
      `Recette      : ${V.tested(a) ? 'Validée' : 'Non validée'} · Santé: ${a.healthy ? 'OK' : 'DÉGRADÉE'}`,
      `Dossier      : ${f.id} · Priorité: ${V.priority(L, f)} · État: ${V.status(L, f)}`,
      `Preuve auth. : ${V.evidence(L, f) ? 'Fraîche (' + V.date(f.evidence.at) + ')' : 'Absente ou périmée'}`
    ].join('\n');
  }

  function execVigie(L, args, host) {
    const sub = args[0] || 'help';
    if (sub === 'help' || sub === '--help' || sub === '-h') {
      return [
        'vigie-cli — outil interne Aurora : pilote l’API Tenable Vulnerability Management et l’ITSM',
        '  vigie-cli status [host]                 État détaillé d’un actif',
        '  vigie-cli list [assets|findings|queue]  Lister actifs, résultats ou file',
        '  vigie-cli metrics                       Indicateurs globaux (couverture, MTTR)',
        '  vigie-cli scan --auth|--ext [host]      Lancer un scan authentifié ou externe',
        '  vigie-cli test [host]                   Exécuter la recette métier',
        '  vigie-cli close <findingId>             Clore un dossier réparé et vérifié',
        '  vigie-cli ticket <id> <owner> <motif>   Affecter un ticket de remédiation',
        '  vigie-cli rate <id> <P1..P4> <motif>    Arbitrer la priorité d’un dossier',
        '  vigie-cli dismiss <id> <motif>          Classer un faux positif (rétroportage)',
        '  vigie-cli control <id> <type> <heures>  Appliquer une mesure compensatoire',
        '  vigie-cli verify <id>                   Vérifier une mesure compensatoire',
        '  vigie-cli exception <id> <h> <motif>    Demander une dérogation temporaire',
        '  vigie-cli approve <id>                  Approuver une dérogation (Karim)',
        '  vigie-cli incident <id> <motif>         Déclarer un incident zero-day',
        '  vigie-cli release                       Publier le correctif éditeur zero-day',
        '  vigie-cli deploy <Pilote|Limité|Général> Déployer un anneau Windows',
        '  vigie-cli advance <heures>              Avancer l’horloge de simulation',
        '  vigie-cli report <titre>                Figer un rapport de conformité',
        '  vigie-cli asset <host> [--owner X] [--criticality N] [--credential true|false]',
        '  vigie-cli audit | rings | dossier <id> | forecast [h] | policy | signoff'
      ].join('\n');
    }
    if (sub === 'status') {
      const a = V.asset(L, args[1] || host);
      return fmtAssetStatus(L, a);
    }
    if (sub === 'metrics') {
      const m = V.metrics(L);
      return [
        `Horloge Aurora : ${V.date(L.now)}`,
        `Couverture     : ${m.coverage}% (${m.covered}/${m.total} actifs avec preuve fraîche)`,
        `Résultats      : ${m.open} ouverts (${m.urgent} P1, ${m.late} hors délai, ${m.exceptions} sous dérogation)`,
        `MTTR           : ${m.mttr == null ? '—' : m.mttr + ' h'} (${m.fixed} correction(s) vérifiée(s))`
      ].join('\n');
    }
    if (sub === 'list') {
      const what = args[1] || 'findings';
      if (what === 'assets') {
        return [
          'HOST          PLATFORM  SERVICE       OWNER      VERSION     AUTH',
          ...L.assets.map((a) => `${a.id.padEnd(13)} ${a.platform.padEnd(9)} ${a.service.padEnd(13)} ${(a.owner || '—').padEnd(10)} ${a.active.padEnd(11)} ${a.credential ? 'OK' : 'REFUS'}`)
        ].join('\n');
      }
      if (what === 'queue') {
        const q = V.queue(L);
        if (!q.length) return '[OK] File de remédiation vide.';
        return [
          'PRIO  ID    HOST          SOLDE   ACTION',
          ...q.map((x) => `${x.priority.padEnd(5)} ${x.id.padEnd(5)} ${x.host.padEnd(13)} ${(x.remaining + 'h').padEnd(7)} ${x.action}`)
        ].join('\n');
      }
      return [
        'ID    HOST          PRIO  ÉTAT                VERSION     TICKET',
        ...L.findings.map((f) => {
          const a = V.asset(L, f.host);
          return `${f.id.padEnd(5)} ${f.host.padEnd(13)} ${V.priority(L, f).padEnd(5)} ${V.status(L, f).padEnd(19)} ${a.active.padEnd(11)} ${f.ticket?.id || '—'}`;
        })
      ].join('\n');
    }
    if (sub === 'scan') {
      const method = args.includes('--ext') ? 'Externe' : 'Authentifié';
      const target = args.slice(1).find((x) => !x.startsWith('--')) || host;
      const run = V.scan(L, target, method);
      return `${run.success ? '[OK]' : '[ERR]'} Scan ${method} sur ${target} (${run.id}) : ${run.detail}`;
    }
    if (sub === 'test') {
      const target = args[1] || host;
      const ok = V.test(L, target);
      return ok ? `[OK] Recette métier validée sur ${target}.` : `[ERR] Recette échouée sur ${target} : dépendance métier dégradée ou redémarrage en attente.`;
    }
    if (sub === 'close') {
      if (!args[1]) throw new Error('usage: vigie-cli close <findingId>');
      V.close(L, args[1]);
      return `[OK] Dossier ${args[1]} clos avec preuve complète.`;
    }
    if (sub === 'ticket') {
      if (!args[1] || !args[2]) throw new Error('usage: vigie-cli ticket <findingId> <owner> <motif>');
      const t = V.ticket(L, args[1], args[2], args.slice(3).join(' '));
      return `[OK] Ticket ${t.id} affecté à ${t.owner} sur ${args[1]}.`;
    }
    if (sub === 'rate') {
      if (!args[1] || !args[2]) throw new Error('usage: vigie-cli rate <findingId> <P1..P4> <motif>');
      V.rate(L, args[1], args[2], args.slice(3).join(' '));
      return `[OK] Priorité ${args[2]} enregistrée sur ${args[1]}.`;
    }
    if (sub === 'dismiss') {
      if (!args[1]) throw new Error('usage: vigie-cli dismiss <findingId> <motif>');
      V.dismiss(L, args[1], args.slice(2).join(' '));
      return `[OK] Dossier ${args[1]} classé faux positif.`;
    }
    if (sub === 'control') {
      if (!args[1] || !args[2]) throw new Error('usage: vigie-cli control <findingId> <type> <heures>');
      V.control(L, args[1], args[2], args[3]);
      return `[OK] Mesure compensatoire appliquée sur ${args[1]}.`;
    }
    if (sub === 'verify') {
      if (!args[1]) throw new Error('usage: vigie-cli verify <findingId>');
      V.verify(L, args[1]);
      return `[OK] Mesure compensatoire vérifiée sur ${args[1]}.`;
    }
    if (sub === 'exception') {
      if (!args[1] || !args[2]) throw new Error('usage: vigie-cli exception <findingId> <heures> <motif>');
      V.exception(L, args[1], args[2], args.slice(3).join(' '));
      return `[OK] Demande de dérogation enregistrée sur ${args[1]}.`;
    }
    if (sub === 'approve') {
      if (!args[1]) throw new Error('usage: vigie-cli approve <findingId>');
      V.approve(L, args[1]);
      return `[OK] Dérogation approuvée par Karim sur ${args[1]}.`;
    }
    if (sub === 'incident') {
      if (!args[1]) throw new Error('usage: vigie-cli incident <findingId> <motif>');
      const inc = V.incident(L, args[1], args.slice(2).join(' '));
      return `[OK] Incident ${inc.id} ouvert auprès de l’astreinte.`;
    }
    if (sub === 'release') {
      V.release(L);
      return '[OK] Correctif éditeur publié pour le zero-day.';
    }
    if (sub === 'deploy') {
      if (!args[1]) throw new Error('usage: vigie-cli deploy <Pilote|Limité|Général>');
      V.deploy(L, args[1]);
      return `[OK] Déploiement lancé sur l’anneau ${args[1]}.`;
    }
    if (sub === 'advance') {
      if (!args[1]) throw new Error('usage: vigie-cli advance <heures>');
      V.advance(L, args[1]);
      return `[OK] Horloge avancée à ${V.date(L.now)}.`;
    }
    if (sub === 'report') {
      const r = V.report(L, args.slice(1).join(' ') || 'Bilan CLI ' + V.date(L.now), 'Parc');
      return `[OK] Rapport ${r.id} figé (${r.metrics.coverage}% couverture, ${r.metrics.open} ouverts).`;
    }
    if (sub === 'audit') {
      const rows = V.audit(L);
      const ko = rows.filter((r) => !r.pass);
      return [
        `Audit Aurora : ${rows.length - ko.length}/${rows.length} contrôles conformes (${ko.length} écart(s))`,
        ...ko.slice(0, 12).map((r) => `  [ÉCART] ${r.code.padEnd(7)} ${r.host.padEnd(13)} ${r.severity.padEnd(8)} ${r.title} — ${r.detail}`)
      ].join('\n');
    }
    if (sub === 'rings') {
      return V.rings.map((r) => {
        const w = V.wave(L, r);
        return `Anneau ${r.padEnd(8)} : ${w.targets.length} poste(s) | ${w.pending.length} à patcher | ${w.ready ? '[PRÊT]' : 'BLOQUÉ (' + w.blockers.join('; ') + ')'}`;
      }).join('\n');
    }
    if (sub === 'dossier') {
      if (!args[1]) throw new Error('usage: vigie-cli dossier <findingId>');
      const d = V.dossier(L, args[1]);
      return [
        `Dossier ${d.id} · ${d.host} · ${d.bulletin} · État : ${d.state}`,
        ...d.steps.map((s) => `  ${s.pass ? '[OK]  ' : '[WAIT]'} ${s.label}`)
      ].join('\n');
    }
    if (sub === 'forecast') {
      const h = Number(args[1]) || 48;
      const p = V.forecast(L, h);
      return [
        `Projection à +${h} h (${V.date(p.at)}) :`,
        `  Couverture : ${p.start.coverage}% → ${p.end.coverage}%`,
        `  Nouveaux retards SLA : ${p.delta.filter((d) => d.newLate).length}`,
        `  Preuves expirant     : ${p.delta.filter((d) => d.stale).length}`,
        `  Plans déclenchés     : ${p.runs}`
      ].join('\n');
    }
    if (sub === 'policy') {
      return [
        'Politique SLA Aurora Sport :',
        ...V.priorities.map((p) => `  ${p} : ${L.policies[p]} h`),
        `  Fraîcheur maximale des preuves : ${L.settings.fresh} h`,
        `  Seuil EPSS élevé               : ${L.settings.epss} %`
      ].join('\n');
    }
    if (sub === 'signoff') {
      if (!args[1] || !args[2]) throw new Error('usage: vigie-cli signoff <findingId> <owner> <motif>');
      const rev = V.signoff(L, args[1], args[2], args.slice(3).join(' '));
      return `[OK] Revue indépendante ${rev.id} signée par ${rev.owner} sur ${args[1]}.`;
    }
    if (sub === 'asset') {
      if (!args[1]) throw new Error('usage: vigie-cli asset <host> [--owner X] [--criticality 1-4] [--credential true|false]');
      const target = args[1];
      const patch = {};
      for (let i = 2; i < args.length; i++) {
        if (args[i] === '--owner' && args[i + 1]) patch.owner = args[++i];
        else if (args[i] === '--criticality' && args[i + 1]) patch.criticality = Number(args[++i]);
        else if (args[i] === '--credential' && args[i + 1]) patch.credential = args[++i] === 'true' || args[i] === '1';
      }
      V.edit(L, target, patch);
      return `[OK] Actif ${target} mis à jour dans la CMDB Vigie.`;
    }
    throw new Error(`vigie-cli: unknown subcommand '${sub}'. Run 'vigie-cli help'.`);
  }

  /* =========================================================================
   *  6. INTERPRÉTEUR LINUX (Debian/Ubuntu 24.04 LTS)
   * ========================================================================= */

  function linuxPackages(L, a) {
    const c = V.catalog[a.component];
    const mainStatus = a.hold ? 'hi' : 'ii';
    return [
      { status: mainStatus, name: c.pkg, ver: a.installed, arch: 'amd64', desc: `${c.name} (active: ${a.active}${a.pending ? ', restart required' : ''})` },
      { status: 'ii', name: 'base-files', ver: '13ubuntu10.1', arch: 'amd64', desc: 'Debian base system miscellaneous files' },
      { status: 'ii', name: 'debsecan', ver: '0.4.20.1', arch: 'all', desc: 'Debian Security Analyzer' },
      { status: 'ii', name: 'libc6', ver: '2.39-0ubuntu8.3', arch: 'amd64', desc: 'GNU C Library: Shared libraries' },
      { status: 'ii', name: 'linux-image-6.8.0-49-generic', ver: '6.8.0-49.49', arch: 'amd64', desc: 'Signed kernel image generic' },
      { status: 'ii', name: 'needrestart', ver: '3.6-7ubuntu4.2', arch: 'all', desc: 'check which daemons need to be restarted after library upgrades' },
      { status: 'ii', name: 'openssh-server', ver: '1:9.6p1-3ubuntu13.5', arch: 'amd64', desc: 'secure shell (SSH) server, for secure access' },
      { status: 'ii', name: 'openssl', ver: '3.0.13-0ubuntu3.4', arch: 'amd64', desc: 'Secure Sockets Layer toolkit - cryptographic utility' },
      { status: 'ii', name: 'systemd', ver: '255.4-1ubuntu8.4', arch: 'amd64', desc: 'system and service manager' },
      { status: 'ii', name: 'unattended-upgrades', ver: '2.9.1+nmu4ubuntu1', arch: 'all', desc: 'automatic installation of security upgrades' }
    ];
  }

  function execLinux(S, L, a, cmd, args) {
    const c = V.catalog[a.component];

    if (cmd === 'sudo') {
      let i = 0;
      let listMode = false;
      while (i < args.length && args[i].startsWith('-')) {
        if (args[i] === '-l') listMode = true;
        else if (args[i] === '-u' && i + 1 < args.length) i++;
        i++;
      }
      if (listMode) {
        return {
          out: [
            `Matching Defaults entries for quentin on ${a.id}:`,
            '    env_reset, mail_badpass, secure_path=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
            `User quentin may run the following commands on ${a.id}:`,
            '    (ALL : ALL) NOPASSWD: ALL'
          ].join('\n'),
          code: 0
        };
      }
      const rest = args.slice(i);
      if (!rest.length) {
        return { out: 'usage: sudo -h | -K | -k | -V\nusage: sudo [-u user] <command> [args...]', code: 1 };
      }
      return execLinux(S, L, a, rest[0], rest.slice(1));
    }

    if (cmd === 'uname') {
      const { flags } = parseFlags(args, []);
      if (flags.r) return { out: '6.8.0-49-generic', code: 0 };
      if (flags.s) return { out: 'Linux', code: 0 };
      if (flags.n) return { out: a.id, code: 0 };
      if (flags.m) return { out: 'x86_64', code: 0 };
      if (flags.v) return { out: '#49-Ubuntu SMP PREEMPT_DYNAMIC', code: 0 };
      if (flags.a || !args.length) {
        return { out: `Linux ${a.id} 6.8.0-49-generic #49-Ubuntu SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`, code: 0 };
      }
      return { out: `uname: invalid option -- '${args[0]}'\nTry 'uname --help' for more information.`, code: 1 };
    }

    if (cmd === 'hostname') {
      if (args.includes('-f') || args.includes('--fqdn')) return { out: `${a.id}.aurora.local`, code: 0 };
      if (args.includes('-I')) return { out: a.ip, code: 0 };
      return { out: a.id, code: 0 };
    }

    if (cmd === 'whoami') return { out: 'quentin', code: 0 };
    if (cmd === 'id') return { out: 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),27(sudo),114(adm)', code: 0 };
    if (cmd === 'pwd') return { out: '/home/quentin', code: 0 };
    if (cmd === 'date') return { out: V.date(L.now), code: 0 };
    if (cmd === 'uptime') {
      return { out: ` 08:00:00 up 14 days,  3:12,  1 user,  load average: 0.14, 0.11, 0.08`, code: 0 };
    }

    if (cmd === 'echo' || cmd === 'printf') {
      const text = args.join(' ').replace(/\\n/g, '\n');
      return { out: text, code: 0 };
    }

    if (cmd === 'env') {
      return {
        out: [
          `HOSTNAME=${a.id}`,
          'USER=quentin',
          'HOME=/home/quentin',
          'SHELL=/bin/bash',
          'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
          'LANG=en_US.UTF-8',
          `AURORA_SERVICE=${a.service}`
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'which') {
      if (!args.length) return { out: '', code: 1 };
      const known = ['apt', 'apt-get', 'apt-cache', 'apt-mark', 'dpkg', 'dpkg-query', 'dpkg-reconfigure', 'nmap', 'oscap', 'needrestart', 'systemctl', 'journalctl', 'unattended-upgrade', 'unattended-upgrades', 'debsecan', 'reboot', 'sudo', 'grep', 'sed', 'cat', 'ls', 'uname', 'vigie-cli'];
      const out = [];
      let ok = true;
      for (const k of args) {
        if (known.includes(k)) out.push(`/usr/bin/${k}`);
        else ok = false;
      }
      return { out: out.join('\n'), code: ok ? 0 : 1 };
    }

    if (cmd === 'ls') {
      const { flags, pos } = parseFlags(args, []);
      const target = pos[0] || '.';
      if (target === '/var/run/reboot-required' || target === '/run/reboot-required') {
        if (a.pending && c.reload === 'boot') {
          return {
            out: flags.l || flags.la ? '-rw-r--r-- 1 root root 32 Nov 16 08:00 /var/run/reboot-required' : '/var/run/reboot-required',
            code: 0
          };
        }
        return { out: `ls: cannot access '${target}': No such file or directory`, code: 2 };
      }
      if (target === '/var/run' || target === '/var/run/') {
        const items = ['lock', 'log', 'sshd.pid', 'systemd', 'user'];
        if (a.pending && c.reload === 'boot') items.push('reboot-required', 'reboot-required.pkgs');
        return { out: items.join('  '), code: 0 };
      }
      if (target === '/etc/apt/apt.conf.d' || target === '/etc/apt/apt.conf.d/') {
        const items = ['01autoremove', '10periodic', '20auto-upgrades', '50unattended-upgrades', '70debconf'];
        if (flags.l) {
          return {
            out: items.map((f) => `-rw-r--r-- 1 root root  412 Nov 16 08:00 ${f}`).join('\n'),
            code: 0
          };
        }
        return { out: items.join('  '), code: 0 };
      }
      if (target === '/var/log/unattended-upgrades' || target === '/var/log/unattended-upgrades/') {
        return { out: 'unattended-upgrades.log  unattended-upgrades-dpkg.log', code: 0 };
      }
      if (target === '.' || target === '~' || target === '/home/quentin') {
        if (flags.l) {
          return {
            out: [
              'total 12',
              '-rw-r--r-- 1 quentin quentin  214 Nov 16 08:00 README-aurora.txt',
              '-rw-r--r-- 1 quentin quentin  188 Nov 16 08:00 patch-notes.log',
              'drwxr-xr-x 2 quentin quentin 4096 Nov 16 08:00 scripts'
            ].join('\n'),
            code: 0
          };
        }
        return { out: 'README-aurora.txt  patch-notes.log  scripts/', code: 0 };
      }
      const f = readLinuxFile(L, a, target);
      if (f !== null) return { out: target, code: 0 };
      return { out: `ls: cannot access '${target}': No such file or directory`, code: 2 };
    }

    if (cmd === 'cat') {
      const { pos } = parseFlags(args, []);
      if (!pos.length) return { out: 'cat: missing file operand', code: 1 };
      const out = [];
      let code = 0;
      for (const p of pos) {
        const content = readLinuxFile(L, a, p);
        if (content === null) {
          out.push(`cat: ${p}: No such file or directory`);
          code = 1;
        } else {
          out.push(content);
        }
      }
      return { out: out.join('\n'), code };
    }

    if (cmd === 'sed') {
      const { flags, pos } = parseFlags(args, ['e']);
      const expr = flags.e || pos[0];
      const file = flags.e ? pos[0] : pos[1];
      if (!expr || !file) return { out: 'sed: missing expression or file operand', code: 1 };
      const content = readLinuxFile(L, a, file);
      if (content === null) return { out: `sed: can't read ${file}: No such file or directory`, code: 2 };
      const m = expr.match(/^s(.)(.+?)\1(.*?)\1([gi]*)$/);
      if (!m) return { out: `sed: -e expression #1: unknown command: \`${expr}'`, code: 1 };
      const re = new RegExp(m[2], m[4] || '');
      const updated = content.split('\n').map((ln) => ln.replace(re, m[3])).join('\n');
      if (flags.i) {
        writeLinuxFile(L, a, file, updated, false);
        return { out: '', code: 0 };
      }
      return { out: updated, code: 0 };
    }

    if (cmd === 'grep' || cmd === 'egrep') {
      const { flags, pos } = parseFlags(args, []);
      if (pos.length < 2) return { out: 'Usage: grep [OPTION]... PATTERNS [FILE]...', code: 2 };
      const pat = pos[0];
      const file = pos[1];
      const content = readLinuxFile(L, a, file);
      if (content === null) return { out: `grep: ${file}: No such file or directory`, code: 2 };
      return applyUnixPipe(content, 'grep', [...args.filter((x) => x.startsWith('-')), pat]);
    }

    if (cmd === 'dpkg' || cmd === 'dpkg-query') {
      if (args.includes('--compare-versions')) {
        const idx = args.indexOf('--compare-versions');
        const v1 = args[idx + 1];
        const op = args[idx + 2];
        const v2 = args[idx + 3];
        if (!v1 || !op || !v2) {
          return { out: 'dpkg: error: --compare-versions takes three arguments: <version> <relation> <version>', code: 2 };
        }
        const cmp = compareDebVersions(v1, v2);
        const ops = { lt: cmp < 0, le: cmp <= 0, eq: cmp === 0, ne: cmp !== 0, ge: cmp >= 0, gt: cmp > 0 };
        if (!(op in ops)) {
          return { out: `dpkg: error: unknown relation '${op}' in --compare-versions`, code: 2 };
        }
        return { out: '', code: ops[op] ? 0 : 1 };
      }
      const { flags, pos } = parseFlags(args, ['s', 'L', 'W']);
      const pkgs = linuxPackages(L, a);
      if (flags.s || flags.status) {
        const target = typeof flags.s === 'string' ? flags.s : (pos[0] || c.pkg);
        const p = pkgs.find((x) => x.name === target);
        if (!p) return { out: `dpkg-query: package '${target}' is not installed and no information is available`, code: 1 };
        return {
          out: [
            `Package: ${p.name}`,
            `Status: ${p.status === 'hi' ? 'hold ok installed' : 'install ok installed'}`,
            'Priority: optional',
            'Section: net',
            'Maintainer: Aurora SecOps <secops@aurora-sport.fr>',
            `Architecture: ${p.arch}`,
            `Version: ${p.ver}`,
            `Description: ${p.desc}`
          ].join('\n'),
          code: 0
        };
      }
      if (flags.L) {
        const target = typeof flags.L === 'string' ? flags.L : (pos[0] || c.pkg);
        const p = pkgs.find((x) => x.name === target);
        if (!p) return { out: `dpkg-query: package '${target}' is not installed`, code: 1 };
        return {
          out: [
            '/.',
            '/usr',
            `/usr/sbin/${p.name}`,
            `/lib/systemd/system/${p.name}.service`,
            `/etc/${p.name}/${p.name}.conf`,
            `/usr/share/doc/${p.name}/changelog.Debian.gz`
          ].join('\n'),
          code: 0
        };
      }
      if (flags.W || flags.show) {
        const filter = typeof flags.W === 'string' ? flags.W : pos[0];
        const list = filter ? pkgs.filter((x) => x.name.includes(filter.replace(/\*/g, ''))) : pkgs;
        if (!list.length) return { out: `dpkg-query: no packages found matching ${filter}`, code: 1 };
        return { out: list.map((p) => `${p.name}\t${p.ver}`).join('\n'), code: 0 };
      }
      // Default: dpkg -l [pattern]
      const pat = pos[0] ? pos[0].replace(/\*/g, '') : '';
      const list = pat ? pkgs.filter((x) => x.name.includes(pat)) : pkgs;
      if (!list.length) return { out: `dpkg-query: no packages found matching ${pos[0]}`, code: 1 };
      return {
        out: [
          'Desired=Unknown/Install/Remove/Purge/Hold',
          '| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend',
          '|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)',
          '||/ Name                           Version                 Architecture Description',
          '+++-==============================-=======================-============-==============================================',
          ...list.map((p) => `${p.status}  ${p.name.padEnd(30)} ${p.ver.padEnd(23)} ${p.arch.padEnd(12)} ${p.desc}`)
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'apt-mark') {
      const sub = args[0] || '';
      const pkg = args[1] || '';
      if (sub === 'showhold') {
        return { out: a.hold ? c.pkg : '', code: 0 };
      }
      if (sub === 'hold') {
        if (!pkg) return { out: 'E: No packages found', code: 100 };
        if (pkg !== c.pkg) return { out: `E: Unable to locate package ${pkg}`, code: 100 };
        if (a.hold) return { out: `${c.pkg} was already set on hold.`, code: 0 };
        V.edit(L, a.id, { hold: true });
        return { out: `${c.pkg} set on hold.`, code: 0 };
      }
      if (sub === 'unhold') {
        if (!pkg) return { out: 'E: No packages found', code: 100 };
        if (pkg !== c.pkg) return { out: `E: Unable to locate package ${pkg}`, code: 100 };
        if (!a.hold) return { out: `${c.pkg} was already not hold.`, code: 0 };
        V.edit(L, a.id, { hold: false });
        return { out: `Canceled hold on ${c.pkg}.`, code: 0 };
      }
      if (sub === 'showmanual') {
        return { out: [c.pkg, 'openssh-server', 'unattended-upgrades', 'needrestart', 'debsecan'].join('\n'), code: 0 };
      }
      if (sub === 'showauto') {
        return { out: ['libc6', 'openssl', 'base-files'].join('\n'), code: 0 };
      }
      return { out: `E: Invalid operation ${sub || '(none)'}\nUsage: apt-mark {hold|unhold|showhold|showmanual|showauto} [pkg]`, code: 100 };
    }

    if (cmd === 'apt-cache') {
      const sub = args[0] || 'policy';
      const target = args[1] || c.pkg;
      const pkgs = linuxPackages(L, a);
      const p = pkgs.find((x) => x.name === target);
      if (sub === 'policy') {
        if (!p) return { out: `N: Unable to locate package ${target}`, code: 100 };
        const avail = target === c.pkg && V.available(L, a) ? c.fixed : p.ver;
        const lines = [
          `${p.name}:`,
          `  Installed: ${p.ver}`,
          `  Candidate: ${avail}`,
          '  Version table:'
        ];
        if (avail !== p.ver) {
          lines.push(`     ${avail} 500`);
          lines.push('        500 https://repo.aurora.local/ubuntu noble-security/main amd64 Packages');
        }
        lines.push(` *** ${p.ver} ${a.hold && target === c.pkg ? '1000 (held)' : '100'}`);
        lines.push('        100 /var/lib/dpkg/status');
        return { out: lines.join('\n'), code: 0 };
      }
      if (sub === 'show') {
        if (!p) return { out: `N: Unable to locate package ${target}\nE: No packages found`, code: 100 };
        const avail = target === c.pkg && V.available(L, a) ? c.fixed : p.ver;
        return {
          out: [
            `Package: ${p.name}`,
            `Version: ${avail}`,
            'Priority: optional',
            'Section: universe/net',
            `Architecture: ${p.arch}`,
            'Maintainer: Aurora SecOps <secops@aurora-sport.fr>',
            'Depends: libc6 (>= 2.38), openssl (>= 3.0.13), systemd',
            'Filename: pool/main/a/' + p.name + '/' + p.name + '_' + avail + '_amd64.deb',
            'Size: 1842600',
            'SHA256: 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
            `Description: ${p.desc}`
          ].join('\n'),
          code: 0
        };
      }
      if (sub === 'madison') {
        if (!p) return { out: '', code: 0 };
        const avail = target === c.pkg && V.available(L, a) ? c.fixed : p.ver;
        return {
          out: `${p.name.padEnd(16)} | ${avail.padEnd(14)} | https://repo.aurora.local/ubuntu noble-security/main amd64 Packages`,
          code: 0
        };
      }
      if (sub === 'depends') {
        if (!p) return { out: `E: No packages found`, code: 100 };
        return { out: `${p.name}\n  Depends: libc6\n  Depends: openssl\n  Depends: systemd`, code: 0 };
      }
      if (sub === 'search') {
        const q = (args[1] || '').toLowerCase();
        const hits = pkgs.filter((x) => x.name.toLowerCase().includes(q) || x.desc.toLowerCase().includes(q));
        return { out: hits.map((x) => `${x.name} - ${x.desc}`).join('\n'), code: 0 };
      }
      return { out: `E: Invalid operation ${sub}`, code: 100 };
    }

    if (cmd === 'apt' || cmd === 'apt-get') {
      const { flags, pos } = parseFlags(args, []);
      const act = pos[0] || '';
      const dryRun = !!(flags['dry-run'] || flags.s || flags.simulate);

      if (act === 'update') {
        V.update(L, a.id);
        const upgradable = a.installed !== c.fixed && V.available(L, a) ? 1 : 0;
        return {
          out: [
            'Hit:1 https://repo.aurora.local/ubuntu noble InRelease',
            'Get:2 https://repo.aurora.local/ubuntu noble-security InRelease [126 kB]',
            'Get:3 https://repo.aurora.local/ubuntu noble-updates InRelease [126 kB]',
            'Fetched 252 kB in 1s (418 kB/s)',
            'Reading package lists... Done',
            'Building dependency tree... Done',
            'Reading state information... Done',
            upgradable
              ? `1 package can be upgraded. Run 'apt list --upgradable' to see it.`
              : 'All packages are up to date.',
            `[OK] APT index updated on ${a.id}.`
          ].join('\n'),
          code: 0
        };
      }

      if (act === 'list') {
        const pkgs = linuxPackages(L, a);
        if (flags.upgradable) {
          if (a.installed === c.fixed || !V.available(L, a)) {
            return { out: 'Listing... Done', code: 0 };
          }
          return {
            out: `Listing... Done\n${c.pkg}/noble-security ${c.fixed} amd64 [upgradable from: ${a.installed}]${a.hold ? ' [held]' : ''}`,
            code: 0
          };
        }
        if (flags.installed || !Object.keys(flags).length) {
          return {
            out: [
              'Listing... Done',
              ...pkgs.map((p) => `${p.name}/noble,now ${p.ver} ${p.arch} [installed${p.status === 'hi' ? ',held' : ''}]`)
            ].join('\n'),
            code: 0
          };
        }
        return { out: 'Listing... Done', code: 0 };
      }

      if (act === 'show') {
        return execLinux(S, L, a, 'apt-cache', ['show', pos[1] || c.pkg]);
      }

      if (act === 'upgrade' || act === 'dist-upgrade' || act === 'full-upgrade') {
        if (a.installed === c.fixed) {
          return { out: 'Reading package lists... Done\nBuilding dependency tree... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.', code: 0 };
        }
        if (!V.available(L, a)) {
          return { out: 'Reading package lists... Done\n0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.', code: 0 };
        }
        if (a.hold) {
          return {
            out: [
              'Reading package lists... Done',
              'Building dependency tree... Done',
              'The following packages have been kept back:',
              `  ${c.pkg}`,
              '0 upgraded, 0 newly installed, 0 to remove and 1 not upgraded.'
            ].join('\n'),
            code: 0
          };
        }
        if (dryRun) {
          return {
            out: [
              'NOTE: This is only a simulation!',
              `Inst ${c.pkg} [${a.installed}] (${c.fixed} Aurora:24.04/noble-security [amd64])`,
              `Conf ${c.pkg} (${c.fixed} Aurora:24.04/noble-security [amd64])`
            ].join('\n'),
            code: 0
          };
        }
        V.install(L, a.id);
        return {
          out: [
            'Reading package lists... Done',
            'Building dependency tree... Done',
            'The following packages will be upgraded:',
            `  ${c.pkg}`,
            '1 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.',
            `Get:1 https://repo.aurora.local/ubuntu noble-security/main amd64 ${c.pkg} amd64 ${c.fixed} [1,842 kB]`,
            `Unpacking ${c.pkg} (${c.fixed}) over (${c.old}) ...`,
            `Setting up ${c.pkg} (${c.fixed}) ...`,
            `[OK] ${c.pkg} ${c.fixed} installed. ${a.pending ? (c.reload === 'boot' ? 'System restart required (sudo reboot).' : 'Service restart required (sudo systemctl restart ' + c.pkg + ').') : ''}`
          ].join('\n'),
          code: 0
        };
      }

      if (act === 'install') {
        const targets = pos.slice(1);
        if (!targets.length) return { out: 'E: No packages specified for installation.', code: 100 };
        const pkg = targets[0];
        if (pkg === 'unattended-upgrades' || pkg === 'needrestart' || pkg === 'debsecan') {
          return { out: `${pkg} is already the newest version.`, code: 0 };
        }
        if (pkg !== c.pkg) {
          return { out: `Reading package lists... Done\nE: Unable to locate package ${pkg}`, code: 100 };
        }
        if (a.hold) {
          return {
            out: `Reading package lists... Done\nE: Held packages were changed and -y was used without --allow-change-held-packages.\nE: Package '${c.pkg}' is on hold. Run 'sudo apt-mark unhold ${c.pkg}' first.`,
            code: 100
          };
        }
        if (a.installed === c.fixed) {
          return { out: `${c.pkg} is already the newest version (${c.fixed}).\n0 upgraded, 0 newly installed, 0 to remove.`, code: 0 };
        }
        if (dryRun) {
          return {
            out: [
              'NOTE: This is only a simulation!',
              `Inst ${c.pkg} [${a.installed}] (${c.fixed} Aurora:24.04/noble-security [amd64])`,
              `Conf ${c.pkg} (${c.fixed} Aurora:24.04/noble-security [amd64])`
            ].join('\n'),
            code: 0
          };
        }
        V.install(L, a.id);
        return {
          out: [
            'Reading package lists... Done',
            'Building dependency tree... Done',
            flags['only-upgrade'] ? `Upgrading ${c.pkg} (--only-upgrade)...` : `The following packages will be upgraded: ${c.pkg}`,
            `Unpacking ${c.pkg} (${c.fixed}) over (${c.old}) ...`,
            `Setting up ${c.pkg} (${c.fixed}) ...`,
            `[OK] ${c.pkg} ${c.fixed} installed. ${a.pending ? (c.reload === 'boot' ? 'System restart required (sudo reboot).' : 'Service restart required (sudo systemctl restart ' + c.pkg + ').') : ''}`
          ].join('\n'),
          code: 0
        };
      }

      if (act === 'autoremove' || act === 'clean' || act === 'check') {
        return { out: 'Reading package lists... Done\nBuilding dependency tree... Done\n0 upgraded, 0 newly installed, 0 to remove.', code: 0 };
      }

      return { out: `E: Invalid operation ${act || '(none)'}`, code: 100 };
    }

    if (cmd === 'needrestart') {
      const { flags } = parseFlags(args, ['r']);
      const mode = flags.r || (flags.b ? 'b' : 'l');
      const kernelPending = a.pending && c.reload === 'boot';
      const svcPending = a.pending && c.reload === 'service';

      if (flags.b) {
        const lines = [
          'NEEDRESTART-VER: 3.6',
          'NEEDRESTART-KCUR: 6.8.0-49-generic',
          `NEEDRESTART-KEXP: ${kernelPending ? '6.8.0-51-generic' : '6.8.0-49-generic'}`,
          `NEEDRESTART-KSTA: ${kernelPending ? '3' : '1'}`
        ];
        if (svcPending) lines.push(`NEEDRESTART-SVC: ${c.pkg}.service`);
        return { out: lines.join('\n'), code: 0 };
      }

      if (mode === 'a') {
        if (svcPending) {
          V.activate(L, a.id, 'service');
          return {
            out: [
              'Scanning processes...',
              'Restarting services...',
              ` systemctl restart ${c.pkg}.service`,
              `[OK] Service ${c.pkg}.service restarted. Active version: ${a.active}.`
            ].join('\n'),
            code: 0
          };
        }
        if (kernelPending) {
          return {
            out: [
              'Scanning processes...',
              'Scanning linux images...',
              `Pending kernel/core upgrade detected (${c.pkg} ${a.installed}).`,
              'Manual reboot required: sudo reboot'
            ].join('\n'),
            code: 0
          };
        }
        return { out: 'Scanning processes...\nNo services need to be restarted.', code: 0 };
      }

      return {
        out: [
          'Scanning processes...',
          'Scanning candidates...',
          'Scanning linux images...',
          '',
          kernelPending
            ? `Running kernel/core seems to be up-to-date? NO — ${c.pkg} ${a.installed} requires a full reboot.`
            : 'Running kernel seems to be up-to-date.',
          '',
          svcPending
            ? `Services to be restarted:\n systemctl restart ${c.pkg}.service`
            : 'No services need to be restarted.'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'systemctl') {
      const { flags, pos } = parseFlags(args, ['type', 'state']);
      const act = pos[0] || 'status';
      const unitRaw = pos[1] || `${c.pkg}.service`;
      const unit = unitRaw.endsWith('.service') ? unitRaw : `${unitRaw}.service`;
      const knownUnits = [`${c.pkg}.service`, 'sshd.service', 'unattended-upgrades.service', 'vigie-agent.service', 'cron.service'];

      if (act === 'list-units') {
        const rows = knownUnits.map((u) => {
          const active = u === 'unattended-upgrades.service'
            ? (a.automatic ? 'active   running' : 'inactive dead   ')
            : (u === `${c.pkg}.service` && !a.healthy ? 'failed   failed ' : 'active   running');
          return `  ${u.padEnd(32)} loaded ${active}  ${u.replace('.service', '')} daemon`;
        });
        const filtered = flags.state ? rows.filter((r) => r.includes(flags.state)) : rows;
        return {
          out: [
            '  UNIT                             LOAD   ACTIVE   SUB      DESCRIPTION',
            ...filtered,
            '',
            `${filtered.length} loaded units listed.`
          ].join('\n'),
          code: 0
        };
      }

      if (act === 'daemon-reload') {
        return { out: '', code: 0 };
      }

      if (!knownUnits.includes(unit)) {
        return { out: `Unit ${unit} could not be found.`, code: 4 };
      }

      if (act === 'is-active') {
        if (unit === 'unattended-upgrades.service') {
          return { out: a.automatic ? 'active' : 'inactive', code: a.automatic ? 0 : 3 };
        }
        if (unit === `${c.pkg}.service` && !a.healthy) return { out: 'failed', code: 3 };
        return { out: 'active', code: 0 };
      }

      if (act === 'is-enabled') {
        if (unit === 'unattended-upgrades.service') {
          return { out: a.automatic ? 'enabled' : 'disabled', code: a.automatic ? 0 : 1 };
        }
        return { out: 'enabled', code: 0 };
      }

      if (act === 'enable' || act === 'disable') {
        if (unit === 'unattended-upgrades.service') {
          const en = act === 'enable';
          V.edit(L, a.id, { automatic: en, channel: en ? 'unattended-upgrades' : 'APT' });
          return { out: `[OK] ${en ? 'Created' : 'Removed'} symlink /etc/systemd/system/multi-user.target.wants/unattended-upgrades.service.`, code: 0 };
        }
        return { out: `[OK] Unit ${unit} ${act}d.`, code: 0 };
      }

      if (act === 'status') {
        if (unit === 'unattended-upgrades.service') {
          return {
            out: [
              `● unattended-upgrades.service - Unattended Upgrades Shutdown`,
              `     Loaded: loaded (/lib/systemd/system/unattended-upgrades.service; ${a.automatic ? 'enabled' : 'disabled'})`,
              `     Active: ${a.automatic ? 'active (running)' : 'inactive (dead)'}`,
              `       Docs: man:unattended-upgrade(8)`
            ].join('\n'),
            code: a.automatic ? 0 : 3
          };
        }
        return {
          out: [
            `● ${unit} - ${unit === c.pkg + '.service' ? c.name : unit}`,
            `     Loaded: loaded (/lib/systemd/system/${unit}; enabled; preset: enabled)`,
            `     Active: ${a.healthy ? 'active (running)' : 'failed (Result: exit-code)'} since Mon 2026-11-02 04:48:00 UTC`,
            `   Main PID: 1402 (${unit.replace('.service', '')})`,
            `     Memory: 48.2M`,
            `     ActiveVersion: ${a.active}${a.pending && unit === c.pkg + '.service' ? ' [RESTART REQUIRED]' : ''}`
          ].join('\n'),
          code: a.healthy ? 0 : 3
        };
      }

      if (act === 'restart' || act === 'reload') {
        if (unit === `${c.pkg}.service`) {
          V.activate(L, a.id, 'service');
          return { out: `[OK] Service ${unit} restarted. Active version in memory: ${a.active}.`, code: 0 };
        }
        return { out: `[OK] Service ${unit} restarted.`, code: 0 };
      }

      return { out: `Unknown command verb ${act}.`, code: 1 };
    }

    if (cmd === 'reboot' || cmd === 'shutdown') {
      if (cmd === 'shutdown' && !args.includes('-r')) {
        return { out: 'Usage: shutdown -r now (only reboot is permitted in this lab)', code: 1 };
      }
      V.activate(L, a.id, 'boot');
      return {
        out: [
          `Broadcast message from quentin@${a.id} (pts/0):`,
          'The system will reboot now!',
          `[OK] ${a.id} rebooted cleanly. Active version in memory: ${a.active}.`
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'unattended-upgrade' || cmd === 'unattended-upgrades') {
      const { flags } = parseFlags(args, []);
      const bad = Object.keys(flags).find((k) => !['dry-run', 'd', 'debug', 'v', 'verbose'].includes(k));
      if (bad) {
        return {
          out: `Usage: unattended-upgrade [options]\n\nunattended-upgrade: error: no such option: ${bad.length > 1 ? '--' : '-'}${bad}\n(Activation : sudo dpkg-reconfigure -plow unattended-upgrades)`,
          code: 2
        };
      }
      const dry = !!(flags['dry-run'] || flags.d || flags.debug);
      const canUpgrade = a.installed !== c.fixed && V.available(L, a) && !a.hold;
      const lines = [
        'Initial blacklist: ' + (a.hold ? c.pkg : ''),
        'Initial whitelist (not strict): ',
        'Starting unattended upgrades script',
        'Allowed origins are: o=Ubuntu,a=noble, o=Ubuntu,a=noble-security, o=Aurora,a=noble-security',
        `Checking: ${c.pkg} ([<Origin component:'main' archive:'noble-security' origin:'Aurora'>])`
      ];
      if (a.hold) {
        lines.push(`Package ${c.pkg} is kept back because it is on hold.`);
      } else if (canUpgrade) {
        lines.push(`Packages that will be upgraded: ${c.pkg}`);
        if (dry) {
          lines.push('Option --dry-run given, *not* performing real actions');
          lines.push(`Packages that would be upgraded: ${c.pkg} (${a.installed} -> ${c.fixed})`);
        } else {
          V.update(L, a.id);
          V.install(L, a.id);
          lines.push(`[OK] Installed security upgrade: ${c.pkg} ${c.fixed}`);
        }
      } else {
        lines.push('No packages found that can be upgraded unattended and no pending auto-removals');
      }
      return { out: lines.join('\n'), code: 0 };
    }

    if (cmd === 'dpkg-reconfigure') {
      const pkg = args.filter((x) => !x.startsWith('-') && x !== 'noninteractive' && x !== 'low').pop();
      if (!pkg) return { out: 'Usage: dpkg-reconfigure [options] packages', code: 1 };
      if (pkg !== 'unattended-upgrades') {
        return { out: `/usr/sbin/dpkg-reconfigure: ${pkg} is not installed`, code: 1 };
      }
      const files = hostFiles(L, a.id);
      delete files['/etc/apt/apt.conf.d/20auto-upgrades'];
      V.edit(L, a.id, { automatic: true, channel: 'unattended-upgrades' });
      return {
        out: [
          'Mises à jour automatiques — Faut-il automatiquement télécharger et installer les mises à jour de stabilité ? <Oui>',
          '',
          'Replacing config file /etc/apt/apt.conf.d/20auto-upgrades with new version'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'nmap') {
      if (args.includes('--version') || args.includes('-V')) {
        return { out: 'Nmap version 7.94SVN ( https://nmap.org )\nPlatform: x86_64-pc-linux-gnu', code: 0 };
      }
      const { pos } = parseFlags(args.filter((x) => x !== '-sV' && x !== '-Pn'), ['p']);
      const flags = { sV: args.includes('-sV') };
      const tgt = pos[0];
      if (!tgt) return { out: 'Nmap 7.94SVN ( https://nmap.org )\nUsage: nmap [Scan Type(s)] [Options] {target specification}', code: 1 };
      const t = L.assets.find((x) => x.id.toLowerCase() === tgt.toLowerCase().replace('.aurora.local', '') || x.ip === tgt);
      const head = `Starting Nmap 7.94SVN ( https://nmap.org ) at ${V.date(L.now).replace(' UTC', '')} UTC`;
      if (!t) return { out: `${head}\nFailed to resolve "${tgt}".\nWARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 0.05 seconds`, code: 0 };
      const tc = V.catalog[t.component];
      const svc = {
        web: ['443/tcp', 'ssl/http', `aurora-web httpd ${tc.old.split('-')[0]}`],
        agent: ['9100/tcp', 'http', `aurora-agent httpd ${tc.old.split('-')[0]}`],
        core: ['8080/tcp', 'http', `aurora-core docd ${tc.old.split('-')[0]}`],
        zero: ['8443/tcp', 'ssl/http', `aurora-sync ${tc.old.split('-')[0]}`],
        edge: ['4443/tcp', 'ssl/http', 'AuroraGate management httpd'],
        win: ['445/tcp', 'microsoft-ds?', '']
      }[t.component];
      if (!t.online) return { out: `${head}\nNote: Host seems down. If it is really up, but blocking our ping probes, try -Pn\nNmap done: 1 IP address (0 hosts up) scanned in 3.04 seconds`, code: 0 };
      const lines = [head, `Nmap scan report for ${t.id.toLowerCase()}.aurora.local (${t.ip})`, 'Host is up (0.00048s latency).', ''];
      if (flags.sV) lines.push('PORT     STATE SERVICE       VERSION', `${svc[0].padEnd(8)} open  ${svc[1].padEnd(13)} ${svc[2]}`.trimEnd());
      else lines.push('PORT     STATE SERVICE', `${svc[0].padEnd(8)} open  ${svc[1].replace('ssl/', '')}`);
      lines.push('');
      if (flags.sV) lines.push('Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .');
      lines.push(`Nmap done: 1 IP address (1 host up) scanned in ${flags.sV ? '12.31' : '0.42'} seconds`);
      return { out: lines.join('\n'), code: 0 };
    }

    if (cmd === 'oscap') {
      if (args.includes('--version') || args.includes('-V')) {
        return { out: 'OpenSCAP command line tool (oscap) 1.3.9\nCopyright 2009--2023 Red Hat Inc., Durham, North Carolina.', code: 0 };
      }
      if (args[0] !== 'oval' || args[1] !== 'eval') {
        return { out: 'oscap -> oval -> eval\nUsage: oscap oval eval [options] [--id definition-id] OVAL_FILE\n(Les autres modules d’oscap ne sont pas simulés ici.)', code: 1 };
      }
      const file = args.filter((x) => /\.xml(\.bz2)?$/.test(x)).pop();
      if (!file) return { out: 'oscap: no OVAL file specified', code: 1 };
      if (!/oval/i.test(file)) return { out: `OpenSCAP Error: Unable to open file: '${file}' [oscap_source.c:296]`, code: 1 };
      const vuln = a.installed !== c.fixed;
      const lines = [
        `Definition oval:lab.aurora.noble:def:${4101 + Object.keys(V.catalog).indexOf(a.component)}000000: ${vuln ? 'true' : 'false'}`,
        'Evaluation done.'
      ];
      const ri = args.indexOf('--report');
      if (ri >= 0 && args[ri + 1]) {
        hostFiles(L, a.id)[args[ri + 1]] = `<html><!-- Rapport OVAL ${a.id} : ${c.pkg} ${a.installed} ${vuln ? 'VULNÉRABLE' : 'conforme'} --></html>`;
      }
      return { out: lines.join('\n'), code: vuln ? 2 : 0 };
    }

    if (cmd === 'journalctl') {
      const { flags } = parseFlags(args, ['u', 'n', 'p', 'since']);
      const unit = flags.u || '';
      const limit = Number(flags.n || 10);
      if (unit.includes('unattended-upgrades')) {
        return {
          out: [
            `Nov 16 06:25:01 ${a.id} systemd[1]: Starting unattended-upgrades.service - Unattended Upgrades...`,
            `Nov 16 06:25:02 ${a.id} unattended-upgrade[912]: Allowed origins: noble-security`,
            `Nov 16 06:25:02 ${a.id} unattended-upgrade[912]: Automatic mode: ${a.automatic ? 'ENABLED' : 'DISABLED'}`,
            `Nov 16 06:25:03 ${a.id} unattended-upgrade[912]: Tracked package ${c.pkg} installed=${a.installed} active=${a.active}`,
            `Nov 16 06:25:03 ${a.id} systemd[1]: Finished unattended-upgrades.service.`
          ].slice(-limit).join('\n'),
          code: 0
        };
      }
      const evs = L.ev.filter((e) => e.host === a.id).slice(-limit);
      if (!evs.length) {
        return {
          out: `Nov 16 08:00:00 ${a.id} systemd[1]: Started ${c.pkg}.service - ${c.name}.`,
          code: 0
        };
      }
      return {
        out: evs.map((e) => `${V.date(e.at)} ${a.id} ${e.action}: ${e.detail}`).join('\n'),
        code: 0
      };
    }

    if (cmd === 'debsecan') {
      const { flags } = parseFlags(args, ['suite', 'format']);
      const fmt = flags.format || 'summary';
      const fixed = a.active === c.fixed;
      if (fixed) {
        return { out: '# No known unpatched vulnerabilities found on this host.', code: 0 };
      }
      const tags = [];
      if (V.available(L, a)) tags.push('fixed');
      if (c.kev) tags.push('remotely exploitable', 'high urgency');
      else if ((c.cvss || 0) >= 8) tags.push('high urgency');
      else tags.push('medium urgency');
      if (flags['only-fixed'] && !V.available(L, a)) {
        return { out: '# No fixed vulnerabilities available in current repository.', code: 0 };
      }
      if (fmt === 'detail') {
        return {
          out: [
            `${c.ref} (${c.cwe})`,
            `  Package: ${c.pkg}`,
            `  Installed: ${a.installed} (Active: ${a.active})`,
            `  Fixed in: ${V.available(L, a) ? c.fixed : 'NOT YET RELEASED (zero-day)'}`,
            `  CVSS: ${c.cvss ?? 'Pending'} · EPSS: ${c.epss != null ? Math.round(c.epss * 100) + '%' : 'Pending'} · KEV: ${c.kev ? 'YES' : 'no'}`,
            `  Advisory: ${c.advisory}`
          ].join('\n'),
          code: 0
        };
      }
      return { out: `${c.ref} ${c.pkg} (${tags.join(', ')})`, code: 0 };
    }

    if (cmd === 'ss' || cmd === 'netstat') {
      return {
        out: [
          'Netid  State   Recv-Q Send-Q Local Address:Port  Process',
          `tcp    LISTEN  0      128    0.0.0.0:${a.component === 'web' ? '443' : '9100'}         users:(("${c.pkg}",pid=1402,fd=6))`,
          'tcp    LISTEN  0      128    127.0.0.1:22        users:(("sshd",pid=812,fd=3))'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'ps') {
      return {
        out: [
          'USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND',
          'root         1  0.0  0.4 168940 12420 ?        Ss   Nov02   0:14 /sbin/init',
          'root       812  0.0  0.2  15420  6210 ?        Ss   Nov02   0:03 sshd: /usr/sbin/sshd -D',
          `aurora    1402  0.3  1.8 242110 49320 ?        Ssl  Nov02   4:21 /usr/sbin/${c.pkg} --version=${a.active}`,
          'quentin   2104  0.0  0.1   8940  3420 pts/0    R+   08:00   0:00 ps aux'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'df') {
      return {
        out: [
          'Filesystem      Size  Used Avail Use% Mounted on',
          '/dev/sda1        40G   14G   24G  37% /',
          'tmpfs           2.0G     0  2.0G   0% /dev/shm',
          '/dev/sda2       512M   92M  420M  18% /boot'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'free') {
      return {
        out: [
          '               total        used        free      shared  buff/cache   available',
          'Mem:           7.8Gi       1.9Gi       3.4Gi        48Mi       2.5Gi       5.6Gi',
          'Swap:          2.0Gi          0B       2.0Gi'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd === 'history') {
      if (args.includes('-c')) {
        S.history = [];
        return { out: '', code: 0 };
      }
      return { out: S.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'), code: 0 };
    }

    if (cmd === 'help') {
      return {
        out: [
          `Linux shell on ${a.id} (${a.service} · Ubuntu 24.04.2 LTS):`,
          '  apt update | upgrade | install [--only-upgrade] | list --upgradable',
          '  apt-cache policy|show|madison <pkg>    apt-mark hold|unhold|showhold <pkg>',
          '  dpkg -l | -s <pkg> | --compare-versions <v1> <op> <v2>',
          '  needrestart [-b | -r l | -r a]         debsecan [--only-fixed] [--format detail]',
          '  systemctl status|restart|is-active|list-units <unit>',
          '  journalctl -u <unit> [-n N]            unattended-upgrade [--dry-run] [-d]',
          '  dpkg-reconfigure -plow unattended-upgrades   (active les mises à jour automatiques)',
          '  nmap [-sV] [-p <port>] <hôte|IP>       oscap oval eval [--report f.html] <oval.xml>',
          '  cat /etc/os-release | /etc/apt/apt.conf.d/{20auto-upgrades,50unattended-upgrades}',
          '  ls /var/run/reboot-required            uname -r | reboot | sed -i | grep | pipes |',
          '  vigie-cli help                         Outil interne Aurora (API Tenable VM + ITSM)'
        ].join('\n'),
        code: 0
      };
    }

    throw new Error(`bash: ${cmd}: command not found`);
  }

  /* =========================================================================
   *  7. INTERPRÉTEUR WINDOWS POWERSHELL
   * ========================================================================= */

  function psParam(args, name) {
    const low = '-' + name.toLowerCase();
    for (let i = 0; i < args.length; i++) {
      if (args[i].toLowerCase() === low && i + 1 < args.length) return args[i + 1];
      if (args[i].toLowerCase().startsWith(low + ':')) return args[i].slice(low.length + 1);
    }
    return null;
  }

  function psFlag(args, name) {
    const low = '-' + name.toLowerCase();
    return args.some((a) => a.toLowerCase() === low);
  }

  function execWindows(S, L, a, cmd, args) {
    const c = V.catalog[a.component];
    const low = cmd.toLowerCase();

    if (low === 'hostname') return { out: a.id, code: 0 };
    if (low === 'whoami') return { out: 'aurora\\quentin', code: 0 };
    if (low === 'get-date') return { out: V.date(L.now), code: 0 };

    if (low === 'get-hotfix') {
      const idFilter = psParam(args, 'Id');
      const rows = [
        { src: a.id, desc: 'Security Update', id: 'KB5044284', by: 'NT AUTHORITY\\SYSTEM', on: '10/14/2026 12:00:00 AM' },
        { src: a.id, desc: 'Update', id: 'KB5043080', by: 'NT AUTHORITY\\SYSTEM', on: '09/10/2026 12:00:00 AM' },
        { src: a.id, desc: 'Security Update', id: a.installed === c.fixed ? c.pkg : a.installed, by: 'AURORA\\SYSTEM', on: V.date(a.authAt || 0) }
      ];
      const filtered = idFilter
        ? rows.filter((r) => r.id.toLowerCase() === idFilter.toLowerCase())
        : rows;
      if (!filtered.length) {
        throw new Error(`Get-HotFix : Cannot find the requested hotfix on the '${a.id}' computer. Verify the input and run the command again.`);
      }
      return {
        out: [
          'Source        Description      HotFixID      InstalledBy            InstalledOn',
          '------        -----------      --------      -----------            -----------',
          ...filtered.map((r) => `${r.src.padEnd(13)} ${r.desc.padEnd(16)} ${r.id.padEnd(13)} ${r.by.padEnd(22)} ${r.on}`)
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'get-computerinfo') {
      const osName = a.id.startsWith('SRV-') ? 'Microsoft Windows Server 2025 Standard' : 'Microsoft Windows 11 Enterprise';
      const buildNum = a.active === c.fixed ? '26100.2454' : '26100.1742';
      return {
        out: [
          `CsName                : ${a.id}`,
          `CsDomain              : aurora.local`,
          `OsName                : ${osName}`,
          `OsVersion             : 10.0.26100`,
          `OsBuildNumber         : ${buildNum}`,
          `WindowsVersion        : 24H2`,
          `OsArchitecture        : 64-bit`,
          `UpdateChannel         : ${a.channel}`,
          `DeploymentRing        : ${a.ring}`,
          `ActiveBuild           : ${a.active}`,
          `InstalledBuild        : ${a.installed}`,
          `PendingReboot         : ${a.pending}`
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'get-windowsupdate') {
      const kbFilter = psParam(args, 'KBArticleID');
      if (a.installed === c.fixed) {
        return { out: 'No pending security updates found.', code: 0 };
      }
      if (kbFilter && kbFilter.toLowerCase() !== c.pkg.toLowerCase()) {
        return { out: `No updates matching KBArticleID '${kbFilter}' found.`, code: 0 };
      }
      return {
        out: [
          'ComputerName  Status  KB          Size     Title',
          '------------  ------  --          ----     -----',
          `${a.id.padEnd(13)} ------- ${c.pkg.padEnd(11)} 642MB    2026-11 Cumulative Update (${c.fixed}) via ${a.channel}`
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'install-windowsupdate') {
      const kb = psParam(args, 'KBArticleID');
      if (kb && kb.toLowerCase() !== c.pkg.toLowerCase()) {
        throw new Error(`Install-WindowsUpdate : KBArticleID '${kb}' not found in ${a.channel} catalog.`);
      }
      if (a.installed === c.fixed) {
        return { out: `${c.pkg} (${c.fixed}) is already installed on ${a.id}.`, code: 0 };
      }
      V.install(L, a.id);
      const autoReboot = psFlag(args, 'AutoReboot');
      if (autoReboot) {
        V.activate(L, a.id, 'boot');
        return {
          out: [
            'X ComputerName  Result     KB          Size     Title',
            '- ------------  ------     --          ----     -----',
            `1 ${a.id.padEnd(13)} Installed  ${c.pkg.padEnd(11)} 642MB    2026-11 Cumulative Update (${c.fixed})`,
            `[OK] ${a.id} rebooted automatically (-AutoReboot). Active build: ${a.active}.`
          ].join('\n'),
          code: 0
        };
      }
      return {
        out: [
          'X ComputerName  Result     KB          Size     Title',
          '- ------------  ------     --          ----     -----',
          `1 ${a.id.padEnd(13)} Installed  ${c.pkg.padEnd(11)} 642MB    2026-11 Cumulative Update (${c.fixed})`,
          `[OK] Update ${c.fixed} installed on ${a.id}. ${a.pending ? 'Reboot is required (Restart-Computer).' : ''}`
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'get-wulastresults') {
      return {
        out: [
          `ComputerName                : ${a.id}`,
          `LastSearchSuccessDate       : ${V.date(L.now)}`,
          `LastInstallationSuccessDate : ${V.date(a.authAt || L.now)}`
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'test-pendingreboot') {
      return {
        out: [
          `ComputerName              : ${a.id}`,
          `ComponentBasedServicing   : ${a.pending}`,
          `WindowsUpdate             : ${a.pending}`,
          `PendingFileRenameOps      : False`,
          `IsRebootPending           : ${a.pending}`
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'restart-computer') {
      V.activate(L, a.id, 'boot');
      return { out: `[OK] ${a.id} restarted. Active build: ${a.active}.`, code: 0 };
    }

    if (low === 'get-service') {
      const nameArg = psParam(args, 'Name') || args.find((x) => !x.startsWith('-'));
      const svcs = [
        { st: 'Running', name: 'wuauserv', disp: 'Windows Update' },
        { st: 'Running', name: 'UsoSvc', disp: 'Update Orchestrator Service' },
        { st: 'Running', name: 'BITS', disp: 'Background Intelligent Transfer Service' },
        { st: 'Running', name: 'TrustedInstaller', disp: 'Windows Modules Installer' },
        { st: 'Running', name: 'Tenable Nessus Agent', disp: 'Tenable Nessus Agent' },
        { st: 'Running', name: 'WinDefend', disp: 'Microsoft Defender Antivirus Service' }
      ];
      const list = nameArg
        ? svcs.filter((s) => s.name.toLowerCase().includes(nameArg.replace(/\*/g, '').toLowerCase()))
        : svcs;
      if (!list.length) {
        throw new Error(`Get-Service : Cannot find any service with service name '${nameArg}'.`);
      }
      return {
        out: [
          'Status   Name               DisplayName',
          '------   ----               -----------',
          ...list.map((s) => `${s.st.padEnd(8)} ${s.name.padEnd(18)} ${s.disp}`)
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'restart-service' || low === 'start-service' || low === 'stop-service') {
      const target = psParam(args, 'Name') || args.find((x) => !x.startsWith('-'));
      if (!target) throw new Error(`${cmd} : Missing required parameter -Name.`);
      return { out: `[OK] Service '${target}' operation completed on ${a.id}.`, code: 0 };
    }

    if (low === 'get-itemproperty') {
      const path = (psParam(args, 'Path') || args.find((x) => !x.startsWith('-')) || '').toLowerCase();
      if (!path) throw new Error('Get-ItemProperty : Missing required parameter -Path.');
      if (path.includes('currentversion') && !path.includes('uninstall')) {
        return {
          out: [
            'ProductName          : Windows 11 Enterprise',
            'DisplayVersion       : 24H2',
            `CurrentBuild         : ${a.active === c.fixed ? '26100.2454' : '26100.1742'}`,
            `AuroraBuildTag       : ${a.active}`,
            'PSPath               : Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion'
          ].join('\n'),
          code: 0
        };
      }
      if (path.includes('rebootrequired')) {
        if (!a.pending) {
          throw new Error(`Get-ItemProperty : Cannot find path '${path}' because it does not exist.`);
        }
        return {
          out: [
            `PendingKB            : ${c.pkg}`,
            'PSPath               : Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired'
          ].join('\n'),
          code: 0
        };
      }
      if (path.includes('uninstall') || path.includes('aurora')) {
        return {
          out: [
            'DisplayName          : Aurora POS & Ticketing Suite',
            `DisplayVersion       : ${a.active}`,
            'Publisher            : Aurora Sport',
            `InstallLocation      : C:\\Program Files\\Aurora\\`,
            '---',
            'DisplayName          : Nessus Agent (x64)',
            'DisplayVersion       : 10.8.4.20012',
            'Publisher            : Tenable, Inc.'
          ].join('\n'),
          code: 0
        };
      }
      throw new Error(`Get-ItemProperty : Cannot find path '${path}' because it does not exist.`);
    }

    if (low === 'winget') {
      const sub = (args[0] || '').toLowerCase();
      const apps = [
        { name: 'Mozilla Firefox ESR', id: 'Mozilla.Firefox.ESR', ver: '128.4.0', avail: '128.4.0' },
        { name: '7-Zip', id: '7zip.7zip', ver: '24.08', avail: '24.08' },
        { name: 'Nessus Agent (x64)', id: 'Tenable.Nessus.Agent', ver: '10.8.4', avail: '10.8.4' }
      ];
      if (sub === 'list') {
        return {
          out: [
            'Name                      Id                    Version    Available  Source',
            '----------------------------------------------------------------------------',
            ...apps.map((x) => `${x.name.padEnd(25)} ${x.id.padEnd(21)} ${x.ver.padEnd(10)} ${(x.avail !== x.ver ? x.avail : '').padEnd(10)} winget`)
          ].join('\n'),
          code: 0
        };
      }
      if (sub === 'upgrade') {
        const idArg = psParam(args.slice(1), '-id') || psParam(args.slice(1), 'id');
        if (!idArg) {
          const pend = apps.filter((x) => x.avail !== x.ver);
          if (!pend.length) return { out: 'No applicable update found.', code: 0 };
          return {
            out: [
              'Name                      Id                    Version    Available  Source',
              '----------------------------------------------------------------------------',
              ...pend.map((x) => `${x.name.padEnd(25)} ${x.id.padEnd(21)} ${x.ver.padEnd(10)} ${x.avail.padEnd(10)} winget`),
              `${pend.length} upgrades available.`
            ].join('\n'),
            code: 0
          };
        }
        if (/^kb\d+/i.test(idArg)) {
          return { out: `No installed package found matching input criteria.\n(winget gère les applications, pas les mises à jour cumulatives Windows : utilise Install-WindowsUpdate -KBArticleID ${c.pkg}.)`, code: 1 };
        }
        return { out: 'No installed package found matching input criteria.', code: 1 };
      }
      if (sub === 'source') {
        return { out: 'Name    Argument\n------------------------------------------------\nwinget  https://cdn.winget.microsoft.com/cache', code: 0 };
      }
      return { out: 'usage: winget <list|upgrade|source> [--id <id>]', code: 1 };
    }

    if (low === 'get-package') {
      const nameFilter = psParam(args, 'Name') || args.find((x) => !x.startsWith('-'));
      const pkgs = [
        { name: 'Aurora POS & Ticketing Suite', ver: a.active, prov: 'Programs' },
        { name: 'Nessus Agent (x64)', ver: '10.8.4.20012', prov: 'msi' },
        { name: 'Microsoft Edge', ver: '130.0.2849.68', prov: 'Programs' },
        { name: '7-Zip 24.08 (x64)', ver: '24.08', prov: 'Programs' }
      ];
      const list = nameFilter
        ? pkgs.filter((p) => p.name.toLowerCase().includes(nameFilter.replace(/\*/g, '').toLowerCase()))
        : pkgs;
      return {
        out: [
          'Name                           Version          Source  ProviderName',
          '----                           -------          ------  ------------',
          ...list.map((p) => `${p.name.padEnd(30)} ${p.ver.padEnd(16)} Aurora  ${p.prov}`)
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'get-process') {
      return {
        out: [
          'Handles  NPM(K)    PM(K)      WS(K)     CPU(s)     Id  ProcessName',
          '-------  ------    -----      -----     ------     --  -----------',
          '    412      24    48210      62100       4.12   1820  VigieAgent',
          '    284      18    31400      41800       2.05   2412  AuroraPOS',
          '    618      32    54120      71200       8.44   3104  TiWorker'
        ].join('\n'),
        code: 0
      };
    }

    if (low === 'wuauclt' || low === 'usoclient') {
      return { out: `[OK] Windows Update scan triggered on ${a.id} via ${a.channel}.`, code: 0 };
    }

    if (low === 'get-history' || low === 'history') {
      return { out: S.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'), code: 0 };
    }

    if (low === 'help' || low === 'get-help') {
      return {
        out: [
          `PowerShell on ${a.id} (${a.channel} · Ring ${a.ring}):`,
          '  Get-HotFix [-Id <KB>]                  Get-ComputerInfo',
          '  Get-WindowsUpdate [-KBArticleID <KB>]  Install-WindowsUpdate [-KBArticleID <KB>] [-AcceptAll] [-AutoReboot]',
          '  Get-WULastResults                      Test-PendingReboot',
          '  Get-Service [wuauserv]                 Restart-Computer',
          '  Get-ItemProperty -Path <RegPath>       Get-Package [-Name <pkg>]',
          '  winget list | winget upgrade [--id]    Restart-Service <nom>',
          '  Pipeline: | Where-Object | Select-Object | Format-Table | Format-List | Measure-Object',
          '  vigie-cli help                         Outil interne Aurora (recette, tickets, analyses Tenable)'
        ].join('\n'),
        code: 0
      };
    }

    throw new Error(`${cmd} : The term '${cmd}' is not recognized as the name of a cmdlet, function, script file, or operable program.`);
  }

  /* =========================================================================
   *  8. INTERPRÉTEUR RÉSEAU (PAN-OS / AuroraGate HA)
   * ========================================================================= */

  function execNetwork(S, L, a, cmd, args) {
    const c = V.catalog[a.component];
    const toks = [cmd, ...args];
    const full = toks.join(' ').toLowerCase();

    if (full === 'show version' || full === 'show system info') {
      return {
        out: [
          `hostname: ${a.id}`,
          `ip-address: ${a.ip}`,
          'netmask: 255.255.255.0',
          'default-gateway: 10.15.0.1',
          'model: Aurora-Edge-3410',
          `serial: ${a.serial}`,
          `sw-version: ${a.active}`,
          `installed-version: ${a.installed}`,
          'app-version: 8894-8952',
          'threat-version: 8894-8952',
          'uptime: 42 days, 6:14:22',
          `ha-local-state: ${a.standby ? 'suspended' : 'active'}`,
          `backup-saved: ${a.backup ? 'yes' : 'no'}`,
          `image-sha256-verified: ${a.integrity ? 'yes' : 'no'}`
        ].join('\n'),
        code: 0
      };
    }

    if (full.startsWith('show high-availability')) {
      return {
        out: [
          'Group 1:',
          '  Mode: Active-Passive',
          '  Local Information:',
          `    Version: ${a.active}`,
          `    State: ${a.standby ? 'suspended (traffic forwarded by peer)' : 'active'}`,
          '    Device Priority: 100',
          '    Preemptive: no',
          '  Peer Information:',
          `    Version: ${a.active}`,
          `    State: ${a.standby ? 'active' : 'passive'}`,
          '    Connection: up',
          '    Config Sync: synchronized'
        ].join('\n'),
        code: 0
      };
    }

    if (full === 'request high-availability state suspend') {
      V.prepare(L, a.id, 'standby');
      addJob(L, a.id, 'HA-Suspend', 'OK', 'Local HA node suspended; peer took active role');
      return { out: '[OK] Successfully changed HA state to suspended. Active traffic is now handled by peer.', code: 0 };
    }

    if (full === 'request high-availability state functional') {
      if (a.pending) {
        return {
          out: 'Error: Pending firmware reboot detected. Complete `request restart system` before returning node to functional HA state.',
          code: 1
        };
      }
      a.standby = false;
      V.log(L, a.id, 'HA', 'Nœud local remis en état functional');
      addJob(L, a.id, 'HA-Resume', 'OK', 'Local HA node returned to functional state');
      return { out: '[OK] Local HA state restored to functional (passive/active sync).', code: 0 };
    }

    if (full.startsWith('save config')) {
      V.prepare(L, a.id, 'backup');
      const fname = args[2] || `backup-${a.id}.xml`;
      addJob(L, a.id, 'SaveCfg', 'OK', `Saved running configuration to ${fname}`);
      return { out: `Config saved to ${fname}`, code: 0 };
    }

    if (full === 'request system software check' || full === 'request system software info') {
      return {
        out: [
          'Version   Filename                 Size  Released    Downloaded  Currently Installed',
          '--------------------------------------------------------------------------------------',
          `${c.fixed.padEnd(9)} AuroraGate-${c.fixed}       418MB 2026/11/09  ${a.integrity ? 'yes' : 'no '}         ${a.active === c.fixed ? 'yes' : 'no'}`,
          `${c.old.padEnd(9)} AuroraGate-${c.old}       412MB 2026/08/18  yes         ${a.active === c.old ? 'yes' : 'no'}`
        ].join('\n'),
        code: 0
      };
    }

    if (full.startsWith('request system software download')) {
      const vIdx = toks.findIndex((t) => t.toLowerCase() === 'version');
      const ver = vIdx >= 0 ? toks[vIdx + 1] : c.fixed;
      if (!ver) return { out: 'Invalid syntax. Usage: request system software download version <version>', code: 1 };
      if (ver !== c.fixed) {
        return { out: `Error: Software version '${ver}' not found on update server. Available: ${c.fixed}`, code: 1 };
      }
      V.prepare(L, a.id, 'integrity');
      const job = addJob(L, a.id, 'Downld', 'OK', `AuroraGate-${ver} downloaded; image signature and SHA-256 checksum verified`);
      return { out: `Download job enqueued with jobid ${job.id}\n(show jobs id ${job.id} : signature de l’image et empreinte SHA-256 vérifiées)`, code: 0 };
    }

    if (full.startsWith('request system software install')) {
      const vIdx = toks.findIndex((t) => t.toLowerCase() === 'version');
      const ver = vIdx >= 0 ? toks[vIdx + 1] : c.fixed;
      if (ver && ver !== c.fixed) {
        return { out: `Error: Image '${ver}' is not downloaded. Run 'request system software download version ${c.fixed}' first.`, code: 1 };
      }
      if (!a.standby) {
        return {
          out: "Error: HA peer failover required before software install on active node. Run 'request high-availability state suspend' first.",
          code: 1
        };
      }
      if (!a.backup) {
        return {
          out: "Error: Running configuration has not been backed up. Run 'save config to <filename>' before flashing firmware.",
          code: 1
        };
      }
      if (!a.integrity) {
        return {
          out: `Error: Software image ${c.fixed} is not downloaded and verified. Run 'request system software download version ${c.fixed}' first.`,
          code: 1
        };
      }
      V.install(L, a.id);
      const job = addJob(L, a.id, 'Install', 'OK', `Installed firmware ${c.fixed}`);
      return {
        out: `Software install job enqueued with jobid ${job.id}. Run 'show jobs id ${job.id}' to monitor its status.\nPlease reboot the device after the installation is done ('request restart system').`,
        code: 0
      };
    }

    if (full === 'request restart system') {
      V.activate(L, a.id, 'boot');
      addJob(L, a.id, 'Reboot', 'OK', `System restarted on ${a.active}`);
      return { out: `[OK] ${a.id} restarted cleanly. Active firmware: ${a.active}.`, code: 0 };
    }

    if (full.startsWith('show jobs')) {
      const jobs = hostJobs(L, a.id);
      return {
        out: [
          'Enqueued              ID   Type        Status  Result  Details',
          '--------------------------------------------------------------------------------',
          ...jobs.map((j) => `${V.date(j.at).padEnd(21)} ${String(j.id).padEnd(4)} ${j.type.padEnd(11)} ${j.status.padEnd(7)} ${j.result.padEnd(7)} ${j.detail}`)
        ].join('\n'),
        code: 0
      };
    }

    if (full.startsWith('show running config') || full.startsWith('show config running')) {
      return {
        out: [
          'config {',
          '  deviceconfig {',
          `    system { hostname ${a.id}; ip-address ${a.ip}; dns-setting { servers { primary 10.10.0.5; } } }`,
          '    high-availability {',
          `      enabled yes; group-id 1; mode active-passive; local-state ${a.standby ? 'suspended' : 'active'};`,
          '    }',
          '  }',
          '  rulebase {',
          '    security {',
          '      rules {',
          '        allow-boutique-pos { from trust; to untrust; application [ ssl aurora-pos ]; action allow; }',
          '        deny-mgmt-wan      { from untrust; to mgmt; application any; action drop; log-end yes; }',
          '      }',
          '    }',
          '  }',
          '}'
        ].join('\n'),
        code: 0
      };
    }

    if (full.startsWith('show interface')) {
      return {
        out: [
          'name          id    zone      ip                 state',
          '--------------------------------------------------------',
          `ethernet1/1   16    untrust   198.51.100.14/29   up`,
          `ethernet1/2   17    trust     ${a.ip}/24         up`,
          'ethernet1/3   18    ha1-ctrl  169.254.1.1/30     up'
        ].join('\n'),
        code: 0
      };
    }

    if (full.startsWith('show system disk-space')) {
      return {
        out: [
          'Filesystem      Size  Used Avail Use% Mounted on',
          '/dev/sda2       7.8G  3.9G  3.5G  53% /',
          '/dev/sda5        16G  4.2G   11G  28% /opt/panlogs'
        ].join('\n'),
        code: 0
      };
    }

    if (cmd.toLowerCase() === 'ping') {
      const target = (args[0] === 'host' ? args[1] : args[0]) || '10.15.0.1';
      return {
        out: `PING ${target}: 56 data bytes\n64 bytes from ${target}: icmp_seq=1 ttl=64 time=0.82 ms\n64 bytes from ${target}: icmp_seq=2 ttl=64 time=0.79 ms\n--- ${target} ping statistics ---\n2 packets transmitted, 2 received, 0% packet loss`,
        code: 0
      };
    }

    if (cmd.toLowerCase() === 'history') {
      return { out: S.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join('\n'), code: 0 };
    }

    if (cmd === 'help' || cmd === '?') {
      return {
        out: [
          `Network appliance CLI on ${a.id} (Aurora-Edge-3410 HA):`,
          '  show version | show system info           Firmware version & prerequisites',
          '  show high-availability state              HA Active-Passive pair status',
          '  request high-availability state suspend   Fail over traffic to HA peer',
          '  request high-availability state functional Return node to functional state',
          '  save config to <filename>                 Backup running configuration',
          '  request system software check|info        List available firmware versions',
          '  request system software download version <X> Download and verify signed firmware',
          '  request system software install version <X> Install firmware (HA order enforced)',
          '  request restart system                    Reboot onto new firmware',
          '  show jobs all | show jobs id <N> | show running config | show interface all',
          '  ping host <ip>                            Network reachability',
          '  vigie-cli help                            Outil interne Aurora (recette, tickets, analyses Tenable)'
        ].join('\n'),
        code: 0
      };
    }

    throw new Error(`Unknown command: ${full}`);
  }

  /* =========================================================================
   *  9. EXÉCUTION D'UN PIPELINE ET D'UNE LIGNE COMPLÈTE
   * ========================================================================= */

  function runSingleStage(S, a, stageStr, pipeInput) {
    const { cmdStr, redir } = extractRedir(stageStr);
    const toks = tokenize(cmdStr);
    if (!toks.length) return { out: pipeInput || '', code: 0 };
    const [cmd, ...args] = toks;

    let res;
    if (pipeInput !== null) {
      if (a.platform === 'Windows') {
        res = applyPowerShellPipe(pipeInput, cmd, args);
      } else {
        res = applyUnixPipe(pipeInput, cmd, args);
      }
      if (res) {
        if (res.teeArgs && res.teeArgs.length) {
          const { flags, pos } = parseFlags(res.teeArgs, []);
          if (pos[0]) writeLinuxFile(S.L, a, pos[0], res.out, !!flags.a);
        }
      } else {
        throw new Error(`${cmd}: cannot be used as a pipeline consumer here`);
      }
    } else if (cmd === 'vigie-cli') {
      res = { out: execVigie(S.L, args, S.host), code: 0 };
    } else if (a.platform === 'Linux') {
      res = execLinux(S, S.L, a, cmd, args);
    } else if (a.platform === 'Windows') {
      res = execWindows(S, S.L, a, cmd, args);
    } else {
      res = execNetwork(S, S.L, a, cmd, args);
    }

    if (redir && redir.path && a.platform === 'Linux') {
      writeLinuxFile(S.L, a, redir.path, res.out, redir.append);
      return { out: '', code: res.code };
    }
    return res;
  }

  /* =========================================================================
   *  10. ADAPTATEUR OFFICIEL G.ENGINE
   * ========================================================================= */

  const ENGINE = {
  writeText(S, file, value) {
    writeLinuxFile(S.L, V.asset(S.L, S.host), file, value, false);
  },
    noHelpKey: true,
    api: V,
    createLab(labSpec) {
      const L = V.build();
      if (labSpec && typeof labSpec.setup === 'function') {
        labSpec.setup(L, V);
      }
      L.ev = [];
      L.R = {};
      return L;
    },
    snapshot(L) {
      return JSON.stringify(L);
    },
    restore(labSpec, snap) {
      const parsed = typeof snap === 'string' ? JSON.parse(snap) : V.clone(snap);
      if (!parsed.R) parsed.R = {};
      return parsed;
    },
    consoles(L) {
      return [
        {
          id: 'vigie',
          label: 'Tenable VM',
          url: 'https://cloud.tenable.com/tio/app.html#/' + ((L.ui && L.ui.route) || 'board'),
          mount: V.mountConsole
        }
      ];
    },
    session(L, host) {
      if (!L.R) L.R = {};
      if (!L.R[host]) L.R[host] = { out: [] };
      return { L, host, noHelpKey: true, history: [], lastExit: 0 };
    },
    prompt(S) {
      const a = S.L.assets.find((x) => x.id === S.host);
      if (!a) return `${S.host}$ `;
      if (a.platform === 'Windows') return `PS C:\\Aurora\\${a.id}> `;
      if (a.platform === 'Réseau') return `quentin@${a.id}> `;
      return `quentin@${a.id}:~$ `;
    },
    exec(S, line) {
      const raw = String(line || '').trim();
      if (!raw) return { out: '' };
      if (raw === 'clear' || raw === 'cls' || raw.toLowerCase() === 'clear-host') {
        return { clear: true, out: '' };
      }
      if (!S.history) S.history = [];
      S.history.push(raw);

      let stmts;
      try {
        stmts = splitStatements(raw);
      } catch (e) {
        S.lastExit = 2;
        return { out: '[ERR] ' + (e.message || String(e)) };
      }

      const outputs = [];
      S.L.origin = 'Terminal';
      const a = V.asset(S.L, S.host);

      for (const st of stmts) {
        if (st.op === '&&' && S.lastExit !== 0) continue;
        if (st.op === '||' && S.lastExit === 0) continue;
        try {
          const stages = splitPipeline(st.raw);
          let pipeVal = null;
          let lastRes = { out: '', code: 0 };
          for (const stage of stages) {
            lastRes = runSingleStage(S, a, stage, pipeVal);
            pipeVal = lastRes.out;
          }
          S.lastExit = lastRes.code;
          if (lastRes.out) outputs.push(lastRes.out);
        } catch (e) {
          S.lastExit = 1;
          outputs.push('[ERR] ' + (e.message || String(e)));
        }
      }
      return { out: outputs.join('\n') };
    },
    complete(S, line) {
      const s = String(line || '');
      const a = S.L.assets.find((x) => x.id === S.host);
      const c = a ? V.catalog[a.component] : null;
      const dict = [
        'vigie-cli status ', 'vigie-cli list assets', 'vigie-cli list findings', 'vigie-cli list queue',
        'vigie-cli metrics', 'vigie-cli scan --auth ', 'vigie-cli scan --ext ',
        'vigie-cli test ', 'vigie-cli close ', 'vigie-cli ticket ', 'vigie-cli rate ',
        'vigie-cli dismiss ', 'vigie-cli control ', 'vigie-cli verify ', 'vigie-cli exception ',
        'vigie-cli approve ', 'vigie-cli incident ', 'vigie-cli release', 'vigie-cli deploy ',
        'vigie-cli advance ', 'vigie-cli report ', 'vigie-cli audit', 'vigie-cli rings',
        'vigie-cli dossier ', 'vigie-cli forecast ', 'vigie-cli policy', 'vigie-cli signoff ',
        'help', 'clear', 'history'
      ];
      if (a && a.platform === 'Linux') {
        dict.push(
          'sudo apt update', 'sudo apt upgrade', 'sudo apt install --only-upgrade ' + c.pkg,
          'sudo apt list --upgradable', 'sudo apt-get update', 'sudo apt-get install ' + c.pkg,
          'apt-cache policy ' + c.pkg, 'apt-cache show ' + c.pkg,
          'sudo apt-mark hold ' + c.pkg, 'sudo apt-mark unhold ' + c.pkg, 'apt-mark showhold',
          'dpkg -l', 'dpkg -s ' + c.pkg, 'dpkg --compare-versions ',
          'needrestart -b', 'needrestart -r l', 'sudo needrestart -r a',
          'systemctl status ' + c.pkg, 'sudo systemctl restart ' + c.pkg,
          'systemctl is-active ' + c.pkg, 'systemctl list-units --type=service',
          'uname -r', 'cat /etc/os-release', 'ls /var/run/reboot-required',
          'cat /etc/apt/apt.conf.d/20auto-upgrades', 'cat /etc/apt/apt.conf.d/50unattended-upgrades',
          'journalctl -u unattended-upgrades', 'unattended-upgrade --dry-run -d',
          'sudo dpkg-reconfigure -plow unattended-upgrades', 'debsecan --format detail', 'debsecan --only-fixed',
          'nmap -sV ', 'oscap oval eval --report rapport-oval.html com.ubuntu.noble.usn.oval.xml',
          'sudo reboot'
        );
      } else if (a && a.platform === 'Windows') {
        dict.push(
          'Get-HotFix', 'Get-HotFix -Id ' + c.pkg, 'Get-ComputerInfo',
          'Get-WindowsUpdate', 'Install-WindowsUpdate -KBArticleID ' + c.pkg + ' -AcceptAll',
          'Get-WULastResults', 'Get-Service wuauserv', 'Test-PendingReboot',
          'Restart-Computer', 'Get-ItemProperty -Path HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion',
          'winget list', 'winget upgrade', 'Get-Package', 'vigie-cli test ' + a.id
        );
      } else if (a && a.platform === 'Réseau') {
        dict.push(
          'show version', 'show system info', 'show high-availability state',
          'request high-availability state suspend', 'request high-availability state functional',
          'save config to backup-' + a.id + '.xml', 'request system software check',
          'request system software download version ' + c.fixed,
          'request system software install version ' + c.fixed,
          'show jobs all', 'request restart system', 'ping host 10.15.0.1',
          'show running config', 'show interface all', 'vigie-cli test ' + a.id
        );
      }
      const match = dict.find((d) => d.toLowerCase().startsWith(s.toLowerCase()) && d.length > s.length);
      return match || null;
    },
    help(S) {
      return ENGINE.exec(S, 'help').out;
    },
    classify(line) {
      if (/^\[ERR\]|^E:|bash:|Unknown command|^Error:|not recognized/i.test(line)) return 'err';
      if (/^\[OK\]/.test(line)) return 'okk';
      if (/REDÉMARRAGE REQUIS|RESTART REQUIRED|EN ATTENTE|DÉGRADÉE|NON AFFECTÉ|held|suspended/i.test(line)) return 'chg';
      return null;
    },
    tabInfo(L, host) {
      const a = L.assets.find((x) => x.id === host);
      if (!a) return { ok: false, label: 'Inconnu' };
      const f = V.finding(L, a);
      return { ok: !V.open(L, f), label: `${a.platform} · ${V.status(L, f)}` };
    },
    legend: '<span class="vu-tag vu-green">Clos / Faux positif</span> <span class="vu-tag vu-red">P1 ou hors délai</span> <span class="vu-tag vu-amber">Ouvert / Activation</span> <span class="vu-tag vu-blue">Dérogation / Contenu</span>',
    drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc) {
      if (!svgEl || !L) return;
      const pos = {
        'gw-boutique': [130, 72],
        'web01': [310, 72],
        'sync01': [490, 72],
        'bastion': [650, 72],
        'mon01': [130, 178],
        'SRV-NPS01': [285, 178],
        'adm-ql01': [440, 178],
        'caisse01': [595, 178],
        'vente01': [210, 258],
        'borne07': [390, 258],
        'archive01': [570, 258]
      };
      const links = [
        ['gw-boutique', 'caisse01'], ['web01', 'mon01'], ['web01', 'vente01'],
        ['sync01', 'caisse01'], ['bastion', 'SRV-NPS01'], ['SRV-NPS01', 'adm-ql01'],
        ['SRV-NPS01', 'archive01'], ['vente01', 'borne07']
      ];
      const out = [];
      out.push('<rect x="16" y="16" width="728" height="96" rx="10" fill="currentColor" fill-opacity="0.04" stroke="currentColor" stroke-opacity="0.18"/>');
      out.push('<text x="28" y="34" font-size="11" font-weight="700" fill="currentColor" opacity="0.65">ZONE EXPOSÉE / PÉRIMÈTRE INTERNET</text>');
      out.push('<rect x="16" y="124" width="728" height="162" rx="10" fill="currentColor" fill-opacity="0.02" stroke="currentColor" stroke-opacity="0.14"/>');
      out.push('<text x="28" y="142" font-size="11" font-weight="700" fill="currentColor" opacity="0.65">RÉSEAU INTERNE, POSTES &amp; ARCHIVES ISOLÉES</text>');
      for (const [a, b] of links) {
        const p1 = pos[a];
        const p2 = pos[b];
        if (p1 && p2) out.push(`<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="currentColor" stroke-opacity="0.24" stroke-width="1.5"/>`);
      }
      for (const a of L.assets) {
        const p = pos[a.id];
        if (!p) continue;
        const f = V.finding(L, a);
        const st = V.status(L, f);
        const pr = V.priority(L, f);
        const color = !V.open(L, f) ? '#16a34a' : (pr === 'P1' || V.overdue(L, f)) ? '#dc2626' : (st === 'Dérogation' || st === 'Contenu') ? '#2563eb' : '#d97706';
        const isSel = selectedRouter === a.id;
        const hasTerm = lab && lab.routers && Object.prototype.hasOwnProperty.call(lab.routers, a.id);
        out.push(`<g ${hasTerm ? `data-r="${esc(a.id)}" style="cursor:pointer"` : ''}>
          <rect x="${p[0] - 58}" y="${p[1] - 20}" width="116" height="40" rx="8" fill="${color}" fill-opacity="${isSel ? 0.24 : 0.12}" stroke="${color}" stroke-width="${isSel ? 2.4 : 1.4}"/>
          <text x="${p[0]}" y="${p[1] - 2}" text-anchor="middle" font-size="11.5" font-weight="700" fill="currentColor">${esc(a.id)}</text>
          <text x="${p[0]}" y="${p[1] + 13}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.8">${esc(pr + ' · ' + st)}</text>
        </g>`);
      }
      svgEl.innerHTML = out.join('');
    }
  };

  G.ENGINE = ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);
