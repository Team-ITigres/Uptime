/* Uptime · Linux pour l'admin — simulateur, partie « sim-system.js » : comptes et sudo, droits (chmod, chown, ACL), journald, unités systemd et systemctl, calendrier OnCalendar.
   Chargée après les parties précédentes (ordre de catalog.js) ; fonctions partagées via X._ (voir sim.js). */
(function (G) {
'use strict';
const X = G.LXSIM;
const {C, MON, TZ, basename, can, clone, dispatch, fakeB64, fmt, fsz, gids, globRe, gname, gr, grAll, hash, hex, isSudoer, kids, lines, loc,
  lpad, mkc, node, norm, opts, p2, pad, parseSize, pw, pwAll, readFile, real, runScript, runSource, uname, under, which } = X._;
const afterFw = (...a) => X._.afterFw(...a); // défini plus loin (sim-net.js)
const nftLoadFile = (...a) => X._.nftLoadFile(...a); // défini plus loin (sim-net.js)
const nginxTest = (...a) => X._.nginxTest(...a); // défini plus loin (sim-net.js)
const resolve = (...a) => X._.resolve(...a); // défini plus loin (sim-net.js)
const sshdEff = (...a) => X._.sshdEff(...a); // défini plus loin (sim-net.js)
const sshdTest = (...a) => X._.sshdTest(...a); // défini plus loin (sim-net.js)

// ===================================================================== comptes, groupes, sudo
const isRoot = c => c.user === 'root';
const lockErr = (c, tool, f = '/etc/passwd') => { c.err(`${tool}: Permission denied.\n${tool}: cannot lock ${f}; try again later.\n`); return 1; };
function addLine(H, p, line) { const n = H.fs[p]; n.c = (n.c.endsWith('\n') || !n.c ? n.c : n.c + '\n') + line + '\n'; }
function editGroupMembers(H, gname0, f) { const n = H.fs['/etc/group']; n.c = n.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; const m = (p[3] || '').split(',').filter(Boolean); p[3] = f(m).join(','); return p.join(':'); }).join('\n'); const gs = H.fs['/etc/gshadow']; if (gs) gs.c = gs.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== gname0) return l; p[3] = f((p[3] || '').split(',').filter(Boolean)).join(','); return p.join(':'); }).join('\n'); }
const nextId = (H, sys) => { const used = new Set([...pwAll(H).map(u => u.uid), ...grAll(H).map(g => g.gid)]); let i = sys ? 999 : 1000; while (used.has(i)) i += sys ? -1 : 1; return i; };
function createUser(c, name, o) {
  const H = c.H; const uid = o.uid != null ? o.uid : nextId(H, o.sys); let gid;
  if (o.group) { const g = gr(H, o.group) || gr(H, +o.group); gid = g.gid; } else { gid = gr(H, name) ? gr(H, name).gid : uid; if (!gr(H, name)) { addLine(H, '/etc/group', `${name}:x:${gid}:`); if (H.fs['/etc/gshadow']) addLine(H, '/etc/gshadow', `${name}:!::`); } }
  const home = o.home || '/home/' + name;
  addLine(H, '/etc/passwd', `${name}:x:${uid}:${gid}:${o.comment || ''}:${home}:${o.shell || '/bin/sh'}`);
  addLine(H, '/etc/shadow', `${name}:${o.pass ? '$y$j9T$' + fakeB64(name + 'salt', 22) + '$' + fakeB64(name + 'h', 43) : '!'}:${Math.floor(c.L.now / 864e5)}:0:99999:7:::`);
  for (const g of o.groups || []) editGroupMembers(H, g, m => m.includes(name) ? m : [...m, name]);
  if (o.mkhome) { mkHome(H, home, uid, gid, c.L.now); }
  return { uid, gid };
}
function mkHome(H, home, uid, gid, t) { if (H.fs[home]) return; H.fs[home] = { t: 'd', m: 0o700, u: uid, g: gid, mt: t }; for (const k of Object.keys(H.fs).filter(k => k.startsWith('/etc/skel/'))) { const n = clone(H.fs[k]); n.u = uid; n.g = gid; H.fs[home + k.slice(9)] = n; } }
function useraddArgs(args) { const o = { groups: [] }; const rest = []; for (let i = 0; i < args.length; i++) { const a = args[i]; switch (a) { case '-m': case '--create-home': o.mkhome = true; break; case '-M': o.mkhome = false; break; case '-r': case '--system': o.sys = true; break; case '-s': case '--shell': o.shell = args[++i]; break; case '-d': case '--home-dir': o.home = args[++i]; break; case '-g': case '--gid': o.group = args[++i]; break; case '-G': case '--groups': o.groups = args[++i].split(','); break; case '-c': case '--comment': o.comment = args[++i]; break; case '-u': case '--uid': o.uid = +args[++i]; break; case '-U': break; case '-N': break; default: if (/^-[mrMU]+$/.test(a)) { if (a.includes('m')) o.mkhome = true; if (a.includes('r')) o.sys = true; } else rest.push(a); } } o.rest = rest; return o; }
const validName = n => /^[a-z_][a-z0-9_.-]*\$?$/.test(n) && n.length <= 32;
C.useradd = (c, args) => {
  const H = c.H; if (!isRoot(c)) return lockErr(c, 'useradd');
  const o = useraddArgs(args); const name = o.rest[0];
  if (!name) { c.err('Usage: useradd [options] LOGIN\n       useradd -D\n       useradd -D [options]\n'); return 2; }
  if (!validName(name)) { c.err(`useradd: invalid user name '${name}': use --badname to ignore\n`); return 3; }
  if (pw(H, name)) { c.err(`useradd: user '${name}' already exists\n`); return 9; }
  if (o.group && !gr(H, o.group) && !gr(H, +o.group)) { c.err(`useradd: group '${o.group}' does not exist\n`); return 6; }
  for (const g of o.groups) if (!gr(H, g)) { c.err(`useradd: group '${g}' does not exist\n`); return 6; }
  if (!o.group && gr(H, name)) { c.err(`useradd: group ${name} exists - if you want to add this user to that group, use -g.\n`); return 9; }
  createUser(c, name, o); jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${pw(H, name).uid}, GID=${pw(H, name).gid}, home=${pw(H, name).home}, shell=${pw(H, name).shell}, from=/dev/pts/0`, 6);
  return 0;
};
C.adduser = (c, args) => {
  const H = c.H; const o = { groups: [] }; const rest = []; let disabled = false, comment = null, shell = null, sysu = false, ingroup = null;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '--disabled-password' || a === '--disabled-login') disabled = true; else if (a === '--gecos' || a === '--comment') comment = args[++i]; else if (a === '--shell') shell = args[++i]; else if (a === '--system') sysu = true; else if (a === '--ingroup') ingroup = args[++i]; else if (a === '--quiet' || a === '-q') {} else if (a === '--home') o.home = args[++i]; else rest.push(a); }
  if (!isRoot(c)) { c.err('fatal: Only root may add a user or group to the system.\n'); return 1; }
  if (rest.length === 2) { const [u, g] = rest; if (!pw(H, u)) { c.err(`fatal: The user \`${u}' does not exist.\n`); return 1; } if (!gr(H, g)) { c.err(`fatal: The group \`${g}' does not exist.\n`); return 1; } if (gr(H, g).mem.includes(u)) { c.err(`info: The user \`${u}' is already a member of \`${g}'.\n`); return 0; } c.out(`info: Adding user \`${u}' to group \`${g}' ...\n`); editGroupMembers(H, g, m => [...m, u]); return 0; }
  const name = rest[0]; if (!name) { c.err('fatal: Only one or two names allowed.\n'); return 1; }
  if (!/^[a-z][-a-z0-9_]*\$?$/.test(name)) { c.err(`fatal: Please enter a username matching the regular expression\nconfigured via the NAME_REGEX configuration variable.  Use the\n\`--allow-bad-names' option to relax this check or reconfigure\nNAME_REGEX in configuration.\n`); return 1; }
  if (pw(H, name)) { c.err(`fatal: The user \`${name}' already exists.\n`); return 1; }
  const uid = nextId(H, sysu);
  c.out(`info: Adding user \`${name}' ...\ninfo: Selecting UID/GID from range 1000 to 59999 ...\n${ingroup ? '' : `info: Adding new group \`${name}' (${uid}) ...\n`}info: Adding new user \`${name}' (${uid}) with group \`${ingroup || name} (${ingroup ? gr(H, ingroup).gid : uid})' ...\ninfo: Creating home directory \`/home/${name}' ...\ninfo: Copying files from \`/etc/skel' ...\n`);
  createUser(c, name, { uid, group: ingroup, mkhome: true, shell: shell || '/bin/bash', comment: comment != null ? (comment.includes(',') ? comment : comment + ',,,') : '', pass: false, groups: ['users'] });
  jlog(c.L, H, 'useradd', `new user: name=${name}, UID=${uid}, GID=${uid}, home=/home/${name}, shell=${shell || '/bin/bash'}, from=/dev/pts/0`, 6);
  const tail = () => { c.out(`info: Adding new user \`${name}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${name}' to group \`users' ...\n`); return 0; };
  if (disabled) return tail();
  if (!c.interactive) { c.out('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return tail(); }
  let pass1 = '';
  const fields = ['Full Name', 'Room Number', 'Work Phone', 'Home Phone', 'Other']; const vals = [];
  const askField = k => ({ ask: `\t${fields[k]} []: `, cont: (l, io) => { vals.push(l); if (k + 1 < fields.length) return askField(k + 1); return { ask: 'Is the information correct? [Y/n] ', cont: (yn, io2) => { if (/^n/i.test(yn)) return askField(0); const pwn = H.fs['/etc/passwd']; pwn.c = pwn.c.replace(new RegExp(`^(${name}:x:\\d+:\\d+:)[^:]*`, 'm'), `$1${comment != null ? comment : vals.join(',')}`); io2.out(`info: Adding new user \`${name}' to supplemental / extra groups \`users' ...\ninfo: Adding user \`${name}' to group \`users' ...\n`); return 0; } }; } });
  return { ask: 'New password: ', secret: true, cont: (l) => { pass1 = l; return { ask: 'Retype new password: ', secret: true, cont: (l2, io) => { if (l2 !== pass1) { io.out('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\nTry again? [y/N] '); return 0; } setPass(H, name, c.L); io.out(`passwd: password updated successfully\nChanging the user information for ${name}\nEnter the new value, or press ENTER for the default\n`); if (comment != null) { vals.push(comment); return 0; } return askField(0); } }; } };
};
const setPass = (H, name, L) => { const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${name}:[^:]*:`, 'm'), `${name}:$y$j9T$${fakeB64(name + L.now, 22)}$${fakeB64(name + L.now + 'h', 43)}:`); };
C.passwd = (c, args) => {
  const H = c.H; const o = opts(args); const who = o.args[0] || c.user;
  if (o.f.has('S')) { const u = pw(H, who); if (!u) { c.err(`passwd: user '${who}' does not exist\n`); return 1; } if (!isRoot(c) && who !== c.user) { c.err('passwd: You may not view or modify password information for ' + who + '.\n'); return 1; } const sh = (H.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(who + ':')) || '').split(':'); c.out(`${who} ${sh[1] && sh[1].startsWith('!') ? 'L' : sh[1] === '' ? 'NP' : 'P'} ${fmt.iso(c.L.now)} 0 99999 7 -1\n`); return 0; }
  if (!pw(H, who)) { c.err(`passwd: user '${who}' does not exist\n`); return 1; }
  if (!isRoot(c) && who !== c.user) { c.err(`passwd: You may not view or modify password information for ${who}.\n`); return 1; }
  if (o.f.has('l') || o.f.has('u')) { if (!isRoot(c)) { c.err('passwd: Permission denied.\n'); return 1; } const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${who}:(!?)`, 'm'), o.f.has('l') ? `${who}:!` : `${who}:`); c.out('passwd: password changed.\n'); return 0; }
  if (!c.interactive) { c.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n'); return 1; }
  let p1 = '';
  const second = { ask: 'Retype new password: ', secret: true, cont: (l, io) => { if (l !== p1) { io.out('Sorry, passwords do not match.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } if (!l) { io.out('No password has been supplied.\npasswd: Authentication token manipulation error\npasswd: password unchanged\n'); return 10; } setPass(H, who, c.L); io.out('passwd: password updated successfully\n'); return 0; } };
  const first = { ask: 'New password: ', secret: true, cont: l => { p1 = l; return second; } };
  if (!isRoot(c)) return { ask: 'Current password: ', secret: true, cont: () => first };
  return first;
};
C.chpasswd = (c) => { if (!isRoot(c)) { c.err('chpasswd: Permission denied.\nchpasswd: cannot lock /etc/passwd; try again later.\n'); return 1; } for (const l of lines(c.inp || '')) { const [u] = l.split(':'); if (pw(c.H, u)) setPass(c.H, u, c.L); else { c.err(`chpasswd: (user ${u}) pam_chauthtok() failed, error:\nAuthentication token manipulation error\n`); } } return 0; };
C.usermod = (c, args) => {
  const H = c.H; if (!isRoot(c)) return lockErr(c, 'usermod');
  let append = false, groups = null, shell = null, lock = 0, home = null, move = false, comment = null, pgroup = null; const rest = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-a' || a === '--append') append = true; else if (a === '-G' || a === '--groups') groups = args[++i].split(','); else if (a === '-aG') { append = true; groups = args[++i].split(','); } else if (a === '-s' || a === '--shell') shell = args[++i]; else if (a === '-L' || a === '--lock') lock = 1; else if (a === '-U' || a === '--unlock') lock = -1; else if (a === '-d') home = args[++i]; else if (a === '-m') move = true; else if (a === '-c') comment = args[++i]; else if (a === '-g') pgroup = args[++i]; else rest.push(a); }
  const name = rest[0]; if (!name) { c.err('Usage: usermod [options] LOGIN\n'); return 2; }
  const u = pw(H, name); if (!u) { c.err(`usermod: user '${name}' does not exist\n`); return 6; }
  if (groups) { for (const g of groups) if (!gr(H, g)) { c.err(`usermod: group '${g}' does not exist\n`); return 6; } if (!append) for (const g of grAll(H)) if (g.mem.includes(name) && !groups.includes(g.name)) editGroupMembers(H, g.name, m => m.filter(x => x !== name)); for (const g of groups) editGroupMembers(H, g, m => m.includes(name) ? m : [...m, name]); }
  const pwn = H.fs['/etc/passwd'];
  const setF = (k, v) => { pwn.c = pwn.c.split('\n').map(l => { const p = l.split(':'); if (p[0] !== name) return l; p[k] = v; return p.join(':'); }).join('\n'); };
  if (shell) setF(6, shell); if (comment != null) setF(4, comment); if (pgroup) { const g = gr(H, pgroup); if (!g) { c.err(`usermod: group '${pgroup}' does not exist\n`); return 6; } setF(3, String(g.gid)); }
  if (home) { setF(5, home); if (move && H.fs[u.home]) { for (const k of [u.home, ...under(H, u.home)]) { H.fs[home + k.slice(u.home.length)] = H.fs[k]; delete H.fs[k]; } } }
  if (lock) { const n = H.fs['/etc/shadow']; n.c = n.c.replace(new RegExp(`^${name}:(!?)`, 'm'), lock > 0 ? `${name}:!` : `${name}:`); }
  return 0;
};
C.userdel = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'userdel'); const o = opts(args, '', { remove: 'r', force: 'f' }); const name = o.args[0]; const u = pw(H, name); if (!u) { c.err(`userdel: user '${name}' does not exist\n`); return 6; } if (H.procs.some(p => p.user === name)) { const p = H.procs.find(x => x.user === name); c.err(`userdel: user ${name} is currently used by process ${p.pid}\n`); return 8; }
  for (const f of ['/etc/passwd', '/etc/shadow']) H.fs[f].c = H.fs[f].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n');
  for (const g of grAll(H)) if (g.mem.includes(name)) editGroupMembers(H, g.name, m => m.filter(x => x !== name));
  const pg = gr(H, name); if (pg && pg.gid === u.gid && !pwAll(H).some(x => x.gid === pg.gid)) H.fs['/etc/group'].c = H.fs['/etc/group'].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n');
  if (o.f.has('r')) { c.err(`userdel: ${name} mail spool (/var/mail/${name}) not found\n`); for (const k of [u.home, ...under(H, u.home)]) delete H.fs[k]; }
  return 0; };
C.deluser = (c, args) => { if (!isRoot(c)) { c.err('fatal: Only root may remove a user or group from the system.\n'); return 1; } const o = opts(args, '', { 'remove-home': 'r' }); if (o.args.length === 2) { const [u, g] = o.args; if (!gr(c.H, g) || !gr(c.H, g).mem.includes(u)) { c.err(`fatal: The user \`${u}' is not a member of group \`${g}'.\n`); return 6; } c.out(`info: Removing user \`${u}' from group \`${g}' ...\n`); editGroupMembers(c.H, g, m => m.filter(x => x !== u)); return 0; } c.out(`info: Removing crontab ...\ninfo: Removing user \`${o.args[0]}' ...\n`); return C.userdel(c, [...(o.f.has('r') ? ['-r'] : []), o.args[0]]); };
C.groupadd = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'groupadd', '/etc/group'); const o = opts(args, 'g', { system: 'r' }); const name = o.args[0]; if (!name) { c.err('Usage: groupadd [options] GROUP\n'); return 2; } if (gr(H, name)) { c.err(`groupadd: group '${name}' already exists\n`); return 9; } if (!validName(name)) { c.err(`groupadd: '${name}' is not a valid group name\n`); return 3; } const gid = o.v.g ? +o.v.g : nextId(H, o.f.has('r')); addLine(H, '/etc/group', `${name}:x:${gid}:`); if (H.fs['/etc/gshadow']) addLine(H, '/etc/gshadow', `${name}:!::`); jlog(c.L, H, 'groupadd', `group added to /etc/group: name=${name}, GID=${gid}`, 6); return 0; };
C.addgroup = (c, args) => { if (!isRoot(c)) { c.err('fatal: Only root may add a user or group to the system.\n'); return 1; } const name = args.filter(a => !a.startsWith('-'))[0]; if (gr(c.H, name)) { c.err(`fatal: The group \`${name}' already exists.\n`); return 1; } const gid = nextId(c.H, false); c.out(`info: Selecting GID from range 1000 to 59999 ...\ninfo: Adding group \`${name}' (GID ${gid}) ...\n`); addLine(c.H, '/etc/group', `${name}:x:${gid}:`); return 0; };
C.groupdel = (c, args) => { const H = c.H; if (!isRoot(c)) return lockErr(c, 'groupdel', '/etc/group'); const name = args[0]; const g = gr(H, name); if (!g) { c.err(`groupdel: group '${name}' does not exist\n`); return 6; } const pu = pwAll(H).find(u => u.gid === g.gid); if (pu) { c.err(`groupdel: cannot remove the primary group of user '${pu.name}'\n`); return 8; } H.fs['/etc/group'].c = H.fs['/etc/group'].c.split('\n').filter(l => !l.startsWith(name + ':')).join('\n'); return 0; };
C.gpasswd = (c, args) => { const H = c.H; const o = opts(args, 'ad'); const g = o.args[0]; if (!isRoot(c)) { c.err('gpasswd: Permission denied.\n'); return 1; } if (!gr(H, g)) { c.err(`gpasswd: group '${g}' does not exist in /etc/group\n`); return 3; }
  if (o.v.a) { if (!pw(H, o.v.a)) { c.err(`gpasswd: user '${o.v.a}' does not exist\n`); return 3; } c.out(`Adding user ${o.v.a} to group ${g}\n`); editGroupMembers(H, g, m => m.includes(o.v.a) ? m : [...m, o.v.a]); return 0; }
  if (o.v.d) { if (!gr(H, g).mem.includes(o.v.d)) { c.err(`gpasswd: user '${o.v.d}' is not a member of '${g}'\n`); return 3; } c.out(`Removing user ${o.v.d} from group ${g}\n`); editGroupMembers(H, g, m => m.filter(x => x !== o.v.d)); return 0; }
  c.err('(simulation) gpasswd : utilise -a UTILISATEUR ou -d UTILISATEUR.\n'); return 2; };
