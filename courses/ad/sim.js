(function (G) {
  'use strict';
  const A = (G.AurAD = {});
  A.views = [
    'Plan de changement',
    'Utilisateurs et ordinateurs Active Directory',
    'Gestion de stratégie de groupe',
    'Délégations de l’annuaire',
    'Autorité de certification',
    'Abonnements (Observateur d’événements)',
    'Microsoft Entra Cloud Sync',
    'Applications métier',
    'Analyse des chemins d’attaque',
    'Événements transférés',
    'Journal de sécurité',
    'Annuaire RH',
    'Windows LAPS',
    'DNS',
    'Rapports',
  ];
  A.base = 'ad.aurora.local/#';
  A.dn = 'DC=aurora,DC=local';
  A.groups = {
    'Domain Admins': ['adm-ql01', 'Secours', 'Support'],
    Support: ['lea', 'hugo', 'thomas'],
    'Protected Users': [],
    'Reset-Boutique': [],
    'Groupe-Recette': [],
    'Lecture-LAPS': ['Support'],
    'Ops-T0': ['adm-ql01'],
    'Ops-T1': ['sofiane'],
    'Ops-T2': ['lea', 'hugo'],
  };
  A.people = {
    'adm-ql01': ['Quentin', 'Administration', true],
    Secours: ['Compte de secours', 'Coffre', true],
    thomas: ['Thomas', 'Commerce', true],
    lea: ['Léa', 'Support', true],
    hugo: ['Hugo', 'Support', true],
    sofiane: ['Sofiane', 'Serveurs', true],
    ondalis: ['Ondalis', 'Prestataires', true],
    'svc-vente': ['Export historique', 'Services', true],
    'svc-sync': ['Ancien connecteur', 'Services', true],
  };
  A.hosts = [
    ['SRV-AD01', 'Contrôleurs', '0', 'KDC · DNS · catalogue global'],
    ['SRV-AD02', 'Contrôleurs', '0', 'DNS · réplica'],
    ['PAW-01', 'Administration', '0', 'Poste isolé de Quentin'],
    ['SRV-SYNC01', 'Administration', '0', 'Synchronisation'],
    ['SRV-CA01', 'Administration', '0', 'Autorité émettrice'],
    ['SRV-NPS01', 'Serveurs', '1', 'Accès réseau'],
    ['SRV-FICHIERS01', 'Serveurs', '1', 'Partages SMB'],
    ['SRV-VENTE01', 'Serveurs', '1', 'Billetterie'],
    ['PC-LEA', 'Postes', '2', 'Assistance'],
    ['PC-TEST', 'Pilote', '2', 'Recette des stratégies'],
    ['CAISSE-01', 'Boutique', '2', 'Paiement'],
  ];
  A.members = function members(L, name, seen = []) {
    if (seen.includes(name)) return [];
    if (!Object.hasOwn(L.groups, name)) return [name];
    return [...new Set(L.groups[name].flatMap((x) => members(L, x, seen.concat(name))))];
  };
  A.edges = (L) => {
    const e = [];
    for (const [g, m] of Object.entries(L.groups))
      for (const x of m) e.push([x, 'membre de', g]);
    const v = L.v;
    if (v.acl === 'Full') e.push(['Support', 'contrôle', 'Ops-T0']);
    if (v.link === 'Edit') e.push(['Support', 'modifie', 'GPO-DC']);
    if (v.session === 'Open') e.push(['PC-LEA', 'session observée', 'adm-ql01']);
    if (v.deploy === 'All') e.push(['Ops-T1', 'administre', 'SRV-SYNC01']);
    if (v.caedit === 'Support') e.push(['Support', 'modifie', 'Modele-Admin']);
    if (v.agent === 'Shared') e.push(['Ops-T1', 'administre', 'Agent-AD']);
    for (const x of [
      'Domain Admins',
      'Ops-T0',
      'GPO-DC',
      'SRV-SYNC01',
      'Agent-AD',
      'Modele-Admin',
    ])
      e.push([x, 'périmètre', 'Tier 0']);
    return e;
  };
  A.paths = (L) => {
    const edges = A.edges(L),
      out = [];
    function walk(n, p, seen) {
      if (n === 'Tier 0') {
        out.push(p);
        return;
      }
      for (const e of edges)
        if (e[0] === n && !seen.includes(e[2]))
          walk(e[2], p.concat([e]), seen.concat(e[2]));
    }
    for (const n of A.graphSources) walk(n, [], [n]);
    return out;
  };
  A.record = (L, target, before, after, event = 'Aurora') => {
    L.ev.push({
      Sequence: ++L.rev,
      Event: event,
      Actor: 'adm-ql01',
      Target: target,
      Before: before,
      After: after,
    });
  };
  A.lookup = (obj, x) =>
    Object.keys(obj).find((k) => k.toLowerCase() === String(x).toLowerCase());
  A.member = (L, g, x, add) => {
    const group = A.lookup(L.groups, g),
      id =
        A.lookup(L.people, x) ||
        A.lookup(L.groups, x) ||
        A.lookup(A.staff, x) ||
        A.hosts.find((h) => A.same(h[0], x))?.[0];
    if (!group || !id)
      throw Error('Objet AD introuvable. Vérifie le nom du groupe et du membre.');
    const m = L.groups[group];
    if (add && L.groups[id]) {
      const visited = new Set();
      const reaches = (n) => {
        if (visited.has(n)) return false;
        visited.add(n);
        return n === group || (L.groups[n] || []).some(reaches);
      };
      if (reaches(id)) throw Error('Imbrication circulaire refusée par Aurora.');
    }
    if (m.includes(id) === add) return;
    if (group === 'Domain Admins' && !add && ['Secours', 'adm-ql01'].includes(id))
      throw Error('Garde-fou du labo : conserve les deux accès de reprise.');
    if (add) m.push(id);
    else m.splice(m.indexOf(id), 1);
    A.record(L, group, add ? '—' : id, add ? id : '—', add ? 4728 : 4729);
  };
  A.set = (L, key, value) => {
    const r = A.rules.find((x) => x.key.toLowerCase() === String(key).toLowerCase());
    if (!r) throw Error('Paramètre Aurora inconnu. Consulte Get-AuroraControl.');
    const val = r.options.find((x) => x.toLowerCase() === String(value).toLowerCase());
    if (!val) throw Error('Valeurs possibles : ' + r.options.join(', '));
    const old = A.value(L, r);
    if (r.key === 'preview' && val === 'Approved' && L.cloud) {
      const plan = A.syncPlan(L);
      requireThat(!plan.issues.length, plan.issues.join(' '));
      if (old !== val || !L.cloud.review) {
        L.cloud.review = plan.summary;
        L.cloud.runs.push({ Sequence: L.rev + 1, Mode: 'Preview', ...plan.summary });
        if (old === val) A.record(L, 'Cloud Sync', '—', 'Nouvelle prévisualisation');
      }
    }
    if (old === val) return;
    if (r.key === 'preview' && val === 'Approved' && r.needs.some((k) => !A.good(L, k)))
      throw Error(
        'Revue impossible avant validation du périmètre, de l’ancre, de l’agent et du compte.',
      );
    if (r.key === 'retire' && val === 'Disabled' && !A.ready(L, A.byKey.preview))
      throw Error('Valide la prévisualisation avant de suspendre le connecteur.');
    if (L.cloud && ['agent', 'scope', 'anchor', 'identity'].includes(r.key)) {
      L.cloud.review = null;
      if (L.v.preview === 'Approved') A.set(L, 'preview', 'Pending');
    }
    if (L.ca && ['subject', 'enroll', 'caedit', 'eku'].includes(r.key))
      L.ca.templates[0].Version++;
    if (L.policy && r.key === 'laps')
      L.policy.links = L.policy.links.filter((x) => x.DisplayName !== 'Windows-LAPS');
    if (r.group) return A.member(L, r.group, r.user, val === 'Present');
    if (r.account) L.people[r.account][2] = val === 'Enabled';
    else L.v[r.key] = val;
    if (r.key === 'service') L.people['svc-vente'][2] = val !== 'gMSA';
    if (L.policy && ['laps', 'encrypt', 'reader'].includes(r.key)) {
      if (r.key !== 'laps' || val !== 'Off') A.seedLapsPolicy(L, r.key);
      if (r.key === 'reader') A.setOpsLapsRead(L, val === 'Ops-T2');
    }
    A.record(
      L,
      r.key,
      old,
      val,
      r.account ? (val === 'Enabled' ? 4722 : 4725) : 'Aurora',
    );
  };
  A.value = (L, r) =>
    r.group
      ? L.groups[r.group].includes(r.user)
        ? 'Present'
        : 'Absent'
      : r.account
        ? L.people[r.account][2]
          ? 'Enabled'
          : 'Disabled'
        : L.v[r.key];
  A.good = (L, k) => {
    const r = A.byKey[k];
    return A.value(L, r) === r.goal;
  };
  A.ready = (L, r) => A.good(L, r.key) && r.needs.every((k) => A.good(L, k));
  A.evaluate = (L, r) => ({
    Name: r.key,
    Target: r.label,
    Value: A.value(L, r),
    Effective: A.ready(L, r),
    Missing: r.needs.filter((k) => !A.good(L, k)).join(', '),
  });
  A.health = (L) => {
    const v = L.v,
      has = (g, x) => A.members(L, g).includes(x);
    return {
      direction:
        has('Domain Admins', 'adm-ql01') &&
        has('Domain Admins', 'Secours') &&
        !has('Protected Users', 'Secours') &&
        L.people.Secours[2] &&
        L.people['adm-ql01'][2] &&
        A.members(L, 'Domain Admins').length === 2,
      support:
        ['lea', 'hugo'].every((x) => L.people[x][2] && has('Support', x)) &&
        !has('Support', 'thomas') &&
        L.people.thomas[2],
      delegation:
        ['lea', 'hugo'].every((x) => has('Reset-Boutique', x)) &&
        !has('Reset-Boutique', 'thomas') &&
        v.inherit === 'Boutique' &&
        !L.directoryState.delegations.some(
          (ace) =>
            ace.Right === 'ResetPassword' &&
            ace.Target !== 'Boutique' &&
            A.members(L, ace.Trustee).some((x) => has('Support', x)),
        ),
      rotation:
        v.schema === 'Ready' &&
        v.write === 'Self' &&
        v.laps === 'Pilote' &&
        v.encrypt === 'On' &&
        v.reader === 'Ops-T2' &&
        A.members(L, 'Lecture-LAPS').length === 0 &&
        ['lea', 'hugo'].every((x) => has('Ops-T2', x)) &&
        !has('Ops-T2', 'thomas') &&
        A.lapsStatus(L, 'PC-TEST').ready,
      caisse: v.ntlm !== 'BlockAll' && v.firewall !== 'DenyAll' && v.legacy !== 'Stop',
      admin:
        has('Protected Users', 'adm-ql01') &&
        v.aes === 'Verified' &&
        v.logon === 'PAW' &&
        v.session === 'Closed' &&
        A.gpoActive(L, 'PC-LEA', 'Aurora-logon'),
      archive:
        v.audit === 'Both' &&
        v.sacl === 'Groups' &&
        v.forward === 'TwoDC' &&
        v.store === 'Append' &&
        ['SRV-AD01', 'SRV-AD02'].every((dc) => A.gpoActive(L, dc, 'GPO-DC')),
      issuance:
        v.subject === 'Directory' &&
        v.enroll === 'NPS' &&
        v.eku === 'Server' &&
        v.caedit === 'PKI' &&
        A.templateReview(L, 'Aurora-NPS').suitable,
      bridge:
        v.scope === 'Staff' &&
        v.agent === 'Isolated' &&
        v.identity === 'Managed' &&
        v.preview === 'Approved' &&
        v.anchor === 'Stable' &&
        !A.syncPlan(L).issues.length,
      paths: A.paths(L).length,
    };
  };
  A.create = (spec) => {
    const L = {
      groups: JSON.parse(JSON.stringify(A.groups)),
      people: JSON.parse(JSON.stringify(A.people)),
      v: {},
      ev: [],
      ui: { route: '0' },
      R: {},
      files: {},
      rev: 0,
      n: spec?.n || 1,
    };
    for (const r of A.rules) {
      if (!r.group && !r.account) L.v[r.key] = r.start;
      if (r.n < L.n) A.set(L, r.key, r.goal);
    }
    if (L.n === 8) for (const k of A.regressions) A.set(L, k, A.byKey[k].start);
    L.ev = [];
    L.rev = 0;
    A.initialize(L);
    return L;
  };
  A.snapshot = (L) => JSON.stringify(L);
  A.restore = (spec, s) => {
    const L = JSON.parse(s);
    if (!L.directoryState) A.initialize(L);
    const policy = L.policy.items.find((x) => x.DisplayName === 'Windows-LAPS');
    if (policy?.key === 'encrypt' && L.v.laps !== 'Off' &&
        !policy.registry.some((x) => A.same(x.Key, lapsRegistryKey))) {
      for (const control of Object.keys(lapsValues)) A.seedLapsPolicy(L, control);
      if (L.v.reader === 'Ops-T2') A.setOpsLapsRead(L, true);
    }
    return L;
  };
  A.stats = (rows, field) => {
    const m = new Map();
    for (const r of rows) m.set(r[field], (m.get(r[field]) || 0) + 1);
    return [...m]
      .map(([Name, Count]) => ({ Name, Count }))
      .sort((a, b) => b.Count - a.Count);
  };
  // Export fictif du registre RH et du collecteur sur une semaine de billetterie.
  // Les horodatages du collecteur sont en heure locale de Paris en décembre.

  function sample(seed) {
    const draw = (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 4294967296) * n);
    };
    const pick = (a) => a[draw(a.length)];
    const first =
      'Marie Agathe Thomas Quentin Paul Aïssa Émilie Sami Hugo Lise Léa Julie Jean Fatou Audrey Noémie Romain Louis Inès Alice'.split(
        ' ',
      );
    const last =
      'Leclerc Moreau Robin Robert Arnaud Diallo Muller Picard Noël Germain Fall Lambert Petit Bernard Rivière David Roux Vincent Lopez Garcia'.split(
        ' ',
      );
    const departments = [
      'Boutique',
      'Billetterie',
      'Sécurité',
      'Stade',
      'Informatique',
      'Communication',
      'Commerce',
      'Comptabilité',
      'Logistique',
    ];
    const directory = Array.from({ length: 391 }, (_, i) => {
      const Department = pick(departments);
      const Site =
        Department === 'Boutique'
          ? 'Boutique'
          : ['Sécurité', 'Stade'].includes(Department)
            ? 'Stade'
            : pick(['Siège', 'Siège', 'Stade', 'Boutique']);
      return {
        SamAccountName: 'u' + (1101 + i),
        DisplayName: pick(first) + ' ' + pick(last),
        Department,
        Site,
        Contract: draw(5) ? 'CDI' : 'CDD',
        Team: 1 + draw(14),
      };
    });
    const history = Array.from({ length: 2972 }, (_, i) => {
      const j = draw(directory.length),
        { SamAccountName: Account, Site, Department } = directory[j];
      const ntlm = draw(100) < (Site === 'Boutique' ? 23 : 2);
      const Time = new Date(Date.UTC(2026, 11, 7 + (i % 7), 7, 0, draw(13 * 3600)))
        .toISOString()
        .slice(0, 19);
      return {
        Time,
        Account,
        Client: 'PC-' + String(j + 1).padStart(3, '0'),
        DC: 'SRV-AD0' + (1 + draw(2)),
        Event: ntlm ? 4776 : 4769,
        Service: ntlm
          ? '—'
          : pick([
              'SRV-FICHIERS01',
              'SRV-NPS01',
              'SRV-VENTE01',
              'SRV-WEB01',
              'SRV-ERP01',
            ]),
        Status: draw(60) ? '0x0' : ntlm ? '0xC000006A' : '0x7',
        Protocol: ntlm ? 'NTLM' : 'Kerberos',
        Site,
        Department,
      };
    }).sort((a, b) => a.Time.localeCompare(b.Time));
    return {
      directory,
      history,
      staff: Object.fromEntries(directory.map((x) => [x.SamAccountName, x])),
    };
  }
  Object.assign(A, sample(20261207));
  A.same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  A.copy = (value) => JSON.parse(JSON.stringify(value));
  function requireThat(condition, message) {
    if (!condition) throw Error(message);
  }
  function numberIn(value, min, max) {
    const n = Number(value);
    requireThat(
      Number.isInteger(n) && n >= min && n <= max,
      'Value must be an integer between ' + min + ' and ' + max + '.',
    );
    return n;
  }
  A.numberIn = numberIn;
  A.diff = (before, after) =>
    [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => {
      const a = before[key],
        b = after[key];
      return JSON.stringify(a) === JSON.stringify(b)
        ? []
        : [{ Attribute: key, Before: a ?? '—', After: b ?? '—' }];
    });
  A.change = (L, target, obj, values, event) => {
    const changes = A.diff(obj, { ...obj, ...values });
    if (!changes.length) return false;
    const describe = (k) =>
      changes
        .map(
          (c) =>
            c.Attribute +
            ' = ' +
            (typeof c[k] === 'object' ? JSON.stringify(c[k]) : c[k]),
        )
        .join(' · ');
    Object.assign(obj, values);
    A.record(L, target, describe('Before'), describe('After'), event);
    return true;
  };
  const domain = 'aurora.local';
  const root = 'Domaine';
  A.root = root;
  A.ouDn = (L, id) => {
    if (id === root) return A.dn;
    const u = L.units.find((x) => A.same(x.Name, id));
    requireThat(u, 'Directory object not found: ' + id);
    return 'OU=' + u.Name + ',' + A.ouDn(L, u.parent);
  };
  A.unit = (L, id) => {
    if (A.same(id, A.dn) || A.same(id, domain) || A.same(id, root)) return root;
    const ou = L.units.find((x) => A.same(x.Name, id) || A.same(A.ouDn(L, x.Name), id));
    requireThat(ou, "Cannot find an organizational unit with identity: '" + id + "'.");
    return ou.Name;
  };
  A.lineage = (L, id) => {
    const list = [];
    for (
      let name = A.unit(L, id);
      name !== root;
      name = L.units.find((x) => x.Name === name).parent
    )
      list.unshift(name);
    return [root, ...list];
  };
  A.units = (L) =>
    L.units.map(({ Name, parent, Description, protectedOU }) => ({
      Name,
      DistinguishedName: A.ouDn(L, Name),
      ObjectClass: 'organizationalUnit',
      Description,
      ProtectedFromAccidentalDeletion: protectedOU,
      Parent: parent,
    }));
  function validName(name, max = 64) {
    requireThat(
      typeof name === 'string' &&
        name.length <= max &&
        /^[\p{L}\d][\p{L}\d ._-]*[\p{L}\d_-]$|^[\p{L}\d]$/u.test(name) &&
        !(name in Object.prototype),
      'Invalid or reserved directory name.',
    );
    return name;
  }
  A.newUnit = (L, Name, path, Description = '') => {
    validName(Name);
    requireThat(
      ![root, ...L.units.map((u) => u.Name)].some((n) => A.same(n, Name)),
      'An organizational unit with this name already exists.',
    );
    const parent = A.unit(L, path || root);
    L.units.push({ Name, parent, Description, protectedOU: true });
    A.record(L, Name, '—', A.ouDn(L, Name), 5137);
    return A.units(L).find((x) => x.Name === Name);
  };
  A.editUnit = (L, id, values) => {
    const name = A.unit(L, id),
      ou = L.units.find((x) => x.Name === name);
    requireThat(ou, 'The domain root is not an organizational unit.');
    A.change(L, name, ou, values, 5136);
  };
  A.initialize = (L) => {
    const users = [
      ...new Set([
        ...A.directory.map((x) => x.Department),
        ...Object.values(L.people).map((x) => x[1]),
      ]),
    ];
    const names = [
      ...new Set([
        'Personnel',
        'Groupes',
        'Postes',
        'Pilote',
        ...A.hosts.map((x) => x[1]),
        ...users,
      ]),
    ];
    L.units = names.map((Name) => ({
      Name,
      parent: A.directory.some((x) => x.Department === Name) ? 'Personnel' : root,
      Description:
        {
          Personnel: 'Unités métiers synchronisables',
          Groupes: 'Rôles et autorisations',
          Pilote: 'Recette des postes gérés',
          Contrôleurs: 'Contrôleurs du domaine aurora.local',
          Administration: 'Postes et services du plan de contrôle',
        }[Name] || '',
      protectedOU: true,
    }));
    L.directoryState = { attributes: {}, delegations: [], exceptions: [], nextRid: 5000 };
    L.policy = A.initialPolicy(L);
    L.zone = A.initialZone();
    L.laps = { grants: [], machines: {}, age: 30, history: 4, delay: 8 };
    if (L.v.reader === 'Ops-T2') A.setOpsLapsRead(L, true);
    L.ca = A.initialCA();
    L.cloud = A.initialCloud(L);
    L.collection = { tests: [], minutes: 5, retention: 90, saved: [] };
    L.reports = [];
  };
  function directoryRow(L, Name, ou, ObjectClass, rid, base) {
    const attrs = L.directoryState.attributes[Name] || {};
    const OU = attrs.OU || ou;
    const SamAccountName = ObjectClass === 'computer' ? Name + '$' : Name;
    const fields = {
      Name,
      SamAccountName,
      ObjectClass,
      OU,
      DistinguishedName: 'CN=' + Name + ',' + A.ouDn(L, OU),
      SID: 'S-1-5-21-1854120-229014-41360-' + (attrs.rid || rid),
      Description: '',
      ...base,
      ...attrs,
    };
    delete fields.rid;
    fields.MemberOf = Object.entries(L.groups)
      .filter(([, m]) => m.includes(Name))
      .map(([g]) => g);
    return fields;
  }
  A.users = (L) => {
    const rows = Object.entries(L.people).map(
      ([SamAccountName, [DisplayName, Department, Enabled]]) => ({
        SamAccountName,
        DisplayName,
        Department,
        Enabled,
        Site: 'Siège',
      }),
    );
    return [...rows, ...A.directory].map(
      ({ SamAccountName: name, DisplayName, Department, Enabled = true, Site }, i) => {
        const upn = name + '@aurora-sport.fr';
        return directoryRow(
          L,
          name,
          Department,
          'user',
          name.startsWith('u1') && A.staff[name] ? +name.slice(1) : 2000 + i,
          {
            DisplayName,
            Department,
            Enabled,
            Office: Site,
            UserPrincipalName: upn,
            EmailAddress: upn,
            PasswordNeverExpires: name === 'svc-vente',
            LockedOut: name === 'u1117',
            AccountNotDelegated: false,
            LastLogonDate: A.staff[name]
              ? A.lastSeen[name] || ''
              : name === 'ondalis'
                ? '2026-11-02'
                : '2026-12-14',
          },
        );
      },
    );
  };
  A.lastSeen = Object.fromEntries(A.history.map((r) => [r.Account, r.Time]));
  A.computers = (L) =>
    A.hosts.map(([Name, ou, Tier, Description], i) =>
      directoryRow(L, Name, ou, 'computer', 3000 + i, {
        Tier,
        TrustedForDelegation: Name === 'SRV-VENTE01',
        Description,
        DNSHostName: Name + '.' + domain,
        Enabled: true,
        OperatingSystem: /^(PC|PAW|CAISSE)/.test(Name)
          ? 'Windows 11 Enterprise'
          : 'Windows Server 2022 Standard',
      }),
    );
  A.groupRows = (L) =>
    Object.entries(L.groups).map(([name, m], i) =>
      directoryRow(
        L,
        name,
        'Groupes',
        'group',
        name === 'Domain Admins' ? 512 : 4000 + i,
        {
          GroupCategory: 'Security',
          GroupScope: 'Global',
          Members: m.slice(),
        },
      ),
    );
  A.objects = (L) => [...A.groupRows(L), ...A.computers(L), ...A.users(L)];
  A.find = (rows, id) => {
    const row = rows.find((x) =>
      [x.Name, x.SamAccountName, x.DistinguishedName, x.SID, x.UserPrincipalName].some(
        (v) => v && A.same(v, id),
      ),
    );
    requireThat(
      row,
      "Cannot find an object with identity: '" + id + "' under: '" + A.dn + "'.",
    );
    return row;
  };
  A.object = (L, id) => A.find(A.objects(L), id);
  A.searchBase = (L, rows, base, scope = 'Subtree') => {
    const dn = A.ouDn(L, A.unit(L, base || root)).toLowerCase();
    requireThat(
      ['base', 'onelevel', 'subtree'].includes(scope.toLowerCase()),
      'Invalid SearchScope.',
    );
    return rows.filter((x) => {
      const current = x.DistinguishedName.toLowerCase();
      if (A.same(scope, 'Base')) return current === dn;
      if (A.same(scope, 'OneLevel'))
        return current.slice(current.indexOf(',') + 1) === dn;
      return current === dn || current.endsWith(',' + dn);
    });
  };
  A.newObject = (L, type, name, path, values = {}) => {
    validName(name, 20);
    requireThat(['user', 'group'].includes(type), 'Object class is not supported.');
    requireThat(
      !A.objects(L).some((x) => A.same(x.Name, name)),
      'The specified account already exists.',
    );
    const ou = A.unit(L, path || (type === 'group' ? 'Groupes' : 'Personnel'));
    requireThat(ou !== root, 'Select a managed organizational unit.');
    const group = type === 'group';
    if (group) L.groups[name] = [];
    else L.people[name] = [values.DisplayName || name, ou, false];
    L.directoryState.attributes[name] = {
      rid: L.directoryState.nextRid++,
      OU: ou,
      ...values,
    };
    const obj = A.object(L, name);
    A.record(L, name, '—', obj.DistinguishedName, group ? 4727 : 4720);
    return obj;
  };
  A.editObject = (L, id, values) => {
    const row = A.object(L, id),
      name = row.Name;
    const fields = {
      user: [
        'DisplayName',
        'Department',
        'Office',
        'EmailAddress',
        'UserPrincipalName',
        'AccountNotDelegated',
        'LockedOut',
        'PasswordNeverExpires',
      ],
      computer: ['Location', 'TrustedForDelegation'],
      group: ['ManagedBy'],
    };
    for (const k of Object.keys(values)) {
      requireThat(
        [...fields[row.ObjectClass], 'Description', 'OU'].includes(k),
        'The attribute ' + k + ' is not writable for this object.',
      );
      if (k === 'OU') {
        values.OU = A.unit(L, values.OU);
        requireThat(
          values.OU !== root && !A.hosts.some((h) => h[0] === name && h[2] === '0'),
          'This target is protected by the lab policy.',
        );
      }
      if (k === 'UserPrincipalName' || (k === 'EmailAddress' && values[k])) {
        requireThat(
          /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values[k]),
          'Invalid e-mail address or user principal name.',
        );
        requireThat(
          !A.users(L).some((x) => x.Name !== name && A.same(x[k], values[k])),
          'The value is already in use: ' + values[k],
        );
      }
    }
    const attrs = L.directoryState.attributes[name] || {};
    const before = Object.fromEntries(Object.keys(values).map((k) => [k, row[k] ?? '']));
    if (A.change(L, name, before, values, row.ObjectClass === 'user' ? 4738 : 5136)) {
      L.directoryState.attributes[name] = { ...attrs, ...values };
      if (
        A.staff[name] &&
        ['DisplayName', 'UserPrincipalName', 'OU'].some((k) => k in values)
      ) {
        L.cloud.review = null;
        A.set(L, 'preview', 'Pending');
      }
    }
    return A.object(L, name);
  };
  A.enable = (L, id, on) => {
    const row = A.object(L, id);
    const rule = A.rules.find((r) => r.account === row.Name);
    if (rule) return A.set(L, rule.key, on ? 'Enabled' : 'Disabled');
    requireThat(row.ObjectClass !== 'group', 'A group is not an account.');
    requireThat(
      !['adm-ql01', 'Secours', 'svc-vente', 'SRV-AD01', 'SRV-AD02'].includes(row.Name),
      'Access is denied. Protected continuity account.',
    );
    if (row.Enabled === on) return;
    if (Object.hasOwn(L.people, row.Name)) L.people[row.Name][2] = on;
    else (L.directoryState.attributes[row.Name] ??= {}).Enabled = on;
    A.record(L, row.Name, row.Enabled, on, on ? 4722 : 4725);
    if (A.staff[row.Name]) {
      L.cloud.review = null;
      A.set(L, 'preview', 'Pending');
    }
  };
  A.parents = (L, id, recursive = false) => {
    const direct = Object.keys(L.groups).filter((k) => L.groups[k].includes(id));
    if (!recursive) return direct;
    const seen = new Set(direct);
    for (const member of seen) for (const g of A.parents(L, member)) seen.add(g);
    return [...seen];
  };
  A.membership = (L, id, members, add, server) => {
    const rows = A.objects(L),
      group = A.find(rows, id);
    requireThat(group.ObjectClass === 'group', 'The specified object is not a group.');
    const names = members.map((x) => A.find(rows, x).Name);
    const draft = { ...L, groups: A.copy(L.groups), ev: [] };
    for (const name of names) A.member(draft, group.Name, name, add);
    L.groups = draft.groups;
    L.rev = draft.rev;
    const dc = /^SRV-AD02(?:\.aurora\.local)?$/i.test(server) ? 'SRV-AD02' : 'SRV-AD01';
    for (const event of draft.ev) {
      L.ev.push({ ...event, DC: dc });
      if (L.v.audit === 'Both' && L.v.sacl === 'Groups' && A.gpoActive(L, dc, 'GPO-DC')) {
        A.record(L, group.Name, event.Before, event.After, 5136);
        L.ev.at(-1).DC = dc;
      }
    }
  };
  A.acl = (L) => {
    const rows = [
      ['Reset-Boutique', 'Boutique', 'ResetPassword', 'user', 'reset'],
      ['Domain Admins', root, 'Manage', 'all', ''],
      ['Ops-T0', 'Administration', 'Manage', 'all', ''],
      ['Ops-T1', 'Serveurs', 'Manage', 'computer', 'deploy'],
      ['Ops-T2', 'Postes', 'Read', 'computer', 'reader'],
    ];
    if (L.v.inherit === 'Domain')
      rows.push(['Support', root, 'ResetPassword', 'user', 'inherit']);
    if (L.v.acl === 'Full')
      rows.push(['Support', 'Ops-T0', 'FullControl', 'object', 'acl']);
    if (L.v.deploy === 'All')
      rows.push(['Ops-T1', 'SRV-SYNC01', 'Manage', 'object', 'deploy']);
    if (L.v.write === 'Self')
      rows.push(['SELF', 'Pilote', 'LapsWrite', 'computer', 'write']);
    rows.push(['Lecture-LAPS', 'Pilote', 'LapsRead', 'computer', 'oldread']);

    return [
      ...rows.map(([Trustee, Target, Right, AppliesTo, Control]) => ({
        Trustee,
        Target,
        Right,
        AppliesTo,
        Control,
      })),
      ...L.directoryState.delegations,
      ...L.laps.grants,
    ];
  };
  A.objectACL = (L, row) => {
    const chain = A.lineage(L, row.OU);
    return A.acl(L)
      .filter((x) =>
        x.AppliesTo === 'object'
          ? x.Target === row.Name
          : chain.includes(x.Target) &&
            (x.AppliesTo === 'all' || x.AppliesTo === row.ObjectClass),
      )
      .map((x) => ({ ...x, Inherited: x.AppliesTo !== 'object' }));
  };
  A.access = (L, principal, row) => {
    const actor = A.object(L, principal);
    const names = A.parents(L, actor.Name, true).concat(actor.Name, 'Everyone');
    if (row.Name === actor.Name) names.push('SELF');
    return A.objectACL(L, row)
      .filter((x) => names.includes(x.Trustee))
      .map((x) => ({
        ...x,
        Effective:
          actor.Enabled !== false &&
          !(
            x.Right === 'ResetPassword' &&
            A.parents(L, row.Name, true).includes('Domain Admins')
          ),
      }));
  };
  A.delegate = (L, group, unit, right, remove = false) => {
    const Trustee = A.find(A.groupRows(L), group).Name,
      Target = A.unit(L, unit);
    requireThat(
      ['Read', 'WriteOffice', 'ResetPassword'].includes(right),
      'Select a supported delegated task.',
    );
    requireThat(
      ![root, 'Administration', 'Contrôleurs', 'Coffre', 'Services', 'Groupes'].includes(
        Target,
      ),
      'Delegation is restricted to operational units.',
    );
    const rows = L.directoryState.delegations;
    const i = rows.findIndex(
      (x) => x.Trustee === Trustee && x.Target === Target && x.Right === right,
    );
    if (remove) {
      requireThat(i !== -1, 'No matching delegation.');
      rows.splice(i, 1);
    } else {
      requireThat(
        !A.acl(L).some(
          (x) => x.Trustee === Trustee && x.Target === Target && x.Right === right,
        ),
        'This access rule already exists.',
      );
      rows.push({ Trustee, Target, Right: right, AppliesTo: 'user', Control: 'custom' });
    }
    const detail = Trustee + ' · ' + right;
    A.record(L, Target, remove ? detail : '—', remove ? '—' : detail, 5136);
  };

  const builtinGpo = [
    ['GPO-DC', 'Contrôleurs', 'audit', 'Collecte des événements de sécurité'],
    ['Windows-LAPS', null, 'encrypt', 'Sauvegarde dans AD DS sur le pilote'],
    ['Aurora-logon', root, 'logon', 'Restrictions des sessions privilégiées'],
    ['Aurora-observe', root, 'observe', 'Audit des authentifications héritées'],
    ['Aurora-ntlm', 'Pilote', 'ntlm', 'Contrôle NTLM sortant'],
    ['Aurora-firewall', 'Serveurs', 'firewall', 'Flux métier du service de vente'],
  ];
  function gpoRecord(Name, Description, key, id) {
    return {
      DisplayName: Name,
      Description,
      DomainName: domain,
      Id: '2af497b1-f08b-448a-85fe-' + String(id).padStart(12, '0'),
      GpoStatus: 'AllSettingsEnabled',
      Owner: 'AURORA\\Domain Admins',
      key,
      permissions: [
        { Trustee: 'Authenticated Users', Permission: 'GpoApply' },
        { Trustee: 'Domain Admins', Permission: 'GpoEditDeleteModifySecurity' },
      ],
      registry: [],
      version: 1,
    };
  }
  const msvKey = 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa\\MSV1_0';
  A.msvKey = msvKey;
  // État des objets réels pilotés depuis le terminal (silos, pare-feu, ACL de modèle, audit).
  A.realState = (L) =>
    (L.real ??= { policies: {}, silos: {}, assigned: {}, fwRules: false, nps: false, audit: {} });
  const lapsRegistryKey = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS';
  A.lapsKey = lapsRegistryKey;
  const lapsValues = {
    laps: ['BackupDirectory', 'DWord', () => 2],
    encrypt: ['ADPasswordEncryptionEnabled', 'DWord', (L) => Number(L.v.encrypt === 'On')],
    reader: ['ADPasswordEncryptionPrincipal', 'String', (L) =>
      L.v.reader === 'Ops-T2' ? 'AURORA\\Ops-T2' : 'AURORA\\Domain Admins'],
  };
  function lapsEntry(L, control) {
    const [ValueName, Type, value] = lapsValues[control];
    return { Key: lapsRegistryKey, ValueName, Type, Value: value(L) };
  }
  A.seedLapsPolicy = (L, control) => {
    const item = L.policy.items.find((x) => x.DisplayName === 'Windows-LAPS') ||
      A.addPolicy(L, 'Windows-LAPS', 'Sauvegarde dans AD DS sur le pilote');
    const entry = lapsEntry(L, control);
    item.registry = [...item.registry.filter((x) =>
      !A.same(x.Key, entry.Key) || !A.same(x.ValueName, entry.ValueName)), entry];
  };
  A.initialPolicy = (L) => {
    const items = [],
      links = [];
    for (const [name, target, key, description] of builtinGpo) {
      if (name === 'Windows-LAPS' && L.n === 3) continue;
      const item = gpoRecord(name, description, key, items.length + 1);
      if (name === 'Windows-LAPS' && L.v.laps !== 'Off')
        item.registry = Object.keys(lapsValues).map((control) => lapsEntry(L, control));
      items.push(item);
      if (target)
        links.push({
          DisplayName: name,
          Target: target,
          Order: 1 + links.filter((x) => x.Target === target).length,
          Enabled: true,
          Enforced: false,
        });
    }
    return { items, links, blocked: [], backups: [], refresh: [] };
  };
  A.policy = (L, name) => {
    const item = L.policy.items.find(
      (x) => A.same(x.DisplayName, name) || A.same(x.Id, name),
    );
    requireThat(
      item,
      "The GPO named '" + name + "' was not found in the aurora.local domain.",
    );
    return item;
  };
  A.policyRows = (L) =>
    L.policy.items.map(
      ({ DisplayName, DomainName, Id, GpoStatus, Owner, Description, key, version }) => ({
        DisplayName,
        DomainName,
        Id,
        GpoStatus,
        Owner,
        Description,
        Version: version,
        Profile: key ? L.v[key] : 'Custom',
      }),
    );
  A.addPolicy = (L, name, description = '') => {
    validName(name);
    requireThat(
      !L.policy.items.some((x) => A.same(x.DisplayName, name)),
      'A GPO with this name already exists.',
    );
    const item = gpoRecord(name, description, '', L.policy.items.length + 1);
    L.policy.items.push(item);
    A.record(L, name, '—', 'GPO · ' + description, 5137);
    return item;
  };
  A.permissions = (L, name) => {
    const item = A.policy(L, name);
    const values = item.permissions.slice();
    if (item.DisplayName === 'GPO-DC')
      values.push({
        Trustee: 'Support',
        Permission: L.v.link === 'Edit' ? 'GpoEdit' : 'GpoRead',
      });
    return values;
  };
  A.setPermission = (L, name, trustee, permission, replace) => {
    const item = A.policy(L, name);
    const choices = [
      'None',
      'GpoRead',
      'GpoApply',
      'GpoEdit',
      'GpoEditDeleteModifySecurity',
    ];
    const level = choices.find((x) => A.same(permission, x));
    requireThat(level, 'Invalid PermissionLevel. Choose ' + choices.join(', ') + '.');
    const principal = A.same(trustee, 'Authenticated Users')
      ? 'Authenticated Users'
      : A.object(L, trustee).Name;
    requireThat(principal !== 'Domain Admins', 'Cannot change the recovery role.');
    const existing = A.permissions(L, name).find((x) => x.Trustee === principal);
    if (existing?.Permission === level) return;
    requireThat(
      !existing ||
        replace ||
        choices.indexOf(level) > choices.indexOf(existing.Permission),
      'The existing permission must be replaced. Use -Replace.',
    );
    if (item.DisplayName === 'GPO-DC' && principal === 'Support') {
      requireThat(
        ['GpoRead', 'GpoEdit'].includes(level),
        'Choose GpoRead or GpoEdit for the Support role.',
      );
      A.set(L, 'link', level === 'GpoEdit' ? 'Edit' : 'Read');
      return;
    }
    requireThat(
      ['None', 'GpoApply', 'GpoRead'].includes(level),
      'This lab only delegates read and apply permissions.',
    );
    const permissions = item.permissions.filter((x) => x.Trustee !== principal);
    if (level !== 'None') permissions.push({ Trustee: principal, Permission: level });
    A.change(L, item.DisplayName, item, { permissions, version: item.version + 1 }, 5136);
  };
  A.links = (L) => {
    const rows = L.policy.links.filter((x) => x.DisplayName !== 'Windows-LAPS');
    if (L.v.laps !== 'Off') {
      const Target = L.v.laps === 'Domain' ? root : 'Pilote';
      const existing = L.policy.links.find(
        (x) => x.DisplayName === 'Windows-LAPS' && x.Target === Target,
      );
      rows.push(
        existing || {
          DisplayName: 'Windows-LAPS',
          Target,
          Enabled: true,
          Enforced: false,
          Order: rows.filter((x) => x.Target === Target).length + 1,
        },
      );
    }
    const counts = new Map();
    return rows
      .slice()
      .sort((a, b) => a.Order - b.Order)
      .map((x) => {
        const Order = (counts.get(x.Target) || 0) + 1;
        counts.set(x.Target, Order);
        return { ...x, Order };
      });
  };
  A.linkPolicy = (L, name, target, mode, values = {}) => {
    const g = A.policy(L, name),
      DisplayName = g.DisplayName,
      Target = A.unit(L, target);
    const list = A.links(L),
      local = list.filter((x) => x.Target === Target);
    const sameLink = (x) => x.DisplayName === DisplayName && x.Target === Target;
    const old = local.find(sameLink);
    requireThat(
      mode === 'new' ? !old : !!old,
      mode === 'new'
        ? 'The GPO is already linked to this target.'
        : 'The link does not exist on this target.',
    );
    const laps = DisplayName === 'Windows-LAPS';
    if (laps) {
      requireThat(
        [root, 'Pilote'].includes(Target),
        'The pilot supports the domain root or OU=Pilote.',
      );
      requireThat(
        mode !== 'new' || L.v.laps === 'Off',
        'Remove the existing Windows-LAPS link first.',
      );
    }
    const other = local.filter((x) => !sameLink(x));
    if (mode !== 'remove') {
      const Order = numberIn(values.Order ?? old?.Order ?? 1, 1, other.length + 1);
      const row = {
        DisplayName,
        Target,
        Order,
        Enabled: values.Enabled ?? old?.Enabled ?? true,
        Enforced: values.Enforced ?? old?.Enforced ?? false,
      };
      other.splice(Order - 1, 0, row);
    }
    const links = [
      ...list.filter((x) => x.Target !== Target),
      ...other.map((x, i) => ({ ...x, Order: i + 1 })),
    ];
    if (laps)
      A.change(L, 'Windows-LAPS', L.v, { laps: mode === 'remove' ? 'Off' : Target === root ? 'Domain' : 'Pilote' });
    L.policy.links = links;
    const show = (x) =>
      x
        ? [
            x.Order,
            x.Enabled ? 'Enabled' : 'Disabled',
            x.Enforced ? 'Enforced' : 'Normal',
          ].join(' · ')
        : '—';
    A.record(
      L,
      DisplayName + ' @ ' + Target,
      show(old),
      show(other.find(sameLink)),
      5136,
    );
  };
  A.block = (L, target, on) => {
    const unit = A.unit(L, target),
      list = L.policy.blocked.filter((x) => x !== unit);
    requireThat(unit !== root, 'There is no parent OU above this domain.');
    if (on) list.push(unit);
    A.change(L, unit, L.policy, { blocked: list }, 5136);
  };
  A.inheritance = (L, unit) => {
    const chain = A.lineage(L, unit);
    const boundary = chain.reduce((i, x, j) => (L.policy.blocked.includes(x) ? j : i), 0);
    return A.links(L)
      .filter((x) => chain.includes(x.Target))
      .map((x) => {
        const depth = chain.indexOf(x.Target);
        return {
          ...x,
          Depth: depth,
          Inherited: depth !== chain.length - 1,
          Blocked: !x.Enforced && depth < boundary,
        };
      })
      .sort(
        (a, b) =>
          Number(b.Enforced) - Number(a.Enforced) ||
          (a.Enforced ? a.Depth - b.Depth : b.Depth - a.Depth) ||
          a.Order - b.Order,
      );
  };
  A.rsop = (L, computer) => {
    const host = A.find(A.computers(L), computer);
    const principals = [
      'Authenticated Users',
      host.Name,
      ...A.parents(L, host.Name, true),
    ];
    const settings = new Map();
    const links = A.inheritance(L, host.OU).map((x) => {
      const item = A.policy(L, x.DisplayName);
      const apply = A.permissions(L, x.DisplayName).some(
        (p) => p.Permission === 'GpoApply' && principals.includes(p.Trustee),
      );
      const reason = !host.Enabled
        ? 'Compte désactivé'
        : !x.Enabled
          ? 'Lien désactivé'
          : x.Blocked
            ? 'Héritage bloqué'
            : !apply
              ? 'Filtrage de sécurité'
              : ['ComputerSettingsDisabled', 'AllSettingsDisabled'].includes(
                    item.GpoStatus,
                  )
                ? 'Paramètres ordinateur désactivés'
                : '';
      const rows = item.registry
        .filter((r) => /^HKLM\\/i.test(r.Key))
        .map((r) => ({ Setting: r.Key + '\\' + r.ValueName, Value: r.Value }));
      if (item.key) rows.unshift({ Setting: item.key, Value: L.v[item.key] });
      if (item.DisplayName === 'Windows-LAPS')
        rows.push(
          { Setting: 'PasswordAgeDays', Value: L.laps.age },
        );
      let won = 0;
      if (!reason)
        for (const r of rows) {
          if (settings.has(r.Setting.toLowerCase())) continue;
          settings.set(r.Setting.toLowerCase(), { ...r, GPO: item.DisplayName });
          won++;
        }
      return { ...x, Applied: !reason, Reason: reason || 'Appliquée', Winning: won };
    });
    return { host, links, settings: [...settings.values()] };
  };
  A.gpoActive = (L, computer, gpo) =>
    A.rsop(L, computer).links.some((x) => x.DisplayName === gpo && x.Applied);
  A.registry = (L, name, key, valueName, values) => {
    const item = A.policy(L, name);
    requireThat(
      (/^(HKLM|HKCU)\\Software\\Policies\\[\w .\\-]+$/i.test(key) ||
        A.same(key, lapsRegistryKey) || A.same(key, msvKey)),
      'Use a path under HKLM\\Software\\Policies, HKCU\\Software\\Policies or the MSV1_0 security options.',
    );
    const matches = (r) =>
      A.same(r.Key, key) && (!valueName || A.same(valueName, r.ValueName));
    if (values === undefined) return item.registry.filter(matches);
    validName(valueName, 100);
    const registry = item.registry.filter((x) => !matches(x));
    if (values === null)
      requireThat(
        item.registry.length !== registry.length,
        'The registry value was not found.',
      );
    else {
      const Type = ['String', 'DWord', 'ExpandString'].find((t) =>
        A.same(t, values.Type),
      );
      requireThat(
        Type && values.Value !== undefined,
        'Supply a supported registry type and value.',
      );
      registry.push({
        Key: key,
        ValueName: valueName,
        Type,
        Value:
          Type === 'DWord' ? numberIn(values.Value, 0, 4294967295) : String(values.Value),
      });
    }
    A.change(L, name, item, { registry, version: item.version + 1 }, 5136);
    if (item.DisplayName === 'Windows-LAPS' && A.same(key, lapsRegistryKey))
      A.updateLapsControls(L);
    // Options de sécurité NTLM : la valeur écrite dans la GPO pilote le contrôle du lot 4.
    if (A.same(key, msvKey)) {
      const v = values ? Number(values.Value) : 0;
      if (item.DisplayName === 'Aurora-observe' && A.same(valueName, 'AuditReceivingNTLMTraffic'))
        A.set(L, 'observe', v === 2 ? 'Cycle' : 'Off');
      if (item.DisplayName === 'Aurora-ntlm' && A.same(valueName, 'RestrictSendingNTLMTraffic'))
        A.set(L, 'ntlm', v === 2 ? 'Pilote' : 'Allow');
    }
  };
  A.backupPolicy = (L, name, path, comment) => {
    const item = A.policy(L, name);
    const backup = {
      DisplayName: item.DisplayName,
      BackupId:
        '17004ae0-e84d-4c87-9573-' +
        String(L.policy.backups.length + 1).padStart(12, '0'),
      Path: path,
      Comment: comment || '',
      Version: item.version,
    };
    L.policy.backups.push({ ...backup, item: A.copy(item) });
    A.record(L, name, '—', 'Sauvegarde ' + backup.BackupId);
    return backup;
  };
  A.restorePolicy = (L, id) => {
    const backup = L.policy.backups.find((x) => A.same(x.BackupId, id));
    requireThat(backup, 'Backup not found.');
    const item = A.policy(L, backup.DisplayName);
    A.change(
      L,
      item.DisplayName,
      item,
      { ...A.copy(backup.item), version: item.version + 1 },
      5136,
    );
  };
  A.initialZone = () => {
    const records = A.hosts.map(([HostName], i) => ({
      HostName,
      RecordType: 'A',
      RecordData: '10.20.' + (i < 5 ? '0' : '10') + '.' + (10 + i),
      TimeToLive: 3600,
      Managed: true,
    }));
    for (const dc of A.hosts.slice(0, 2)) {
      for (const [service, port] of [
        ['_ldap._tcp.dc._msdcs', 389],
        ['_kerberos._tcp', 88],
      ]) {
        records.push({
          HostName: service,
          RecordType: 'SRV',
          RecordData: '0 100 ' + port + ' ' + dc[0] + '.' + domain + '.',
          TimeToLive: 600,
          Managed: true,
        });
      }
      records.push({
        HostName: '@',
        RecordType: 'NS',
        RecordData: dc[0] + '.' + domain + '.',
        TimeToLive: 3600,
        Managed: true,
      });
    }
    return {
      ZoneName: domain,
      ZoneType: 'Primary',
      IsDsIntegrated: true,
      DynamicUpdate: 'Secure',
      ReplicationScope: 'Domain',
      records,
      forwarders: ['10.20.0.2', '10.20.0.3'],
      serial: 2026121401,
    };
  };
  A.checkZone = (L, zone) => {
    requireThat(
      A.same(zone, L.zone.ZoneName),
      'The zone ' + zone + ' was not found on server SRV-AD01.',
    );
    return L.zone;
  };
  A.dnsRows = (L, name, type) => {
    const host = String(name || '').replace(/\.aurora\.local\.?$/i, '');
    return L.zone.records.filter(
      (x) => (!host || A.same(host, x.HostName)) && (!type || A.same(type, x.RecordType)),
    );
  };
  A.dnsWrite = (L, name, type, data, ttl = 3600, remove = false) => {
    const HostName = String(name || '')
      .toLowerCase()
      .replace(/\.aurora\.local\.?$/, '');
    requireThat(
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(HostName),
      'The DNS name contains an invalid character.',
    );
    const RecordType = String(type).toUpperCase();
    const old = A.dnsRows(L, HostName);
    requireThat(
      !old.some((x) => x.Managed),
      'Access denied. This record is maintained by AD DS.',
    );
    if (remove) {
      const found = old.filter(
        (x) => x.RecordType === RecordType && (!data || A.same(data, x.RecordData)),
      );
      requireThat(found.length, 'The record does not exist.');
      L.zone.records = L.zone.records.filter((x) => !found.includes(x));
      A.record(L, HostName, found.map((x) => x.RecordData).join(', '), '—');
    } else {
      requireThat(
        ['A', 'CNAME'].includes(RecordType),
        'Unsupported resource record type.',
      );
      requireThat(!old.length, 'A resource record with this name already exists.');
      if (RecordType === 'A')
        requireThat(
          /^(\d{1,3}\.){3}\d{1,3}$/.test(data) &&
            data.split('.').every((x) => Number(x) <= 255),
          'Invalid IPv4 address.',
        );
      else {
        const target = A.dnsRows(L, data, 'A')[0];
        requireThat(data && target, 'Select an existing canonical address record.');
        data = target.HostName + '.' + domain + '.';
      }
      const row = {
        HostName,
        RecordType,
        RecordData: data,
        TimeToLive: numberIn(ttl, 1, 604800),
        Managed: false,
      };
      L.zone.records.push(row);
      A.record(L, HostName, '—', data);
    }
    L.zone.serial++;
    return A.dnsRows(L, HostName, RecordType);
  };
  A.resolve = (L, name) => {
    const records = A.dnsRows(L, name);
    requireThat(name && records.length, 'DNS name does not exist: ' + name);
    return records.flatMap((x) =>
      x.RecordType === 'CNAME' ? [x, ...A.dnsRows(L, x.RecordData, 'A')] : [x],
    );
  };
  function lapsPolicyValue(L, control) {
    const item = L.policy.items.find((x) => x.DisplayName === 'Windows-LAPS');
    return item?.registry.find((x) =>
      A.same(x.Key, lapsRegistryKey) && A.same(x.ValueName, lapsValues[control][0]))?.Value;
  }
  A.setOpsLapsRead = (L, enabled) => {
    const grants = L.laps.grants.filter((x) => x.Trustee !== 'Ops-T2' || x.Right !== 'LapsRead');
    if (enabled)
      grants.push({ Trustee: 'Ops-T2', Target: 'Pilote', Right: 'LapsRead',
        AppliesTo: 'computer', Control: 'lapsGrant' });
    L.laps.grants = grants;
  };
  A.updateLapsControls = (L) => {
    const encrypt = lapsPolicyValue(L, 'encrypt') === 1 ? 'On' : 'Off';
    const opsRead = L.laps.grants.some((x) => x.Trustee === 'Ops-T2' && x.Right === 'LapsRead');
    const reader = opsRead && A.same(lapsPolicyValue(L, 'reader'), 'AURORA\\Ops-T2') ?
      'Ops-T2' : 'Everyone';
    A.change(L, 'Windows-LAPS', L.v, { encrypt, reader }, 5136);
  };
  A.grantLaps = (L, unit, principal, right, remove = false) => {
    const Target = A.unit(L, unit);
    requireThat(L.v.schema === 'Ready', 'Windows LAPS schema attributes were not found.');
    requireThat(Target === 'Pilote', 'The approved scope for this change is OU=Pilote.');
    if (right === 'LapsWrite') return A.set(L, 'write', remove ? 'None' : 'Self');
    const Trustee = A.find(A.groupRows(L), principal.replace(/^AURORA\\/i, '')).Name;
    requireThat(
      ['LapsRead', 'LapsReset'].includes(right),
      'Invalid LAPS extended right.',
    );
    const matches = (x) => x.Trustee === Trustee && x.Right === right;
    const grants = L.laps.grants.filter((x) => !matches(x));
    if (!remove)
      grants.push({
        Trustee,
        Right: right,
        Target,
        AppliesTo: 'computer',
        Control: 'lapsGrant',
      });
    A.change(L, Target, L.laps, { grants }, 5136);
    if (right === 'LapsRead' && Trustee === 'Ops-T2') A.updateLapsControls(L);
  };
  A.lapsStatus = (L, id) => {
    const { host, links } = A.rsop(L, id);
    const acl = A.objectACL(L, host);
    const checks = [
      ['Schéma de forêt', L.v.schema === 'Ready', 'schema'],
      ['Droit SELF sur l’OU', acl.some((x) => x.Right === 'LapsWrite'), 'write'],
      [
        'Stratégie ordinateur',
        links.some((x) => x.Applied && x.DisplayName === 'Windows-LAPS') &&
          lapsPolicyValue(L, 'laps') === 2,
        'laps',
      ],
      ['Chiffrement AD DS', L.v.encrypt === 'On', 'encrypt'],
      ['Groupe de déchiffrement', L.v.reader === 'Ops-T2', 'reader'],
      ['Ancienne délégation vide', !A.members(L, 'Lecture-LAPS').length, 'oldread'],
    ].map(([label, pass, key]) => ({ label, pass, key }));
    const state = L.laps.machines[host.Name] || {};
    const readers = acl.filter((x) => x.Right === 'LapsRead').map((x) => x.Trustee);
    return {
      Name: host.Name,
      OU: host.OU,
      checks,
      ready: checks.every((x) => x.pass),
      readers,
      ...state,
    };
  };
  A.lapsAction = (L, id, operation) => {
    const row = A.lapsStatus(L, id);
    requireThat(
      row.ready,
      'Windows LAPS policy prerequisites are not met: ' +
        row.checks
          .filter((x) => !x.pass)
          .map((x) => x.key)
          .join(', '),
    );
    const now = Date.UTC(2026, 11, 15, 8, 0, L.rev);
    const state = L.laps.machines[row.Name] || {};
    if (operation === 'expire') {
      requireThat(state.version, 'No password expiration attribute is present.');
      A.change(
        L,
        row.Name,
        state,
        { expiration: new Date(now).toISOString(), expired: true },
        5136,
      );
    } else {
      const history = [state.updated, ...(state.history || [])]
        .filter(Boolean)
        .slice(0, L.laps.history);
      A.change(
        L,
        row.Name,
        state,
        {
          version: (state.version || 0) + 1,
          updated: new Date(now).toISOString(),
          expiration: new Date(now + 86400000 * L.laps.age).toISOString(),
          expired: false,
          history,
        },
        10018,
      );
      L.laps.machines[row.Name] = state;
    }
    return A.lapsStatus(L, row.Name);
  };
  A.testLaps = (L, id, user) => {
    const status = A.lapsStatus(L, id),
      actor = A.find(A.users(L), user);
    const groups = A.parents(L, actor.Name, true);
    const canRead =
      actor.Enabled && status.readers.some((x) => x === 'Everyone' || groups.includes(x));
    const authorized = canRead && groups.includes('Ops-T2') && status.ready;
    return {
      Account: actor.Name,
      Computer: status.Name,
      Enabled: actor.Enabled,
      ReadAttribute: canRead,
      Decrypt: authorized,
      Available: !!status.version && authorized,
    };
  };

  A.initialCA = () => ({
    templates: [
      {
        Name: 'Aurora-NPS',
        Published: true,
        Approval: false,
        Signatures: 0,
        Validity: 365,
        Renewal: 42,
        Version: 3,
      },
      {
        Name: 'Aurora-Poste',
        Published: true,
        Approval: false,
        Signatures: 0,
        Validity: 180,
        Renewal: 21,
        Version: 2,
        Editor: 'PKI',
        Enrollment: 'Domain Computers',
        Subject: 'Directory',
        Usage: 'Client',
      },
      {
        Name: 'Aurora-Web',
        Published: false,
        Approval: true,
        Signatures: 1,
        Validity: 90,
        Renewal: 15,
        Version: 4,
        Editor: 'PKI',
        Enrollment: 'Ops-T1',
        Subject: 'Request',
        Usage: 'Server',
      },
    ],
    issued: [
      {
        Serial: 'A02601',
        Template: 'Aurora-NPS',
        Subject: 'SRV-NPS01.aurora.local',
        Usage: 'Mixed',
        Issued: '2026-03-10',
        Expires: '2027-03-10',
        Status: 'Valid',
      },
      {
        Serial: 'A02602',
        Template: 'Aurora-Poste',
        Subject: 'PC-LEA.aurora.local',
        Usage: 'Client',
        Issued: '2026-10-10',
        Expires: '2027-04-08',
        Status: 'Valid',
      },
    ],
    requests: [],
  });
  A.template = (L, name) => {
    const item = L.ca.templates.find((t) => t.Name === name);
    requireThat(item, 'Certificate template was not found.');
    const { subject, caedit, eku, enroll } = L.v;
    return name === 'Aurora-NPS'
      ? { ...item, Editor: caedit, Enrollment: enroll, Subject: subject, Usage: eku }
      : { ...item };
  };
  A.templateReview = (L, name) => {
    const item = A.template(L, name);
    const exposure = [
      ['Modèle publié', item.Published, 'Publication'],
      ['Demandeur autorisé à fournir le sujet', item.Subject === 'Request', 'subject'],
      [
        'Usage permettant l’authentification cliente',
        ['Client', 'Mixed'].includes(item.Usage),
        'eku',
      ],
      [
        'Inscription ouverte aux utilisateurs ordinaires',
        item.Enrollment === 'All',
        'enroll',
      ],
      ['Aucune approbation manuelle', !item.Approval, 'Approbation'],
      ['Aucune signature autorisée requise', !item.Signatures, 'Signatures'],
    ].map(([label, present, key]) => ({ label, present, key }));
    return {
      item,
      exposure,
      esc1: exposure.every((x) => x.present),
      esc4: item.Editor === 'Support',
      suitable:
        item.Published &&
        item.Subject === 'Directory' &&
        item.Usage === 'Server' &&
        item.Enrollment === 'NPS' &&
        item.Editor === 'PKI',
    };
  };
  A.editTemplate = (L, name, values) => {
    const item = L.ca.templates.find((t) => t.Name === name);
    requireThat(item, 'Template not found.');
    const next = { ...item, ...values };
    next.Validity = numberIn(next.Validity, 30, 730);
    next.Renewal = numberIn(next.Renewal, 1, next.Validity - 1);
    next.Signatures = numberIn(next.Signatures, 0, 2);
    requireThat(
      next.Renewal < next.Validity,
      'The renewal period must be shorter than the validity period.',
    );
    A.change(L, item.Name, item, { ...next, Version: item.Version + 1 }, 5136);
  };
  A.requestNps = (L) => {
    const { item, suitable } = A.templateReview(L, 'Aurora-NPS');
    requireThat(suitable, 'The NPS renewal profile failed validation.');
    const req = {
      ID: L.ca.requests.length + 1,
      Template: item.Name,
      Subject: 'SRV-NPS01.aurora.local',
      Version: item.Version,
      Status: 'Pending',
      Usage: item.Usage,
    };
    requireThat(
      !L.ca.requests.some((x) => x.Status === 'Pending'),
      'A pending request already exists.',
    );
    L.ca.requests.push(req);
    A.record(L, req.Subject, '—', 'Demande ' + req.ID, 4886);
    if (!item.Approval && !item.Signatures) A.decideNps(L, req.ID, true);
  };
  A.decideNps = (L, id, approve) => {
    const request = L.ca.requests.find(
      (x) => x.ID === Number(id) && x.Status === 'Pending',
    );
    requireThat(request, 'The request is no longer pending.');
    if (approve) {
      const { item, suitable } = A.templateReview(L, request.Template);
      requireThat(
        suitable && item.Version === request.Version,
        'The template has changed. Submit a new request.',
      );
      requireThat(
        !item.Signatures,
        'The test request does not contain authorized signatures.',
      );
      const Serial = 'A026' + String(L.ca.issued.length + 1).padStart(2, '0');
      L.ca.issued.push({
        Serial,
        Template: item.Name,
        Subject: request.Subject,
        Usage: item.Usage,
        Issued: '2026-12-15',
        Expires: new Date(Date.UTC(2026, 11, 15 + item.Validity))
          .toISOString()
          .slice(0, 10),
        Status: 'Valid',
      });
      request.Serial = Serial;
    }
    request.Status = approve ? 'Issued' : 'Denied';
    A.record(L, 'Demande ' + id, 'Pending', request.Status, approve ? 4887 : 4888);
  };
  A.revoke = (L, serial, reason) => {
    const cert = L.ca.issued.find((x) => x.Serial === serial);
    requireThat(cert?.Status === 'Valid', 'Certificate is not valid.');
    requireThat(
      ['Superseded', 'CessationOfOperation', 'KeyCompromise'].includes(reason),
      'Invalid revocation reason.',
    );
    requireThat(
      L.ca.issued.some(
        (x) =>
          x !== cert &&
          x.Subject === cert.Subject &&
          x.Status === 'Valid' &&
          x.Usage === 'Server',
      ),
      'Validate a replacement for this service before revocation.',
    );
    A.change(L, serial, cert, { Status: 'Revoked', Reason: reason }, 4870);
  };
  A.initialCloud = (L) => {
    const baseline = {};
    for (const row of A.directory.slice(0, -3))
      baseline[row.SamAccountName] = {
        UPN: row.SamAccountName + '@aurora-sport.fr',
        DisplayName: row.DisplayName,
        Enabled: true,
      };
    baseline.u1102.DisplayName = 'Ancien nom RH';
    baseline.u1103.Enabled = false;
    return {
      baseline,
      excluded: [],
      threshold: 5,
      runs: [],
      staging: true,
      exported: false,
      review: null,
      agents: [
        { Name: 'SRV-SYNC01', Engine: 'Connect', Site: 'Siège', Online: true },
        { Name: 'Agent-AD', Engine: 'Cloud Sync', Site: 'Siège', Online: true },
        { Name: 'Agent-Secours', Engine: 'Cloud Sync', Site: 'Stade', Online: false },
      ],
    };
  };
  A.syncPlan = (L) => {
    const { baseline, excluded } = L.cloud;
    const rows = A.users(L),
      changes = [];
    const seen = new Set(),
      names = new Map();
    for (const row of rows) {
      const id = row.Name,
        previous = baseline[id];
      const lineage = A.lineage(L, row.OU);
      const inScope =
        (L.v.scope === 'All' || (!!A.staff[id] && lineage.includes('Personnel'))) &&
        !lineage.some((unit) => excluded.includes(unit));
      const projection = {
        UPN: row.UserPrincipalName,
        DisplayName: row.DisplayName,
        Enabled: row.Enabled,
      };
      const diff = A.diff(previous || {}, projection);
      let operation = inScope
        ? !previous
          ? 'Create'
          : diff.length
            ? 'Update'
            : 'Unchanged'
        : previous
          ? 'Delete'
          : 'Excluded';
      let error = '';
      if (inScope) {
        seen.add(id);
        if (!A.staff[id]) error = 'Identité technique ou hors registre RH';
        else if (L.v.anchor !== 'Stable') error = 'Ancre à vérifier';
        else if (!/@aurora-sport\.fr$/i.test(row.UserPrincipalName))
          error = 'Suffixe UPN non vérifié';
        else if (names.has(row.UserPrincipalName.toLowerCase()))
          error = 'UPN déjà attribué';
        names.set(row.UserPrincipalName.toLowerCase(), id);
      }
      changes.push({
        Name: id,
        OU: row.OU,
        Operation: operation,
        Error: error,
        Anchor: 'RH-' + id,
        projection,
        diff,
      });
    }
    for (const id of Object.keys(baseline))
      if (!seen.has(id) && !rows.some((x) => x.Name === id))
        changes.push({
          Name: id,
          OU: '—',
          Operation: 'Delete',
          Error: '',
          Anchor: 'RH-' + id,
          diff: [],
        });
    const count = (op) => changes.filter((x) => x.Operation === op).length;
    const summary = {
      Create: count('Create'),
      Update: count('Update'),
      Delete: count('Delete'),
      Unchanged: count('Unchanged'),
      Excluded: count('Excluded'),
      Errors: changes.filter((x) => x.Error).length,
    };
    const issues = [];
    if (summary.Errors)
      issues.push('Résous les erreurs de correspondance et de périmètre.');
    if (summary.Delete > L.cloud.threshold) issues.push('Seuil de suppressions dépassé.');
    if (!L.cloud.agents.some((x) => x.Engine === 'Cloud Sync' && x.Online))
      issues.push('Aucun agent Cloud Sync disponible.');
    if (L.v.agent !== 'Isolated')
      issues.push('Isole les agents du déploiement ordinaire.');
    if (L.v.identity !== 'Managed') issues.push('Valide le compte de service géré.');
    if (L.v.scope !== 'Staff') issues.push('Réserve le pilote aux identités RH.');
    if (L.v.anchor !== 'Stable') issues.push('Valide les ancres.');
    return { summary, changes, issues };
  };
  A.approveSync = (L) => {
    A.set(L, 'preview', 'Approved');
  };
  A.runSync = (L) => {
    const plan = A.syncPlan(L);
    requireThat(!plan.issues.length, plan.issues.join(' '));
    requireThat(
      L.v.preview === 'Approved' && L.cloud.review,
      'Approve a current preview first.',
    );
    requireThat(
      !A.diff(L.cloud.review, plan.summary).length,
      'The projection has changed. Review it again.',
    );
    requireThat(
      !L.people['svc-sync'][2],
      'The previous connector must be stopped before export.',
    );
    for (const row of plan.changes) {
      if (row.Operation === 'Delete') delete L.cloud.baseline[row.Name];
      else if (row.Operation !== 'Excluded') L.cloud.baseline[row.Name] = row.projection;
    }
    L.cloud.exported = true;
    L.cloud.staging = false;
    L.cloud.review = null;
    A.record(
      L,
      'Cloud Sync',
      'Simulation',
      'Export local · ' + JSON.stringify(plan.summary),
    );
    L.cloud.runs.push({ Sequence: L.rev, Mode: 'Export', ...plan.summary });
  };
  A.configureSync = (L, threshold, excluded) => {
    numberIn(threshold, 0, 50);
    requireThat(
      excluded.every((x) => L.units.some((u) => u.Name === x)),
      'Unknown organizational unit.',
    );
    if (
      A.change(L, 'Périmètre Cloud Sync', L.cloud, { threshold: +threshold, excluded })
    ) {
      L.cloud.review = null;
      A.set(L, 'preview', 'Pending');
    }
  };
  A.testCollection = (L, dc) => {
    requireThat(
      ['SRV-AD01', 'SRV-AD02'].includes(dc),
      'The source computer was not found.',
    );
    const local = L.v.audit !== 'Off' && A.gpoActive(L, dc, 'GPO-DC');
    const details = local && L.v.audit === 'Both' && L.v.sacl === 'Groups';
    const forwarded = local && (dc === 'SRV-AD01' || L.v.forward === 'TwoDC');
    const id = L.collection.tests.length + 1;
    const result = {
      ID: id,
      DC: dc,
      RecordId: 41000 + id,
      Actor: 'adm-ql01',
      Target: 'Groupe-Recette',
      Local: local,
      Details: details,
      Received: forwarded,
      Archived: forwarded && L.v.store === 'Append',
      Correlated: details && forwarded && L.v.correlate === 'Bounded',
      Window: L.collection.minutes,
    };
    L.collection.tests.push(result);
    A.record(L, dc, 'Test WEF ' + id, forwarded ? 'Réception' : 'Absence de copie');
    return result;
  };
  A.securityRows = (L) => {
    const domainEvents = L.ev
      .slice()
      .reverse()
      .map((e) => ({
        Time: new Date(Date.UTC(2026, 11, 15, 9, 0, e.Sequence))
          .toISOString()
          .slice(0, 19),
        Event: e.Event,
        Account: e.Actor,
        Client: 'PAW-01',
        DC:
          typeof e.Event === 'number' && e.Event >= 4870 && e.Event <= 4888
            ? 'SRV-CA01'
            : e.Event === 10018
              ? e.Target
              : 'SRV-AD01',
        Service: e.Target,
        Status: '0x0',
        Protocol: 'Modification',
        Site: 'Siège',
        Department: 'Administration',
        ...e,
      }));
    return domainEvents.concat(A.history);
  };
  A.filterEvents = (rows, filter) => {
    const terms = (filter.text || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const ids = String(filter.event || '')
      .split(/[,\s]+/)
      .filter(Boolean);
    return rows.filter((x) => {
      if (ids.length && !ids.includes(String(x.Event))) return false;
      if (filter.start && x.Time.slice(0, 10) < filter.start) return false;
      if (filter.end && x.Time.slice(0, 10) > filter.end) return false;
      if (
        (filter.result === 'success' && x.Status !== '0x0') ||
        (filter.result === 'failure' && x.Status === '0x0')
      )
        return false;
      if (
        ['DC', 'Site', 'Protocol', 'Account', 'Client'].some(
          (k) => filter[k] && !A.same(filter[k], x[k]),
        )
      )
        return false;
      if (!terms.length) return true;
      const haystack = Object.values(x).join(' ').toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  };
  A.buckets = (rows, field = 'Time') => {
    const groups = new Map();
    for (const r of rows) {
      const key = field === 'Time' ? r.Time.slice(0, 10) : r[field];
      if (!groups.has(key))
        groups.set(key, { Name: key, Total: 0, Failure: 0, NTLM: 0, Kerberos: 0 });
      const b = groups.get(key);
      b.Total++;
      if (r.Status !== '0x0') b.Failure++;
      if (r.Protocol === 'NTLM') b.NTLM++;
      if (r.Protocol === 'Kerberos') b.Kerberos++;
    }
    return [...groups.values()]
      .map((x) => ({ ...x, Rate: Math.round((1000 * x.Failure) / x.Total) / 10 }))
      .sort((a, b) =>
        field === 'Time' ? a.Name.localeCompare(b.Name) : b.Total - a.Total,
      );
  };
  A.csv = (rows, delimiter = ',', header = true) => {
    const keys = Object.keys(rows[0] || {});
    if (!keys.length) return '';
    const quote = (x) => '"' + String(x ?? '').replace(/"/g, '""') + '"';
    return (
      [
        ...(header ? [keys.map(quote).join(delimiter)] : []),
        ...rows.map((row) => keys.map((k) => quote(row[k])).join(delimiter)),
      ].join('\r\n') + '\r\n'
    );
  };
  A.readCsv = (text, delimiter = ',') => {
    const lines = [];
    let row = [],
      value = '',
      quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') {
          value += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && c === delimiter) {
        row.push(value);
        value = '';
      } else if (!quoted && (c === '\n' || c === '\r')) {
        if (row.length || value) lines.push([...row, value]);
        row = [];
        value = '';
      } else value += c;
    }
    requireThat(!quoted, 'The CSV file contains an unterminated quoted field.');
    if (row.length || value) lines.push([...row, value]);
    const keys = lines.shift() || [];
    requireThat(new Set(keys).size === keys.length, 'Duplicate column header.');
    return lines.map((values) =>
      Object.fromEntries(keys.map((k, i) => [k, values[i] ?? ''])),
    );
  };
  A.saveReport = (L, title, rows) => {
    requireThat(rows.length, 'Aucune ligne à enregistrer.');
    const file = 'C:\\Users\\adm-ql01\\' + title + '-' + (L.rev + 1) + '.csv';
    L.files[file] = A.csv(rows);
    A.record(L, file, '—', rows.length + ' lignes');
    L.reports.push({ File: file, Count: rows.length, Sequence: L.rev });
    return file;
  };
  A.review = (L) => {
    const h = A.health(L);
    const tests = [
      ['Accès de reprise et direction', h.direction, 1, 'da'],
      ['Équipe du Service Desk', h.support, 1, 'commercial'],
      ['Réinitialisation limitée', h.delegation, 3, 'inherit'],
      ['Sessions privilégiées', h.admin, 1, 'session'],
      [
        'Rotation du poste pilote',
        h.rotation && A.lapsStatus(L, 'PC-TEST').ready,
        12,
        'laps',
      ],
      ['Disponibilité du point de vente', h.caisse, 7, 'legacy'],
      [
        'Renouvellement du certificat NPS',
        A.templateReview(L, 'Aurora-NPS').suitable,
        4,
        'eku',
      ],
      ['Couverture de la collecte', h.archive, 5, 'forward'],
      ['Périmètre hybride', h.bridge && !A.syncPlan(L).issues.length, 6, 'scope'],
      ['Chemins depuis les cinq points de départ', h.paths === 0, 8, 'acl'],
    ];
    return tests.map(([Test, Pass, View, Key]) => ({ Test, Pass, View, Key }));
  };

  A.graphSources = ['lea', 'hugo', 'thomas', 'PC-LEA', 'sofiane'];
  A.edgeInfo = (L, edge) => {
    const [from, relation, to] = edge;
    const membership = A.rules.find((r) => r.group === to && r.user === from);
    if (relation === 'membre de')
      return {
        key: membership?.key,
        category: 'Appartenance',
        source: 'Annuaire · attribut member',
        evidence: to + ' contient directement ' + from,
        review:
          'Compare la liste directe à la liste récursive. Une autre imbrication peut conserver les mêmes droits.',
        view: 1,
      };
    if (relation === 'périmètre')
      return {
        category: 'Classement',
        source: 'Registre des actifs critiques',
        evidence: from + ' appartient au plan de contrôle.',
        review:
          'Ce classement définit le périmètre de la revue. Confirme son propriétaire et les moyens de reprise.',
        view: 0,
      };
    const key = {
      'Ops-T0': 'acl',
      'GPO-DC': 'link',
      'adm-ql01': 'session',
      'SRV-SYNC01': 'deploy',
      'Modele-Admin': 'caedit',
      'Agent-AD': 'agent',
    }[to];
    const rule = A.byKey[key];
    return {
      key,
      category: relation === 'session observée' ? 'Session' : 'Délégation',
      source: rule ? A.views[rule.view] : 'Inventaire',
      evidence: rule ? rule.label + ' · ' + A.value(L, rule) : edge.join(' '),
      review: rule?.test || 'Relis les droits directs et hérités.',
      view: rule?.view ?? 0,
    };
  };
  A.graphReport = (L, filter = {}) => {
    const all = A.paths(L);
    const selected = all.filter((path) => {
      if (filter.source && path[0][0] !== filter.source) return false;
      if (filter.asset && path.at(-1)[0] !== filter.asset) return false;
      if (
        filter.node &&
        !path.some(([from, , to]) => from === filter.node || to === filter.node)
      )
        return false;
      if (filter.relation && !path.some((x) => x[1] === filter.relation)) return false;
      return !filter.max || path.length <= filter.max;
    });
    const edges = new Map(),
      vertices = new Map();
    for (const path of selected) {
      for (const [index, edge] of path.entries()) {
        const [from, relation, to] = edge;
        const key = JSON.stringify(edge);
        if (!edges.has(key))
          edges.set(key, {
            from,
            relation,
            to,
            edge,
            paths: 0,
            info: A.edgeInfo(L, edge),
          });
        edges.get(key).paths++;
        for (const [name, depth] of [
          [from, index],
          [to, index + 1],
        ]) {
          if (!vertices.has(name))
            vertices.set(name, {
              name,
              depth,
              inputs: new Set(),
              outputs: new Set(),
              paths: 0,
            });
          const vertex = vertices.get(name);
          vertex.depth = Math.max(depth, vertex.depth);
          if (name === from) {
            vertex.outputs.add(to);
            vertex.paths++;
          } else {
            vertex.inputs.add(from);
            if (name === 'Tier 0') vertex.paths++;
          }
        }
      }
    }
    const nodes = [...vertices.values()].map(
      ({ name, depth, paths, inputs, outputs }) => ({
        name,
        depth,
        paths,
        inputs: [...inputs],
        outputs: [...outputs],
        kind:
          name === 'Tier 0'
            ? 'Périmètre'
            : Object.hasOwn(L.groups, name)
              ? 'Groupe'
              : Object.hasOwn(L.people, name)
                ? 'Compte'
                : A.hosts.some((x) => x[0] === name)
                  ? 'Ordinateur'
                  : 'Ressource',
      }),
    );
    return {
      all,
      selected,
      nodes,
      edges: [...edges.values()],
      assets: [...new Set(all.map((x) => x.at(-1)[0]))],
      relations: [...new Set(all.flat().map((x) => x[1]))],
    };
  };
  A.projectControl = (L, key, value) => {
    const before = A.health(L),
      draft = A.copy(L);
    A.set(draft, key, value);
    const after = A.health(draft);
    const changed = A.diff(before, after);
    const effects = A.rules.flatMap((r) => {
      const old = A.evaluate(L, r),
        next = A.evaluate(draft, r);
      if (
        old.Value === next.Value &&
        old.Effective === next.Effective &&
        old.Missing === next.Missing
      )
        return [];
      return [
        {
          Name: r.key,
          Target: r.label,
          Before: old.Value,
          After: next.Value,
          Effective: next.Effective,
          Missing: next.Missing,
        },
      ];
    });
    return { before, after, changed, effects, events: draft.ev.slice(L.ev.length) };
  };
  A.capture = (L, label) => {
    requireThat(
      label?.trim() && label.length <= 80,
      'Donne un nom de 1 à 80 caractères au relevé.',
    );
    L.captures ??= [];
    requireThat(
      !L.captures.some((x) => A.same(x.label, label)),
      'Un relevé porte déjà ce nom.',
    );
    requireThat(L.captures.length < 10, 'Supprime un ancien relevé avant de poursuivre.');
    const snapshot = {
      label,
      sequence: L.rev,
      values: A.rules.map((r) => A.evaluate(L, r)),
      health: A.health(L),
      paths: A.paths(L).map((path) =>
        path
          .map((e) => e[0])
          .concat('Tier 0')
          .join(' → '),
      ),
      members: A.copy(L.groups),
      links: A.links(L),
      review: A.review(L),
    };
    L.captures.push(snapshot);
    A.record(L, 'Relevé', '—', label);
    return snapshot;
  };
  A.compareCapture = (L, snap) => {
    const values = snap.values.flatMap((old) => {
      const now = A.evaluate(L, A.byKey[old.Name]);
      if (old.Value === now.Value && old.Effective === now.Effective) return [];
      return [
        { Name: now.Name, Before: old.Value, After: now.Value, Effective: now.Effective },
      ];
    });
    const paths = A.paths(L).map((p) =>
      p
        .map((e) => e[0])
        .concat('Tier 0')
        .join(' → '),
    );
    const membership = [];
    for (const group of new Set([
      ...Object.keys(snap.members),
      ...Object.keys(L.groups),
    ])) {
      const before = snap.members[group] || [],
        after = L.groups[group] || [];
      for (const name of before)
        if (!after.includes(name))
          membership.push({ Group: group, Name: name, Change: 'Retrait' });
      for (const name of after)
        if (!before.includes(name))
          membership.push({ Group: group, Name: name, Change: 'Ajout' });
    }
    const links = A.links(L);
    const byTarget = (rows) =>
      Object.fromEntries(
        rows.map((x) => [
          x.DisplayName + ' @ ' + x.Target,
          [
            x.Order,
            x.Enabled ? 'actif' : 'inactif',
            x.Enforced ? 'imposé' : 'normal',
          ].join(' · '),
        ]),
      );
    return {
      values,
      membership,
      removed: snap.paths.filter((x) => !paths.includes(x)),
      added: paths.filter((x) => !snap.paths.includes(x)),
      links: A.diff(byTarget(snap.links), byTarget(links)),
      health: A.diff(snap.health, A.health(L)),
      events: L.ev.filter((x) => x.Sequence > snap.sequence),
    };
  };
  A.checkApplications = (L) => {
    const dns = A.dnsRows(L, 'SRV-VENTE01', 'A')[0];
    const fqdn = L.v.dns === 'FQDN';
    const policy = A.rsop(L, 'PC-TEST');
    const deny = policy.settings.find((x) => x.Setting === 'ntlm')?.Value;
    const firewall = A.gpoActive(L, 'SRV-VENTE01', 'Aurora-firewall')
      ? L.v.firewall
      : 'Off';
    const ready = !!dns && fqdn;
    return [
      {
        Name: 'PC-TEST',
        Service: 'Vente',
        Endpoint: fqdn ? 'SRV-VENTE01.aurora.local' : dns?.RecordData || '—',
        Protocol: ready ? 'Kerberos' : 'NTLM',
        Available:
          firewall !== 'DenyAll' && (ready || !['Pilote', 'BlockAll'].includes(deny)),
        Compliant: ready && deny === 'Pilote' && firewall === 'Metier',
        Key: 'dns',
      },
      {
        Name: 'CAISSE-01',
        Service: 'Encaissement',
        Endpoint: 'SRV-VENTE01',
        Protocol: 'NTLM',
        Available: A.health(L).caisse,
        Compliant: L.v.legacy === 'Dated' && A.health(L).caisse,
        Key: 'legacy',
      },
      {
        Name: 'SRV-VENTE01',
        Service: 'Export nocturne',
        Endpoint: 'SRV-FICHIERS01',
        Protocol: L.v.service === 'gMSA' ? 'gMSA' : 'svc-vente',
        Available: L.v.service === 'gMSA' || L.people['svc-vente'][2],
        Compliant: L.v.service === 'gMSA' && !L.people['svc-vente'][2],
        Key: 'service',
      },
      {
        Name: 'Portail',
        Service: 'Authentification',
        Endpoint: L.v.portal === 'OIDC' ? 'Fournisseur moderne' : 'aurora.local',
        Protocol: L.v.portal,
        Available: true,
        Compliant: L.v.portal === 'OIDC',
        Key: 'portal',
      },
    ];
  };
  A.recordTests = (L, scope) => {
    const results = A.checkApplications(L).filter((row) => !scope || row.Name === scope);
    requireThat(results.length, 'Choisis une application à vérifier.');
    L.applicationTests ??= [];
    for (const row of results) {
      A.record(
        L,
        row.Name,
        'Recette · ' + row.Service,
        row.Available ? 'Disponible' : 'Indisponible',
      );
      L.applicationTests.push({ ...row, Sequence: L.rev });
    }
    return results;
  };
  A.checkRecovery = (L) => {
    const stages = [
      [
        'Copie indépendante',
        L.v.recovery === 'Isolated',
        'Restauration dans un réseau isolé',
        26,
      ],
      [
        'Accès de secours',
        L.people.Secours[2] &&
          A.members(L, 'Domain Admins').includes('Secours') &&
          !A.members(L, 'Protected Users').includes('Secours'),
        'Entrée d’urgence contrôlée par le coffre',
        7,
      ],
      [
        'Résolution du domaine',
        A.dnsRows(L, '_ldap._tcp.dc._msdcs', 'SRV').length === 2,
        'Deux enregistrements de localisation de contrôleur',
        5,
      ],
      [
        'Accès d’administration',
        A.health(L).admin,
        'Ouverture de session depuis le poste dédié',
        8,
      ],
      ['Journalisation', A.health(L).archive, 'Vérification de la copie indépendante', 6],
      ['Service métier', A.health(L).caisse, 'Validation d’un paiement de recette', 12],
    ];
    let blocked = false,
      elapsed = 0;
    return stages.map(([Name, Ready, Description, Minutes]) => {
      const Status = blocked ? 'En attente' : Ready ? 'Réussi' : 'Arrêt';
      if (!Ready) blocked = true;
      if (!blocked) elapsed += Minutes;
      return { Name, Ready, Description, Minutes, Status, Elapsed: elapsed };
    });
  };
  A.runRecovery = (L) => {
    const stages = A.checkRecovery(L);
    const stop = stages.find((x) => x.Status === 'Arrêt');
    const report = {
      Sequence: L.rev + 1,
      Minutes: stages.at(-1).Elapsed,
      Result: stop ? 'Arrêt · ' + stop.Name : 'Validé',
      Stages: stages,
    };
    L.recoveryTests ??= [];
    L.recoveryTests.push(report);
    A.record(L, 'Exercice de reprise', 'Début', report.Result);
    return report;
  };
  A.sourceSummary = (L) =>
    A.hosts.slice(0, 2).map(([DC]) => {
      const events = A.history.filter((x) => x.DC === DC);
      const tests = L.collection.tests.filter((x) => x.DC === DC);
      const last = tests.at(-1);
      return {
        DC,
        Events: events.length,
        Failures: events.filter((x) => x.Status !== '0x0').length,
        Latest: events.at(-1)?.Time,
        Subscribed: DC === 'SRV-AD01' || L.v.forward === 'TwoDC',
        Tests: tests.length,
        Received: tests.filter((t) => t.Received).length,
        LastRecord: last?.RecordId ?? '—',
        LastResult: last ? (last.Received ? 'Reçu' : 'Absent') : 'Non testé',
      };
    });
  A.correlate = (event, minutes, field) => {
    requireThat(
      ['Account', 'Client', 'DC'].includes(field),
      'Choisis un champ de rapprochement.',
    );
    const distance = numberIn(minutes, 1, 120) * 60000;
    const time = Date.parse(event.Time + 'Z');
    return A.history
      .filter(
        (x) =>
          x[field] === event[field] &&
          Math.abs(Date.parse(x.Time + 'Z') - time) <= distance,
      )
      .map((x) => ({
        ...x,
        Offset: Math.round((Date.parse(x.Time + 'Z') - time) / 1000),
      }));
  };
  A.validateFile = (L, file) => {
    requireThat(Object.hasOwn(L.files, file), 'Fichier absent de la session.');
    const raw = L.files[file];
    if (!/\.csv$/i.test(file)) return { raw, rows: null };
    const line = raw.split(/\r?\n/)[0];
    const delimiter = line.includes('";"') ? ';' : ',';
    return { raw, rows: A.readCsv(raw, delimiter) };
  };
})(typeof window !== 'undefined' ? window : globalThis);
