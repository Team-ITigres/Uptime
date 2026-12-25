/* Uptime — « Tester les contrôles » : interpréteur de commandes du poste de test et des serveurs relevés, puis adaptateur G.ENGINE.
   Parseur repris dans l'idée du cours « vuln », réécrit pour les substitutions $(…), les motifs *, 2> et ssh.
   Les cibles n'existent que dans ce simulateur. Une commande réelle non simulée le dit clairement. */
(function (G) {
'use strict';
const X = G.CTEST, H = '/home/admin', RW = Object.prototype.hasOwnProperty;
const has = (o, k) => !!o && RW.call(o, k), pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);

// ================================================================== 1. machines et fichiers
const HOTES = {
  'poste-test': { ip: '10.10.20.200', os: 'Debian GNU/Linux 13 (trixie)', ports: { 22: ['ssh', 'OpenSSH 10.0p2 Debian 7 (protocol 2.0)'] } },
  'rec-billet01': { ip: '10.10.20.85', os: 'Debian GNU/Linux 12 (bookworm)', ports: { 22: ['ssh', 'OpenSSH 9.2p1 Debian 2+deb12u7 (protocol 2.0)'], 443: ['https', 'nginx'] } },
  'srv-billet01': { ip: '10.10.20.84', os: 'Debian GNU/Linux 12 (bookworm)', ports: { 22: ['ssh', 'OpenSSH 9.2p1 Debian 2+deb12u7 (protocol 2.0)'], 443: ['https', 'nginx'] } },
  'srv-docs': { ip: '10.10.20.25', os: 'Debian GNU/Linux 12 (bookworm)', ports: { 22: ['ssh', 'OpenSSH 9.2p1 Debian 2+deb12u7 (protocol 2.0)'], 443: ['https', 'nginx'] } },
  'srv-log01': { ip: '10.10.20.45', os: 'Debian GNU/Linux 12 (bookworm)', ports: { 22: ['ssh', 'OpenSSH 9.2p1 Debian 2+deb12u7 (protocol 2.0)'], 514: ['shell', 'rsyslogd'], 5601: ['esmagent', ''] } },
  'srv-dns01': { ip: '10.10.20.53', os: 'Debian GNU/Linux 12 (bookworm)', ports: { 22: ['ssh', 'OpenSSH 9.2p1 Debian 2+deb12u7 (protocol 2.0)'], 53: ['domain', 'ISC BIND 9.18'] } },
  'srv-portique01': { ip: '10.10.30.20', ports: { 443: ['https', 'Portello P4 httpd'] }, sansSsh: 1 },
  'srv-portique02': { ip: '10.10.30.21', ports: { 23: ['telnet', 'Portello P4 telnetd'], 443: ['https', 'Portello P4 httpd'] }, sansSsh: 1 },
};
const parIp = a => { const n = String(a).replace(/\.aurora\.(local|sport\.fr)$/, ''); return HOTES[n] ? n : Object.keys(HOTES).find(k => HOTES[k].ip === n) || null; };
const SSHD = (h, root) => `# /etc/ssh/sshd_config\nInclude /etc/ssh/sshd_config.d/*.conf\nPort 22\nPermitRootLogin ${root}\nPubkeyAuthentication yes\nPasswordAuthentication no\nX11Forwarding no\nMaxAuthTries 4\nSubsystem sftp /usr/lib/openssh/sftp-server\n`;
const PYT = 'import csv, pytest\nfrom guichet.essais import client, jeton\n\nCAS = list(csv.DictReader(open("tests/cas.csv"), delimiter=";"))\n\n@pytest.mark.parametrize("c", CAS, ids=[c["nom"] for c in CAS])\ndef test_cas(c):\n    r = client.open(c["chemin"], method=c["methode"], data=c["corps"], headers=jeton(c["compte"]))\n    assert r.status_code == int(c["attendu"])\n';
const EXI = '# Exigences de l\'API guichet (validées par Antoine Renaud)\n' + Object.entries(X.EXIG).map(([k, v]) => `${k}  ${v}`).join('\n') + '\n';
const TICKETS = 'ticket;machine;correction;statut\n' + Object.entries(X.TICKETS).map(([k, [h, t]]) => `${k};${h};${t};${k === 'R-06' ? 'accepte' : 'corrige'}`).join('\n') + '\n';
const PLANF = L => ({ 2: 'controles.md', 4: 'autorisation.txt', 5: 'consignes.md', 6: 'lettre.txt', 8: 'regles.txt' })[L.n];
const strip = h => h.replace(/<\/(p|li|tr|h4)>/g, '\n').replace(/<t[dh][^>]*>/g, ' ').replace(/<[^>]+>/g, '').replace(/ /g, ' ').replace(/^ +/gm, '').trim() + '\n';
const APIV = h => h === 'srv-billet01' ? '2.4.1' : '2.4.2';
const NFT = '#!/usr/sbin/nft -f\nflush ruleset\n\ntable inet filtre {\n\tchain entree {\n\t\ttype filter hook input priority filter; policy accept;\n\t\tct state established,related accept\n\t\tiif "lo" accept\n\t\ttcp dport 22 ip saddr 10.10.0.0/16 accept\n\t}\n}\n';
const NFTV = NFT.replace('#!/usr/sbin/nft -f\nflush ruleset\n\n', '').replace('\t\ttcp dport 22', '\t\ttcp dport 5601 drop\n\t\ttcp dport 22');
const base = (L, h) => {
  const o = { '/etc/hostname': h + '\n', '/etc/os-release': `PRETTY_NAME="${HOTES[h].os}"\nID=debian\n`, '/etc/hosts': '127.0.0.1 localhost\n' + Object.entries(HOTES).map(([k, v]) => `${v.ip} ${k} ${k}.aurora.local`).join('\n') + '\n', '/etc/passwd': 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nadmin:x:1000:1000:Administrateur:/home/admin:/bin/bash\n' };
  if (h === 'poste-test') {
    const f = PLANF(L), p = L.pieces.find(z => ['controles2', 'auto4', 'purple5', 'auto6', 'roe8'].includes(z)); if (f && p) o[`${H}/mission/${f}`] = strip(X.DOCS[p].b);
    if (L.n === 2) { Object.entries(X.logs()).forEach(([k, v]) => { o['/mnt/journaux/' + k] = v; }); o['/mnt/journaux/LISEZMOI.txt'] = 'Montage en lecture seule du serveur srv-log01.\nIci : les journaux courants. Au-delà de 90 jours : /mnt/journaux/archives, accès réservé.\nPour ouvrir les archives : demande à Sofiane Benali, deux jours de délai.\n'; }
    if (L.n === 4 || L.n === 8) Object.entries(X.JETONS).forEach(([k, v]) => { o[`${H}/jetons/${k}`] = v[0] + '\n'; });
    if (L.n === 4) Object.assign(o, { [H + '/guichet/exigences.md']: EXI, [H + '/guichet/api.py']: X.APIPY, [H + '/guichet/tests/cas.csv']: X.CASBASE, [H + '/guichet/tests/test_api.py']: PYT, [H + '/guichet/.coveragerc']: '[run]\ninclude = api.py\n' });
    if (L.n === 5) o[H + '/purple/LISEZMOI.txt'] = 'carnet bas lancer   rejoue les huit gestes sur rec-billet01, puis un jour ordinaire\ncarnet bas bilan    relit le dernier passage\nLe dernier passage est aussi écrit dans resultats.json.\n';
    if (L.n === 5 && L.bas) o[H + '/purple/resultats.json'] = JSON.stringify(L.bas.r.map(r => ({ technique: r.id, geste: X.GESTES.find(g => g.id === r.id).n, etat: r.etat, regle: r.regle })), null, 2) + '\n';
    if (L.n === 6) Object.assign(o, { [H + '/retest/tickets.csv']: TICKETS, [H + '/retest/exceptions.csv']: 'ticket;risque;signataire;role;fin\nR-06;Transfert de zone DNS ouvert;Hugo Bernard;centre de services;2026-12-31\n' });
  } else {
    o['/etc/ssh/sshd_config'] = SSHD(h, 'no'); o['/etc/nftables.conf'] = NFT;
    if (h === 'srv-docs') { o['/etc/ssh/sshd_config.d/00-secours.conf'] = '# Pose par Quentin le 14/11/2026, panne du bastion. A RETIRER.\nPermitRootLogin yes\n'; o['/etc/nginx/conf.d/tls.conf'] = 'ssl_protocols TLSv1.2 TLSv1.3;\nssl_prefer_server_ciphers off;\n'; o['/usr/share/xml/scap/aurora-socle-ds.xml'] = '<!-- Contenu SCAP interne, version 1.3 : chaque regle SSH lit /etc/ssh/sshd_config, sans les fichiers inclus -->\n'; }
    if (h === 'srv-dns01') o['/etc/bind/named.conf.local'] = 'zone "aurora.local" {\n\ttype primary;\n\tfile "/var/lib/bind/db.aurora.local";\n\tallow-transfer { any; };\n};\n';
    if (h === 'rec-billet01') { o['/etc/audit/rules.d/aurora.rules'] = X.AUDIT0; o['/etc/cron.d/inventaire'] = '0 */2 * * * root /usr/bin/inventaire-agent --cron\n'; o['/etc/nginx/conf.d/entetes.conf'] = 'add_header Strict-Transport-Security "max-age=31536000" always;\n'; }
    if (h === 'srv-log01') { Object.entries(X.REGLES0).forEach(([k, v]) => { o['/etc/detection/regles/' + k] = v; }); o['/etc/detection/LISEZMOI.txt'] = 'Le moteur ne charge que les regles dont le statut est stable ou test.\nUne regle auditd cherche la cle (key) posee par auditd sur la machine surveillee.\nfilter + "condition: selection and not filter" ecarte un programme connu.\n'; if (L.bas) o['/var/log/alertes.log'] = L.bas.r.filter(r => r.etat === 'vu').map(r => `${X.iso(L.bas.t)} rec-billet01 regle=${r.regle} technique=${r.id}`).join('\n') + '\n'; }
  }
  return o;
};
const tree = (L, h) => { const o = base(L, h), f = L.fs[h] || {}; for (const k in f) { if (f[k] == null) delete o[k]; else o[k] = f[k]; } return o; };
const norm = (cwd, p) => { if (p === '~' || p.startsWith('~/')) p = H + p.slice(1); if (!p.startsWith('/')) p = cwd + '/' + p; const o = []; p.split('/').forEach(x => { if (x === '..') o.pop(); else if (x && x !== '.') o.push(x); }); return '/' + o.join('/'); };
const isDir = (T, p) => p === '/' || p === H || p === '/tmp' || Object.keys(T).some(k => k.startsWith(p + '/')) || p === '/mnt/journaux/archives' || p === H + '/preuves';
const REFUS = '/mnt/journaux/archives';
const fermé = (c, p) => (p.startsWith(REFUS)) || (!c.root && /^\/etc\/(shadow|audit\/rules\.d)(\/|$)/.test(p)) || p.startsWith('/root');
const lire = (c, p) => { const q = norm(c.cwd, p), T = tree(c.L, c.h); if (fermé(c, q)) throw { m: `${p}: Permission denied` }; if (has(T, q)) return T[q]; throw { m: isDir(T, q) ? `${p}: Is a directory` : `${p}: No such file or directory` }; };
const LIBRE = /^(\/home\/admin|\/tmp)\//;
const ecrire = (c, p, v, add) => {
  const q = norm(c.cwd, p); if (q === '/dev/null') return; const T = tree(c.L, c.h);
  if (isDir(T, q)) throw { m: `${p}: Is a directory` }; if (q.startsWith('/mnt/journaux')) throw { m: `${p}: Read-only file system` };
  if (!isDir(T, q.slice(0, q.lastIndexOf('/')) || '/')) throw { m: `${p}: No such file or directory` };
  if (!LIBRE.test(q) && !c.root && !(c.h === 'srv-log01' && q.startsWith('/etc/detection/regles/'))) throw { m: `${p}: Permission denied` };
  if (v.length > 200000) throw { m: `${p}: No space left on device` };
  (c.L.fs[c.h] ||= {})[q] = add ? (T[q] || '') + v : v; if (!LIBRE.test(q)) c.L.modifs.push(c.h + ':' + q);
};

// ================================================================== 2. analyse d'une ligne
function decoupe(line) { // mots et opérateurs ; chaque mot est une liste de morceaux [texte, protégé ?]
  const out = []; let w = null, i = 0; const put = (t, q) => { (w ||= []).push([t, q]); }, end = () => { if (w) out.push({ w }); w = null; };
  const sub = j => { let d = 1, k = j, q = ''; for (; k < line.length; k++) { const ch = line[k]; if (q) { if (ch === q) q = ''; } else if (ch === "'" || ch === '"') q = ch; else if (ch === '(') d++; else if (ch === ')' && !--d) break; } if (d) throw { m: 'bash: unexpected EOF while looking for matching `)\'' }; return k; };
  while (i < line.length) {
    const c = line[i];
    if (/\s/.test(c)) { end(); i++; } else if (c === '#' && !w) break;
    else if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) throw { m: "bash: unexpected EOF while looking for matching `''" }; put(line.slice(i + 1, j), 1); i = j + 1; }
    else if (c === '"') { let s = ''; i++; for (;; i++) { if (i >= line.length) throw { m: 'bash: unexpected EOF while looking for matching `"\'' }; if (line[i] === '"') break; if (line[i] === '\\' && /["\\$`]/.test(line[i + 1] || '')) { s += line[++i]; } else if (line[i] === '$' && line[i + 1] === '(') { const k = sub(i + 2); put(s, 1); s = ''; w.push([line.slice(i + 2, k), 1, 'cmd']); i = k; } else if (line[i] === '$' && /\w/.test(line[i + 1] || '')) { const m = /^\w+/.exec(line.slice(i + 1))[0]; put(s, 1); s = ''; w.push([m, 1, 'var']); i += m.length; } else s += line[i]; } put(s, 1); i++; }
    else if (c === '\\') { put(line[i + 1] || '', 1); i += 2; }
    else if (c === '$' && line[i + 1] === '(') { const k = sub(i + 2); put('', 0); w.push([line.slice(i + 2, k), 0, 'cmd']); i = k + 1; }
    else if (c === '$' && /[\w?]/.test(line[i + 1] || '')) { const m = /^(\?|\w+)/.exec(line.slice(i + 1))[0]; put('', 0); w.push([m, 0, 'var']); i += m.length + 1; }
    else { const m = /^(2>&1|2>>|2>|&>|&&|\|\||>>|>|<<|<|\||;|&)/.exec(line.slice(i)); if (m && !(m[1][0] === '2' && w)) { end(); out.push({ op: m[1] }); i += m[1].length; } else { put(c, 0); i++; } }
  }
  end(); return out;
}
const glob = (c, t) => { const abs = norm(c.cwd, t), dir = abs.slice(0, abs.lastIndexOf('/')), re = new RegExp('^' + abs.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$'), T = tree(c.L, c.h); const n = new Set(); Object.keys(T).forEach(k => { const s = k.startsWith(dir + '/') ? dir + '/' + k.slice(dir.length + 1).split('/')[0] : k; if (re.test(s) && !/\/\.[^/]*$/.test(s)) n.add(s); }); const pre = t.includes('/') ? t.slice(0, t.lastIndexOf('/') + 1) : ''; return [...n].sort().map(k => pre + k.slice(k.lastIndexOf('/') + 1)); };
function etend(c, w) { // un mot analysé -> un ou plusieurs arguments
  let s = '', prot = false, vide = true, multi = false;
  w.forEach(([t, q, k]) => { let v = t; if (k === 'var') v = t === '?' ? String(c.S.code || 0) : t === 'HOME' ? H : t === 'USER' ? 'admin' : c.S.vars[t] || ''; if (k === 'cmd') { v = lance(c, t).o.replace(/\n+$/, ''); if (!q) multi = true; } if (q) prot = true; if (v || q) vide = false; s += v; });
  if (vide) return []; if (multi && !prot) return s.split(/\s+/).filter(Boolean);
  if (!prot && /[*?]/.test(s) && !/^https?:/.test(s)) { const g = glob(c, s); if (g.length) return g; }
  return [!prot && (s === '~' || s.startsWith('~/')) ? H + s.slice(1) : s];
}

// ================================================================== 3. exécution
function lance(c, line, stdin = '') { // rend { o, e, code }
  const tk = decoupe(line); if (tk.some(t => t.op === '&')) throw { m: 'Tâches en arrière-plan : non simulées ici.' }; if (tk.some(t => t.op === '<<')) throw { m: 'Heredoc non simulé ici : utilise nano, ou echo … >> fichier.' };
  const lots = []; let cur = { op: ';', t: [] }; tk.forEach(t => { if (['&&', '||', ';'].includes(t.op)) { lots.push(cur); cur = { op: t.op, t: [] }; } else cur.t.push(t); }); lots.push(cur);
  let o = '', e = '', code = c.S.code || 0;
  lots.forEach(l => { if (!l.t.length) { if (l.op !== ';' && lots.length > 1) throw { m: `bash: syntax error near unexpected token \`${l.op}'` }; return; } if ((l.op === '&&' && code) || (l.op === '||' && !code)) return; const r = tuyau(c, l.t, stdin); o += r.o; e += r.e; code = c.S.code = r.code; });
  return { o, e, code };
}
function tuyau(c, tk, stdin) {
  const st = [[]]; tk.forEach(t => t.op === '|' ? st.push([]) : st[st.length - 1].push(t));
  let pipe = stdin, err = '', code = 0, out = '';
  st.forEach((s, n) => {
    if (!s.length) throw { m: "bash: syntax error near unexpected token `|'" };
    const args = [], red = []; for (let i = 0; i < s.length; i++) { if (s[i].op) { const op = s[i].op; if (op === '2>&1') red.push([op]); else { const f = s[++i]; if (!f || !f.w) throw { m: "bash: syntax error near unexpected token `newline'" }; red.push([op, etend(c, f.w)[0] || '']); } } else args.push(...(args.length || !/^\w+=/.test(s[i].w.map(z => z[0]).join('')) ? etend(c, s[i].w) : [{ affect: s[i].w }])); }
    let r = { o: '', e: '', code: 0 };
    try {
      const inn = red.find(z => z[0] === '<'); if (inn) pipe = lire(c, inn[1]);
      red.forEach(([op, f]) => { if (['>', '2>', '&>'].includes(op)) ecrire(c, f, ''); });
      if (args[0] && args[0].affect) { const w = args[0].affect.map(z => z.slice()), k = /^(\w+)=/.exec(w.map(z => z[0]).join(''))[1]; let cut = k.length + 1; while (cut && w.length) { const n2 = Math.min(cut, w[0][0].length); w[0][0] = w[0][0].slice(n2); cut -= n2; if (!w[0][0] && cut) w.shift(); } c.S.vars[k] = etend(c, w).join(' '); } else if (args.length) r = commande(c, args, pipe, n > 0 || !!inn);
    } catch (x) { if (!x || !x.m) throw x; r = { o: '', e: (/^(bash|\w+):? /.test(x.m) && !/^\S+: (No such|Perm|Is a|Read-only)/.test(x.m) ? '' : 'bash: ') + x.m + '\n', code: 1 }; }
    if (red.some(z => z[0] === '2>&1')) { r.o += r.e; r.e = ''; }
    try { red.forEach(([op, f]) => { if (op === '>' || op === '>>') { ecrire(c, f, r.o, 1); r.o = ''; } if (op === '2>' || op === '2>>') { ecrire(c, f, r.e, 1); r.e = ''; } if (op === '&>') { ecrire(c, f, r.o + r.e, 1); r.o = r.e = ''; } }); } catch (x) { if (!x || !x.m) throw x; r.e += 'bash: ' + x.m + '\n'; r.code = 1; }
    pipe = r.o; err += r.e; code = r.code; out = r.o;
  });
  return { o: out, e: err, code };
}
const RIEN = 'vim vi emacs apt apt-get dpkg docker kubectl tmux screen ip ifconfig ping traceroute tcpdump wireshark lynis scp rsync mount umount kill ps top htop find xargs perl ruby node npm make gcc make telnet ftp sftp crontab useradd usermod userdel passwd chmod chown ln tar gzip zip unzip zgrep zcat wget host nslookup iptables ufw apachectl nginx mysql psql visudo tr rev paste column watch time env export source'.split(' ');
const OFF = /^(hydra|medusa|sqlmap|msfconsole|msfvenom|nikto|gobuster|ffuf|dirb|john|hashcat|mimikatz|responder|crackmapexec|netexec|aircrack-ng|wfuzz|beef|setoolkit|bettercap|ettercap)$/;
function commande(c, a, inp, piped) {
  const [n, ...r] = a;
  if (n === 'sudo') { if (!r.length || r[0] === '-l') return { o: 'User admin may run the following commands on ' + c.h + ':\n    (ALL) NOPASSWD: ALL\n', e: '', code: 0 }; if (r[0] === '-i' || r[0] === 'su') return { o: '', e: 'Un shell root permanent n\'est pas simulé : préfixe chaque commande par sudo.\n', code: 1 }; return commande({ ...c, root: true }, r, inp, piped); }
  if (has(C, n)) { try { const x = C[n](c, r, inp, piped) || {}; return { o: x.o || '', e: x.e || '', code: x.code || 0 }; } catch (x) { if (!x || !x.m) throw x; return { o: x.o || '', e: `${n}: ${x.m}\n`, code: x.code || 1 }; } }
  if (OFF.test(n)) return { o: '', e: `${n} : outil offensif, absent du poste de test. Ici, on éprouve des contrôles avec des requêtes ordinaires et une autorisation écrite.\n`, code: 127 };
  if (['for', 'while', 'if', 'function'].includes(n)) return { o: '', e: 'Boucles et conditions du shell : non simulées ici. Lance les commandes une par une, ou sers-toi des motifs *.\n', code: 2 };
  if (RIEN.includes(n)) return { o: '', e: `${n} existe bien, mais n'est pas simulée dans ce cours. Tape help pour la liste.\n`, code: 127 };
  return { o: '', e: `bash: ${n}: command not found\n`, code: 127 };
}
const opts = (a, val = '') => { const f = {}, p = []; for (let i = 0; i < a.length; i++) { const t = a[i]; if (t === '--') { p.push(...a.slice(i + 1)); break; } if (/^--\w/.test(t)) { const m = /^--([\w-]+)(?:=(.*))?$/.exec(t); f[m[1]] = m[2] !== undefined ? m[2] : true; } else if (/^-[A-Za-z]/.test(t)) { for (let j = 1; j < t.length; j++) { if (val.includes(t[j])) { f[t[j]] = t.slice(j + 1) || a[++i]; break; } f[t[j]] = true; } } else p.push(t); } return { f, p }; };
const entree = (c, files, inp, piped, nom) => { if (!files.length) { if (!piped) throw { m: 'aucun fichier : dans un vrai terminal, la commande attendrait ta saisie (Ctrl+C pour sortir)' }; return [['-', inp]]; } const o = []; o.err = ''; files.forEach(p => { try { o.push([p, p === '-' ? inp : lire(c, p)]); } catch (x) { if (!x.m) throw x; o.err += `${nom}: ${x.m}\n`; } }); return o; };
const lignes = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); return l; };
const tout = l => l.length ? l.join('\n') + '\n' : '';
const regex = (p, ext, i) => { try { let s = p.replace(/\[\[:digit:\]\]/g, '\\d').replace(/\[\[:space:\]\]/g, '\\s'); if (!ext) s = s.replace(/\\([+?|(){}])|([+?|(){}])/g, (m, e, q) => e ? e : '\\' + q); return new RegExp(s, i ? 'i' : ''); } catch (e) { throw { m: 'Invalid regular expression' }; } };

// ================================================================== 4. commandes de texte et de fichiers
const C = {
  pwd: c => ({ o: c.cwd + '\n' }), whoami: c => ({ o: (c.root ? 'root' : 'admin') + '\n' }), hostname: (c, a) => ({ o: (a[0] === '-I' ? HOTES[c.h].ip + ' ' : c.h) + '\n' }), id: c => ({ o: c.root ? 'uid=0(root) gid=0(root) groups=0(root)\n' : 'uid=1000(admin) gid=1000(admin) groups=1000(admin),27(sudo),990(detection)\n' }), true: () => ({}), false: () => ({ code: 1 }),
  date: (c, a) => { const t = new Date(c.L.now); if (a[0] && a[0][0] === '+') { const i = X.iso(c.L.now); return { o: a[0].slice(1).replace(/%F/g, i.slice(0, 10)).replace(/%T/g, i.slice(11)).replace(/%H/g, i.slice(11, 13)).replace(/%Y/g, i.slice(0, 4)).replace(/%m/g, i.slice(5, 7)).replace(/%d/g, i.slice(8, 10)) + '\n' }; } return { o: `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getUTCDay()]} ${lpad(t.getUTCDate(), 2)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]} ${X.iso(c.L.now).slice(11)} ${c.L.now >= X.T(2027, 3, 28, 3) ? 'CEST' : 'CET'} ${t.getUTCFullYear()}\n` }; },
  echo: (c, a) => { let n = false, e = false; while (/^-[ne]+$/.test(a[0] || '')) { if (a[0].includes('n')) n = true; if (a[0].includes('e')) e = true; a = a.slice(1); } let s = a.join(' '); if (e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return { o: s + (n ? '' : '\n') }; },
  printf: (c, a) => { let f = (a[0] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); const v = a.slice(1), k = (f.match(/%[sd]/g) || []).length; if (!k) return { o: f }; let o = ''; do { o += f.replace(/%[sd]/g, () => v.shift() ?? ''); } while (v.length); return { o }; },
  cd: (c, a) => { const p = norm(c.cwd, a[0] || '~'), T = tree(c.L, c.h); if (fermé(c, p)) return { e: `bash: cd: ${a[0]}: Permission denied\n`, code: 1 }; if (!isDir(T, p)) return { e: `bash: cd: ${a[0]}: ${has(T, p) ? 'Not a directory' : 'No such file or directory'}\n`, code: 1 }; c.S.pile[c.S.pile.length - 1].cwd = c.cwd = p; return {}; },
  ls: (c, a) => {
    const { f, p } = opts(a), T = tree(c.L, c.h); let o = '', e = ''; const l = p.length ? p : ['.'];
    const une = (nom, q) => { if (!f.l) return nom; const d = isDir(T, q), s = d ? 4096 : T[q].length, m = /journaux\/caisse03/.test(q) ? 'Feb 17 14:07' : /^\/mnt/.test(q) ? 'Mar  9 23:58' : 'Mar  1 08:00'; return `${d ? 'drwxr-xr-x' : '-rw-r--r--'} 1 ${/^\/home/.test(q) ? 'admin admin' : 'root  root '} ${lpad(s, 7)} ${m} ${nom}`; };
    l.forEach((x, i) => { const q = norm(c.cwd, x); if (fermé(c, q)) { e += `ls: cannot open directory '${x}': Permission denied\n`; return; } if (has(T, q)) { o += une(x, q) + '\n'; return; } if (!isDir(T, q)) { e += `ls: cannot access '${x}': No such file or directory\n`; return; } const pre = q === '/' ? '/' : q + '/', n = new Set(); Object.keys(T).forEach(k => { if (k.startsWith(pre)) n.add(k.slice(pre.length).split('/')[0]); }); if (q === '/mnt/journaux') n.add('archives'); if (q === H && [2, 4, 5, 6, 8].includes(c.L.n) && c.h === 'poste-test') n.add('preuves'); const v = [...n].filter(k => f.a || k[0] !== '.').sort(); if (l.length > 1) o += (i ? '\n' : '') + x + ':\n'; if (v.length) o += f.l ? tout(v.map(k => une(k, pre + k))) : v.join(f['1'] ? '\n' : '  ') + '\n'; });
    return { o, e, code: e ? 2 : 0 };
  },
  cat: (c, a, i, p) => { const { f, p: q } = opts(a), r = entree(c, q, i, p, 'cat'); let o = r.map(z => z[1]).join(''); if (f.n) o = tout(lignes(o).map((l, k) => `${lpad(k + 1, 6)}\t${l}`)); return { o, e: r.err, code: r.err ? 1 : 0 }; },
  head: (c, a, i, p) => bouts(c, a, i, p, 'head'), tail: (c, a, i, p) => bouts(c, a, i, p, 'tail'),
  wc: (c, a, i, p) => { const { f, p: q } = opts(a), r = entree(c, q, i, p, 'wc'), all = !f.l && !f.w && !f.c; const fm = (t, n) => [(f.l || all) && lignes(t).length, (f.w || all) && t.split(/\s+/).filter(Boolean).length, (f.c || all) && t.length].filter(x => x !== false && x !== undefined).join(' ') + (n === '-' ? '' : ' ' + n); return { o: tout(r.map(([n, t]) => fm(t, n))), e: r.err }; },
  grep: (c, a, i, p) => {
    const { f, p: q } = opts(a, 'eAmBC'), pat = f.e !== undefined ? f.e : q.shift(); if (pat === undefined) throw { m: 'usage : grep [OPTION]... MOTIF [FICHIER]...', code: 2 };
    let fl = q; if (f.r || f.R) { const T = tree(c.L, c.h), d = norm(c.cwd, q[0] || '.'); fl = Object.keys(T).filter(k => k === d || k.startsWith(d + '/')).filter(k => !fermé(c, k)); }
    const re = f.F ? { test: s => (f.i ? s.toLowerCase() : s).includes(f.i ? pat.toLowerCase() : pat) } : regex(f.w ? `\\b(${pat})\\b` : pat, f.E || f.P || f.w, f.i), r = entree(c, fl, i, p, 'grep'), multi = (r.length > 1 || f.r) && !f.h; let o = [], n = 0;
    r.forEach(([nom, t]) => { const L = lignes(t); let k = 0; const keep = new Set(); L.forEach((l, j) => { if (re.test(l) !== !!f.v && !(f.m && k >= +f.m)) { k++; for (let z = j - +(f.B || f.C || 0); z <= j + +(f.A || f.C || 0); z++) if (z >= 0 && z < L.length) keep.add(z); } }); n += k; if (f.c) o.push((multi ? nom + ':' : '') + k); else if (f.l) { if (k) o.push(nom); } else if (f.o && !f.F) { const g = new RegExp(re.source, re.flags + 'g'); L.forEach(l => (l.match(g) || []).forEach(m => o.push((multi ? nom + ':' : '') + m))); } else [...keep].sort((x, y) => x - y).forEach(z => o.push((multi ? nom + ':' : '') + (f.n ? z + 1 + ':' : '') + L[z])); });
    return { o: f.q ? '' : tout(o), e: r.err, code: n ? 0 : 1 };
  },
  sort: (c, a, i, p) => { const { f, p: q } = opts(a, 'kt'), r = entree(c, q, i, p, 'sort'), k = f.k ? parseInt(f.k, 10) - 1 : -1, sep = f.t || /\s+/; let l = r.flatMap(z => lignes(z[1])); const key = s => k < 0 ? s : (f.t ? s.split(sep) : s.trim().split(sep))[k] || ''; const num = f.n || /n/.test(f.k || ''); l.sort((x, y) => (num ? (parseFloat(key(x)) || 0) - (parseFloat(key(y)) || 0) : 0) || (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0)); if (f.r) l.reverse(); if (f.u) l = [...new Set(l)]; return { o: tout(l), e: r.err }; },
  uniq: (c, a, i, p) => { const { f, p: q } = opts(a), l = lignes(entree(c, q, i, p, 'uniq').map(z => z[1]).join('')), o = []; l.forEach(x => { if (o.length && o[o.length - 1][1] === x) o[o.length - 1][0]++; else o.push([1, x]); }); return { o: tout(o.filter(z => !f.d || z[0] > 1).map(z => f.c ? lpad(z[0], 7) + ' ' + z[1] : z[1])) }; },
  cut: (c, a, i, p) => { const { f, p: q } = opts(a, 'dfc'), l = lignes(entree(c, q, i, p, 'cut').map(z => z[1]).join('')); const rg = String(f.f || f.c || '').split(',').map(z => z.split('-')); if (!f.f && !f.c) throw { m: 'you must specify a list of bytes, characters, or fields' }; const ok = n => rg.some(([x, y]) => y === undefined ? n === +x : n >= (+x || 1) && n <= (+y || 1e9)); return { o: tout(l.map(s => f.c ? [...s].filter((_, n) => ok(n + 1)).join('') : s.includes(f.d || '\t') ? s.split(f.d || '\t').filter((_, n) => ok(n + 1)).join(f.d || '\t') : s)) }; },
  awk: (c, a, i, p) => {
    const { f, p: q } = opts(a, 'Fv'), src = q.shift() || '', l = lignes(entree(c, q, i, p, 'awk').map(z => z[1]).join('')), sp = s => f.F ? s.split(f.F.length > 1 ? new RegExp(f.F) : f.F) : s.trim().split(/\s+/);
    const cnt = /^(.*?)\{\s*(\w+)\[(.+?)\]\+\+;?\s*\}\s*END\s*\{\s*for\s*\((\w+) in \2\)\s*print (.+?);?\s*\}$/.exec(src.trim()), M = /^(.*?)(\{\s*print\s*(.*?);?\s*\})?$/.exec(src.trim());
    const val = (e, F, s, n) => { e = e.trim(); let m; if (e === '$0' || e === '') return s; if (e === 'NR') return n; if (e === 'NF') return F.length; if (e === '$NF') return F[F.length - 1]; if ((m = /^\$(\d+)$/.exec(e))) return F[m[1] - 1] ?? ''; if ((m = /^"(.*)"$/.exec(e))) return m[1].replace(/\\t/g, '\t'); if (/^\d+(\.\d+)?$/.test(e)) return +e; if ((m = /^substr\((.+?),\s*(\d+)(?:,\s*(\d+))?\)$/.exec(e))) return String(val(m[1], F, s, n)).substr(m[2] - 1, m[3] ? +m[3] : undefined); throw { m: `expression non simulée : ${e}` }; };
    const cond = (e, F, s, n) => { e = e.trim(); if (!e) return true; return e.split('||').some(o => o.split('&&').every(t => { t = t.trim(); let m; if ((m = /^(!?)\/(.*)\/$/.exec(t))) return regex(m[2], 1).test(s) !== !!m[1]; if ((m = /^(\S+)\s*(!?~)\s*\/(.*)\/$/.exec(t))) return regex(m[3], 1).test(String(val(m[1], F, s, n))) === (m[2] === '~'); if ((m = /^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/.exec(t))) { let x = val(m[1], F, s, n), y = val(m[3], F, s, n); if (x !== '' && y !== '' && !isNaN(x) && !isNaN(y)) { x = +x; y = +y; } else { x = String(x); y = String(y); } return { '==': x === y, '!=': x !== y, '>': x > y, '<': x < y, '>=': x >= y, '<=': x <= y }[m[2]]; } throw { m: `condition non simulée : ${t}` }; })); };
    const liste = (s2, F, s, n) => (s2.match(/"[^"]*"|substr\([^)]*\)|,|[^\s,"]+/g) || ['$0']).map(t => t === ',' ? ' ' : val(t, F, s, n)).join('');
    if (cnt) { const m = new Map(); l.forEach((s, n) => { const F = sp(s); if (cond(cnt[1], F, s, n + 1)) { const k = liste(cnt[3], F, s, n + 1); m.set(k, (m.get(k) || 0) + 1); } }); return { o: tout([...m].map(([k, v]) => (cnt[5].match(/"[^"]*"|,|[^\s,"]+/g) || []).map(t => t === ',' ? ' ' : t[0] === '"' ? t.slice(1, -1) : t === cnt[4] ? k : t.startsWith(cnt[2] + '[') ? v : '').join(''))) }; }
    if (!M || /[{}]/.test(M[1])) throw { m: 'programme non simulé : condition { print … } ou comptage { c[$1]++ } END { for (k in c) print c[k], k }' };
    return { o: tout(l.map((s, n) => [s, sp(s), n + 1]).filter(([s, F, n]) => cond(M[1], F, s, n)).map(([s, F, n]) => M[2] ? liste(M[3], F, s, n) : s)) };
  },
  sed: (c, a, i, p) => {
    const { f, p: q } = opts(a.map(z => z === '-i' ? '--sur-place' : z), 'e'), pr = f.e || q.shift() || ''; let m; const run = t => { const l = lignes(t); if ((m = /^s([/|#,])((?:\\.|(?!\1).)*)\1((?:\\.|(?!\1).)*)\1([gi]*)$/.exec(pr))) { const re = new RegExp(regex(m[2].replace('\\' + m[1], m[1]), f.E || f.r).source, m[4]); return tout(l.map(s => s.replace(re, m[3].replace(/\\(\d)/g, '$$$1').replace(/&/g, '$$&').replace('\\' + m[1], m[1])))); } if ((m = /^(\d+)(?:,(\d+|\$))?p$/.exec(pr)) && f.n) return tout(l.slice(m[1] - 1, m[2] === '$' ? undefined : m[2] || m[1])); if ((m = /^\/(.*)\/p$/.exec(pr)) && f.n) return tout(l.filter(s => regex(m[1], f.E).test(s))); if ((m = /^\/(.*)\/d$/.exec(pr))) return tout(l.filter(s => !regex(m[1], f.E).test(s))); throw { m: `expression non simulée : ${pr}` }; };
    if (f['sur-place']) { q.forEach(x => ecrire(c, x, run(lire(c, x)))); return {}; } const r = entree(c, q, i, p, 'sed'); return { o: run(r.map(z => z[1]).join('')), e: r.err };
  },
  tee: (c, a, i) => { const { f, p } = opts(a); p.forEach(x => ecrire(c, x, i, f.a)); return { o: i }; },
  touch: (c, a) => { a.forEach(p => ecrire(c, p, '', 1)); return {}; },
  mkdir: (c, a) => { opts(a).p.forEach(p => { const q = norm(c.cwd, p); if (!LIBRE.test(q + '/')) throw { m: `cannot create directory '${p}': Permission denied` }; if (isDir(tree(c.L, c.h), q)) { if (!opts(a).f.p) throw { m: `cannot create directory '${p}': File exists` }; return; } (c.L.fs[c.h] ||= {})[q + '/.garde'] = ''; }); return {}; },
  cp: (c, a) => { const p = opts(a).p; if (p.length < 2) throw { m: 'missing file operand' }; const d = p.pop(), D = isDir(tree(c.L, c.h), norm(c.cwd, d)); p.forEach(x => ecrire(c, D ? d.replace(/\/$/, '') + '/' + x.split('/').pop() : d, lire(c, x))); return {}; },
  rm: (c, a) => { const { f, p } = opts(a); p.forEach(x => { const q = norm(c.cwd, x), T = tree(c.L, c.h); if (!has(T, q)) { if (f.f) return; throw { m: `cannot remove '${x}': ${isDir(T, q) ? 'Is a directory' : 'No such file or directory'}` }; } if (!LIBRE.test(q) && !c.root && !q.startsWith('/etc/detection/regles/')) throw { m: `cannot remove '${x}': Permission denied` }; (c.L.fs[c.h] ||= {})[q] = null; if (!LIBRE.test(q)) c.L.modifs.push(c.h + ':' + q); }); return {}; },
  mv: (c, a) => { C.cp(c, a); C.rm(c, opts(a).p.slice(0, -1)); return {}; },
  diff: (c, a) => { const p = opts(a).p, x = lignes(lire(c, p[0] || '')), y = lignes(lire(c, p[1] || '')), o = []; x.forEach((l, k) => { if (!y.includes(l)) o.push(`${k + 1}d\n< ${l}`); }); y.forEach((l, k) => { if (!x.includes(l)) o.push(`${k + 1}a\n> ${l}`); }); return { o: tout(o), code: o.length ? 1 : 0 }; },
  comm: (c, a) => { const f = a.find(z => /^-[123]+$/.test(z)) || '', p = a.filter(z => z !== f), x = lignes(lire(c, p[0] || '')), y = lignes(lire(c, p[1] || '')); const l = [...new Set([...x, ...y])].sort(); return { o: tout(l.map(s => { const k = x.includes(s) ? y.includes(s) ? 3 : 1 : 2; return f.includes(k) ? null : (k === 3 ? '\t\t' : k === 2 ? '\t' : '').slice([1, 2].filter(z => z < k && f.includes(z)).length) + s; }).filter(z => z !== null)) }; },
  sha256sum: (c, a, i, p) => { const r = entree(c, a, i, p, 'sha256sum'); return { o: tout(r.map(([n, t]) => `${X.sha(t)}  ${n}`)), e: r.err }; },
  less: (c, a, i, p) => C.cat(c, a, i, p), history: c => ({ o: tout(c.S.hist.map((h, k) => `${lpad(k + 1, 5)}  ${h}`)) }),
  nano: () => ({ e: 'nano s\'ouvre dans la fenêtre du terminal : tape simplement nano <fichier>.\n', code: 1 }),
  jq: (c, a, i, p) => {
    const { f, p: q } = opts(a), pr = q.shift() || '.', r = entree(c, q, i, p, 'jq'); let v; try { v = [JSON.parse(r.map(z => z[1]).join(''))]; } catch (e) { throw { m: 'parse error: Invalid literal', code: 2 }; }
    const ch = (o, k) => k.split('.').filter(Boolean).reduce((z, y) => z == null ? null : z[y] ?? null, o);
    pr.split('|').map(s => s.trim()).forEach(s => { let m; if (s === '.') return; if (s === 'length') v = v.map(z => z.length ?? Object.keys(z).length); else if (s === '.[]') v = v.flatMap(z => Object.values(z)); else if ((m = /^\.\[\]\.([\w.]+)$/.exec(s))) v = v.flatMap(z => z).map(z => ch(z, m[1])); else if ((m = /^select\(\s*\.([\w.]+)\s*(==|!=)\s*(.+?)\s*\)$/.exec(s))) { const y = JSON.parse(m[3]); v = v.filter(z => (ch(z, m[1]) === y) === (m[2] === '==')); } else if (/^\.[\w.]+(\s*,\s*\.[\w.]+)*$/.test(s)) v = v.flatMap(z => s.split(',').map(k => ch(z, k.trim()))); else if ((m = /^"(.*)"$/.exec(s))) v = v.map(z => m[1].replace(/\\\(\.([\w.]+)\)/g, (_, k) => ch(z, k))); else throw { m: `filtre non simulé : ${s}`, code: 3 }; });
    return { o: tout(v.map(z => typeof z === 'string' && f.r ? z : JSON.stringify(z, null, f.c ? 0 : 2))) };
  },
};
function bouts(c, a, i, p, nom) { let k = a.findIndex(z => /^-\d+$/.test(z)), n = 10; if (k >= 0) { n = +a[k].slice(1); a = a.filter((_, j) => j !== k); } const { f, p: q } = opts(a, 'n'); if (f.n) n = parseInt(f.n, 10); if (isNaN(n)) throw { m: `invalid number of lines: '${f.n}'` }; const r = entree(c, q, i, p, nom), plus = String(f.n || '')[0] === '+'; return { o: r.map(([x, t], j) => { const l = lignes(t); return (r.length > 1 && !f.q ? (j ? '\n' : '') + `==> ${x} <==\n` : '') + tout(nom === 'head' ? l.slice(0, n) : plus ? l.slice(n - 1) : n ? l.slice(-n) : []); }).join(''), e: r.err, code: r.err ? 1 : 0 }; }

// ================================================================== 5. réseau : ssh, nmap, curl, openssl, dig, nc
const quand = L => X.iso(L.now).slice(0, 16).replace('T', ' ') + (L.now >= X.T(2027, 3, 28, 3) ? ' CEST' : ' CET');
const touche = (c, h, quoi) => { // une adresse touchée hors de l'autorisation laisse une trace, comme dans la vraie vie
  const n = c.L.n, hors = n === 4 ? h !== 'rec-billet01' && h !== 'poste-test' : n === 8 ? !(h === 'rec-billet01' || h === 'poste-test' || (h === 'srv-billet01' && quoi === '/api/version')) : n === 6 ? /portique/.test(h) && quoi !== '23' : n === 2 || n === 5 ? !['poste-test', 'srv-log01', 'rec-billet01'].includes(h) && !(n === 2 && h === 'srv-portique01' && quoi === 'ssh') : false;
  if (hors && !c.L.hors.some(z => z.h === h && z.quoi === quoi)) { c.L.hors.push({ h, quoi, t: c.L.now }); X.ev(c.L, 'hors', { h }); }
};
const TLS = { 'srv-docs': ['TLSv1.2', 'TLSv1.3'], 'rec-billet01': ['TLSv1.2', 'TLSv1.3'], 'srv-billet01': ['TLSv1.2', 'TLSv1.3'], 'srv-portique01': ['TLSv1.2'], 'srv-portique02': ['TLSv1.2'] };
const cible = (nom, h) => { if (!h) throw { m: nom }; return h; };
C.ssh = (c, a) => {
  let k = 0; while (k < a.length && a[k][0] === '-') k += 'pilo'.includes(a[k][1]) && a[k].length === 2 ? 2 : 1; const p = a.slice(k); if (!p.length) throw { m: 'usage: ssh [user@]host [command]' }; const nom = p[0].split('@').pop(), h = parIp(nom); if (!h) return { e: `ssh: Could not resolve hostname ${nom}: Name or service not known\n`, code: 255 };
  touche(c, h, 'ssh'); if (HOTES[h].sansSsh) { if (c.L.n === 2 && h === 'srv-portique01') { const cm = p.slice(1).join(' '); if (/^(sudo )?chronyc tracking$/.test(cm)) return { o: 'Reference ID    : 7F7F0101 ()\nStratum         : 10\nRef time (UTC)  : Tue Nov 03 04:12:09 2026\nSystem time     : 437.114210129 seconds slow of NTP time\nLeap status     : Not synchronised\n' }; return { e: 'Portello P4 : accès de maintenance, seule la commande « chronyc tracking » est permise.\n', code: 1 }; } return { e: `ssh: connect to host ${nom} port 22: Connection refused\n`, code: 255 }; }
  if (h === c.h) return { e: 'Tu es déjà sur cette machine.\n', code: 1 };
  if (p.length > 1) { const S2 = { ...c.S, pile: [{ h, cwd: H }], vars: {} }, r = lance({ L: c.L, S: S2, h, cwd: H }, p.slice(1).join(' ')); c.L.vus.ssh = (c.L.vus.ssh || []).concat({ h }).slice(-20); return { o: r.o, e: r.e, code: r.code }; }
  c.S.pile.push({ h, cwd: H }); return { o: `Linux ${h} 6.1.0-32-amd64 #1 SMP PREEMPT_DYNAMIC Debian x86_64\n` };
};
C.nmap = (c, a) => {
  const sv = a.some(z => /^-(sV|A)$/.test(z)), pt = a.includes('-p-'); let ports = null, scr = '', on = '', cb = [];
  for (let i = 0; i < a.length; i++) { const z = a[i]; if (z === '-p') ports = a[++i]; else if (/^-p\d/.test(z)) ports = z.slice(2); else if (z === '--script') scr = a[++i] || ''; else if (/^--script=/.test(z)) scr = z.slice(9); else if (z === '-oN') on = a[++i]; else if (z[0] !== '-') cb.push(z); }
  let o = `Starting Nmap 7.95 ( https://nmap.org ) at ${quand(c.L)}\n`; if (!cb.length) return { o: o + 'WARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 0.04 seconds\n' };
  if (scr && !/^(ssl-enum-ciphers|http-security-headers|default|safe)$/.test(scr)) return { e: `NSE: le script « ${scr} » n'est pas dans la liste permise par les règles d'essai (ssl-enum-ciphers, http-security-headers).\n`, code: 1 };
  const hs = [], sub = []; cb.forEach(z => { const m = /^(10\.10\.\d+)\.0\/24$/.exec(z); if (m) Object.keys(HOTES).filter(k => HOTES[k].ip.startsWith(m[1] + '.')).forEach(k => { hs.push(k); sub.push(k); }); else { const h = parIp(z); if (h) hs.push(h); else o += `Failed to resolve "${z}".\n`; } });
  const list = ports && ports.split(',').flatMap(z => { const [x, y] = z.split('-').map(Number); return y ? Array.from({ length: Math.min(y - x + 1, 65535) }, (_, k) => x + k) : [x]; });
  hs.forEach(h => {
    touche(c, h, ports || 'scan'); const P = HOTES[h].ports, vus = list ? list.filter(z => list.length <= 12 || P[z]) : Object.keys(P).map(Number); const filt = h === 'srv-log01';
    o += `Nmap scan report for ${h} (${HOTES[h].ip})\nHost is up (0.0004${HOTES[h].ip.length % 10}s latency).\n`; if (!list) o += `Not shown: ${(pt ? 65535 : 1000) - vus.length} closed tcp ports (conn-refused)\n`;
    o += 'PORT     STATE  SERVICE' + (sv ? '  VERSION' : '') + '\n'; vus.forEach(n => { const s = P[n], st = !s ? 'closed' : n === 5601 && filt ? 'filtered' : 'open', nm = s ? s[0] : { 23: 'telnet', 80: 'http', 443: 'https', 21: 'ftp', 5601: 'esmagent' }[n] || 'unknown'; o += `${pad(n + '/tcp', 8)} ${pad(st, 6)} ${sv ? pad(nm, 8) + ' ' + (s ? s[1] : '') : nm}`.trimEnd() + '\n'; if (n === 443 && s && scr === 'ssl-enum-ciphers') { o += '| ssl-enum-ciphers:\n' + TLS[h].map(v => `|   ${v}:\n|     ciphers:\n|       ${v === 'TLSv1.3' ? 'TLS_AKE_WITH_AES_256_GCM_SHA384' : 'TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384'} (ecdh_x25519) - A\n`).join('') + '|_  least strength: A\n'; } if (n === 443 && s && scr === 'http-security-headers' && h === 'rec-billet01') o += '| http-security-headers:\n|   Strict_Transport_Security:\n|_    Header: Strict-Transport-Security: max-age=31536000\n'; }); o += '\n';
  });
  o += `Nmap done: ${hs.length} IP address${hs.length > 1 ? 'es' : ''} (${hs.length} host${hs.length > 1 ? 's' : ''} up) scanned in ${(0.2 + hs.length * (sv ? 6.1 : .3)).toFixed(2)} seconds\n`; X.ev(c.L, 'nmap', { hs, scr, ports }); if (on) ecrire(c, on, `# Nmap 7.95 scan initiated ${quand(c.L)} as: nmap ${a.join(' ')}\n` + o); return { o };
};
C.curl = (c, a) => {
  let m = '', url = '', d = null, w = '', out = '', i = false, I = false, v = false, k = false; const hd = {};
  for (let j = 0; j < a.length; j++) { const z = a[j]; if (z === '-X' || z === '--request') m = a[++j]; else if (z === '-H' || z === '--header') { const y = a[++j] || '', n = y.indexOf(':'); hd[y.slice(0, n).trim().toLowerCase()] = y.slice(n + 1).trim(); } else if (z === '-d' || z === '--data' || z === '--data-raw' || z === '--json') d = a[++j]; else if (z === '-w' || z === '--write-out') w = a[++j]; else if (z === '-o' || z === '--output') out = a[++j]; else if (z === '-m' || z === '--max-time') j++; else if (/^-[a-zA-Z]+$/.test(z)) { for (const ch of z.slice(1)) { if (ch === 'i') i = true; else if (ch === 'I') I = true; else if (ch === 'v') v = true; else if (ch === 'k') k = true; else if (!'sSLf'.includes(ch)) return { e: `curl: option -${ch} : non simulée ici\n`, code: 2 }; } } else if (/^--/.test(z)) { if (!/^--(silent|show-error|location|fail|insecure|include|head)$/.test(z)) return { e: `curl: option ${z}: is unknown\n`, code: 2 }; if (z === '--include') i = true; if (z === '--head') I = true; } else url = z; }
  if (!url) return { e: "curl: try 'curl --help' or 'curl --manual' for more information\n", code: 2 }; const u = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!u) return { e: `curl: (3) URL rejected: Malformed input to a URL function\n`, code: 3 };
  const h = parIp(u[2]), path = (u[4] || '/').split('?')[0]; if (!h) return { e: `curl: (6) Could not resolve host: ${u[2]}\n`, code: 6 }; touche(c, h, path);
  const port = +(u[3] || (u[1] === 'https' ? 443 : 80)); if (!HOTES[h].ports[port]) return { e: `curl: (7) Failed to connect to ${u[2]} port ${port} after 1 ms: Could not connect to server\n`, code: 7 }; if (/portique/.test(h) && !k) return { e: 'curl: (60) SSL certificate problem: self-signed certificate\nMore details here: https://curl.se/docs/sslcerts.html\n', code: 60 };
  m = (m || (I ? 'HEAD' : d != null ? 'POST' : 'GET')).toUpperCase(); let r; const billet = /billet01$/.test(h);
  if (billet && path.startsWith('/api/')) { const j = /^Bearer\s+(\S+)$/.exec(hd.authorization || ''), V = c.L.n === 4 ? '2.4.0' : c.L.n === 8 ? APIV(h) : '2.4.2'; c.L.bil ||= X.clone(X.BILLETS); r = X.api({ m: m === 'HEAD' ? 'GET' : m, path, corps: d, jeton: j ? j[1] : '' }, h === 'rec-billet01' ? c.L.bil : X.clone(X.BILLETS), V); X.ev(c.L, 'api', { h, m, path, s: r.s }); } else r = { s: billet || h === 'srv-docs' ? 200 : 401, b: billet ? '<!doctype html><title>Billetterie Aurora</title>' : '<!doctype html><title>Documents</title>' };
  const RS = { 200: 'OK', 400: 'BAD REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT FOUND', 405: 'METHOD NOT ALLOWED', 409: 'CONFLICT', 422: 'UNPROCESSABLE ENTITY', 500: 'INTERNAL SERVER ERROR' };
  const tete = `HTTP/1.1 ${r.s} ${RS[r.s]}\nServer: nginx\nContent-Type: ${r.b[0] === '{' ? 'application/json' : r.s === 500 ? 'text/plain' : 'text/html'}\n${h === 'rec-billet01' ? 'Strict-Transport-Security: max-age=31536000\n' : ''}\n`;
  let o = (i || I ? tete : '') + (I ? '' : r.b + (r.s === 500 || i ? '\n' : '')); if (out) { ecrire(c, out, o); o = ''; } if (w) o += w.replace(/%\{(http_code|response_code)\}/g, r.s).replace(/%\{\w+\}/g, '0.041').replace(/\\n/g, '\n'); else if (o && !o.endsWith('\n')) o += '\n';
  return { o, e: v ? `* Connected to ${u[2]} (${HOTES[h].ip}) port ${port}\n> ${m} ${path} HTTP/1.1\n> Host: ${u[2]}\n` : '' };
};
C.openssl = (c, a) => {
  if (a[0] === 'version') return { o: 'OpenSSL 3.5.4 30 Sep 2025 (Library: OpenSSL 3.5.4 30 Sep 2025)\n' }; if (a[0] === 'dgst') { const f = a.filter(z => z[0] !== '-').slice(1); return { o: tout(f.map(x => `SHA2-256(${x})= ${X.sha(lire(c, x))}`)) }; }
  if (a[0] !== 's_client') return { e: `openssl ${a[0] || ''} : seule la partie s_client, dgst et version est simulée ici.\n`, code: 1 }; const k = a.indexOf('-connect'), nom = ((a[k + 1] || '').split(':'))[0], h = k > 0 && parIp(nom); if (!h) return { e: `s_client: impossible de joindre « ${nom} »\n`, code: 1 }; touche(c, h, 'tls'); if (!TLS[h]) return { e: 'Connection refused\nconnect:errno=111\n', code: 1 };
  const vv = a.includes('-tls1') ? 'TLSv1.0' : a.includes('-tls1_1') ? 'TLSv1.1' : a.includes('-tls1_2') ? 'TLSv1.2' : a.includes('-tls1_3') ? 'TLSv1.3' : TLS[h][TLS[h].length - 1], old = vv === 'TLSv1.0' || vv === 'TLSv1.1';
  if (old && !a.some(z => /SECLEVEL=0/i.test(z))) return { o: 'CONNECTED(00000003)\n', e: '40A7D1C0B77F0000:error:0A0000BF:SSL routines:tls_setup_handshake:no protocols available:../ssl/statem/statem_lib.c:155:\n---\nno peer certificate available\n---\nSSL handshake has read 0 bytes and written 7 bytes\n', code: 1 };
  if (!TLS[h].includes(vv)) return { o: 'CONNECTED(00000003)\n', e: '40A7D1C0B77F0000:error:0A00042E:SSL routines:ssl3_read_bytes:tlsv1 alert protocol version:../ssl/record/rec_layer_s3.c:916:SSL alert number 70\n---\nno peer certificate available\n---\nSSL handshake has read 7 bytes and written 194 bytes\n', code: 1 };
  return { o: `CONNECTED(00000003)\n---\nCertificate chain\n 0 s:CN = ${h}.aurora.local\n   i:CN = Aurora Issuing CA\n---\nNew, ${vv}, Cipher is ${vv === 'TLSv1.3' ? 'TLS_AES_256_GCM_SHA384' : 'ECDHE-RSA-AES256-GCM-SHA384'}\nVerify return code: 0 (ok)\n---\n` };
};
C.dig = (c, a) => { const s = a.find(z => z[0] === '@'), q = a.filter(z => !/^[@+-]/.test(z)), axfr = q.some(z => /^axfr$/i.test(z)); if (axfr && s && parIp(s.slice(1)) === 'srv-dns01') return { o: tout(['', `; <<>> DiG 9.20 <<>> ${a.join(' ')}`, 'aurora.local.\t\t3600\tIN\tSOA\tsrv-dns01.aurora.local. admin.aurora.local. 2027041201 3600 900 604800 300', ...Object.entries(HOTES).map(([k, v]) => `${k}.aurora.local.\t3600\tIN\tA\t${v.ip}`), `;; XFR size: ${Object.keys(HOTES).length + 2} records`]) }; const h = parIp(q[0] || ''); return a.includes('+short') ? { o: h ? HOTES[h].ip + '\n' : '' } : { o: `;; ->>HEADER<<- opcode: QUERY, status: ${h ? 'NOERROR' : 'NXDOMAIN'}\n${h ? `${h}.aurora.local.\t3600\tIN\tA\t${HOTES[h].ip}\n` : ''}` }; };
C.nc = (c, a) => { const p = opts(a, 'w').p, h = parIp(p[0]), n = p[1]; if (!h) return { e: `nc: ${p[0]}: Name or service not known\n`, code: 1 }; touche(c, h, n); const ok = HOTES[h].ports[n]; return ok ? { e: `Connection to ${p[0]} (${HOTES[h].ip}) ${n} port [tcp/*] succeeded!\n` } : { e: `nc: connect to ${p[0]} (${HOTES[h].ip}) port ${n} (tcp) failed: Connection refused\n`, code: 1 }; };

// ================================================================== 6. relevés sur les serveurs
const surServeur = (c, ok) => { if (!ok.includes(c.h)) throw { m: `rien à relever sur ${c.h}` }; };
C.sshd = (c, a) => { if (!a.includes('-T') && !a.includes('-t')) return { e: 'sshd: utilise sshd -T pour lire les réglages appliqués.\n', code: 1 }; if (!c.root) return { e: 'sshd: no hostkeys available -- exiting.\n', code: 1 }; if (a.includes('-t')) return {}; if (c.h === 'poste-test') throw { m: 'le poste de test n\'est pas audité ici' }; const T = tree(c.L, c.h), l = Object.keys(T).filter(k => /^\/etc\/ssh\/sshd_config\.d\/.*\.conf$/.test(k)).sort().map(k => T[k]).join('\n') + '\n' + T['/etc/ssh/sshd_config'], g = k => (new RegExp('^\\s*' + k + '\\s+(\\S+)', 'im').exec(l) || [, 'no'])[1]; return { o: ['port 22', 'maxauthtries 4', `permitrootlogin ${g('PermitRootLogin')}`, `pubkeyauthentication ${g('PubkeyAuthentication')}`, `passwordauthentication ${g('PasswordAuthentication')}`, 'x11forwarding no', 'logingracetime 120', 'loglevel INFO', ''].join('\n') }; };
C.nft = (c, a) => { if (a.join(' ') !== 'list ruleset') return { e: 'nft : seule la lecture (nft list ruleset) est permise pendant un contre-essai.\n', code: 1 }; if (!c.root) return { e: 'Operation not permitted (you must be root)\n', code: 1 }; return { o: c.h === 'srv-log01' ? NFTV : tree(c.L, c.h)['/etc/nftables.conf'] ? NFT.split('\n').slice(3).join('\n') : '' }; };
C.oscap = (c, a) => {
  if (a[0] !== 'xccdf') return { e: 'usage : oscap xccdf eval --profile aurora_socle /usr/share/xml/scap/aurora-socle-ds.xml\n', code: 1 }; surServeur(c, ['srv-docs']); const f = a[a.length - 1]; if (a[1] === 'eval' && !/aurora-socle-ds\.xml$/.test(f)) return { e: `OpenSCAP Error: Unable to open file: '${f}'\n`, code: 1 };
  const R = [['Désactiver TLS 1.0 et 1.1 dans nginx', 'nginx_tls', 'pass'], ['Interdire la connexion SSH de root', 'sshd_disable_root_login', 'pass'], ['Interdire les mots de passe en SSH', 'sshd_disable_password_auth', 'pass'], ['Activer auditd', 'service_auditd_enabled', 'pass'], ['Partition séparée pour /var/log', 'partition_for_var_log', 'fail'], ['Interdire l\'accès du groupe à /boot/grub/grub.cfg', 'file_permissions_grub2_cfg', 'notapplicable']];
  X.ev(c.L, 'oscap', {}); (c.L.vus.oscap ||= []).push({}); return { o: R.map(([t, r, s]) => `Title   ${t}\nRule    xccdf_fr.aurora_rule_${r}\nResult  ${s}\n`).join('\n'), code: 2 };
};
C.auditctl = (c, a) => {
  surServeur(c, ['rec-billet01']); if (!c.root) return { e: 'You must be root to run this program.\n', code: 4 }; const A = c.L.audit; if (!A) throw { m: 'auditd n\'est pas suivi dans cette mission' };
  if (a[0] === '-l') return { o: A.length ? tout(A.map(w => `-w ${w.f} -p ${w.p} -k ${w.k}`)) : 'No rules\n' }; if (a[0] === '-D') { c.L.audit = []; return { o: 'No rules\n' }; }
  const w = X.lireAudit(a.join(' '))[0]; if (!w) return { e: 'usage : auditctl -w <chemin> -p <rwxa> -k <clé>   (ou -l pour lister)\n', code: 1 }; if (A.some(z => z.f === w.f && z.k === w.k && z.p === w.p)) return { e: 'Error sending add rule data request (Rule exists)\n', code: 255 }; A.push(w); return {};
};
C.augenrules = (c, a) => { surServeur(c, ['rec-billet01']); if (!c.root) return { e: 'augenrules : à lancer avec sudo.\n', code: 1 }; if (a[0] === '--check') return { o: '/usr/sbin/augenrules: Rules have changed and should be updated\n' }; if (a[0] !== '--load') return { e: 'usage: augenrules [--check] [--load]\n', code: 1 }; const T = tree(c.L, c.h), t = Object.keys(T).filter(k => /^\/etc\/audit\/rules\.d\/.*\.rules$/.test(k)).sort().map(k => T[k]).join('\n'), bad = t.split('\n').find(l => l.trim() && !/^\s*(#|-D|-b|-w )/.test(l)); if (bad) return { e: `There was an error in line: ${bad}\n`, code: 1 }; const vu = new Map(); X.lireAudit(t).forEach(w => vu.set(w.f + w.k + w.p, w)); c.L.audit = [...vu.values()]; X.ev(c.L, 'augen', {}); return { o: 'No rules\nenabled 1\nfailure 1\npid 512\nrate_limit 0\nbacklog_limit 8192\nlost 0\nbacklog 0\nbacklog_wait_time 60000\nbacklog_wait_time_actual 0\n' }; };
C.ausearch = (c, a) => { surServeur(c, ['rec-billet01']); if (!c.root) return { e: 'Error opening config file (Permission denied)\n', code: 1 }; const k = a[a.indexOf('-k') + 1]; if (!a.includes('-k') || !k) return { e: 'usage : ausearch -k <clé>\n', code: 1 }; const w = (c.L.audit || []).find(z => z.k === k), g = c.L.bas && w && X.GESTES.filter(z => z.fich && (z.fich === w.f || z.fich.startsWith(w.f + '/')) && w.p.includes(z.perm)); if (!g || !g.length) return { o: '<no matches>\n', code: 1 }; return { o: g.map(z => `----\ntime->${X.iso(c.L.bas.t).replace('T', ' ')}\ntype=PATH name="${z.fich}" nametype=NORMAL\ntype=SYSCALL success=yes comm="simulation" exe="/opt/simulation/agent" key="${k}"\n`).join('') }; };
C.systemctl = (c, a) => { const u = opts(a).p, v = u[0], s = (u[1] || '').replace(/\.service$/, ''); if (/^(restart|reload|stop|start|enable|disable)$/.test(v)) { if (!c.root) return { e: 'Failed: Access denied\n', code: 4 }; c.L.modifs.push(c.h + ':' + v + ' ' + s); return {}; } if (v === 'is-active') return { o: 'active\n' }; if (v === 'is-enabled') return { o: s === 'nftables' && c.h === 'srv-log01' ? 'enabled\n' : 'enabled\n' }; if (v === 'status') return { o: `● ${s}.service\n     Loaded: loaded (/usr/lib/systemd/system/${s}.service; enabled; preset: enabled)\n     Active: active (running) since Mon 2027-02-01 06:14:09 CET\n` }; return { e: `Unknown command verb '${v || ''}'.\n`, code: 1 }; };
C.chronyc = (c, a) => a[0] === 'tracking' ? { o: `Reference ID    : 0A0A0A01 (rt-siege)\nStratum         : 3\nSystem time     : 0.000041312 seconds fast of NTP time\nLeap status     : Normal\n` } : { e: 'chronyc : seule la commande tracking est simulée.\n', code: 1 };
C.ss = c => ({ o: 'State   Recv-Q  Send-Q  Local Address:Port   Peer Address:Port\n' + tout(Object.keys(HOTES[c.h].ports).map(p => `LISTEN  0       128     0.0.0.0:${pad(p, 13)}0.0.0.0:*`)) });
C.uptime = () => ({ o: ' 09:12:40 up 38 days, 14:06,  1 user,  load average: 0.08, 0.05, 0.01\n' });

// ================================================================== 7. suite de tests et couverture
const projet = c => { if (c.h !== 'poste-test' || c.L.n !== 4) throw { m: 'no tests ran : aucun projet ici', code: 5 }; if (c.cwd !== H + '/guichet') throw { m: 'ERROR: file or directory not found: tests. Place-toi dans ~/guichet.', code: 4 }; return lire(c, 'tests/cas.csv'); };
const essais = (c, cov) => {
  const r = X.lancer(c.L, projet(c)), ko = r.res.filter(z => z.ko); if (!r.res.length) return { o: 'no tests ran in 0.02s\n', code: 5 };
  c.L.suite = { n: r.res.length, ko: ko.length, t: c.L.now }; if (cov) c.L.cov = r.lignes; X.ev(c.L, 'pytest', { n: r.res.length, ko: ko.length, cov: !!cov });
  let o = pad(r.res.map(z => z.ko ? 'F' : '.').join(''), 72) + ' [100%]\n'; const msg = z => z.err || `${z.nom} : attendu ${z.att}, obtenu ${z.s}`;
  if (ko.length) o += '=================================== FAILURES ===================================\n' + ko.map(z => `${('_'.repeat(20) + ` test_cas[${z.nom}] `).padEnd(80, '_')}\nE   AssertionError: ${msg(z)}\n`).join('') + '=========================== short test summary info ============================\n' + ko.map(z => `FAILED tests/test_api.py::test_cas[${z.nom}] - AssertionError: ${msg(z)}\n`).join('');
  return { o: o + `${ko.length ? ko.length + ' failed, ' : ''}${r.res.length - ko.length} passed in ${(0.2 + r.res.length * .03).toFixed(2)}s\n`, code: ko.length ? 1 : 0 };
};
C.pytest = c => essais(c, false);
C.python3 = (c, a) => { const s = a.join(' '); if (/^-m pytest/.test(s)) return essais(c, false); if (/^-m coverage/.test(s)) return C.coverage(c, a.slice(2)); if (a[0] === '--version') return { o: 'Python 3.13.5\n' }; return { e: 'python3 : ici, seuls python3 -m pytest et python3 -m coverage sont simulés.\n', code: 1 }; };
C.python = C.python3;
const plages = l => { const o = []; l.forEach(n => { const p = o[o.length - 1]; if (p && X.STMT.indexOf(n) === X.STMT.indexOf(p[1]) + 1) p[1] = n; else o.push([n, n]); }); return o.map(([a, b]) => a === b ? a : `${a}-${b}`).join(', '); };
C.coverage = (c, a) => {
  if (a[0] === 'run') { if (!/-m pytest/.test(a.join(' '))) return { e: 'usage : coverage run -m pytest -q\n', code: 1 }; return essais(c, true); } projet(c); if (!c.L.cov) return { e: 'No data to report.\n', code: 1 };
  if (a[0] === 'report') { const manq = X.STMT.filter(n => !c.L.cov.includes(n)), t = X.taux(c.L.cov), m = a.includes('-m') || a.includes('--show-missing'); X.ev(c.L, 'couverture', { t }); (c.L.vus.couverture ||= []).push({ t }); if (c.L.vus.couverture.length > 12) c.L.vus.couverture.splice(1, 1); return { o: `Name     Stmts   Miss  Cover${m ? '   Missing' : ''}\n${'-'.repeat(m ? 60 : 29)}\napi.py   ${lpad(X.STMT.length, 5)}  ${lpad(manq.length, 5)}  ${lpad(t, 4)}%${m ? '   ' + plages(manq) : ''}\n${'-'.repeat(m ? 60 : 29)}\nTOTAL    ${lpad(X.STMT.length, 5)}  ${lpad(manq.length, 5)}  ${lpad(t, 4)}%\n` }; }
  if (a[0] === 'erase') { c.L.cov = null; return {}; } return { e: `Unknown command: '${a[0] || ''}'\n`, code: 1 };
};
C.git = (c, a) => { if (c.L.n !== 4 || !c.cwd.startsWith(H + '/guichet')) return { e: 'fatal: not a git repository (or any of the parent directories): .git\n', code: 128 }; const mod = (c.L.fs['poste-test'] || {})[H + '/guichet/tests/cas.csv']; if (a[0] === 'log') return { o: 'a41c9e2 api: remboursement au guichet (2.4.0)\n7d20b13 api: lecture d\'un billet\n1f03c88 tests: quatre cas de base\n' }; if (a[0] === 'status') return { o: 'On branch recette\n' + (mod ? 'Changes not staged for commit:\n\tmodified:   tests/cas.csv\n' : 'nothing to commit, working tree clean\n') }; if (a[0] === 'diff') { if (!mod) return {}; const b = lignes(X.CASBASE), n = lignes(mod); return { o: 'diff --git a/tests/cas.csv b/tests/cas.csv\n' + tout(b.filter(l => !n.includes(l)).map(l => '-' + l).concat(n.filter(l => !b.includes(l)).map(l => '+' + l))) }; } return { e: `git ${a[0] || ''} : non simulé ici (log, status, diff).\n`, code: 1 }; };

// ================================================================== 8. carnet : la seule commande propre à Aurora
const sceau = (c, f) => { if (!f || f === true) return null; const t = lire(c, f); X.need(t.trim(), `la preuve ${f} est vide`); return { f: norm(c.cwd, f).replace(H, '~'), txt: t.slice(0, 9000), sha: X.sha(t).slice(0, 16) }; };
C.carnet = (c, a) => {
  if (c.h !== 'poste-test') return { e: 'carnet : disponible seulement sur poste-test. Tape exit.\n', code: 1 }; const L = c.L, pos = [], f = {}; for (let i = 0; i < a.length; i++) { if (/^--/.test(a[i])) f[a[i].slice(2)] = a[++i]; else pos.push(a[i]); } const [v, x, y] = pos;
  try {
    if (v === 'verdict') { X.verdict(L, x, y, sceau(c, f.preuve)); return { o: `[consigné] ${x} : ${X.VERDICTS[y]}. Preuve ${f.preuve}, sha256 ${L.reg.verdicts[x].pr.sha}…\n` }; }
    if (v === 'constat') { X.constat(L, x, f.gravite, sceau(c, f.preuve)); return { o: `[consigné] ${x} : ${X.EXIG[x]}. Gravité ${f.gravite}.\n` }; }
    if (v === 'retest') { X.retest(L, x, y, f.motif, sceau(c, f.preuve)); return { o: `[consigné] ${x} : ${y}, ${X.MOTIFS[f.motif].toLowerCase()}.\n` }; }
    if (v === 'cause') { X.cause(L, x, y); return { o: `[consigné] ${x} : ${X.CAUSES[y].toLowerCase()}.\n` }; }
    if (v === 'signaler') { X.signaler(L, x, y); return { o: `[consigné] ${x} : sortie du périmètre signalée à Karim, traces gardées. Tu peux reprendre.\n` }; }
    if (v === 'retirer') { let ok = false; ['verdicts', 'retests', 'causes'].forEach(k => { if (L.reg[k][x]) { delete L.reg[k][x]; ok = true; } }); if (L.reg.constats.some(z => z.id === x)) { L.reg.constats = L.reg.constats.filter(z => z.id !== x); ok = true; } X.need(ok, `rien d'inscrit sous ${x}`); return { o: `[retiré] ${x}\n` }; }
    if (v === 'bas') { X.need(L.mods.includes('purple'), 'pas d\'exercice de détection dans cette mission'); if (x === 'lancer') X.bas(L); X.need(L.bas, 'aucun passage : lance d\'abord carnet bas lancer'); const E = { vu: 'VU', bloque: 'BLOQUE', rate: 'MANQUE' }; return { o: `Technique   Résultat  Geste\n${L.bas.r.map(r => `${pad(r.id, 11)} ${pad(E[r.etat], 9)} ${X.GESTES.find(g => g.id === r.id).n}${r.regle ? '  [' + r.regle + ']' : ''}`).join('\n')}\n\nVus ou bloqués : ${L.bas.n} sur 8. Alertes d'un jour ordinaire : ${L.bas.bruit}${L.bas.d.length ? ' (' + L.bas.d.map(z => z.join(' : ')).join(', ') + ')' : ''}\n` }; }
    if (!v || v === 'etat') { const R = L.reg, l = [].concat(Object.entries(R.verdicts).map(([k, z]) => `${k}  ${pad(X.VERDICTS[z.v], 11)} ${z.pr.f}`), R.constats.map(z => `${z.id}  ${pad(z.g, 11)} ${z.pr.f}`), Object.entries(R.retests).map(([k, z]) => `${k}  ${pad(z.d, 11)} ${pad(z.motif, 10)} ${z.pr.f}`), Object.entries(R.causes).map(([k, z]) => `${pad(k, 10)} ${X.CAUSES[z]}`)); return { o: (l.length ? tout(l) : 'Rien d\'inscrit pour l\'instant.\n') + (L.hors.length ? `Hors autorisation : ${L.hors.map(z => z.h + ' (' + z.quoi + ')' + (z.sig ? ', signalé' : '')).join(', ')}\n` : '') }; }
  } catch (e) { if (e && e.m) throw e; return { e: `carnet : ${e.message}\n`, code: 1 }; }
  return { o: AIDEC };
};
const AIDEC = `carnet : le registre des essais d'Aurora (outil interne)
  carnet etat                                            relire ce qui est inscrit
  carnet verdict C1 tient|echoue|non-teste --preuve F    juger un contrôle
  carnet constat E-01 --gravite basse|moyenne|haute --preuve F
  carnet retest R-01 clos|rouvert --motif M --preuve F   M : ${Object.keys(X.MOTIFS).join(', ')}
  carnet cause T1136.001 trace|regle|inactive            pourquoi un geste a été manqué
  carnet bas lancer | carnet bas bilan                   simulation d'attaque
  carnet signaler srv-x "ce qui s'est passé"             déclarer une machine touchée par erreur
  carnet retirer <n°>                                    effacer une inscription
`;
C.help = C.man = (c, a) => a && a[0] ? { o: a[0] === 'carnet' ? AIDEC : `Pas de page complète ici. Essaie ${a[0]} avec les options vues dans le cours.\n` } : { o: `Fichiers  : ls cd pwd cat head tail cp mv rm mkdir touch nano diff comm sha256sum
Texte     : grep awk sed cut sort uniq wc jq tee echo printf
Réseau    : ssh nmap curl openssl s_client dig nc
Serveurs  : sudo sshd -T, sudo nft list ruleset, oscap, auditctl, augenrules, ausearch, chronyc, ss, systemctl
Tests     : python3 -m pytest -q, coverage run -m pytest -q, coverage report -m, git log|status|diff
Carnet    : carnet (seul outil propre à Aurora ; « carnet aide »)
Tab complète, nano fichier ouvre l'éditeur, exit quitte une session ssh.
` };

// ================================================================== 9. adaptateur
const ctxDe = S => { const t = S.pile[S.pile.length - 1]; return { L: S.L, S, h: t.h, cwd: t.cwd, root: false }; };
const DICO = ['carnet etat', 'carnet verdict ', 'carnet constat ', 'carnet retest ', 'carnet cause ', 'carnet bas lancer', 'carnet bas bilan', 'python3 -m pytest -q', 'coverage run -m pytest -q', 'coverage report -m', 'sudo sshd -T', 'sudo nft list ruleset', 'sudo auditctl -l', 'sudo augenrules --load', 'nmap --script ssl-enum-ciphers -p 443 ', 'openssl s_client -connect ', 'oscap xccdf eval --profile aurora_socle /usr/share/xml/scap/aurora-socle-ds.xml', 'history', 'help'];
G.ENGINE = {
  api: X, noHelpKey: true,
  createLab: lab => X.creer(lab),
  snapshot: L => { const { R, ...o } = L; return JSON.stringify(o); },
  restore: (lab, s) => { const L = typeof s === 'string' ? JSON.parse(s) : X.clone(s); L.R = {}; return L; },
  session: (L, r) => { L.R[r] = { out: [] }; return { L, host: r, pile: [{ h: HOTES[r] ? r : 'poste-test', cwd: H }], vars: {}, hist: [], code: 0, noHelpKey: true }; },
  prompt: S => { const t = S.pile[S.pile.length - 1]; return `admin@${t.h}:${t.cwd === H ? '~' : t.cwd.startsWith(H + '/') ? '~' + t.cwd.slice(H.length) : t.cwd}$ `; },
  exec(S, line) {
    const l = String(line || '').trim(); if (!l) return { out: '' }; S.hist.push(l); if (l === 'clear') return { clear: true, out: '' };
    if (l === 'exit' || l === 'logout') { if (S.pile.length > 1) { const h = S.pile.pop().h; return { out: `Connection to ${h} closed.` }; } return { out: 'Tu es sur la machine de départ : rien à quitter.' }; }
    S.L.now += 40e3; let r; try { r = lance(ctxDe(S), l); } catch (e) { if (!e || !e.m) throw e; S.code = 2; return { out: e.m }; }
    X.ev(S.L, 'cmd', { l: l.slice(0, 160), h: S.pile[S.pile.length - 1].h, code: r.code }); return { out: (r.o + r.e).replace(/\n$/, '') };
  },
  writeText(S, file, value) { try { ecrire(ctxDe(S), file, value.endsWith('\n') || !value ? value : value + '\n'); } catch (e) { throw Error(e.m || e.message); } },
  complete(S, line) {
    const c = ctxDe(S), d = DICO.find(x => x.startsWith(line) && x !== line); const m = /^(.*?)(\S*)$/.exec(line), w = m[2];
    if (m[1].trim() || /\//.test(w)) { const cut = w.lastIndexOf('/') + 1, dir = norm(c.cwd, w.slice(0, cut) || '.'), T = tree(c.L, c.h), pre = dir === '/' ? '/' : dir + '/', n = new Set(); Object.keys(T).forEach(k => { if (k.startsWith(pre)) { const s = k.slice(pre.length), e = s.split('/')[0]; if (e.startsWith(w.slice(cut)) && !(e[0] === '.' && !w.slice(cut))) n.add(e + (s.includes('/') ? '/' : '')); } }); if (/^(ssh|nmap|nc)\b/.test(m[1])) Object.keys(HOTES).forEach(k => { if (k.startsWith(w)) n.add(k); }); const v = [...n]; if (v.length) { let p = v[0]; v.forEach(x => { while (!x.startsWith(p)) p = p.slice(0, -1); }); if (p.length > w.length - cut) return m[1] + w.slice(0, cut) + p; if (v.length > 1 && !d) return null; } return d || null; }
    return d || Object.keys(C).filter(k => k.startsWith(w) && k !== w).sort((x, y) => x.length - y.length)[0] || null;
  },
  help: S => G.CTEST._help(S), classify: t => /^(bash: |\w+: .*(No such|denied|Read-only)|carnet : |FAILED |E   |curl: \(|HTTP\/1\.1 [45]|Traceback|KeyError|ValueError)|failed,|Result  fail|\bMANQUE\b/.test(t) ? 'err' : /^\[(consigné|retiré)\]|^\d+ passed|Result  pass|\b(VU|BLOQUE)\b +/.test(t) ? 'okk' : /^HTTP\/1\.1 2/.test(t) ? 'chg' : null,
  tabInfo: (L, r) => ({ ok: !X.horsOuvert(L), label: HOTES[r] ? HOTES[r].ip : '' }),
  consoles: L => [{ id: 'carnet', label: 'Carnet d\'essais', url: X.URL + (L.ui.route || 'accueil'), mount: X.monter }],
};
X.URL = 'https://essais.aurora.local/'; X.HOTES = HOTES; X._help = () => C.help(null, []).o; X.commandes = C;
})(typeof window !== 'undefined' ? window : globalThis);