C.chage = (c, args) => { const u = args[args.length - 1]; if (!pw(c.H, u)) { c.err(`chage: user '${u}' does not exist in /etc/passwd\n`); return 1; } if (!isRoot(c) && u !== c.user) { c.err('chage: Permission denied.\n'); return 1; } c.out(`Last password change\t\t\t\t\t: ${MON[loc(c.L.now - 20 * 864e5).getUTCMonth()]} ${p2(loc(c.L.now - 20 * 864e5).getUTCDate())}, 2026\nPassword expires\t\t\t\t\t: never\nPassword inactive\t\t\t\t\t: never\nAccount expires\t\t\t\t\t\t: never\nMinimum number of days between password change\t\t: 0\nMaximum number of days between password change\t\t: 99999\nNumber of days of warning before password expires\t: 7\n`); return 0; };
C.id = (c, args) => { const H = c.H; const who = args.filter(a => !a.startsWith('-'))[0] || c.user; const u = pw(H, who); if (!u) { c.err(`id: '${who}': no such user\n`); return 1; } const gs = gids(H, who); if (args.includes('-u')) { c.out(u.uid + '\n'); return 0; } if (args.includes('-g')) { c.out(u.gid + '\n'); return 0; } if (args.includes('-Gn') || args.includes('-nG')) { c.out(gs.map(g => gname(H, g)).join(' ') + '\n'); return 0; } if (args.includes('-un') || args.includes('-nu')) { c.out(u.name + '\n'); return 0; } c.out(`uid=${u.uid}(${u.name}) gid=${u.gid}(${gname(H, u.gid)}) groups=${gs.map(g => `${g}(${gname(H, g)})`).join(',')}\n`); return 0; };
C.groups = (c, args) => { const H = c.H; const ws = args.length ? args : [c.user]; for (const w of ws) { if (!pw(H, w)) { c.err(`groups: '${w}': no such user\n`); return 1; } c.out((args.length ? w + ' : ' : '') + gids(H, w).map(g => gname(H, g)).join(' ') + '\n'); } return 0; };
C.whoami = c => { c.out(c.user + '\n'); return 0; };
C.getent = (c, args) => { const H = c.H; const [db, key] = args; if (db === 'passwd' || db === 'group' || db === 'shadow') { if (db === 'shadow' && !isRoot(c)) return 2; const f = H.fs['/etc/' + db].c; const L2 = lines(f).filter(l => l && !l.startsWith('#')); const sel = key ? L2.filter(l => l.split(':')[0] === key || l.split(':')[2] === key) : L2; if (!sel.length) return 2; c.out(sel.join('\n') + '\n'); return 0; } if (db === 'hosts' || db === 'ahosts') { const r = resolve(c.L, H, key, true); if (!r) return 2; c.out(`${pad(r.ip, 15)} ${r.name}${r.alias ? ' ' + r.alias : ''}\n`); return 0; } c.err(`Unknown database: ${db}\nTry \`getent --help' or \`getent --usage' for more information.\n`); return 1; };
C.sudo = (c, args) => {
  const H = c.H; let i = 0; let asUser = 'root', shell = false, login = false;
  for (; i < args.length; i++) { const a = args[i]; if (a === '-u') { asUser = args[++i]; continue; } if (a === '-i') { shell = login = true; continue; } if (a === '-s') { shell = true; continue; } if (a === '-l') { if (!isSudoer(H, c.user)) { c.out(`User ${c.user} is not allowed to run sudo on ${H.name}.\n`); return 1; } c.out(`Matching Defaults entries for ${c.user} on ${H.name}:\n    env_reset, mail_badpass, secure_path=/usr/local/sbin\\:/usr/local/bin\\:/usr/sbin\\:/usr/bin\\:/sbin\\:/bin, use_pty\n\nUser ${c.user} may run the following commands on ${H.name}:\n    (ALL : ALL) ALL\n`); return 0; } if (a === '-k' || a === '-K') return 0; if (a === '-E' || a === '-H') continue; if (/^-[iu]+$/.test(a)) { if (a.includes('i')) shell = login = true; if (a.includes('u')) asUser = args[++i]; continue; } break; }
  const cmd = args.slice(i);
  if (!isSudoer(H, c.user) && c.user !== 'root') { if (H.os === 'ubuntu') { c.err(`sudo-rs: I'm sorry ${c.user}. I'm afraid I can't do that\n`); } else c.err(`${c.user} is not in the sudoers file.\n`); jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : user NOT in sudoers ; TTY=pts/0 ; PWD=${c.cwd} ; USER=root ; COMMAND=${cmd.join(' ')}`, 2); return 1; }
  if (!pw(H, asUser)) { c.err(`sudo: unknown user ${asUser}\nsudo: error initializing audit plugin sudoers_audit\n`); return 1; }
  if (!cmd.length && !shell) { c.err('usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]\nusage: sudo [-ABbEHkNnPS] [-r role] [-t type] [-C num] [-D directory]\n            [-g group] [-h host] [-p prompt] [-R date] [-T timeout] [-u user]\n            [VAR=value] [-i | -s] [command [arg ...]]\n'); return 1; }
  jlog(c.L, H, 'sudo', `${pad(c.user, 8)} : TTY=pts/0 ; PWD=${c.cwd} ; USER=${asUser} ; COMMAND=${shell && !cmd.length ? '/bin/bash' : (which(H, cmd[0]) || cmd[0]) + (cmd.length > 1 ? ' ' + cmd.slice(1).join(' ') : '')}`, 5);
  if (shell && !cmd.length) { if (!c.interactive) { c.err('(simulation) sudo -i / -s : uniquement en saisie directe.\n'); return 1; } c.ctx.pushShell = { user: asUser, cwd: login ? pw(H, asUser).home : c.cwd, kind: 'sudo' }; return 0; }
  if ((cmd[0] === 'su') && (cmd.length === 1 || cmd[1] === '-' || cmd[1] === '-l' || (cmd[1] === '-' && cmd[2] === 'root'))) { if (!c.interactive) return 1; c.ctx.pushShell = { user: 'root', cwd: cmd[1] === '-' ? '/root' : c.cwd, kind: 'sudo' }; return 0; }
  const sub = Object.assign({}, c.ctx, { user: asUser, vars: Object.assign({}, c.ctx.vars, { HOME: shell ? pw(H, asUser).home : (asUser === 'root' ? (H.os === 'ubuntu' ? '/root' : '/root') : pw(H, asUser).home), USER: asUser, LOGNAME: asUser }), umask: 0o022 });
  const r = dispatch(cmd, sub, c.io, { interactive: c.interactive });
  if (sub.pushShell) c.ctx.pushShell = sub.pushShell;
  return r;
};
C.su = (c, args) => { const H = c.H; const rest = args.filter(a => a !== '-' && a !== '-l' && a !== '--login'); const login = args.includes('-') || args.includes('-l'); let who = 'root'; let cmd = null; for (let i = 0; i < rest.length; i++) { if (rest[i] === '-c') cmd = rest[++i]; else if (rest[i] === '-s') i++; else who = rest[i]; }
  const u = pw(H, who); if (!u) { c.err(`su: user ${who} does not exist or the user entry does not contain all the required fields\n`); return 1; }
  const go = () => { if (u.shell.endsWith('nologin') || u.shell === '/bin/false') { c.out('This account is currently not available.\n'); return 1; } if (cmd) { const sub = Object.assign({}, c.ctx, { user: who }); return runSource(Object.assign({}, c, { ctx: sub, user: who }), cmd, ['bash'], 'bash'); } if (!c.interactive) return 1; c.ctx.pushShell = { user: who, cwd: login ? u.home : c.cwd, kind: 'su' }; return 0; };
  if (isRoot(c)) return go();
  if (!c.interactive) { c.err('su: Authentication failure\n'); return 1; }
  return { ask: 'Password: ', secret: true, cont: (l, io) => { io.err('su: Authentication failure\n(simulation : on ne connaît pas le mot de passe des autres comptes. Depuis ton compte, utilise sudo -iu ' + who + ' ou sudo -u ' + who + ' commande.)\n'); return 1; } };
};

// ===================================================================== droits : chmod, chown, ACL
function parseMode(spec, cur, isDir) {
  if (/^[0-7]{1,4}$/.test(spec)) { const v = parseInt(spec, 8); return spec.length <= 3 ? (cur & 0o7000 & (isDir ? 0o7000 : 0)) | v : v; }
  let m = cur;
  for (const part of spec.split(',')) {
    const r = /^([ugoa]*)([-+=])([rwxXst]*|[ugo])$/.exec(part); if (!r) return null;
    const who = r[1] || 'a'; const op = r[2]; let bits = 0;
    const perm = r[3];
    if (/^[ugo]$/.test(perm)) { const src = perm === 'u' ? (cur >> 6) & 7 : perm === 'g' ? (cur >> 3) & 7 : cur & 7; for (const w of who.replace('a', 'ugo')) bits |= src << (w === 'u' ? 6 : w === 'g' ? 3 : 0); }
    else for (const ch of perm) for (const w of who.replace('a', 'ugo')) { const sh = w === 'u' ? 6 : w === 'g' ? 3 : 0; if (ch === 'r') bits |= 4 << sh; if (ch === 'w') bits |= 2 << sh; if (ch === 'x' || (ch === 'X' && (isDir || (cur & 0o111)))) bits |= 1 << sh; if (ch === 's') { if (w === 'u') bits |= 0o4000; if (w === 'g') bits |= 0o2000; } if (ch === 't') bits |= 0o1000; }
    if (op === '+') m |= bits; else if (op === '-') m &= ~bits; else { let mask = 0; for (const w of who.replace('a', 'ugo')) mask |= w === 'u' ? 0o4700 : w === 'g' ? 0o2070 : 0o1007; m = (m & ~mask) | bits; }
  }
  return m;
}
X.parseMode = parseMode;
const recurse = (H, p, rec) => rec && node(H, p) && node(H, p).t === 'd' ? [p, ...under(H, real(H, p))] : [p];
C.chmod = (c, args) => {
  const H = c.H; const rec = args.includes('-R') || args.includes('--recursive'); const a2 = args.filter(a => a !== '-R' && a !== '--recursive' && a !== '-v' && a !== '-c'); const spec = a2[0]; const files = a2.slice(1);
  if (!spec || !files.length) { c.err(`chmod: missing operand${spec ? ` after '${spec}'` : ''}\nTry 'chmod --help' for more information.\n`); return 1; }
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`chmod: cannot access '${f}': No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const r = real(H, q); const n = H.fs[r]; if (!n || n.t === 'l') continue; const u = pw(H, c.user); if (!isRoot(c) && u.uid !== n.u) { c.err(`chmod: changing permissions of '${q === p ? f : q}': Operation not permitted\n`); code = 1; continue; }
      const nm = parseMode(spec, n.m, n.t === 'd'); if (nm == null) { c.err(`chmod: invalid mode: '${spec}'\nTry 'chmod --help' for more information.\n`); return 1; }
      n.m = nm; if (n.acl) n.acl.mask = (nm >> 3) & 7; n.mt = n.mt; } }
  return code;
};
C.chown = (c, args) => {
  const H = c.H; const rec = args.includes('-R'); const a2 = args.filter(a => !/^-[Rvhc]$/.test(a)); const spec = a2[0]; const files = a2.slice(1);
  if (!spec || !files.length) { c.err(`chown: missing operand${spec ? ` after '${spec}'` : ''}\nTry 'chown --help' for more information.\n`); return 1; }
  const m = /^([^:.]*)(?:[:.](.*))?$/.exec(spec); let uid = null, gid = null;
  if (m[1]) { const u = pw(H, m[1]) || (/^\d+$/.test(m[1]) ? { uid: +m[1], gid: +m[1] } : null); if (!u) { c.err(`chown: invalid user: '${spec}'\n`); return 1; } uid = u.uid; if (m[2] === '') gid = u.gid; }
  if (m[2]) { const g = gr(H, m[2]) || (/^\d+$/.test(m[2]) ? { gid: +m[2] } : null); if (!g) { c.err(`chown: invalid group: '${spec}'\n`); return 1; } gid = g.gid; }
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`chown: cannot access '${f}': No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const n = H.fs[real(H, q)]; if (!n) continue; if (!isRoot(c)) { const me = pw(H, c.user); if (uid != null && uid !== n.u || n.u !== me.uid || (gid != null && !gids(H, c.user).includes(gid))) { c.err(`chown: changing ownership of '${q === p ? f : q}': Operation not permitted\n`); code = 1; continue; } } if (uid != null) n.u = uid; if (gid != null) n.g = gid; if (n.t === 'f' && uid != null) n.m &= ~0o6000; } }
  return code;
};
C.chgrp = (c, args) => { const rec = args.includes('-R'); const a2 = args.filter(a => a !== '-R'); if (!gr(c.H, a2[0])) { c.err(`chgrp: invalid group: '${a2[0]}'\n`); return 1; } return C.chown(c, [...(rec ? ['-R'] : []), ':' + a2[0], ...a2.slice(1)]); };
const pstr = v => (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-');
const pparse = s => { if (/^[0-7]$/.test(s)) return +s; let v = 0; for (const ch of s) { if (ch === 'r') v |= 4; else if (ch === 'w') v |= 2; else if (ch === 'x' || ch === 'X') v |= 1; else if (ch !== '-') return null; } return v; };
C.getfacl = (c, args) => {
  const H = c.H; const o = opts(args, '', { omit: 'omit' }); let code = 0; let warned = false;
  for (const f of o.args) { const p = norm(f, c.cwd); const n = node(H, p); if (!n) { c.err(`getfacl: ${f}: No such file or directory\n`); code = 1; continue; }
    if (f.startsWith('/') && !warned) { c.err("getfacl: Removing leading '/' from absolute path names\n"); warned = true; }
    const a = n.acl; const mask = a ? a.mask : null; const eff = v => mask != null && (v & mask) !== v ? `\t#effective:${pstr(v & mask)}` : '';
    const fl = (n.m & 0o4000 ? 's' : '-') + (n.m & 0o2000 ? 's' : '-') + (n.m & 0o1000 ? 't' : '-');
    let s = `# file: ${p.replace(/^\//, '')}\n# owner: ${uname(H, n.u)}\n# group: ${gname(H, n.g)}\n${fl !== '---' ? `# flags: ${fl}\n` : ''}user::${pstr((n.m >> 6) & 7)}\n`;
    if (a) for (const k of Object.keys(a.u || {})) s += `user:${uname(H, +k)}:${pstr(a.u[k])}${eff(a.u[k])}\n`;
    const gobj = a && a.gobj != null ? a.gobj : (n.m >> 3) & 7; s += `group::${pstr(gobj)}${a ? eff(gobj) : ''}\n`;
    if (a) for (const k of Object.keys(a.g || {})) s += `group:${gname(H, +k)}:${pstr(a.g[k])}${eff(a.g[k])}\n`;
    if (a && (Object.keys(a.u || {}).length || Object.keys(a.g || {}).length)) s += `mask::${pstr(mask)}\n`;
    s += `other::${pstr(n.m & 7)}\n`;
    if (a && a.d) { const d = a.d; s += `default:user::${pstr(d.uobj)}\n`; for (const k of Object.keys(d.u || {})) s += `default:user:${uname(H, +k)}:${pstr(d.u[k])}\n`; s += `default:group::${pstr(d.gobj)}\n`; for (const k of Object.keys(d.g || {})) s += `default:group:${gname(H, +k)}:${pstr(d.g[k])}\n`; s += `default:mask::${pstr(d.mask != null ? d.mask : 7)}\ndefault:other::${pstr(d.oobj)}\n`; }
    c.out(s + '\n'); }
  return code;
};
C.setfacl = (c, args) => {
  const H = c.H; const ops = []; const files = []; let rec = false;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-m' || a === '--modify') ops.push(['m', args[++i]]); else if (a === '-x' || a === '--remove') ops.push(['x', args[++i]]); else if (a === '-b' || a === '--remove-all') ops.push(['b']); else if (a === '-k' || a === '--remove-default') ops.push(['k']); else if (a === '-R' || a === '--recursive') rec = true; else if (a === '-d' || a === '--default') ops.push(['D']); else if (/^-[Rdm]+$/.test(a)) { if (a.includes('R')) rec = true; if (a.includes('d')) ops.push(['D']); if (a.includes('m')) ops.push(['m', args[++i]]); } else files.push(a); }
  if (!ops.length || !files.length) { c.err('setfacl 2.3.2 -- set file access control lists\nUsage: setfacl [-bkndRLP] { -m|-M|-x|-X ... } file ...\nTry `setfacl --help\' for more information.\n'); return 2; }
  const dflt = ops.some(o => o[0] === 'D');
  let code = 0;
  for (const f of files) { const p = norm(f, c.cwd); if (!node(H, p)) { c.err(`setfacl: ${f}: No such file or directory\n`); code = 1; continue; }
    for (const q of recurse(H, p, rec)) { const n = H.fs[real(H, q)]; if (!n || n.t === 'l') continue; const me = pw(H, c.user); if (!isRoot(c) && me.uid !== n.u) { c.err(`setfacl: ${q === p ? f : q}: Operation not permitted\n`); code = 1; continue; }
      for (const [k, spec] of ops) {
        if (k === 'b') { if (n.acl) { n.m = (n.m & ~0o070) | ((n.acl.gobj != null ? n.acl.gobj : (n.m >> 3) & 7) << 3); delete n.acl; } continue; }
        if (k === 'k') { if (n.acl) delete n.acl.d; continue; }
        if (k === 'D') continue;
        let pos = 0;
        for (const ent of spec.split(',')) {
          const e = /^(d(?:efault)?:)?(u(?:ser)?|g(?:roup)?|m(?:ask)?|o(?:ther)?):([^:]*)(?::([rwxX\-0-7]*))?$/.exec(ent.trim());
          if (!e || (k === 'm' && e[4] == null && !/^m|^o/.test(e[2]))) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + 1}\n`); return 2; }
          const isD = !!e[1] || dflt; const ty = e[2][0]; let who = e[3]; let perm = e[4] != null ? pparse(e[4]) : (ty === 'm' || ty === 'o') && k === 'm' ? pparse(e[3]) : 0;
          if ((ty === 'm' || ty === 'o') && e[4] == null) who = '';
          if (e[4] && /X/.test(e[4]) && n.t === 'f' && !(n.m & 0o111)) perm &= ~1;
          if (perm == null) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + 1}\n`); return 2; }
          let id = null; if (who) { const obj = ty === 'u' ? pw(H, who) || (/^\d+$/.test(who) ? { uid: +who } : null) : ty === 'g' ? gr(H, who) || (/^\d+$/.test(who) ? { gid: +who } : null) : null; if (!obj) { c.err(`setfacl: Option -${k}: Invalid argument near character ${pos + (e[1] ? e[1].length : 0) + e[2].length + 2}\n`); return 2; } id = ty === 'u' ? obj.uid : obj.gid; }
          if (isD && n.t !== 'd') { if (!c._dWarn) { c.err(`setfacl: ${q}: Only directories can have default ACLs\n`); } c._dWarn = true; continue; }
          n.acl = n.acl || { u: {}, g: {}, gobj: (n.m >> 3) & 7, mask: (n.m >> 3) & 7 };
          let tgt = n.acl;
          if (isD) { n.acl.d = n.acl.d || { u: {}, g: {}, uobj: (n.m >> 6) & 7, gobj: n.acl.gobj, oobj: n.m & 7, mask: null }; tgt = n.acl.d; }
          if (k === 'm') {
            if (ty === 'u' && id != null) tgt.u[id] = perm; else if (ty === 'g' && id != null) tgt.g[id] = perm;
            else if (ty === 'u') { if (isD) tgt.uobj = perm; else n.m = (n.m & ~0o700) | (perm << 6); }
            else if (ty === 'g') tgt.gobj = perm; else if (ty === 'o') { if (isD) tgt.oobj = perm; else n.m = (n.m & ~0o7) | perm; }
            else if (ty === 'm') { tgt.mask = perm; tgt._mset = true; }
          } else { if (ty === 'u' && id != null) delete tgt.u[id]; if (ty === 'g' && id != null) delete tgt.g[id]; }
          pos += ent.length + 1;
        }
        // recalcul du masque (sauf masque explicite)
        const fix = (t, isd) => { if (!t) return; if (t._mset) { delete t._mset; } else t.mask = Object.values(t.u).concat(Object.values(t.g)).reduce((a, b) => a | b, t.gobj); if (!isd) n.m = (n.m & ~0o070) | (t.mask << 3); };
        fix(n.acl, false); if (n.acl.d) fix(n.acl.d, true);
        if (!Object.keys(n.acl.u).length && !Object.keys(n.acl.g).length && !n.acl.d) { n.m = (n.m & ~0o070) | (n.acl.gobj << 3); delete n.acl; }
      } } }
  return code;
};

