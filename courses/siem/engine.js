/* Uptime · Journaux et SIEM — Terminal collecteur Linux (log01.aurora.local : rsyslog, journalctl,
   systemctl, chronyc, timedatectl, openssl, siem-cli) et adaptateur G.ENGINE.
   Partage l'état L avec la console web Sentinelle SIEM. */
(function (G) {
'use strict';
const SM = G.SM;
const { fmtSyslogT, fmtHMS, deepClone } = SM.util;

// ===================================================================== Parseur shell simplifié (guillemets, pipes, redirections)
function splitPipes(line) {
  const out = []; let cur = '', q = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { cur += c; if (c === q && line[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === '\'') { q = c; cur += c; continue; }
    if (c === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function tokenize(str) {
  const out = []; let i = 0;
  while (i < str.length) {
    while (i < str.length && /\s/.test(str[i])) i++;
    if (i >= str.length) break;
    if (str[i] === '>' && str[i + 1] === '>') { out.push({ v: '>>', op: true }); i += 2; continue; }
    if (str[i] === '>') { out.push({ v: '>', op: true }); i++; continue; }
    let v = '', q = null;
    while (i < str.length) {
      const c = str[i];
      if (q) {
        if (c === q) { q = null; i++; continue; }
        if (c === '\\' && q === '"' && i + 1 < str.length) { v += str[++i]; i++; continue; }
        v += c; i++; continue;
      }
      if (c === '"' || c === '\'') { q = c; i++; continue; }
      if (/\s/.test(c) || c === '>') break;
      v += c; i++;
    }
    out.push({ v });
  }
  return out;
}

function resolvePath(cwd, p) {
  if (!p) return cwd;
  if (p === '~') return '/home/quentin';
  let full = p.startsWith('/') ? p : (cwd === '/' ? '/' + p : cwd + '/' + p);
  const parts = [];
  for (const seg of full.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return '/' + parts.join('/');
}

// ===================================================================== Commandes Linux du collecteur log01
const CMDS = [
  'auditctl', 'ausearch', 'cat', 'cd', 'chronyc', 'clear', 'date', 'df', 'echo', 'free',
  'grep', 'head', 'help', 'hostname', 'journalctl', 'logger', 'logrotate', 'ls', 'man',
  'openssl', 'ps', 'pwd', 'rsyslogd', 'sed', 'siem', 'siem-cli', 'ss', 'stat', 'systemctl',
  'tail', 'tcpdump', 'tee', 'timedatectl', 'uptime', 'wc', 'whoami',
];

function runSingle(S, seg, stdinText) {
  const L = S.L, C = L.collector;
  const rawToks = tokenize(seg);
  if (!rawToks.length) return { out: '' };

  // Extraction redirection > ou >>
  let redir = null, redirFile = null;
  const toks = [];
  for (let i = 0; i < rawToks.length; i++) {
    if (rawToks[i].op && (rawToks[i].v === '>' || rawToks[i].v === '>>')) {
      redir = rawToks[i].v;
      redirFile = rawToks[i + 1] ? rawToks[i + 1].v : null;
      i++;
      continue;
    }
    toks.push(rawToks[i].v);
  }

  let cmd = toks[0];
  let args = toks.slice(1);
  if (cmd === 'sudo' && args.length) { cmd = args[0]; args = args.slice(1); }

  let out = '';
  const writeOut = txt => {
    if (redir && redirFile) {
      const fp = resolvePath(S.cwd, redirFile);
      const prev = C.files[fp] || '';
      C.files[fp] = redir === '>>' ? prev + txt + '\n' : txt + '\n';
      SM.act(L, 'collector.sync');
      return '';
    }
    return txt;
  };

  if (cmd === 'clear') return { clear: true, out: '' };
  if (cmd === 'whoami') return { out: writeOut('quentin') };
  if (cmd === 'hostname') return { out: writeOut(args.includes('-f') ? C.fqdn : C.host) };
  if (cmd === 'pwd') return { out: writeOut(S.cwd) };
  if (cmd === 'date') {
    const off = C.ntpSynced ? 0 : C.ntpOffsetMs;
    return { out: writeOut(new Date(L.now + off).toUTCString() + (C.ntpSynced ? '' : '  [DÉRIVE HORLOGE +' + (off / 1000).toFixed(1) + 's]')) };
  }
  if (cmd === 'cd') {
    S.cwd = resolvePath(S.cwd, args[0] || '/home/quentin');
    return { out: '' };
  }
  if (cmd === 'echo') {
    const raw = args.join(' ').replace(/\\n/g, '\n');
    return { out: writeOut(raw) };
  }
  if (cmd === 'ls') {
    const target = resolvePath(S.cwd, args.find(a => !a.startsWith('-')) || S.cwd);
    const prefix = target === '/' ? '/' : target + '/';
    const items = new Set();
    for (const k of Object.keys(C.files)) {
      if (k.startsWith(prefix)) {
        const rest = k.slice(prefix.length);
        items.add(rest.includes('/') ? rest.split('/')[0] + '/' : rest);
      }
    }
    if (!items.size && C.files[target] != null) return { out: writeOut(target) };
    return { out: writeOut(Array.from(items).sort().join('\n') || '(répertoire vide)') };
  }
  if (cmd === 'cat') {
    if (!args.length && stdinText != null) return { out: writeOut(stdinText) };
    const chunks = [];
    for (const f of args) {
      const fp = resolvePath(S.cwd, f);
      if (C.files[fp] == null) return { out: `cat: ${f}: No such file or directory` };
      chunks.push(C.files[fp].replace(/\n$/, ''));
    }
    return { out: writeOut(chunks.join('\n')) };
  }
  if (cmd === 'tee') {
    const append = args.includes('-a');
    const f = args.find(a => !a.startsWith('-'));
    if (!f) return { out: 'tee: missing file operand' };
    const fp = resolvePath(S.cwd, f);
    const data = (stdinText || '') + '\n';
    C.files[fp] = append ? (C.files[fp] || '') + data : data;
    SM.act(L, 'collector.sync');
    return { out: stdinText || '' };
  }
  if (cmd === 'sed') {
    const inplace = args.includes('-i');
    const expr = args.find(a => a.startsWith('s/'));
    const f = args[args.length - 1];
    if (!expr) return { out: 'sed: usage: sed [-i] "s/motif/remplacement/g" <fichier>' };
    const parts = expr.split('/');
    const re = new RegExp(parts[1], parts[3] || '');
    const repl = parts[2] || '';
    if (inplace && f && C.files[resolvePath(S.cwd, f)] != null) {
      const fp = resolvePath(S.cwd, f);
      C.files[fp] = C.files[fp].replace(re, repl);
      SM.act(L, 'collector.sync');
      return { out: '' };
    }
    const src = stdinText != null ? stdinText : (C.files[resolvePath(S.cwd, f)] || '');
    return { out: writeOut(src.replace(re, repl)) };
  }
  if (cmd === 'grep') {
    const ci = args.includes('-i');
    const pos = args.filter(a => !a.startsWith('-'));
    const pat = pos[0];
    if (!pat) return { out: 'grep: motif manquant' };
    const src = pos[1] ? (C.files[resolvePath(S.cwd, pos[1])] || '') : (stdinText || '');
    const re = new RegExp(pat, ci ? 'i' : '');
    const lines = src.split('\n').filter(l => re.test(l));
    return { out: writeOut(lines.join('\n')) };
  }
  if (cmd === 'head' || cmd === 'tail') {
    let n = 10;
    const ni = args.indexOf('-n');
    if (ni >= 0 && args[ni + 1]) n = parseInt(args[ni + 1], 10) || 10;
    const follow = args.includes('-f');
    const f = args.find(a => !a.startsWith('-') && a !== String(n));
    let src = f ? (C.files[resolvePath(S.cwd, f)] || '') : (stdinText || '');
    if (f && !src && resolvePath(S.cwd, f) === '/var/log/syslog') {
      src = C.journal.map(j => `${fmtSyslogT(j.ts)} ${C.host} ${j.unit}[1482]: [${j.prio.toUpperCase()}] ${j.msg}`).join('\n');
    }
    const lines = src.split('\n').filter(Boolean);
    const sliced = cmd === 'head' ? lines.slice(0, n) : lines.slice(-n);
    if (follow) sliced.push('-- (mode suivi -f simulé : fin du flux courant) --');
    return { out: writeOut(sliced.join('\n')) };
  }
  if (cmd === 'wc') {
    const src = stdinText || '';
    const lines = src ? src.split('\n').length : 0;
    return { out: writeOut(args.includes('-l') ? String(lines) : `${lines} ${src.split(/\s+/).filter(Boolean).length} ${src.length}`) };
  }

  // ---- rsyslogd -N1 (validation de configuration)
  if (cmd === 'rsyslogd') {
    if (args.includes('-N1') || args.includes('-N')) {
      const conf = C.files['/etc/rsyslog.d/10-tls-forward.conf'] || '';
      const hasTls = /port="6514"/i.test(conf) && /gtls/i.test(conf) && /protocol="tcp"/i.test(conf) && /aurora-siem-ca\.crt/i.test(conf);
      SM.logEv(L, 'cli.rsyslogd_check', { ok: hasTls });
      if (!hasTls) {
        return { out: 'rsyslogd: version 8.2402.0, config validation run (level 1)\nrsyslogd: warning: /etc/rsyslog.d/10-tls-forward.conf uses cleartext UDP/514 or missing gtls/CAFile\nrsyslogd: End of config validation run. Bye.' };
      }
      return { out: 'rsyslogd: version 8.2402.0, config validation run (level 1), master config /etc/rsyslog.conf\nrsyslogd: End of config validation run. Bye. [OK TLS 6514]' };
    }
    return { out: 'Usage: rsyslogd -N1   (valide la syntaxe et les modules de /etc/rsyslog.conf)' };
  }

  // ---- systemctl
  if (cmd === 'systemctl') {
    const sub = args[0], unit = (args[1] || '').replace(/\.service$/, '');
    if (!sub || !unit) return { out: 'Usage: systemctl {status|restart|reload|start|stop|is-active} <rsyslog|chronyd|systemd-journald>' };
    if (!Object.prototype.hasOwnProperty.call(C.services, unit)) {
      return { out: `Unit ${unit}.service could not be found.` };
    }
    if (sub === 'is-active') return { out: C.services[unit] };
    if (sub === 'status') {
      const st = C.services[unit];
      const badge = st === 'active' ? 'active (running)' : st === 'failed' ? 'failed (Result: exit-code)' : 'inactive (dead)';
      return { out: `● ${unit}.service — ${unit} daemon (Aurora ${C.host})\n     Loaded: loaded (/lib/systemd/system/${unit}.service; enabled)\n     Active: ${badge}\n   Main PID: ${st === 'active' ? '1482' : '0'}` };
    }
    if (sub === 'restart' || sub === 'start' || sub === 'reload') {
      if (unit === 'rsyslog') {
        const conf = C.files['/etc/rsyslog.d/10-tls-forward.conf'] || '';
        const hasTls = /port="6514"/i.test(conf) && /gtls/i.test(conf) && /protocol="tcp"/i.test(conf) && /aurora-siem-ca\.crt/i.test(conf);
        if (!hasTls) {
          C.services.rsyslog = 'failed';
          C.journal.push({ ts: L.now, unit: 'rsyslog', prio: 'err', msg: 'Refused to start forwarding: TLS (gtls, port 6514, CAFile) required.' });
          SM.act(L, 'collector.sync');
          return { out: 'Job for rsyslog.service failed because the SIEM collector requires TLS 6514.\nSee "journalctl -u rsyslog" for details.' };
        }
        C.services.rsyslog = 'active';
        C.journal.push({ ts: L.now, unit: 'rsyslog', prio: 'info', msg: 'rsyslogd restarted — TLS 6514/TCP forwarding active to siem.aurora-sport.fr' });
        SM.act(L, 'collector.sync');
        return { out: '[OK] rsyslog.service redémarré — transfert TLS 6514 actif vers siem.aurora-sport.fr.' };
      }
      if (unit === 'chronyd') {
        const cconf = C.files['/etc/chrony/chrony.conf'] || '';
        if (!/^\s*server\s+ntp[12]\.aurora\.local/m.test(cconf)) {
          C.services.chronyd = 'active';
          C.ntpSynced = false;
          return { out: 'chronyd démarré mais aucune source NTP active dans /etc/chrony/chrony.conf.' };
        }
        C.services.chronyd = 'active';
        C.ntpSynced = true;
        C.ntpOffsetMs = 1.1;
        C.journal.push({ ts: L.now, unit: 'chronyd', prio: 'info', msg: 'System clock synchronized with ntp1.aurora.local (offset +0.0011s)' });
        SM.act(L, 'collector.sync');
        return { out: '[OK] chronyd.service actif — horloge synchronisée avec ntp1.aurora.local (+1.1 ms).' };
      }
      C.services[unit] = 'active';
      SM.act(L, 'collector.sync');
      return { out: `[OK] ${unit}.service redémarré.` };
    }
    if (sub === 'stop') {
      C.services[unit] = 'stopped';
      SM.act(L, 'collector.sync');
      return { out: `${unit}.service arrêté.` };
    }
    return { out: `systemctl: commande inconnue « ${sub} »` };
  }

  // ---- journalctl
  if (cmd === 'journalctl') {
    const ui = args.indexOf('-u');
    const unit = ui >= 0 ? (args[ui + 1] || '').replace(/\.service$/, '') : null;
    const pi = args.indexOf('-p');
    const prio = pi >= 0 ? args[pi + 1] : null;
    const ni = args.indexOf('-n');
    const limit = ni >= 0 ? parseInt(args[ni + 1], 10) || 20 : 25;
    if (args.includes('--disk-usage')) {
      return { out: 'Archived and active journals take up 214.0M in the file system.' };
    }
    let items = C.journal.slice();
    if (unit) items = items.filter(j => j.unit === unit);
    if (prio) items = items.filter(j => j.prio === prio || (prio === 'err' && j.prio === 'err'));
    items = items.slice(-limit);
    SM.logEv(L, 'cli.journalctl', { unit, prio });
    if (!items.length) return { out: '-- No entries --' };
    return { out: writeOut(items.map(j => `${fmtSyslogT(j.ts)} ${C.host} ${j.unit}[1482]: [${j.prio.toUpperCase()}] ${j.msg}`).join('\n')) };
  }

  // ---- chronyc & timedatectl
  if (cmd === 'chronyc') {
    const sub = args[0] || 'tracking';
    if (sub === 'tracking') {
      SM.logEv(L, 'cli.chronyc', { sub: 'tracking', synced: C.ntpSynced });
      return { out: `Reference ID    : ${C.ntpSynced ? '0A0A0A0A (ntp1.aurora.local)' : '00000000 ()'}\nStratum         : ${C.ntpSynced ? '3' : '0 (unsynchronised)'}\nSystem time     : ${(C.ntpOffsetMs / 1000).toFixed(4)} seconds fast of NTP time\nLeap status     : ${C.ntpSynced ? 'Normal' : 'Not synchronised'}` };
    }
    if (sub === 'sources') {
      SM.logEv(L, 'cli.chronyc', { sub: 'sources', synced: C.ntpSynced });
      return { out: C.ntpSynced
        ? 'MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n^* ntp1.aurora.local             2   6   377    14   +1102us[+1240us] +/-   4ms\n^+ ntp2.aurora.local             2   6   377    18   +1380us[+1410us] +/-   5ms'
        : 'MS Name/IP address         Stratum Poll Reach LastRx Last sample\n===============================================================================\n(aucune source NTP configurée — vérifiez /etc/chrony/chrony.conf)' };
    }
    if (sub === 'makestep') {
      const cconf = C.files['/etc/chrony/chrony.conf'] || '';
      if (!/^\s*server\s+ntp[12]\.aurora\.local/m.test(cconf)) return { out: '506 Cannot talk to daemon / no NTP server configured.' };
      C.services.chronyd = 'active';
      C.ntpSynced = true;
      C.ntpOffsetMs = 0.8;
      SM.logEv(L, 'cli.chronyc', { sub: 'makestep', synced: true });
      SM.act(L, 'collector.sync');
      return { out: '200 OK — horloge resynchronisée (+0.8 ms).' };
    }
    return { out: 'Usage: chronyc {tracking|sources|makestep}' };
  }
  if (cmd === 'timedatectl') {
    return { out: `               Local time: Wed 2026-11-18 20:00:00 UTC\n           Universal time: Wed 2026-11-18 20:00:00 UTC\n                 Time zone: UTC (UTC, +0000)\nSystem clock synchronized: ${C.ntpSynced ? 'yes' : 'no'}\n              NTP service: ${C.services.chronyd === 'active' ? 'active' : 'inactive'}` };
  }

  // ---- logger (envoi d'un événement test)
  if (cmd === 'logger') {
    const ti = args.indexOf('-t');
    const tag = (ti >= 0 && args[ti + 1]) ? args[ti + 1] : 'logger';
    const msgParts = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-t' || args[i] === '-p') { i++; continue; }
      if (args[i].startsWith('-')) continue;
      msgParts.push(args[i]);
    }
    const msg = msgParts.join(' ') || 'Test syslog Aurora';
    C.journal.push({ ts: L.now, unit: tag, prio: 'info', msg });
    const syslogLine = `${fmtSyslogT(L.now)} ${C.host} ${tag}[1482]: ${msg}\n`;
    C.files['/var/log/syslog'] = (C.files['/var/log/syslog'] || '') + syslogLine;
    if (C.forwardingOk) {
      L.events.push({
        id: `ev-cli-${L.events.length + 1}`, _table: 'Syslog', timestamp: SM.util.fmtISO(L.now), _ts: L.now,
        Host: C.host, Facility: 'user', Severity: 'info', Program: tag, User: 'quentin',
        SourceIP: '10.10.20.14', Outcome: 'success', Message: msg,
      });
    }
    SM.logEv(L, 'cli.logger', { msg, tag, forwarded: C.forwardingOk });
    return { out: C.forwardingOk ? `[OK] Message journalisé et transmis au SIEM : "${msg}"` : `[LOCAL] Message journalisé localement (non transmis : rsyslog hors service).` };
  }

  // ---- ss & openssl s_client
  if (cmd === 'ss') {
    SM.logEv(L, 'cli.ss', { forwardingOk: C.forwardingOk, tlsEnabled: C.tlsEnabled });
    return { out: `Netid State  Local Address:Port   Peer Address:Port\ntcp   LISTEN 0.0.0.0:514          0.0.0.0:*        users:(("rsyslogd"))\n${C.forwardingOk ? 'tcp   ESTAB  10.10.20.14:49214    10.10.20.50:6514 users:(("rsyslogd"))' : 'udp   UNCONN 10.10.20.14:41200    10.10.20.50:514  [BLOQUÉ PAR POLITIQUE SIEM]'}` };
  }
  if (cmd === 'openssl') {
    if (args[0] === 's_client') {
      const target = args[args.indexOf('-connect') + 1] || 'siem.aurora-sport.fr:6514';
      SM.logEv(L, 'cli.openssl', { target, tlsOk: true });
      return { out: `CONNECTED(00000003) -> ${target}\ndepth=1 CN = Aurora Internal SIEM CA\nverify return:1\ndepth=0 CN = siem.aurora-sport.fr\nverify return:1\nProtocol  : TLSv1.3\nCipher    : TLS_AES_256_GCM_SHA384\nVerify return code: 0 (ok)` };
    }
    return { out: 'Usage: openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt' };
  }

  // ---- siem / siem-cli (CLI complète Sentinelle SIEM : KQL, règles, alertes, incidents, playbooks, sources, rétention)
  if (cmd === 'siem' || cmd === 'siem-cli') {
    const sub = args[0] || '';
    const rest = args.slice(1);
    if (sub === 'status') {
      const m = SM.socMetrics(L);
      return { out: `Sentinelle SIEM · Collecteur ${C.fqdn}\n  rsyslog : ${C.services.rsyslog} | TLS 6514 : ${C.tlsEnabled ? 'OUI' : 'NON'} | Transfert : ${C.forwardingOk ? 'OK' : 'KO'}\n  chronyd : ${C.services.chronyd} | NTP sync : ${C.ntpSynced ? 'OUI' : 'NON'} (dérive ${(C.ntpOffsetMs / 1000).toFixed(3)}s)\n  Sources actives : ${m.healthySources}/${m.totalSources} | ECS : ${m.ecsSources}/${m.totalSources} | Alertes ouvertes : ${m.openCount}` };
    }
    if (sub === 'query' || sub === 'kql') {
      const q = rest.join(' ');
      if (!q) return { out: 'Usage: siem query "<requête KQL>"' };
      try {
        const res = SM.act(L, 'kql', { query: q });
        return { out: `Résultats (${res.total} ligne(s), ${res.elapsedMs} ms) :\n` + res.rows.slice(0, 12).map(r => JSON.stringify(r)).join('\n') };
      } catch (e) { return { out: `Erreur KQL : ${e.message}` }; }
    }
    if (sub === 'rules' || (sub === 'rule' && (!rest[0] || rest[0] === 'list'))) {
      return { out: L.rules.map(r => `${r.id} [${r.enabled ? 'ON ' : 'OFF'}] ${r.severity.padEnd(7)} ${r.technique.padEnd(9)} hits=${String(r.hits).padEnd(3)} fp=${r.fpRate}%  ${r.name}`).join('\n') };
    }
    if (sub === 'rule') {
      const act = rest[0];
      if (act === 'create') {
        const name = rest[1], kql = rest[2];
        if (!name || !kql) return { out: 'Usage: siem rule create "<nom>" "<requête KQL>" [--severity Élevée] [--technique T1558.003]' };
        const sevI = rest.indexOf('--severity');
        const techI = rest.indexOf('--technique');
        try {
          const r = SM.act(L, 'rule.create', {
            name, kql,
            severity: sevI >= 0 ? rest[sevI + 1] : 'Élevée',
            technique: techI >= 0 ? rest[techI + 1] : 'T1558.003',
          });
          return { out: `[OK] Règle ${r.id} créée et activée (${r.hits} hit(s)) : ${r.name}` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      if (act === 'enable' || act === 'disable') {
        const id = rest[1];
        if (!id) return { out: `Usage: siem rule ${act} <R-XXX>` };
        try {
          const r = SM.act(L, 'rule.update', { id, enabled: act === 'enable' });
          return { out: `[OK] Règle ${r.id} ${r.enabled ? 'activée' : 'désactivée'}.` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      if (act === 'tune') {
        const id = rest[1];
        const exI = rest.indexOf('--exclude');
        const excl = exI >= 0 ? rest[exI + 1] : rest[2];
        if (!id || !excl) return { out: 'Usage: siem rule tune <R-XXX> --exclude <compte_ou_IP>' };
        try {
          const r = SM.act(L, 'rule.update', { id, exclusion: excl });
          return { out: `[OK] Règle ${r.id} affinée (exclusion "${excl}", taux FP = ${r.fpRate} %).` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      return { out: 'Usage: siem rule {list|create|enable|disable|tune}' };
    }
    if (sub === 'alerts' || (sub === 'alert' && (!rest[0] || rest[0] === 'list'))) {
      return { out: L.alerts.map(a => `${a.id} [${a.status.toUpperCase().padEnd(4)}] ${a.severity.padEnd(7)} ${a.ruleId.padEnd(6)} ${a.entity.padEnd(16)} (${a.count}x) ${a.title}`).join('\n') || '(aucune alerte)' };
    }
    if (sub === 'alert') {
      const act = rest[0], target = rest[1];
      const findAlert = key => L.alerts.find(a => a.id === key) || L.alerts.find(a => a.ruleId === key);
      if (act === 'ack') {
        const al = findAlert(target);
        if (!al) return { out: `Alerte introuvable : ${target || '(vide)'}` };
        SM.act(L, 'alert.status', { id: al.id, status: 'ack' });
        return { out: `[OK] Alerte ${al.id} (${al.ruleId}) acquittée.` };
      }
      if (act === 'fp') {
        const al = findAlert(target);
        const reason = rest.slice(2).join(' ') || 'Faux positif documenté';
        if (!al) return { out: `Alerte introuvable : ${target || '(vide)'}` };
        SM.act(L, 'alert.status', { id: al.id, status: 'fp', fpReason: reason });
        return { out: `[OK] Alerte ${al.id} (${al.ruleId}) qualifiée en Faux positif : ${reason}` };
      }
      if (act === 'promote') {
        const al = findAlert(target);
        if (!al) return { out: `Alerte introuvable : ${target || '(vide)'}` };
        const title = rest.slice(2).join(' ') || `Incident — ${al.title}`;
        const inc = SM.act(L, 'incident.create', { title, severity: al.severity, alertIds: [al.id], entities: [al.entity] });
        return { out: `[OK] Alerte ${al.id} promue en incident ${inc.id} : ${inc.title}` };
      }
      return { out: 'Usage: siem alert {list|ack <id|R-XXX>|fp <id|R-XXX> "<motif>"|promote <id|R-XXX> ["<titre>"]}' };
    }
    if (sub === 'incidents' || (sub === 'incident' && (!rest[0] || rest[0] === 'list'))) {
      return { out: L.incidents.map(i => `${i.id} [${i.status.toUpperCase().padEnd(13)}] ${i.severity.padEnd(7)} playbooks=[${i.playbookRun.join(',')}]  ${i.title}`).join('\n') || '(aucun incident)' };
    }
    if (sub === 'incident') {
      const act = rest[0];
      if (act === 'create') {
        const title = rest[1];
        if (!title) return { out: 'Usage: siem incident create "<titre>" [--alert <AL-XXX|R-XXX>] [--severity Élevée]' };
        const alI = rest.indexOf('--alert');
        const sevI = rest.indexOf('--severity');
        const alertIds = [];
        if (alI >= 0 && rest[alI + 1]) {
          const found = L.alerts.find(a => a.id === rest[alI + 1] || a.ruleId === rest[alI + 1]);
          if (found) alertIds.push(found.id);
        }
        const inc = SM.act(L, 'incident.create', { title, severity: sevI >= 0 ? rest[sevI + 1] : 'Élevée', alertIds });
        return { out: `[OK] Incident ${inc.id} créé : ${inc.title}` };
      }
      if (act === 'status') {
        const id = rest[1], st = rest[2], note = rest.slice(3).join(' ');
        if (!id || !st) return { out: 'Usage: siem incident status <INC-XXX> <investigating|contained|closed> ["<note>"]' };
        try {
          const inc = SM.act(L, 'incident.status', { id, status: st, note });
          return { out: `[OK] Incident ${inc.id} passé à l'état « ${inc.status} ».` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      return { out: 'Usage: siem incident {list|create|status}' };
    }
    if (sub === 'playbooks' || (sub === 'playbook' && (!rest[0] || rest[0] === 'list'))) {
      return { out: L.playbooks.map(p => `${p.id}  ${p.name} — ${p.desc || ''}`).join('\n') };
    }
    if (sub === 'playbook' && rest[0] === 'run') {
      const pbId = rest[1], incId = rest[2], target = rest[3];
      if (!pbId) return { out: 'Usage: siem playbook run <PB-XX> <INC-XXX> [cible]' };
      try {
        const entry = SM.act(L, 'playbook.run', { playbookId: pbId, incidentId: incId, target });
        return { out: `[OK] Playbook ${entry.playbookId} (${entry.name}) exécuté sur ${entry.incidentId || entry.target}.` };
      } catch (e) { return { out: `Erreur : ${e.message}` }; }
    }
    if (sub === 'sources' || (sub === 'source' && (!rest[0] || rest[0] === 'list'))) {
      return { out: L.sources.map(s => `${s.id.padEnd(10)} ${s.status.toUpperCase().padEnd(5)} ${String(s.eps).padStart(4)} EPS  ECS=${s.ecs ? 'ON ' : 'OFF'}  Filtre=${s.noisyFilter ? 'ON ' : 'OFF'}  Hot=${s.hotDays}j Cold=${s.coldDays}j  ${s.name}`).join('\n') };
    }
    if (sub === 'source') {
      const act = rest[0], id = rest[1], val = rest[2];
      if (act === 'ecs' && id) {
        const on = val !== 'off' && val !== 'false' && val !== '0';
        try {
          const s = SM.act(L, 'source.update', { id, ecs: on });
          return { out: `[OK] Parseur ECS ${s.ecs ? 'activé' : 'désactivé'} sur ${s.id} (${s.name}).` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      if (act === 'filter' && id) {
        const on = val !== 'off' && val !== 'false' && val !== '0';
        try {
          const s = SM.act(L, 'source.update', { id, noisyFilter: on });
          return { out: `[OK] Filtre bruit (-42 %) ${s.noisyFilter ? 'activé' : 'désactivé'} sur ${s.id} (${s.name}).` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      if (act === 'retention' && id) {
        const hot = Number(rest[2]), warm = Number(rest[3]), cold = Number(rest[4]);
        if (!hot || !warm || !cold) return { out: 'Usage: siem source retention <src-id|all> <hotDays> <warmDays> <coldDays>' };
        try {
          const targets = id === 'all' ? L.sources.map(s => s.id) : [id];
          for (const tid of targets) SM.act(L, 'source.update', { id: tid, hotDays: hot, warmDays: warm, coldDays: cold });
          const st = SM.calcRetentionStats(L);
          return { out: `[OK] Rétention mise à jour (Hot=${hot}j, Warm=${warm}j, Cold=${cold}j) · NIS2=${st.nis2Ok ? 'CONFORME' : 'NON CONFORME'} · Coût=${st.monthlyCost} € / ${st.budgetMax} €` };
        } catch (e) { return { out: `Erreur : ${e.message}` }; }
      }
      return { out: 'Usage: siem source {list|ecs <id> on|filter <id> on|retention <id|all> <hot> <warm> <cold>}' };
    }
    if (sub === 'retention') {
      const st = SM.calcRetentionStats(L);
      return { out: `Rétention & NIS2 : ${st.nis2Ok ? 'CONFORME' : 'NON CONFORME'} | Coût mensuel : ${st.monthlyCost} € (plafond ${st.budgetMax} €)\n` +
        L.sources.map(s => `  ${s.id.padEnd(10)} Hot=${String(s.hotDays).padStart(3)}j  Warm=${String(s.warmDays).padStart(3)}j  Cold=${String(s.coldDays).padStart(3)}j  Filtre=${s.noisyFilter ? 'ON ' : 'OFF'}`).join('\n') };
    }
    return { out: 'Usage: siem {status|query "<KQL>"|source|rule|alert|incident|playbook|retention}' };
  }

  // ---- Commandes système et diagnostic réseau/audit du collecteur log01
  if (cmd === 'uptime') {
    return { out: ' 20:00:00 up 42 days, 11:18,  1 user,  load average: 0.24, 0.19, 0.15' };
  }
  if (cmd === 'df') {
    const used = C.forwardingOk ? '18%' : '47%';
    return { out: `Filesystem      Size  Used Avail Use% Mounted on\n/dev/sda1        40G  9.2G   29G  25% /\n/dev/sdb1       200G  ${C.forwardingOk ? '36G' : '94G'}  ${C.forwardingOk ? '164G' : '106G'}  ${used} /var/spool/rsyslog` };
  }
  if (cmd === 'free') {
    return { out: '               total        used        free      shared  buff/cache   available\nMem:           7.8Gi       1.9Gi       3.4Gi        42Mi       2.5Gi       5.6Gi\nSwap:          2.0Gi          0B       2.0Gi' };
  }
  if (cmd === 'ps') {
    return { out: `  PID TTY          TIME CMD\n    1 ?        00:01:12 systemd\n  412 ?        00:04:08 systemd-journald\n  918 ?        00:00:44 ${C.services.chronyd === 'active' ? 'chronyd' : '[chronyd stopped]'}\n 1482 ?        00:12:31 ${C.services.rsyslog === 'active' ? 'rsyslogd -n -iNONE' : '[rsyslogd failed]'}` };
  }
  if (cmd === 'stat') {
    const f = args[0];
    if (!f) return { out: 'stat: opérande fichier manquant' };
    const fp = resolvePath(S.cwd, f);
    if (C.files[fp] == null) return { out: `stat: impossible d'évaluer '${f}': Aucun fichier ou dossier de ce type` };
    return { out: `  Fichier : ${fp}\n   Taille : ${C.files[fp].length} octets   Type : fichier régulier\n    Accès : (0644/-rw-r--r--)  Uid : (    0/    root)   Gid : (    0/    root)` };
  }
  if (cmd === 'auditctl') {
    if (args.includes('-l')) {
      return { out: '-w /etc/sudoers -p wa -k aurora_priv_esc\n-w /etc/rsyslog.d/ -p wa -k siem_tampering\n-a always,exit -F arch=b64 -S execve -k aurora_exec' };
    }
    return { out: 'Usage: auditctl -l   (liste les règles auditd actives sur log01)' };
  }
  if (cmd === 'ausearch') {
    return { out: `----\ntime->${new Date(L.now).toUTCString()}\ntype=SYSCALL msg=audit(1795032000.142:981): arch=c000003e syscall=59 success=yes exe="/usr/sbin/rsyslogd" key="siem_tampering"` };
  }
  if (cmd === 'logrotate') {
    return { out: 'logrotate 3.21.0 — rotation /etc/logrotate.d/rsyslog vérifiée (compress, rotate 30, notifempty).' };
  }
  if (cmd === 'tcpdump') {
    const port = C.tlsEnabled ? 6514 : 514;
    const proto = C.tlsEnabled ? 'TCP [TLSv1.3 Application Data]' : 'UDP [CLEARTEXT SYSLOG - REJECTED]';
    SM.logEv(L, 'cli.tcpdump', { port, tlsEnabled: C.tlsEnabled });
    return { out: `listening on eth0, capture size 262144 bytes\n20:00:01.104 IP 10.10.20.14.49214 > 10.10.20.50.${port}: ${proto} length 412\n20:00:01.418 IP 10.10.20.14.49214 > 10.10.20.50.${port}: ${proto} length 388\n2 packets captured` };
  }
  if (cmd === 'man') {
    const page = (args[0] || '').toLowerCase();
    const pages = {
      rsyslogd: 'RSYSLOGD(8) — Démon de transfert Syslog Aurora\n  -N1 : valide la syntaxe de /etc/rsyslog.conf et /etc/rsyslog.d/*.conf sans démarrer le service.\n  Politique Aurora : TCP 6514 + driver gtls + CA /etc/ssl/certs/aurora-siem-ca.crt.\n  File tampon : queue.type="LinkedList" queue.filename="siem_fwd" action.resumeRetryCount="-1".',
      journalctl: 'JOURNALCTL(1) — Interrogation du journal systemd-journald\n  -u <unit> : filtre sur un service (ex. rsyslog, chronyd, systemd-journald).\n  -p <prio> : filtre par sévérité (err, warning, info).\n  -n <N>    : limite aux N dernières lignes.\n  --disk-usage : affiche l\'espace disque occupé par le journal binaire.',
      chronyc: 'CHRONYC(1) — Client de contrôle NTP chrony\n  tracking : affiche la dérive horloge (System time) et le stratum.\n  sources  : liste les serveurs NTP internes (ntp1.aurora.local, ntp2.aurora.local).\n  makestep : recale immédiatement l\'horloge système en cas de dérive importante.',
      'siem-cli': 'SIEM-CLI(1) — Passerelle CLI vers Sentinelle SIEM\n  status        : état rsyslog, TLS 6514 et synchronisation NTP.\n  kql "<query>" : exécute une requête KQL directement depuis le collecteur.',
      systemctl: 'SYSTEMCTL(1) — Contrôle des services systemd sur log01\n  status <unit>   : affiche l\'état courant (active, failed, inactive).\n  restart <unit>  : recharge la configuration et redémarre le démon.\n  is-active <u>   : renvoie un code simple pour les scripts de supervision.',
      openssl: 'OPENSSL(1) — Diagnostic TLS vers Sentinelle SIEM\n  openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt\n  Vérifie la chaîne de certification, le protocole TLS 1.3 et Verify return code: 0 (ok).',
      auditctl: 'AUDITCTL(8) — Règles d\'audit noyau Linux (auditd)\n  -l : liste les règles actives surveillant /etc/sudoers, /etc/rsyslog.d/ et execve.',
      tcpdump: 'TCPDUMP(8) — Vérification du flux Syslog sur eth0\n  Permet de confirmer que les paquets sortent bien chiffrés en TCP/6514 (et non en clair UDP/514).',
      kql: 'KQL(7) — Langage d\'interrogation Sentinelle SIEM\n  Tables     : SecurityEvent, Sysmon, Syslog, Firewall, Proxy, SigninLogs, CloudAudit, AllEvents\n  Opérateurs : where, project, extend, summarize (count, dcount, sum, avg, min, max, make_set), bin, sort, top, take, distinct, join\n  Exemple    : SecurityEvent | where EventID == 4625 | summarize essais = count(), comptes = dcount(User) by SourceIP | sort by essais desc',
    };
    return { out: pages[page] || `Aucune page de manuel détaillée pour « ${page || '(vide)'} ». Essayez : man rsyslogd | journalctl | chronyc | siem-cli.` };
  }

  if (cmd === 'help') {
    return { out: 'Commandes disponibles sur log01 (collecteur SIEM Aurora) :\n  rsyslogd -N1                 Valider la configuration rsyslog\n  systemctl status|restart <u > Gérer rsyslog, chronyd, systemd-journald\n  journalctl [-u unit] [-p p]  Consulter le journal systemd\n  chronyc tracking|sources|makestep  Vérifier / forcer la synchro NTP\n  timedatectl                  Afficher l\'état de l\'horloge système\n  logger "message"             Envoyer un événement syslog de test\n  openssl s_client ...         Tester la chaîne TLS 6514 du SIEM\n  siem-cli status | kql "..."  Vérifier l\'état SIEM ou lancer un KQL\n  cat, ls, grep, sed, tee, echo, head, tail, wc, ss, date, clear' };
  }

  return { out: `bash: ${cmd}: command not found` };
}

function execLine(S, line) {
  const trimmed = String(line || '').trim();
  if (!trimmed || trimmed.startsWith('#')) return { out: '' };
  const pipes = splitPipes(trimmed);
  let stdin = null, lastRes = { out: '' };
  for (const seg of pipes) {
    lastRes = runSingle(S, seg, stdin);
    if (lastRes.clear) return lastRes;
    stdin = lastRes.out;
  }
  return lastRes;
}

// ===================================================================== Topologie SVG interactive
function drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc) {
  const okCol = L.collector && L.collector.forwardingOk ? '#16a34a' : '#dc2626';
  const ntpCol = L.collector && L.collector.ntpSynced ? '#16a34a' : '#d97706';
  const node = (x, y, id, title, sub, col, clickable) => `
    <g ${clickable ? `data-r="${id}" style="cursor:pointer"` : ''} class="sm-topo-node ${selectedRouter === id ? 'is-sel' : ''}">
      <rect x="${x}" y="${y}" width="150" height="62" rx="10" fill="var(--bg2,#fff)" stroke="${col}" stroke-width="${selectedRouter === id ? 2.5 : 1.5}"/>
      <circle cx="${x + 16}" cy="${y + 20}" r="5" fill="${col}"/>
      <text x="${x + 28}" y="${y + 24}" font-size="12" font-weight="700" fill="currentColor">${esc(title)}</text>
      <text x="${x + 14}" y="${y + 45}" font-size="10.5" opacity="0.78" fill="currentColor">${esc(sub)}</text>
    </g>`;
  svgEl.innerHTML = `
    <defs>
      <marker id="sm-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" opacity="0.5"/>
      </marker>
    </defs>
    <line x1="170" y1="62" x2="295" y2="128" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.6" marker-end="url(#sm-arr)"/>
    <line x1="170" y1="150" x2="295" y2="150" stroke="currentColor" stroke-opacity="0.4" stroke-width="1.6" marker-end="url(#sm-arr)"/>
    <line x1="170" y1="238" x2="295" y2="172" stroke="${ntpCol}" stroke-width="1.8" stroke-dasharray="4 3" marker-end="url(#sm-arr)"/>
    <line x1="450" y1="150" x2="585" y2="150" stroke="${okCol}" stroke-width="2.2" marker-end="url(#sm-arr)"/>
    <text x="518" y="138" text-anchor="middle" font-size="10" fill="${okCol}" font-weight="600">${L.collector && L.collector.tlsEnabled ? 'TLS 6514/TCP' : 'UDP 514 (KO)'}</text>
    ${node(20, 30, 'ad', 'SRV-AD01 + Sysmon', 'WEF / Event Log', '#2563eb', false)}
    ${node(20, 120, 'fw', 'fw01 + proxy01', 'PAN-OS / Squid', '#2563eb', false)}
    ${node(20, 210, 'ntp', 'ntp1.aurora.local', L.collector && L.collector.ntpSynced ? 'NTP sync (+1 ms)' : 'Dérive +47.2 s !', ntpCol, false)}
    ${node(300, 120, 'log01', 'log01 (Collecteur)', 'rsyslog · journald · chrony', okCol, true)}
    ${node(590, 120, 'siem', 'Sentinelle SIEM', 'KQL · Sigma · SOAR', '#7c3aed', false)}
  `;
}

// ===================================================================== Adaptateur officiel G.ENGINE
G.ENGINE = {
  noHelpKey: true,
  createLab(labSpec) {
    return SM.createState(labSpec);
  },
  api: {
    kql: (L, q) => SM.kql(L, q),
    act: (L, op, a) => SM.act(L, op, a),
    retention: L => SM.calcRetentionStats(L),
    ev: (L, type, pred) => (L.ev || []).some(e => e.type === type && (!pred || pred(e))),
  },
  snapshot(L) {
    return JSON.stringify({
      labId: L.labId, now: L.now, scenario: L.scenario,
      rules: L.rules, alerts: L.alerts, incidents: L.incidents,
      sources: L.sources, collector: L.collector, playbookLog: L.playbookLog,
      ueba: L.ueba, budgetMax: L.budgetMax, mttdTargetMin: L.mttdTargetMin,
      kqlHistory: L.kqlHistory, ev: L.ev, ui: L.ui, ops: L.ops,
    });
  },
  restore(labSpec, snap) {
    const L = SM.createState(labSpec);
    const data = typeof snap === 'string' ? JSON.parse(snap) : snap;
    if (data && typeof data === 'object') {
      Object.assign(L, deepClone(data));
      L.R = {};
      SM.evaluateRules(L);
    }
    return L;
  },
  session(L, routerName) {
    L.R = L.R || {};
    L.R[routerName] = { out: [] };
    return { L, router: routerName, cwd: '/home/quentin', noHelpKey: true };
  },
  prompt(S) {
    const dir = S.cwd === '/home/quentin' ? '~' : S.cwd;
    return `quentin@${S.router}:${dir}$ `;
  },
  exec(S, line) {
    return execLine(S, line);
  },
  complete(S, line) {
    const parts = String(line || '').split(/\s+/);
    const last = parts[parts.length - 1] || '';
    if (parts.length <= 1) {
      const hit = CMDS.find(c => c.startsWith(last));
      return hit ? hit + ' ' : null;
    }
    const files = Object.keys(S.L.collector.files || {});
    const fhit = files.find(f => f.startsWith(last));
    if (fhit) { parts[parts.length - 1] = fhit; return parts.join(' '); }
    return null;
  },
  help() {
    return 'Tapez « help » pour afficher les commandes du collecteur log01.';
  },
  classify(line) {
    if (/^\[OK\]|Verify return code: 0|active \(running\)/i.test(line)) return 'okk';
    if (/erreur|error|failed|refused|bloqué|dérive|warning|not found/i.test(line)) return 'err';
    if (/^●|^Reference ID|^Sentinelle SIEM/i.test(line)) return 'sys';
    return null;
  },
  tabInfo(L, routerName) {
    const ok = !!(L.collector && L.collector.forwardingOk && L.collector.ntpSynced);
    return { ok, label: ok ? `${routerName} · TLS+NTP OK` : `${routerName} · anomalie` };
  },
  consoles(L) {
    return [{
      id: 'siem',
      label: 'Sentinelle SIEM',
      url: 'https://siem.aurora-sport.fr/',
      mount: (el, ctx) => SM.mountSIEM(el, ctx),
    }];
  },
  drawTopo,
  legend: '<span><b>Vert</b> : transfert TLS 6514 &amp; NTP synchronisé</span> · <span><b>Rouge/Orange</b> : panne collecte ou dérive horloge</span> · <span>Cliquez sur <code>log01</code> pour ouvrir le terminal</span>',
};
})(typeof window !== 'undefined' ? window : globalThis);