// ===================================================================== journald
const PRIO = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const logPid = (H, ident) => { const p = (H.procs || []).find(x => x.comm === ident || (x.cmd || '').split(' ')[0].endsWith('/' + ident)); return p ? p.pid : ident === 'sudo' ? H.nextPid++ : H.nextPid - 1; };
function jlog(L, H, ident, msg, prio = 6, o = {}) { if (L.mute) return; H.journal.push({ t: o.t || L.now, ident, pid: o.pid != null ? o.pid : (ident === 'systemd' ? 1 : ident === 'kernel' ? null : logPid(H, ident)), msg, prio, unit: o.unit || null, cat: o.cat || null }); if (H.journal.length > 4000) H.journal.splice(0, H.journal.length - 4000); }
X.jlog = jlog;
const CAT = {
  failed: (u, r) => `Subject: Unit failed\nDefined-By: systemd\nSupport: SUPPORT\n\nThe unit ${u} has entered the 'failed' state with result '${r}'.`,
  startFailed: (u, j) => `Subject: A start job for unit ${u} has failed\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished with a failure.\n\nThe job identifier is ${j} and the job result is failed.`,
  started: (u, j) => `Subject: A start job for unit ${u} has finished successfully\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished successfully.\n\nThe job identifier is ${j}.`,
  exited: (u, s) => `An ExecStart= process belonging to unit ${u} has exited.\n\nThe process' exit code is 'exited' and its exit status is ${s}.`,
};
const jfmt = (H, e, o = {}) => { const head = o.cat ? '' : `${fmt.jr(e.t)} ${H.name} ${e.ident}${e.pid != null ? `[${e.pid}]` : ''}: `; let s = o.cat ? e.msg : head + e.msg; if (o.x && e.cat) s += '\n' + e.cat.replace(/SUPPORT/g, H.os === 'ubuntu' ? 'http://www.ubuntu.com/support' : 'https://www.debian.org/support').split('\n').map(l => '░░ ' + l).join('\n'); return s; };
function parseSince(s, now) {
  if (!s) return null; const d0 = loc(now); const mid = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate()) - TZ;
  if (s === 'today') return mid; if (s === 'yesterday') return mid - 864e5; if (s === 'now') return now; if (s === 'tomorrow') return mid + 864e5;
  let m = /^-?(\d+)\s*(s|sec|second|seconds|m|min|minutes?|h|hours?|d|days?)(\s+ago)?$/.exec(s.trim()); if (m) { const u = m[2][0] === 's' ? 1e3 : m[2][0] === 'm' ? 6e4 : m[2][0] === 'h' ? 36e5 : 864e5; return now - m[1] * u; }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s.trim()); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ;
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim()); if (m) return mid + (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) * 1000;
  return NaN;
}
X.parseSince = parseSince;
function canReadJournal(H, user) { if (user === 'root') return true; const gs = gids(H, user).map(g => gname(H, g)); return gs.includes('adm') || gs.includes('systemd-journal') || gs.includes('wheel'); }
C.journalctl = (c, args) => {
  const H = c.H; let units = [], prio = null, since = null, until = null, n = null, x = false, f = false, e = false, rev = false, grep = null, tags = [], kern = false, cat = false, quiet = false;
  for (let i = 0; i < args.length; i++) { let a = args[i]; const val = () => { if (a.includes('=')) return a.slice(a.indexOf('=') + 1); return args[++i]; };
    if (/^-[a-zA-Z]{2,}$/.test(a) && !/^-[nupStUg]$/.test(a)) { const fl = a.slice(1); let consumed = false; for (const ch of fl) { if (ch === 'x') x = true; else if (ch === 'e') e = true; else if (ch === 'f') f = true; else if (ch === 'r') rev = true; else if (ch === 'k') kern = true; else if (ch === 'q') quiet = true; else if (ch === 'b') {} else if (ch === 'u') { units.push(args[++i]); consumed = true; } else if (ch === 'n') { n = +args[++i]; consumed = true; } else if (ch === 'p') { prio = args[++i]; consumed = true; } } void consumed; continue; }
    if (a === '-u' || a.startsWith('--unit')) units.push(val()); else if (a === '-p' || a.startsWith('--priority')) prio = val(); else if (a === '-S' || a.startsWith('--since')) since = val(); else if (a === '-U' || a.startsWith('--until')) until = val(); else if (a === '-n' || a.startsWith('--lines')) n = +val(); else if (a === '-x' || a === '--catalog') x = true; else if (a === '-e' || a === '--pager-end') e = true; else if (a === '-f' || a === '--follow') f = true; else if (a === '-r' || a === '--reverse') rev = true; else if (a === '-g' || a.startsWith('--grep')) grep = val(); else if (a === '-t' || a.startsWith('--identifier')) tags.push(val()); else if (a === '-k' || a === '--dmesg') kern = true; else if (a === '-b' || a === '--boot' || a === '--no-pager' || a === '--no-hostname' || a === '-a') {} else if (a === '-o') { cat = args[++i] === 'cat'; } else if (a === '-q' || a === '--quiet') quiet = true;
    else if (a === '--disk-usage') { if (!canReadJournal(H, c.user)) { c.err('Hint: You are currently not seeing messages from other users and the system.\n'); } const sz = journalSize(H); c.out(`Archived and active journals take up ${fmt.hsize(sz).replace(/([KMG])$/, '.0$1').replace(/\.(\d)\.0/, '.$1')} in the file system.\n`); return 0; }
    else if (a.startsWith('--vacuum-size') || a.startsWith('--vacuum-time')) { if (!isRoot(c)) { c.err('Failed to vacuum: Permission denied\n'); return 1; } const v = val(); const lim = a.startsWith('--vacuum-size') ? parseSize(v) : null; let freed = 0; const arch = Object.keys(H.fs).filter(k => /^\/var\/log\/journal\/[^/]+\/system@.*\.journal$|user-1000@.*\.journal$/.test(k)).sort(); for (const k of arch) { if (lim != null && journalSize(H) <= lim) break; c.out(`Deleted archived journal ${k} (${fmt.hsize(fsz(H.fs[k]))}).\n`); freed += fsz(H.fs[k]); delete H.fs[k]; } c.out(`Vacuuming done, freed ${fmt.hsize(freed)} of archived journals from /var/log/journal/${H.machineId}.\n`); return 0; }
    else if (a === '--list-boots') { c.out(`IDX BOOT ID                          FIRST ENTRY                 LAST ENTRY\n  0 ${hex(H.name + 'boot', 32)} ${fmt.sys(H.boot)} ${fmt.sys(c.L.now)}\n`); return 0; }
    else if (a === '--verify') { c.out('PASS: /var/log/journal/' + H.machineId + '/system.journal\n'); return 0; }
    else if (a.startsWith('-')) { c.err(`journalctl: unrecognized option '${a}'\n`); return 1; } }
  let E = H.journal.slice();
  const full = canReadJournal(H, c.user);
  if (!full) { const u = pw(H, c.user); E = E.filter(e => e.uid === (u && u.uid)); }
  const ns = units.map(u => /\.(service|timer|socket|target|mount)$/.test(u) ? u : u + '.service');
  if (ns.length) E = E.filter(e => ns.some(u => e.unit === u || (globRe(u).test(e.unit || '') && /[*?]/.test(u))));
  if (kern) E = E.filter(e => e.ident === 'kernel');
  if (tags.length) E = E.filter(e => tags.includes(e.ident));
  if (prio != null) { const pr = s => { const k = PRIO.indexOf(s); return k >= 0 ? k : +s; }; const [a, b] = prio.split('..'); const lo = b != null ? pr(a) : 0, hi = b != null ? pr(b) : pr(a); E = E.filter(e => e.prio >= Math.min(lo, hi) && e.prio <= Math.max(lo, hi)); }
  if (since) { const t = parseSince(since, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${since}\n`); return 1; } E = E.filter(e => e.t >= t); }
  if (until) { const t = parseSince(until, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${until}\n`); return 1; } E = E.filter(e => e.t <= t); }
  if (grep) { const re = new RegExp(grep, /[A-Z]/.test(grep) ? '' : 'i'); E = E.filter(e => re.test(e.msg)); }
  if (n != null) E = E.slice(-n); else if (f) E = E.slice(-10); else if (e) E = E.slice(-1000);
  if (rev) E.reverse();
  c.L.st.journal = (c.L.st.journal || []); c.L.st.journal.push({ host: H.name, units: ns, prio, user: c.user, n: E.length });
  if (!full && !quiet) c.out('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n');
  if (!E.length) { c.out('-- No entries --\n'); return 0; }
  c.out(E.map(en => jfmt(H, en, { x, cat })).join('\n') + '\n');
  if (f) c.err('(simulation : journalctl -f s\'arrête ici. Sur un vrai serveur, il attend les nouvelles lignes jusqu\'à Ctrl+C.)\n');
  return 0;
};
const journalSize = H => Object.keys(H.fs).filter(k => k.startsWith('/var/log/journal/')).reduce((s, k) => s + (H.fs[k].t === 'f' ? fsz(H.fs[k]) : 0), 0);
C.logger = (c, args) => { const o = opts(args, 'tp'); const msg = o.args.join(' ') || (c.inp || '').trim(); const pr = o.v.p ? PRIO.indexOf(o.v.p.split('.').pop()) : 5; jlog(c.L, c.H, o.v.t || c.user, msg, pr < 0 ? 5 : pr, { uid: (pw(c.H, c.user) || {}).uid }); const last = c.H.journal[c.H.journal.length - 1]; last.uid = (pw(c.H, c.user) || {}).uid; return 0; };
C.dmesg = (c) => { if (!isRoot(c)) { c.err('dmesg: read kernel buffer failed: Operation not permitted\n'); return 1; } const E = c.H.journal.filter(e => e.ident === 'kernel'); c.out(E.map(e => `[${lpad(((e.t - c.H.boot) / 1000).toFixed(6), 12)}] ${e.msg}`).join('\n') + '\n'); return 0; };

// ===================================================================== unités systemd
const UNITDIRS = ['/etc/systemd/system', '/run/systemd/system', '/usr/lib/systemd/system'];
const unitName = s => /\.(service|timer|socket|target|mount|path|slice)$/.test(s) ? s : s + '.service';
function unitPath(H, name) { for (const d of UNITDIRS) { const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') { if (n.t === 'l' && n.to === '/dev/null') return null; return p; } const ln = H.fs[p]; if (ln && ln.t === 'l' && ln.to === '/dev/null') return '/dev/null'; } return null; }
function iniParse(txt) { const o = {}; let sec = ''; for (let l of (txt || '').split('\n')) { l = l.trim(); if (!l || l[0] === '#' || l[0] === ';') continue; const m = /^\[(.+)\]$/.exec(l); if (m) { sec = m[1]; o[sec] = o[sec] || {}; continue; } const e = l.indexOf('='); if (e < 0) { (o[sec] = o[sec] || {}).__bad = (o[sec].__bad || []).concat(l); continue; } const k = l.slice(0, e).trim(), v = l.slice(e + 1).trim(); o[sec] = o[sec] || {}; if (o[sec][k] != null && /^(ExecStart|ExecStartPre|ExecStartPost|Environment|OnCalendar|After|Wants|Requires)$/.test(k)) o[sec][k] = [].concat(o[sec][k], v); else o[sec][k] = v; } return o; }
X.iniParse = iniParse;
// contenu effectif d'une unité (fichier + drop-ins)
function unitText(H, name) { const p = unitPath(H, name); if (!p || p === '/dev/null') return null; let t = H.fs[real(H, p)].c || ''; const dd = '/etc/systemd/system/' + name + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/') && k.endsWith('.conf')).sort()) t += '\n' + H.fs[k].c; return t; }
function unitFiles(H) { const s = new Set(); for (const d of UNITDIRS) for (const k of kids(H, d)) if (/\.(service|timer|socket|target)$/.test(k) && H.fs[d + '/' + k].t !== 'd') s.add(k); return [...s].sort(); }
const svcOf = (H, name) => H.svc[name] || (H.svc[name] = { active: 'inactive', sub: 'dead', since: null });
function isEnabled(H, name) {
  const t = unitText(H, name); if (unitPath(H, name) === '/dev/null') return 'masked'; if (t == null) return null;
  const ini = iniParse(t); const wb = ini.Install && ini.Install.WantedBy; if (!wb) { if (/\.socket$|\.timer$/.test(name)) return 'disabled'; return 'static'; }
  for (const tg of [].concat(wb)) for (const w of tg.split(/\s+/)) if (H.fs[`/etc/systemd/system/${w}.wants/${name}`]) return 'enabled';
  return 'disabled';
}
X.isEnabled = isEnabled;
const unitChanged = (H, name) => { const s = H.svc[name]; const t = unitText(H, name); return s && s.loaded != null && t != null && s.loaded !== t; };
const reloadWarn = (c, name) => unitChanged(c.H, name) ? `Warning: The unit file, source configuration file or drop-ins of ${name} changed on disk. Run 'systemctl daemon-reload' to reload units.\n` : '';
const newPid = H => H.nextPid++;
const jobId = L => (L.job = (L.job || 1480) + 1);
function killUnitProcs(H, name) { H.procs = H.procs.filter(p => p.svc !== name); H.held = (H.held || []).filter(h => H.procs.some(p => p.pid === h.pid)); }
// démarrage d'une unité : renvoie { ok, msg? }
function startUnit(L, H, name, o = {}) {
  const t = H.svc[name] && H.svc[name].loaded != null ? H.svc[name].loaded : unitText(H, name);
  const s = svcOf(H, name); if (s.loaded == null) s.loaded = unitText(H, name);
  const ini = iniParse(t); const sv = ini.Service || {}; const desc = (ini.Unit && ini.Unit.Description) || name; const job = jobId(L);
  const sys = (m, p = 6, extra = {}) => jlog(L, H, 'systemd', m, p, Object.assign({ unit: name, pid: 1 }, extra));
  if (/\.timer$/.test(name)) { s.active = 'active'; s.sub = 'waiting'; s.since = L.now; sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) }); return { ok: true }; }
  if (/\.target$/.test(name)) { s.active = 'active'; s.sub = 'active'; s.since = L.now; return { ok: true }; }
  if (s.active === 'active' && !o.restart) return { ok: true };
  sys(`Starting ${name} - ${desc}...`, 6);
  const kind = KINDS[name] || KINDS.generic;
  const r = kind.start(L, H, name, ini, o);
  s.invocation = hex(name + L.now, 32); s.lastStart = L.now; s.result = null;
  if (r.ok) {
    s.active = 'active'; s.sub = r.sub || 'running'; s.since = L.now; s.mainPid = r.pid || null; s.exec = r.exec || null; s.failSince = null;
    sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) });
    if (r.sub === 'dead') { s.active = 'inactive'; sys(`${name}: Deactivated successfully.`, 6); }
    return { ok: true };
  }
  s.active = 'failed'; s.sub = 'failed'; s.since = L.now; s.result = r.result || 'exit-code'; s.mainPid = null; s.exec = r.exec || null; s.failSince = L.now;
  if (r.restarts) { for (let k = 1; k <= 5; k++) { sys(`${name}: Scheduled restart job, restart counter is at ${k}.`, 6); } sys(`${name}: Start request repeated too quickly.`, 4); }
  if (r.code) sys(`${name}: ${r.control ? 'Control process' : 'Main process'} exited, code=exited, status=${r.code}`, r.code.startsWith('0') ? 6 : 5, { cat: CAT.exited(name, r.code) });
  sys(`${name}: Failed with result '${s.result}'.`, 4, { cat: CAT.failed(name, s.result) });
  sys(`Failed to start ${name} - ${desc}.`, 3, { cat: CAT.startFailed(name, job) });
  return { ok: false, control: r.control, result: s.result, silent: r.silent };
}
function stopUnit(L, H, name) { const s = svcOf(H, name); const ini = iniParse(s.loaded || unitText(H, name)); const desc = (ini.Unit && ini.Unit.Description) || name; if (s.active === 'inactive') return; jlog(L, H, 'systemd', `Stopping ${name} - ${desc}...`, 6, { unit: name, pid: 1 }); const k = KINDS[name]; if (k && k.stop) k.stop(L, H, name); killUnitProcs(H, name); s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${name}: Deactivated successfully.`, 6, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `Stopped ${name} - ${desc}.`, 6, { unit: name, pid: 1 }); }
X.startUnit = startUnit; X.stopUnit = stopUnit;
// ports écoutés par d'autres processus
const portBusy = (H, port, except) => H.procs.find(p => p.svc !== except && (p.ports || []).some(x => x.port === port && x.proto === 'tcp'));
const VSZ = { systemd: 22068, 'systemd-journal': 41352, 'systemd-logind': 18592, 'systemd-timesyn': 91024, cron: 6672, sshd: 11804, nginx: 13660, gunicorn: 34120, 'aurora-backup': 7880 };
const vszOf = p => p.vsz && p.vsz !== 20000 ? p.vsz : Math.max(p.rss + 2400, VSZ[p.comm] || p.rss * 2 + 9000); // ancien instantané : vsz 20000 partout
const mkProc = (H, o) => { const p = Object.assign({ pid: newPid(H), ppid: 1, user: 'root', cpu: 0, mem: 0.1, rss: 4000, vsz: null, stat: 'Ss', start: H.L ? H.L.now : 0, tty: '?', nice: 0 }, o); H.procs.push(p); return p; };
X.mkProc = mkProc;
// ---------------------------------------------------------------- comportements des services
const KINDS = {};
X.KINDS = KINDS;
KINDS.generic = {
  start(L, H, name, ini) {
    const sv = ini.Service || {}; const ty = sv.Type || 'simple'; const exs = [].concat(sv.ExecStart || []); if (!exs.length) { jlog(L, H, 'systemd', `${name}: Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
    const user = sv.User || 'root';
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory.replace(/^-/, ''))) { const pid = H.nextPid++; jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Changing to the requested working directory failed: No such file or directory`, 3, { unit: name, pid }); jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Failed at step CHDIR spawning ${exs[0].split(/\s+/)[0]}: No such file or directory`, 3, { unit: name, pid }); return { ok: false, code: '200/CHDIR', restarts: /always|on-failure/.test(sv.Restart || '') }; }
    if (sv.EnvironmentFile) { const ef = sv.EnvironmentFile; if (!ef.startsWith('-') && !node(H, ef)) { jlog(L, H, 'systemd', `${name}: Failed to load environment files: No such file or directory`, 3, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `${name}: Failed to spawn 'start' task: No such file or directory`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; } }
    let code = 0, lastExe = '';
    for (const ex of exs) { const parts = ex.replace(/^[-@+!]+/, '').split(/\s+/); const exe = parts[0]; lastExe = exe; const n = node(H, exe);
      if (!exe.startsWith('/')) { jlog(L, H, 'systemd', `/etc/systemd/system/${name}:${(unitText(H, name) || '').split('\n').findIndex(l => /^ExecStart=/.test(l)) + 1}: Neither a valid executable name nor an absolute path: ${exe}`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
      if (!n || !can(H, user, real(H, exe), 'x')) { const pid = H.nextPid++; jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Unable to locate executable '${exe}': ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Failed at step EXEC spawning ${exe}: ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); return { ok: false, code: '203/EXEC', restarts: /always|on-failure/.test(sv.Restart || '') }; }
      if (H.fs[real(H, exe)].bin) continue;
      // script : exécuté pour de vrai par l'interpréteur
      let out = ''; const pid = H.nextPid++; const ident = basename(exe);
      const ctx = { L, H, S: null, user, cwd: sv.WorkingDirectory || (user === 'root' ? '/' : (pw(H, user) || {}).home || '/'), vars: { HOME: user === 'root' ? '/root' : (pw(H, user) || {}).home, USER: user, PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' }, args: [exe, ...parts.slice(1)], funcs: {}, last: 0, umask: 0o022 };
      const io = { out: t => { out += t; }, err: t => { out += t; } };
      const c = mkc(ctx, io, [exe], {});
      code = runScript(c, real(H, exe), parts.slice(1), exe);
      for (const l of lines(out)) jlog(L, H, ident, l, 6, { unit: name, pid });
      if (code !== 0) return { ok: false, code: `${code}/${code === 1 ? 'FAILURE' : code === 2 ? 'INVALIDARGUMENT' : code === 126 ? 'NOPERMISSION' : code === 127 ? 'NOTINSTALLED' : 'n/a'}`, exec: { pid, exe: ex, code }, result: 'exit-code' };
      L.st.ran = L.st.ran || []; L.st.ran.push({ host: H.name, unit: name, t: L.now, code });
    }
    if (ty === 'oneshot') return { ok: true, sub: sv.RemainAfterExit === 'yes' ? 'exited' : 'dead', exec: { exe: exs[0], code: 0 } };
    const p = mkProc(H, { user, cmd: exs[0], comm: basename(lastExe), svc: name }); return { ok: true, pid: p.pid };
  },
};
const simpleKind = (comm, cmd, extra = {}) => ({ start(L, H, name) { const p = mkProc(H, Object.assign({ cmd, comm, svc: name }, extra)); return { ok: true, pid: p.pid }; } });
KINDS['cron.service'] = simpleKind('cron', '/usr/sbin/cron -f');
KINDS['systemd-journald.service'] = simpleKind('systemd-journal', '/usr/lib/systemd/systemd-journald', { mem: 0.6, rss: 24000 });
KINDS['systemd-logind.service'] = simpleKind('systemd-logind', '/usr/lib/systemd/systemd-logind');
KINDS['systemd-timesyncd.service'] = simpleKind('systemd-timesyn', '/usr/lib/systemd/systemd-timesyncd', { user: 'systemd-timesync' });
KINDS['dbus.service'] = simpleKind('dbus-daemon', '/usr/bin/dbus-daemon --system --address=systemd: --nofork --nopidfile --systemd-activation --syslog-only', { user: 'messagebus' });
KINDS['snmpd.service'] = { start(L, H, name) { const p = mkProc(H, { cmd: '/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux mteTrigger mteTriggerConf -f -p /run/snmpd.pid', comm: 'snmpd', user: 'Debian-snmp', svc: name, ports: [{ proto: 'udp', addr: '0.0.0.0', port: 161 }] }); return { ok: true, pid: p.pid }; } };
KINDS['centengine.service'] = simpleKind('centengine', '/usr/sbin/centengine /etc/centreon-engine/centengine.cfg', { user: 'centreon-engine', mem: 1.4, rss: 56000 });
KINDS['gorgoned.service'] = simpleKind('gorgone-proxy', '/usr/bin/perl /usr/bin/gorgoned --config=/etc/centreon-gorgone/config.yaml --logfile=/var/log/centreon-gorgone/gorgoned.log --severity=error', { user: 'centreon-gorgone', mem: 2.1, rss: 82000 });
KINDS['networking.service'] = { start() { return { ok: true, sub: 'exited' }; } };
KINDS['ufw.service'] = { start() { return { ok: true, sub: 'exited' }; } };
KINDS['logrotate.service'] = { start(L, H, name) { const out = []; const c = mkc({ L, H, S: null, user: 'root', cwd: '/', vars: {}, args: [], funcs: {}, last: 0 }, { out: t => out.push(t), err: t => out.push(t) }, ['logrotate'], {}); const code = C.logrotate(c, ['/etc/logrotate.conf']); for (const l of lines(out.join(''))) jlog(L, H, 'logrotate', l, 3, { unit: name }); return code ? { ok: false, code: '1/FAILURE', result: 'exit-code' } : { ok: true, sub: 'dead' }; } };
KINDS['nftables.service'] = { start(L, H, name) { const r = nftLoadFile(L, H, '/etc/nftables.conf'); if (r.err) { for (const l of lines(r.err)) jlog(L, H, 'nft', l, 3, { unit: name }); return { ok: false, code: '1/FAILURE', control: false, result: 'exit-code' }; } return { ok: true, sub: 'exited' }; }, stop(L, H) { H.nft = null; afterFw(L, H); } };
KINDS['ssh.service'] = {
  start(L, H, name) {
    const t = sshdTest(H); if (t.err) { for (const l of lines(t.err)) jlog(L, H, 'sshd', l, 3, { unit: name }); return { ok: false, code: '255/EXCEPTION', control: true, result: 'exit-code' }; }
    const eff = sshdEff(H); const ports = eff.port.map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: +p }));
    for (const pt of ports) { const b = portBusy(H, pt.port, name); if (b) { jlog(L, H, 'sshd', `error: Bind to port ${pt.port} on 0.0.0.0 failed: Address already in use.`, 3, { unit: name }); jlog(L, H, 'sshd', 'fatal: Cannot bind any address.', 2, { unit: name }); return { ok: false, code: '255/EXCEPTION', result: 'exit-code' }; } }
    const p = mkProc(H, { cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', comm: 'sshd', svc: name, ports, mem: 0.2, rss: 9000 });
    H.sshdRun = clone(eff); ports.forEach(pt => jlog(L, H, 'sshd', `Server listening on 0.0.0.0 port ${pt.port}.`, 6, { unit: name, pid: p.pid })); ports.forEach(pt => jlog(L, H, 'sshd', `Server listening on :: port ${pt.port}.`, 6, { unit: name, pid: p.pid }));
    return { ok: true, pid: p.pid };
  },
  reload(L, H, name) { const t = sshdTest(H); if (t.err) return { ok: false, err: t.err }; H.sshdRun = clone(sshdEff(H)); const p = H.procs.find(x => x.svc === name); jlog(L, H, 'sshd', 'Received SIGHUP; restarting.', 6, { unit: name, pid: p && p.pid }); return { ok: true }; },
};
KINDS['nginx.service'] = {
  start(L, H, name) {
    const t = nginxTest(H); const pre = H.nextPid++;
    if (t.err) { for (const l of t.err) jlog(L, H, 'nginx', l, 3, { unit: name, pid: pre }); jlog(L, H, 'nginx', 'nginx: configuration file /etc/nginx/nginx.conf test failed', 3, { unit: name, pid: pre }); return { ok: false, code: '1/FAILURE', control: true, result: 'exit-code', exec: { pre, fail: true } }; }
    for (const pt of t.listen) { const b = portBusy(H, pt, name); if (b) { const pid = H.nextPid++; for (let k = 0; k < 5; k++) jlog(L, H, 'nginx', `nginx: [emerg] bind() to 0.0.0.0:${pt} failed (98: Address already in use)`, 3, { unit: name, pid }); jlog(L, H, 'nginx', 'nginx: [emerg] still could not bind()', 3, { unit: name, pid }); return { ok: false, code: '1/FAILURE', control: true, result: 'exit-code', exec: { pre, start: pid, fail: true } }; } }
    const ports = t.listen.map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: p })); const st = H.nextPid++;
    const m = mkProc(H, { cmd: 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', comm: 'nginx', svc: name, ports, holds: ['/var/log/nginx/access.log', '/var/log/nginx/error.log'], mem: 0.1, rss: 2100 });
    [1, 2].forEach(() => mkProc(H, { ppid: m.pid, user: 'www-data', cmd: 'nginx: worker process', comm: 'nginx', svc: name, stat: 'S', mem: 0.2, rss: 6800, holds: ['/var/log/nginx/access.log', '/var/log/nginx/error.log'] }));
    return { ok: true, pid: m.pid, exec: { pre, start: st } };
  },
  reload(L, H, name) { const t = nginxTest(H); if (t.err) return { ok: false, err: t.err.join('\n') }; return { ok: true }; },
};
KINDS['aurora-api.service'] = {
  start(L, H, name, ini) {
    const g = KINDS.generic; const sv = ini.Service || {};
    // contrôles systemd (CHDIR, EXEC, EnvironmentFile) communs
    const exe = String([].concat(sv.ExecStart || [''])[0]).split(/\s+/)[0];
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory)) return g.start(L, H, name, ini);
    if (!node(H, exe) || (sv.EnvironmentFile && !node(H, sv.EnvironmentFile.replace(/^-/, '')))) return g.start(L, H, name, ini);
    const env = envFile(H, (sv.EnvironmentFile || '').replace(/^-/, ''));
    const pid = H.nextPid++; const lg = (m, p = 6) => jlog(L, H, 'gunicorn', m, p, { unit: name, pid });
    lg(`[${fmt.isot(L.now)} +0100] [${pid}] [INFO] Starting gunicorn 23.0.0`);
    const port = +(/--bind\s+\S+:(\d+)/.exec([].concat(sv.ExecStart)[0]) || [0, 8080])[1];
    if (portBusy(H, port, name)) { lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Connection in use: ('127.0.0.1', ${port})`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Retrying in 1 second.`, 3); return { ok: false, code: '1/FAILURE', restarts: true }; }
    lg(`[${fmt.isot(L.now)} +0100] [${pid}] [INFO] Listening at: http://127.0.0.1:${port} (${pid})`);
    const dbh = env.DB_HOST || 'db01.aurora-sport.fr'; const res = resolve(L, H, dbh);
    const db = !!res && res.ip === '10.20.10.40';
    if (!res) { lg(`psycopg.OperationalError: [Errno -3] Temporary failure in name resolution: '${dbh}'`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid + 1}] [ERROR] Exception in worker process`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Worker (pid:${pid + 1}) exited with code 3`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Shutting down: Master`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Reason: Worker failed to boot.`, 3); H.nextPid++; return { ok: false, code: '3/NOTIMPLEMENTED', restarts: true }; }
    if (!db) { lg(`psycopg.OperationalError: connection failed: connection to server at "${res.ip}", port 5432 failed: No route to host`, 3); lg('\tIs the server running on that host and accepting TCP/IP connections?', 3); lg(`[${fmt.isot(L.now)} +0100] [${pid + 1}] [ERROR] Exception in worker process`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Worker (pid:${pid + 1}) exited with code 3`, 3); lg(`[${fmt.isot(L.now)} +0100] [${pid}] [ERROR] Reason: Worker failed to boot.`, 3); H.nextPid++; return { ok: false, code: '3/NOTIMPLEMENTED', restarts: true }; }
    const holds = ['/var/log/aurora-api/app.log']; if ((env.LOG_LEVEL || '').toLowerCase() === 'debug') holds.push('/var/log/aurora-api/debug.log');
    for (const h of holds) if (!H.fs[h] && H.fs['/var/log/aurora-api']) H.fs[h] = { t: 'f', m: 0o640, u: (pw(H, 'aurora-api') || { uid: 0 }).uid, g: (gr(H, 'adm') || { gid: 4 }).gid, c: '', mt: L.now };
    H.nextPid--; const m = mkProc(H, { user: 'aurora-api', cmd: `/opt/aurora-api/venv/bin/python3 /opt/aurora-api/venv/bin/gunicorn --workers 3 --bind 127.0.0.1:${port} aurora.wsgi:app`, comm: 'gunicorn', svc: name, ports: [{ proto: 'tcp', addr: '127.0.0.1', port }], holds, mem: 1.9, rss: 76000 });
    [1, 2, 3].forEach(k => mkProc(H, { ppid: m.pid, user: 'aurora-api', cmd: m.cmd, comm: 'gunicorn', svc: name, stat: 'S', holds, mem: 2.4, rss: 96000 }));
    [1, 2, 3].forEach(k => lg(`[${fmt.isot(L.now)} +0100] [${m.pid + k}] [INFO] Booting worker with pid: ${m.pid + k}`));
    return { ok: true, pid: m.pid };
  },
};
const envFile = (H, p) => { const o = {}; const n = p && node(H, p); if (!n) return o; for (const l of lines(n.c || '')) { const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(l); if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, ''); } return o; };

// ===================================================================== systemctl
const DOT = s => s.active === 'active' ? '●' : s.active === 'failed' ? '×' : s.active === 'reloading' ? '↻' : '○';
function upStr(up) { const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); return `${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)}`; }
function tzOff(t) { const y = new Date(t).getUTCFullYear(); const lastSun = m => { const e = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, e.getUTCDate() - e.getUTCDay(), 1); }; return t >= lastSun(2) && t < lastSun(9) ? '+0200' : '+0100'; } // heure d'été de Paris
function dur(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return [d ? d + (d > 1 ? ' days' : ' day') : '', h ? h + 'h' : '', m ? m + 'min' : '', !d && !h && ss ? ss + 's' : ''].filter(Boolean).join(' ') || '0s'; }
function statusText(c, name, withLog = true) {
  const H = c.H, L = c.L; const p = unitPath(H, name);
  if (p === '/dev/null') return `○ ${name}\n     Loaded: masked (Reason: Unit ${name} is masked.)\n     Active: inactive (dead)\n`;
  const t = unitText(H, name); const s = svcOf(H, name); if (s.loaded == null && t != null) s.loaded = t;
  const ini = iniParse(s.loaded || t); const desc = (ini.Unit && ini.Unit.Description) || name; const en = isEnabled(H, name);
  const preset = /^(nginx|ssh|cron|aurora-api|nftables|snmpd|centengine|gorgoned|ufw|logrotate)/.test(name) ? 'enabled' : 'enabled';
  let o = `${DOT(s)} ${name} - ${desc}\n     Loaded: loaded (${p}; ${en}; preset: ${preset})\n`;
  const drop = Object.keys(H.fs).filter(k => k.startsWith('/etc/systemd/system/' + name + '.d/') && k.endsWith('.conf')).map(k => basename(k)); if (drop.length) o += `    Drop-In: /etc/systemd/system/${name}.d\n             └─${drop.join(', ')}\n`;
  const ago = s.since ? `; ${fmt.ago(L.now - s.since)}` : '';
  if (s.active === 'active') o += `     Active: active (${s.sub}) since ${fmt.sys(s.since)}${ago}\n`;
  else if (s.active === 'failed') o += `     Active: failed (Result: ${s.result}) since ${fmt.sys(s.since)}${ago}\n`;
  else o += `     Active: inactive (dead)${s.since ? ` since ${fmt.sys(s.since)}${ago}` : ''}\n`;
  if (/\.timer$/.test(name) && s.active === 'active') { const nx = nextElapse(ini.Timer || {}, L.now); if (nx) o += `    Trigger: ${fmt.sys(nx)}; ${dur(nx - L.now)} left\n`; o += `   Triggers: ● ${(ini.Timer && ini.Timer.Unit) || name.replace(/\.timer$/, '.service')}\n`; }
  if (s.invocation && s.active !== 'inactive') o += ` Invocation: ${s.invocation}\n`;
  if (ini.Unit && ini.Unit.Documentation) o += `       Docs: ${ini.Unit.Documentation}\n`;
  const sv = ini.Service || {};
  if (name === 'nginx.service' && s.exec) { if (s.exec.pre) o += `    Process: ${s.exec.pre} ExecStartPre=/usr/sbin/nginx -t -q -g daemon on; master_process on; (code=exited, status=${s.exec.fail && !s.exec.start ? '1/FAILURE' : '0/SUCCESS'})\n`; if (s.exec.start) o += `    Process: ${s.exec.start} ExecStart=/usr/sbin/nginx -g daemon on; master_process on; (code=exited, status=${s.exec.fail ? '1/FAILURE' : '0/SUCCESS'})\n`; }
  else if (s.exec && s.exec.exe) o += `    Process: ${s.exec.pid || s.mainPid || 0} ExecStart=${s.exec.exe} (code=exited, status=${s.exec.code ? s.exec.code + '/FAILURE' : '0/SUCCESS'})\n`;
  if (s.active === 'active' && s.mainPid) { const ps = H.procs.filter(x => x.svc === name); const mp = H.procs.find(x => x.pid === s.mainPid);
    o += `   Main PID: ${s.mainPid} (${mp ? mp.comm : '?'})\n      Tasks: ${ps.length + (name === 'aurora-api.service' ? 2 : 0)} (limit: 4596)\n     Memory: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024).toFixed(1)}M (peak: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024 * 1.3).toFixed(1)}M)\n        CPU: ${40 + hash(name) % 900}ms\n     CGroup: /system.slice/${name}\n`;
    ps.forEach((x, k) => { o += `             ${k === ps.length - 1 ? '└─' : '├─'}${x.pid} ${/^[^\s/]+:/.test(x.cmd) ? `"${x.cmd}"` : x.cmd}\n`; }); }
  else if (s.active === 'failed') o += `        CPU: ${12 + hash(name) % 40}ms\n`;
  if (withLog) { const E = H.journal.filter(e => e.unit === name).slice(-10); if (E.length && canReadJournal(H, c.user)) o += '\n' + E.map(e => jfmt(H, e)).join('\n') + '\n'; }
  return o;
}
X.statusText = statusText;
function listUnits(c, args) {
  const H = c.H; const failed = args.includes('--failed') || args.includes('--state=failed'); const typ = (args.find(a => a.startsWith('--type=')) || '').slice(7) || (args.includes('-t') ? args[args.indexOf('-t') + 1] : '');
  let names = unitFiles(H).filter(n => !/@\.service$/.test(n)); names = names.filter(n => !typ || n.endsWith('.' + typ));
  let rows = names.map(n => { const s = svcOf(H, n); const ini = iniParse(s.loaded || unitText(H, n)); return { n, load: 'loaded', act: s.active, sub: s.sub, desc: (ini.Unit && ini.Unit.Description) || n }; });
  if (failed) rows = rows.filter(r => r.act === 'failed'); else if (!args.includes('--all') && !args.includes('-a')) rows = rows.filter(r => r.act !== 'inactive');
  const w = Math.max(10, ...rows.map(r => r.n.length + 2));
  let o = `  ${pad('UNIT', w)} LOAD   ACTIVE SUB     DESCRIPTION\n`;
  for (const r of rows) o += `${r.act === 'failed' ? '●' : ' '} ${pad(r.n, w)} ${pad(r.load, 6)} ${pad(r.act, 6)} ${pad(r.sub, 7)} ${r.desc}\n`;
  o += `\nLegend: LOAD   → Reflects whether the unit definition was properly loaded.\n        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n        SUB    → The low-level unit activation state, values depend on unit type.\n\n${rows.length} loaded units listed.${failed ? '' : ' Pass --all to see loaded but inactive units, too.'}\nTo show all installed unit files use 'systemctl list-unit-files'.\n`;
  if (!rows.length && failed) o = `  UNIT LOAD ACTIVE SUB DESCRIPTION\n\n0 loaded units listed.\n`;
  return o;
}
C.systemctl = (c, args) => {
  const H = c.H, L = c.L; const flags = args.filter(a => a.startsWith('-')); let rest = args.filter(a => !a.startsWith('-'));
  if (args.includes('-t')) { const v = args[args.indexOf('-t') + 1]; rest = rest.filter(x => x !== v); }
  const verb = rest[0] || 'list-units'; const units = rest.slice(1).map(unitName); const now = flags.includes('--now'); const quiet = flags.includes('-q') || flags.includes('--quiet');
  const priv = ['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'daemon-reload', 'mask', 'unmask', 'reset-failed', 'try-restart', 'reload-or-restart', 'kill', 'edit', 'set-default', 'reboot', 'poweroff'];
  if (priv.includes(verb) && !isRoot(c)) { if (verb === 'daemon-reload') { c.err('Failed to reload daemon: Interactive authentication required.\n'); return 1; } if (verb === 'enable' || verb === 'disable') { c.err(`Failed to ${verb} unit: Interactive authentication required.\n`); return 1; } c.err(`Failed to ${verb.replace(/-/g, ' ')} ${units[0] || ''}: Interactive authentication required.\nSee system logs and 'systemctl status ${units[0] || ''}' for details.\n`); return 1; }
  const exists = u => unitText(H, u) != null || unitPath(H, u) === '/dev/null';
  L.st.sysctl = L.st.sysctl || []; L.st.sysctl.push({ host: H.name, verb, units, user: c.user });
  switch (verb) {
    case 'status': { if (!units.length) { const f = unitFiles(H).filter(n => svcOf(H, n).active === 'failed').length; c.out(`● ${H.name}\n    State: ${f ? 'degraded' : 'running'}\n    Units: ${unitFiles(H).length} loaded (incl. loaded aliases)\n     Jobs: 0 queued\n   Failed: ${f} units\n    Since: ${fmt.sys(H.boot)}; ${fmt.ago(L.now - H.boot)}\n  systemd: 257.9-1~deb13u1\n   CGroup: /\n`); return 0; }
      let code = 0; units.forEach((u, k) => { if (!exists(u)) { c.err(`Unit ${u} could not be found.\n`); code = 4; return; } c.out((k ? '\n' : '') + reloadWarn(c, u) + statusText(c, u)); const s = svcOf(H, u); if (s.active !== 'active') code = 3; }); return code; }
    case 'start': case 'restart': case 'try-restart': case 'reload-or-restart': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb === 'start' ? 'start' : 'restart'} ${u}: Unit ${u} not found.\n`); code = 5; continue; } if (unitPath(H, u) === '/dev/null') { c.err(`Failed to ${verb} ${u}: Unit ${u} is masked.\n`); code = 1; continue; }
        c.out(reloadWarn(c, u)); const s = svcOf(H, u); if (verb === 'try-restart' && s.active !== 'active') continue;
        if (verb !== 'start' && s.active === 'active') stopUnit(L, H, u); else if (s.active === 'failed') killUnitProcs(H, u);
        const r = startUnit(L, H, u, { restart: verb !== 'start' }); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
        if (!r.ok) { if (r.result === 'resources') { c.err(`Job for ${u} failed because of unavailable resources or another system error.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (r.control) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (/oneshot/.test((iniParse(unitText(H, u)).Service || {}).Type || '')) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } }
        afterFw(L, H);
      }
      return code; }
    case 'stop': { for (const u of units) { if (!exists(u)) { c.err(`Failed to stop ${u}: Unit ${u} not loaded.\n`); return 5; } c.out(reloadWarn(c, u)); stopUnit(L, H, u); afterFw(L, H); } return 0; }
    case 'reload': { for (const u of units) { const s = svcOf(H, u); if (s.active !== 'active') { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const k = KINDS[u]; if (!k || !k.reload) { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const r = k.reload(L, H, u); const desc = (iniParse(s.loaded).Unit || {}).Description || u; jlog(L, H, 'systemd', `Reloading ${u} - ${desc}...`, 6, { unit: u, pid: 1 }); if (!r.ok) { for (const l of lines(r.err)) jlog(L, H, u.split('.')[0] === 'ssh' ? 'sshd' : 'nginx', l, 3, { unit: u }); jlog(L, H, 'systemd', `${u}: Control process exited, code=exited, status=${u === 'ssh.service' ? '255/EXCEPTION' : '1/FAILURE'}`, 5, { unit: u, pid: 1 }); jlog(L, H, 'systemd', `Reload failed for ${u} - ${desc}.`, 3, { unit: u, pid: 1 }); c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); return 1; } jlog(L, H, 'systemd', `Reloaded ${u} - ${desc}.`, 6, { unit: u, pid: 1 }); L.st.reloads = (L.st.reloads || []).concat({ host: H.name, unit: u, t: L.now }); } return 0; }
    case 'enable': case 'disable': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb} unit: Unit ${u} does not exist\n`); code = 1; continue; } const ini = iniParse(unitText(H, u)); const wb = ini.Install && ini.Install.WantedBy;
        if (!wb) { c.out(`The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=,\nAlso=, or Alias= settings in the [Install] section, and DefaultInstance= for\ntemplate units). This means they are not meant to be enabled or disabled using systemctl.\n \nPossible reasons for having these kinds of units are:\n• A unit may be statically enabled by being symlinked from another unit's\n  .wants/, .requires/, or .upholds/ directory.\n• A unit's purpose may be to act as a helper for some other unit which has\n  a requirement dependency on it.\n• A unit may be started when needed via activation (socket, path, timer,\n  D-Bus, udev, scripted systemctl call, ...).\n• In case of template units, the unit is meant to be enabled with some\n  instance name specified.\n`); continue; }
        const sysv = H.fs['/etc/init.d/' + u.replace(/\.service$/, '')];
        if (sysv) c.out(`Synchronizing state of ${u} with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install ${verb} ${u.replace(/\.service$/, '')}\n`);
        for (const tg of String(wb).split(/\s+/)) { const lp = `/etc/systemd/system/${tg}.wants/${u}`; const src = unitPath(H, u);
          if (verb === 'enable') { if (!H.fs[`/etc/systemd/system/${tg}.wants`]) H.fs[`/etc/systemd/system/${tg}.wants`] = { t: 'd', m: 0o755, u: 0, g: 0, mt: L.now }; if (!H.fs[lp]) { H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: src, mt: L.now }; c.err(`Created symlink '${lp}' → '${src}'.\n`); } }
          else if (H.fs[lp]) { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } }
        if (now) { if (verb === 'enable') { const r = startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; }); if (!r.ok) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } } else stopUnit(L, H, u); afterFw(L, H); }
      }
      return code; }
    case 'is-active': { let code = 0; for (const u of units) { const s = exists(u) ? svcOf(H, u) : { active: 'inactive' }; if (!quiet) c.out(s.active + '\n'); if (s.active !== 'active') code = 3; } return code; }
    case 'is-failed': { let code = 1; for (const u of units) { const s = svcOf(H, u); if (!quiet) c.out((s.active === 'failed' ? 'failed' : s.active) + '\n'); if (s.active === 'failed') code = 0; } return code; }
    case 'is-enabled': { let code = 0; for (const u of units) { const e = isEnabled(H, u); if (e == null) { c.err(`Failed to get unit file state for ${u}: No such file or directory\n`); code = 1; continue; } if (!quiet) c.out(e + '\n'); if (e !== 'enabled' && e !== 'static') code = 1; } return code; }
    case 'list-units': return (c.out(listUnits(c, args)), 0);
    case 'list-unit-files': { const names = unitFiles(H).filter(n => !units.length || globRe(units[0]).test(n) || n === units[0]); const w = Math.max(...names.map(n => n.length)) + 1; c.out(`${pad('UNIT FILE', w)} STATE    PRESET\n` + names.map(n => `${pad(n, w)} ${pad(isEnabled(H, n), 8)} ${/\.target$/.test(n) ? '-' : 'enabled'}`).join('\n') + `\n\n${names.length} unit files listed.\n`); return 0; }
    case 'list-timers': { const ts = unitFiles(H).filter(n => n.endsWith('.timer') && svcOf(H, n).active === 'active'); const rows = ts.map(n => { const ini = iniParse(svcOf(H, n).loaded || unitText(H, n)); const nx = nextElapse(ini.Timer || {}, L.now); const last = (L.st.ran || []).filter(r => r.host === H.name && r.unit === ((ini.Timer && ini.Timer.Unit) || n.replace('.timer', '.service'))).slice(-1)[0]; return [nx ? fmt.sys(nx) : '-', nx ? dur(nx - L.now) : '-', last ? fmt.sys(last.t) : '-', last ? dur(L.now - last.t) + ' ago' : '-', n, (ini.Timer && ini.Timer.Unit) || n.replace('.timer', '.service'), nx || 9e15]; }).sort((a, b) => a[6] - b[6]);
      const hd = ['NEXT', 'LEFT', 'LAST', 'PASSED', 'UNIT', 'ACTIVATES']; const w = hd.map((h, k) => Math.max(h.length, ...rows.map(r => String(r[k]).length)));
      c.out([hd, ...rows].map(r => r.slice(0, 6).map((x, k) => pad(x, w[k])).join(' ').trimEnd()).join('\n') + `\n\n${rows.length} timers listed.\nPass --all to see loaded but inactive timers, too.\n`); return 0; }
    case 'daemon-reload': { for (const n of unitFiles(H)) { const s = H.svc[n]; if (s) s.loaded = unitText(H, n); } jlog(L, H, 'systemd', 'Reloading requested from client PID ' + (H.nextPid++) + ' (\'systemctl\') (unit session-3.scope)...', 6); jlog(L, H, 'systemd', 'Reloading...', 6); jlog(L, H, 'systemd', `Reloading finished in ${80 + hash(String(L.now)) % 120} ms.`, 6); L.st.dreload = (L.st.dreload || 0) + 1; return 0; }
    case 'cat': { for (const u of units) { const p = unitPath(H, u); if (!p) { c.err(`No files found for ${u}.\n`); return 1; } c.out(`# ${p}\n${H.fs[real(H, p)].c}`); const dd = '/etc/systemd/system/' + u + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/')).sort()) c.out(`\n# ${k}\n${H.fs[k].c}`); } return 0; }
    case 'show': { const pi = args.indexOf('-p'); const prop = pi >= 0 ? args[pi + 1] : (args.find(a => a.startsWith('--property=')) || '').slice(11); const u = units.find(x => x !== unitName(prop)) || units[0]; const s = svcOf(H, u); const ini = iniParse(unitText(H, u)); const P = { ActiveState: s.active, SubState: s.sub, MainPID: s.mainPid || 0, UnitFileState: isEnabled(H, u), Restart: (ini.Service || {}).Restart || 'no', User: (ini.Service || {}).User || '', ExecMainStatus: s.active === 'failed' ? 1 : 0, Result: s.result || 'success', Description: (ini.Unit || {}).Description || u, FragmentPath: unitPath(H, u) }; const ks = prop ? prop.split(',') : Object.keys(P); c.out(ks.map(k => args.includes('--value') ? String(P[k]) : `${k}=${P[k] != null ? P[k] : ''}`).join('\n') + '\n'); return 0; }
    case 'mask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/dev/null', mt: L.now }; c.err(`Created symlink '${lp}' → '/dev/null'.\n`); } return 0; }
    case 'unmask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; if (H.fs[lp] && H.fs[lp].to === '/dev/null') { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } } return 0; }
    case 'reset-failed': { for (const u of (units.length ? units : unitFiles(H))) { const s = svcOf(H, u); if (s.active === 'failed') { s.active = 'inactive'; s.sub = 'dead'; } } return 0; }
    case 'edit': { c.err(`(simulation) systemctl edit ouvre un éditeur. Crée plutôt le fichier de surcharge à la main :\n  mkdir -p /etc/systemd/system/${units[0] || 'nom.service'}.d\n  cat > /etc/systemd/system/${units[0] || 'nom.service'}.d/override.conf <<'EOF'\n  [Service]\n  …\n  EOF\n  systemctl daemon-reload\n`); return 1; }
    case 'kill': { for (const u of units) killUnitProcs(H, u); return 0; }
    case 'reboot': case 'poweroff': c.err('(simulation) Pas de redémarrage ici : sur un vrai serveur, tu perdrais ta session SSH.\n'); return 1;
    case 'get-default': c.out('graphical.target\n'.replace('graphical', 'multi-user')); return 0;
    case 'list-dependencies': c.out(`${units[0] || 'default.target'}\n● ├─system.slice\n● └─sysinit.target\n`); return 0;
  }
  c.err(`Unknown command verb '${verb}', did you mean '${['status', 'start', 'stop', 'restart', 'enable', 'disable'].sort((a, b) => lev(a, verb) - lev(b, verb))[0]}'?\n`); return 1;
};
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
C.service = (c, a) => C.systemctl(c, [a[1] || 'status', a[0]]);

// ===================================================================== calendrier systemd (OnCalendar) et cron
function calParse(spec) {
  spec = String(spec).trim();
  const alias = { minutely: '*-*-* *:*:00', hourly: '*-*-* *:00:00', daily: '*-*-* 00:00:00', weekly: 'Mon *-*-* 00:00:00', monthly: '*-*-01 00:00:00', yearly: '*-01-01 00:00:00', annually: '*-01-01 00:00:00' };
  if (alias[spec]) spec = alias[spec];
  let m = /^(?:((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:\.\.(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))?(?:,(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun))*)\s+)?(?:(\*|\d{4})-(\*|\d{1,2})-(\*|\d{1,2})\s+)?(\*|\d{1,2}(?:\/\d+)?):(\*|\d{1,2}(?:\/\d+)?)(?::(\*|\d{1,2}))?$/.exec(spec);
  if (!m) return null;
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; let days = null;
  if (m[1]) { days = new Set(); for (const part of m[1].split(',')) { const [a, b] = part.split('..'); const ia = D.indexOf(a), ib = b ? D.indexOf(b) : ia; for (let k = ia; ; k = (k + 1) % 7) { days.add(k); if (k === ib) break; } } }
  const f = (s, mx) => s === '*' || s == null ? null : /\//.test(s) ? { step: +s.split('/')[1], start: +s.split('/')[0] } : +s;
  const norm2 = { days, y: m[2] && m[2] !== '*' ? +m[2] : null, mo: f(m[3]), d: f(m[4]), h: f(m[5]), mi: f(m[6]), s: m[7] != null ? (m[7] === '*' ? null : +m[7]) : 0 };
  return norm2;
}
const calMatch = (c, t) => { const d = loc(t); const ok = (v, x) => v == null || (typeof v === 'object' ? x >= v.start && (x - v.start) % v.step === 0 : v === x); return (!c.days || c.days.has(d.getUTCDay())) && (c.y == null || c.y === d.getUTCFullYear()) && ok(c.mo, d.getUTCMonth() + 1) && ok(c.d, d.getUTCDate()) && ok(c.h, d.getUTCHours()) && ok(c.mi, d.getUTCMinutes()) && (c.s == null || c.s === d.getUTCSeconds()); };
function calNext(spec, from) { const c = calParse(spec); if (!c) return null; let t = Math.floor(from / 60000) * 60000 + 60000; for (let k = 0; k < 60 * 24 * 400; k++, t += 60000) if (calMatch(Object.assign({}, c, { s: null }), t)) return t + (c.s || 0) * 1000; return null; }
function nextElapse(timer, from) { const cs = [].concat(timer.OnCalendar || []); let best = null; for (const s of cs) { const n = calNext(s, from); if (n && (!best || n < best)) best = n; } if (!cs.length && timer.OnBootSec) return null; return best; }
X.cal = { calParse, calNext, nextElapse };
const calNorm = c => `${c.days ? [...c.days].map(k => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][k]).join(',') + ' ' : ''}${c.y == null ? '*' : c.y}-${c.mo == null ? '*' : p2(c.mo)}-${c.d == null ? '*' : p2(c.d)} ${c.h == null ? '*' : typeof c.h === 'object' ? p2(c.h.start) + '/' + c.h.step : p2(c.h)}:${c.mi == null ? '*' : typeof c.mi === 'object' ? p2(c.mi.start) + '/' + c.mi.step : p2(c.mi)}:${c.s == null ? '*' : p2(c.s)}`;
C['systemd-analyze'] = (c, args) => {
  if (args[0] === 'calendar') { const sp = args.slice(1).filter(a => !a.startsWith('--')); const it = +((args.find(a => a.startsWith('--iterations=')) || '=1').split('=')[1]); let code = 0; for (const s of sp) { const p = calParse(s); if (!p) { c.err(`Failed to parse calendar specification '${s}': Invalid argument\n`); code = 1; continue; } let t = c.L.now; c.out(`  Original form: ${s}\nNormalized form: ${calNorm(p)}\n`); for (let k = 0; k < it; k++) { t = calNext(s, t); c.out(`${k ? `       Iter. #${k + 1}` : '    Next elapse'}: ${fmt.sys(t)}\n${k ? '' : `       (in UTC): ${fmt.sys(t - TZ).replace(' CET', ' UTC')}\n       From now: ${dur(t - c.L.now)} left\n`}`); } } return code; }
  if (args[0] === 'verify') { let code = 0; for (const f of args.slice(1)) { const r = readFile(c, f); if (r.err) { c.err(`Failed to prepare filename ${f}: ${r.err}\n`); code = 1; continue; } const ini = iniParse(r.c); const sv = ini.Service; if (sv) { for (const e of [].concat(sv.ExecStart || [])) { const exe = e.replace(/^[-@+!]+/, '').split(/\s+/)[0]; if (!exe.startsWith('/')) { c.err(`${f}:${r.c.split('\n').findIndex(l => l.startsWith('ExecStart')) + 1}: Neither a valid executable name nor an absolute path: ${exe}\n`); code = 1; } else if (!node(c.H, exe)) { c.err(`${basename(f)}: Command ${exe} is not executable: No such file or directory\n`); code = 1; } } } if (ini.Timer && ini.Timer.OnCalendar && !calParse([].concat(ini.Timer.OnCalendar)[0])) { c.err(`${f}: Failed to parse calendar specification, ignoring: ${ini.Timer.OnCalendar}\n`); code = 1; } for (const sec in ini) if (ini[sec].__bad) { c.err(`${f}: Missing '=', ignoring line.\n`); code = 1; } } return code; }
  c.out(`Startup finished in 2.104s (kernel) + 6.871s (userspace) = 8.975s\nmulti-user.target reached after 6.802s in userspace.\n`); return 0;
};

Object.assign(X._, {CAT, KINDS, calNext, dur, iniParse, isEnabled, isRoot, jlog, killUnitProcs, mkHome, mkProc, newPid, parseSince,
  startUnit, stopUnit, svcOf, tzOff, unitChanged, unitFiles, unitName, unitText, upStr, vszOf });
})(typeof window !== 'undefined' ? window : globalThis);
