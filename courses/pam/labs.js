(function (G) {
'use strict';
/* Les huit missions du cours « Comptes à privilèges ». Chaque objectif lit l'état réel L (annuaire, stratégies,
   Entra, serveurs Linux, coffre) : la frappe d'une commande ne suffit jamais. */
const P = G.PAM;
const { same, uniq } = P;
const DAY = P.DAY, HOUR = P.HOUR;
const o = (t, c) => ({ t, c });
const script = (...lines) => lines.join('\n');
const user = (L, sam) => L.ad.users[sam];
const comp = (L, n) => L.ad.computers[n];
const keysOf = (L, g) => P.members(L, g, true).slice().sort();
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const GA = P.GA, ID = P.ID;
const LAPS_SRV = 'AURORA\\LAPS-Serveurs-Lecture';
const safeRun = f => (L, api) => { try { return !!f(L, api); } catch (e) { return false; } };

/* ---------- Mission 1 : inventaire et ménage des groupes protégés ---------- */
const m1 = {
  id: 'pam-1', n: 1, title: 'Qui détient vraiment les clés ?', level: 'Fondation', mins: 25,
  routers: { 'paw-ql01': {} }, consoles: [], firstWindow: 't:paw-ql01',
  brief: `<p>Karim veut un état exact des comptes qui contrôlent <code>aurora.local</code> avant l’audit de janvier. Tu travailles depuis <b>PAW-QL01</b>, ton poste d’administration Tier 0, avec le compte <code>adm-ql01</code>.</p>
<ul><li>Mesure l’appartenance <b>récursive</b> des groupes protégés : <code>Domain Admins</code>, <code>Administrators</code>, <code>Enterprise Admins</code>, <code>Schema Admins</code> et les groupes d’opérateurs.</li>
<li>Seuls <code>adm-ql01</code>, <code>adm-sb01</code> et le compte de secours <code>Administrator</code> doivent rester administrateurs du domaine. Les groupes Enterprise Admins, Schema Admins et Account Operators doivent être <b>vides</b> en temps normal.</li>
<li>Désactive les comptes d’administration qui n’ont plus de titulaire : celui de François (parti en mai) et le compte nominatif du prestataire Ondalis, qui passera désormais par le coffre-fort.</li>
<li>Nettoie les <b>orphelins d’AdminSDHolder</b> : <code>adminCount</code> à 1 et héritage coupé sur des comptes qui ne sont plus protégés.</li>
<li>Livre le rapport <code>C:\\PAM\\comptes-privilegies.csv</code> établi <b>après</b> le ménage.</li></ul>
<p>Attention au compte de secours : il ne s’est pas connecté depuis 162 jours, et c’est normal. Ne le désactive pas.</p>`,
  objectives: [
    o('Domain Admins (récursif) ne contient plus que Administrator, adm-ql01 et adm-sb01', L => eq(keysOf(L, 'Domain Admins'), ['u:Administrator', 'u:adm-ql01', 'u:adm-sb01'].sort())),
    o('Support-N2 retiré d’Administrators : Thomas, Léa et Hugo ne sont plus administrateurs du domaine', L => !L.ad.groups.Administrators.members.includes('g:Support-N2') && ['thomas', 'lea', 'hugo'].every(s => !P.isProtected(L, 'u:' + s))),
    o('Enterprise Admins, Schema Admins et Account Operators sont vides', L => ['Enterprise Admins', 'Schema Admins', 'Account Operators'].every(g => L.ad.groups[g].members.length === 0)),
    o('adm-ff01 et ondalis-adm désactivés', L => !user(L, 'adm-ff01').enabled && !user(L, 'ondalis-adm').enabled),
    o('Le compte de secours Administrator reste actif et membre de Domain Admins', L => user(L, 'Administrator').enabled && L.ad.groups['Domain Admins'].members.includes('u:Administrator') && P.ev(L, 'ad-remove')),
    o('Aucun orphelin : adminCount effacé et héritage rétabli sur tout compte non protégé', L => Object.values(L.ad.users).every(u => P.isProtected(L, 'u:' + u.sam) || (u.adminCount === 0 && !u.aclProt))),
    o('Rapport C:\\PAM\\comptes-privilegies.csv à jour : exactement les comptes adminCount=1 restants', L => {
      const r = L.win.csv && L.win.csv['c:\\pam\\comptes-privilegies.csv'];
      if (!r || !r.rows.length) return false;
      const sams = uniq(r.rows.map(x => x.SamAccountName).filter(Boolean)).sort();
      const now = Object.values(L.ad.users).filter(u => u.adminCount === 1).map(u => u.sam).sort();
      return sams.length > 0 && eq(sams, now);
    }),
  ],
  hints: [
    'Commence par mesurer sans rien toucher : <code>Get-ADGroupMember -Identity "Domain Admins" -Recursive</code> et <code>Get-ADUser -Filter \'adminCount -eq 1\' -Properties adminCount,LastLogonDate</code>. Compare les deux listes : un compte marqué mais absent des groupes est un orphelin.',
    'Regarde qui est membre direct du groupe intégré <code>Administrators</code> : un groupe de support y a été imbriqué en 2019. Les groupes protégés se vident avec <code>Remove-ADGroupMember … -Confirm:$false</code>, plusieurs membres séparés par des virgules.',
    'Les comptes dormants : <code>Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly</code>. Filtre sur <code>adm-*</code>, puis <code>Disable-ADAccount</code>. Le compte <code>Administrator</code> est volontairement dormant : laisse-le actif.',
    'Pour chaque orphelin : <code>Set-ADUser -Identity x -Clear adminCount</code> puis <code>dsacls &lt;DN&gt; /P:N</code> pour réactiver l’héritage. Un pipeline <code>"thomas","lea" | ForEach-Object { … $_ … }</code> évite la répétition. Termine par <code>Get-ADUser -Filter \'adminCount -eq 1\' … | Export-Csv -Path C:\\PAM\\comptes-privilegies.csv -NoTypeInformation</code>.',
  ],
  solution: {
    'paw-ql01': script(
      'Get-ADGroupMember -Identity "Domain Admins" -Recursive | Select-Object Name,SamAccountName,objectClass',
      'Get-ADUser -Filter \'adminCount -eq 1\' -Properties adminCount,LastLogonDate | Format-Table Name,SamAccountName,Enabled,LastLogonDate',
      'Get-ADGroupMember -Identity Administrators | Select-Object Name,objectClass',
      'Remove-ADGroupMember -Identity Administrators -Members Support-N2 -Confirm:$false',
      'Remove-ADGroupMember -Identity "Domain Admins" -Members adm-ff01,ondalis-adm -Confirm:$false',
      'Remove-ADGroupMember -Identity "Enterprise Admins" -Members Administrator,adm-ql01,adm-ff01 -Confirm:$false',
      'Remove-ADGroupMember -Identity "Schema Admins" -Members Administrator,adm-ql01 -Confirm:$false',
      'Remove-ADGroupMember -Identity "Account Operators" -Members svc-scan -Confirm:$false',
      'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly | Where-Object { $_.SamAccountName -like \'adm-*\' } | Format-Table Name,SamAccountName,LastLogonDate',
      'Disable-ADAccount -Identity adm-ff01',
      'Disable-ADAccount -Identity ondalis-adm',
      '"thomas","lea","hugo","adm-ff01","ondalis-adm","svc-scan" | ForEach-Object { Set-ADUser -Identity $_ -Clear adminCount }',
      '"thomas","lea","hugo","adm-ff01","ondalis-adm","svc-scan" | ForEach-Object { dsacls (Get-ADUser -Identity $_).DistinguishedName /P:N }',
      'Get-ADUser -Filter \'adminCount -eq 1\' -Properties adminCount,LastLogonDate | Select-Object Name,SamAccountName,Enabled,LastLogonDate | Export-Csv -Path C:\\PAM\\comptes-privilegies.csv -NoTypeInformation -Encoding UTF8',
      'Get-Content C:\\PAM\\comptes-privilegies.csv'),
  },
};

/* ---------- Mission 2 : Windows LAPS sur les serveurs et les contrôleurs ---------- */
const lapsPol = (L, n) => P.lapsPolicy(L, comp(L, n));
const m2 = {
  id: 'pam-2', n: 2, title: 'Un secret par serveur', level: 'Fondation', mins: 30,
  routers: { 'paw-ql01': {} }, consoles: [], firstWindow: 't:paw-ql01',
  brief: `<p>Les postes de travail sont sous Windows LAPS depuis l’été. Les <b>serveurs membres</b>, eux, partagent toujours le même mot de passe d’administrateur local, connu de trois équipes et d’un ancien prestataire. Les deux contrôleurs de domaine ont un mot de passe <b>DSRM</b> fixé lors de leur promotion en 2022.</p>
<ul><li>Le schéma est déjà étendu (cours précédent). Délègue à l’OU <code>Serveurs</code> le droit d’auto-écriture, puis la lecture et la réinitialisation au seul groupe <code>LAPS-Serveurs-Lecture</code>.</li>
<li>Crée la GPO <code>LAPS-Serveurs</code> : sauvegarde dans AD DS, 20 caractères, complexité 4, 30 jours, <b>chiffrement</b> au profit de <code>AURORA\\LAPS-Serveurs-Lecture</code>, historique chiffré de 6 mots de passe, et action post-authentification : réinitialiser <b>et</b> déconnecter au plus tard 8 h après l’usage du compte.</li>
<li>Pour les DC, une stratégie distincte sauvegarde le mot de passe <b>DSRM</b> chiffré, lisible par <code>Domain Admins</code>.</li>
<li>Force le traitement sur <code>SRV-VENTE01</code> et <code>SRV-AD01</code>, puis vérifie la sauvegarde.</li></ul>
<p>Tu es Tier 0 : tu n’as <b>pas</b> à pouvoir déchiffrer les mots de passe des serveurs Tier 1. Un <code>DecryptionStatus : Unauthorized</code> pour toi est le résultat attendu.</p>`,
  objectives: [
    o('Ordinateurs de l’OU Serveurs autorisés à écrire leur propre mot de passe LAPS', L => !!L.laps.self[P.OU.srv]),
    o('GPO LAPS-Serveurs liée à OU=Serveurs : sauvegarde AD, 20 caractères mini, complexité 4, 30 jours maxi', safeRun(L => { const p = lapsPol(L, 'SRV-VENTE01'); return P.gpoFind(L, 'LAPS-Serveurs') && p.dir === 2 && p.len >= 20 && p.cx >= 4 && p.cx <= 5 && p.age <= 30; })),
    o('Chiffrement au profit de LAPS-Serveurs-Lecture, seul groupe délégué en lecture', safeRun(L => { const p = lapsPol(L, 'SRV-VENTE01'); return p.enc && same(p.principal, LAPS_SRV) && (L.laps.read[P.OU.srv] || []).some(x => same(x, LAPS_SRV)); })),
    o('Après usage : réinitialisation + déconnexion sous 8 h, historique chiffré d’au moins 6 mots de passe', safeRun(L => { const p = lapsPol(L, 'SRV-VENTE01'); return [3, 5, 11].includes(p.paa) && p.pad >= 1 && p.pad <= 8 && p.hist >= 6; })),
    o('SRV-VENTE01 a traité la stratégie : mot de passe chiffré sauvegardé dans AD DS', L => { const lp = comp(L, 'SRV-VENTE01').laps; return !!lp && lp.encrypted && same(lp.principal, LAPS_SRV) && lp.dir === 2; }),
    o('SRV-AD01 sauvegarde son mot de passe DSRM chiffré, déchiffrable par Domain Admins', L => { const lp = comp(L, 'SRV-AD01').laps; return !!lp && lp.account === 'DSRM' && lp.encrypted && same(lp.principal, 'AURORA\\Domain Admins'); }),
  ],
  hints: [
    '<code>Find-LapsADExtendedRights -Identity "OU=Serveurs,DC=aurora,DC=local"</code> montre qui peut lire aujourd’hui. Les ordinateurs doivent d’abord pouvoir écrire : <code>Set-LapsADComputerSelfPermission</code>, sur l’OU des serveurs <b>et</b> sur celle des contrôleurs.',
    'La lecture se délègue avec <code>Set-LapsADReadPasswordPermission -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"</code>, la réinitialisation avec <code>Set-LapsADResetPasswordPermission</code>.',
    'Les paramètres se posent dans la GPO sous <code>HKLM\\Software\\Microsoft\\Policies\\LAPS</code> avec <code>Set-GPRegistryValue -Type DWord</code> (ou <code>String</code> pour le principal) : BackupDirectory, PasswordLength, PasswordComplexity, PasswordAgeDays, ADPasswordEncryptionEnabled, ADPasswordEncryptionPrincipal, ADEncryptedPasswordHistorySize, PostAuthenticationActions, PostAuthenticationResetDelay.',
    'Pour les DC : une GPO <code>LAPS-DC</code> liée à <code>OU=Domain Controllers</code> avec BackupDirectory=2, ADPasswordEncryptionEnabled=1 et <b>ADBackupDSRMPassword=1</b>. Applique sans délai : <code>Invoke-GPUpdate -Computer SRV-AD01 -Force -RandomDelayInMinutes 0</code>, puis <code>Get-LapsADPassword -Identity SRV-AD01</code>.',
  ],
  solution: {
    'paw-ql01': script(
      'Get-ADComputer -Filter * -SearchBase "OU=Serveurs,DC=aurora,DC=local" | Select-Object Name,DNSHostName',
      'Find-LapsADExtendedRights -Identity "OU=Serveurs,DC=aurora,DC=local"',
      'Set-LapsADComputerSelfPermission -Identity "OU=Serveurs,DC=aurora,DC=local"',
      'Set-LapsADReadPasswordPermission -Identity "OU=Serveurs,DC=aurora,DC=local" -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"',
      'Set-LapsADResetPasswordPermission -Identity "OU=Serveurs,DC=aurora,DC=local" -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"',
      'New-GPO -Name LAPS-Serveurs -Comment "Windows LAPS - serveurs membres"',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName BackupDirectory -Type DWord -Value 2',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName PasswordLength -Type DWord -Value 20',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName PasswordComplexity -Type DWord -Value 4',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName PasswordAgeDays -Type DWord -Value 30',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName ADPasswordEncryptionEnabled -Type DWord -Value 1',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName ADPasswordEncryptionPrincipal -Type String -Value "AURORA\\LAPS-Serveurs-Lecture"',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName ADEncryptedPasswordHistorySize -Type DWord -Value 6',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName PostAuthenticationActions -Type DWord -Value 3',
      'Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName PostAuthenticationResetDelay -Type DWord -Value 8',
      'New-GPLink -Name LAPS-Serveurs -Target "OU=Serveurs,DC=aurora,DC=local"',
      'Invoke-GPUpdate -Computer SRV-VENTE01 -Force -RandomDelayInMinutes 0',
      'Get-LapsADPassword -Identity SRV-VENTE01',
      'Set-LapsADComputerSelfPermission -Identity "OU=Domain Controllers,DC=aurora,DC=local"',
      'New-GPO -Name LAPS-DC -Comment "Windows LAPS - mot de passe DSRM des controleurs"',
      'Set-GPRegistryValue -Name LAPS-DC -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName BackupDirectory -Type DWord -Value 2',
      'Set-GPRegistryValue -Name LAPS-DC -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName ADPasswordEncryptionEnabled -Type DWord -Value 1',
      'Set-GPRegistryValue -Name LAPS-DC -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName ADBackupDSRMPassword -Type DWord -Value 1',
      'New-GPLink -Name LAPS-DC -Target "OU=Domain Controllers,DC=aurora,DC=local"',
      'Invoke-GPUpdate -Computer SRV-AD01 -Force -RandomDelayInMinutes 0',
      'Get-LapsADPassword -Identity SRV-AD01 -AsPlainText'),
  },
};

/* ---------- Mission 3 : coffres, plateformes et emprunt (console) ---------- */
const sql = L => Object.values(L.vault.accounts).find(a => same(a.user, 'sa') && /^srv-sql01(\.aurora\.local)?$/i.test(a.address));
const m3 = {
  id: 'pam-3', n: 3, title: 'Le coffre remplace le classeur', level: 'Intermédiaire', mins: 25,
  routers: {}, consoles: ['vault'], firstWindow: 'c:vault',
  brief: `<p>Le coffre-fort PAM d’Aurora tourne depuis 2024, mais il a surtout servi à importer un vieux classeur Excel. Les comptes de la base de billetterie n’y sont pas, et le prestataire Ondalis garde un accès <b>permanent</b> au coffre <code>Reseau</code>, avec affichage du secret.</p>
<ul><li>Crée le coffre <b>T1-Bases</b> avec <b>double contrôle</b> : Sofiane approuve les emprunts.</li>
<li>Donne au groupe <code>Ops-T1</code> les droits Lister, Utiliser et Afficher le secret, sans aucun droit de gestion.</li>
<li>Intègre le compte <code>sa</code> de <code>srv-sql01.aurora.local</code> avec la plateforme <b>mssql</b>, et durcis cette plateforme : rotation tous les 30 jours au plus, mot de passe à <b>usage unique</b> (changé à la restitution), emprunt <b>exclusif</b>.</li>
<li>Hugo doit intervenir sur la base (ticket <code>CHG-20431</code>). Fais-lui déposer la demande, approuve-la en tant que Sofiane, emprunte et restitue en tant que Hugo, puis vérifie que le secret a changé.</li>
<li>Remplace l’accès d’Ondalis au coffre <code>Reseau</code> par un accès <b>Utiliser</b> sans affichage du secret, valable 8 h au plus. Active l’enregistrement des sessions sur la plateforme <b>panos</b>.</li></ul>
<p>Le sélecteur d’identité, en haut à droite de la console, te permet d’agir en tant que Hugo ou Sofiane.</p>`,
  objectives: [
    o('Coffre T1-Bases créé avec double contrôle, Sofiane approbatrice', L => { const s = P.vSafe(L, 'T1-Bases'); return !!s && s.approval && s.approvers.includes('sofiane'); }),
    o('Ops-T1 : Lister, Utiliser et Afficher le secret sur T1-Bases, sans gestion', L => { const s = P.vSafe(L, 'T1-Bases'); const m = s && s.members.find(x => x.who === 'g:Ops-T1'); return !!m && ['list', 'use', 'retrieve'].every(p => m.perms.includes(p)) && !m.perms.some(p => ['manage', 'admin', 'approve'].includes(p)); }),
    o('Compte sa de srv-sql01 intégré à T1-Bases avec la plateforme mssql', L => { const a = sql(L); return !!a && a.safe === 'T1-Bases' && a.platform === 'mssql'; }),
    o('Plateforme mssql : rotation ≤ 30 j, usage unique, emprunt exclusif', L => { const p = L.vault.platforms.mssql; return p.rotate <= 30 && p.oneTime && p.exclusive; }),
    o('Hugo a emprunté sa après l’approbation de Sofiane puis l’a restitué : secret renouvelé', L => { const a = sql(L); return !!a && P.ev(L, 'vault-approve', e => e.by === 'sofiane' && e.who === 'hugo' && e.account === a.id) && P.ev(L, 'vault-checkout', e => e.by === 'hugo' && e.account === a.id && e.req) && P.ev(L, 'vault-checkin', e => e.holder === 'hugo' && e.account === a.id) && !a.checkout && a.ver >= 2; }),
    o('Ondalis : Utiliser seulement sur Reseau, sans afficher le secret, accès expirant sous 8 h', L => { const s = P.vSafe(L, 'Reseau'); const m = s.members.find(x => x.who === 'u:ondalis'); return !!m && m.perms.includes('use') && !m.perms.includes('retrieve') && !m.perms.includes('manage') && m.until != null && m.until > L.now && m.until - L.now <= 8 * HOUR; }),
    o('Enregistrement des sessions activé sur la plateforme panos', L => L.vault.platforms.panos.record),
  ],
  hints: [
    'Dans la console, <b>Coffres › Nouveau coffre</b>. Coche « Double contrôle » et choisis l’approbateur avant d’enregistrer : le coffre refuse le double contrôle sans approbateur.',
    'Dans la fiche du coffre, onglet <b>Membres</b> : ajoute le groupe <code>Ops-T1</code> avec trois cases seulement. Puis <b>Comptes › Intégrer un compte</b> : adresse <code>srv-sql01.aurora.local</code>, utilisateur <code>sa</code>, plateforme mssql.',
    '<b>Plateformes › mssql</b> : 30 jours, « Mot de passe à usage unique » et « Emprunt exclusif ». Ensuite change d’identité (Hugo) pour demander l’accès avec le ticket, puis Sofiane pour approuver.',
    'Hugo emprunte puis restitue depuis la fiche du compte : la version passe à v2. Dans <b>Coffres › Reseau › Membres</b>, remplace la ligne d’Ondalis par « Utiliser » avec une expiration de 8 h, et active l’enregistrement dans <b>Plateformes › panos</b>.',
  ],
  solutionSteps: [
    'Coffres › Nouveau coffre : nom T1-Bases, description « Bases de données Tier 1 », double contrôle activé, approbateur Sofiane Benali.',
    'T1-Bases › Membres › Ajouter : groupe Ops-T1, droits Lister + Utiliser + Afficher le secret.',
    'Plateformes › mssql : rotation 30 jours, mot de passe à usage unique, emprunt exclusif.',
    'Comptes › Intégrer un compte : coffre T1-Bases, plateforme mssql, adresse srv-sql01.aurora.local, utilisateur sa.',
    'Identité Hugo : fiche du compte › Demander l’accès (motif, ticket CHG-20431). Identité Sofiane : Demandes › Approuver avec un commentaire.',
    'Identité Hugo : Emprunter, puis Restituer : la rotation à usage unique fait passer le secret en v2.',
    'Identité Quentin : Reseau › Membres : Ondalis en « Utiliser » seul, expiration dans 8 h. Plateformes › panos : enregistrement des sessions activé.',
  ],
  solve(L) {
    if (!P.vSafe(L, 'T1-Bases')) P.vCreateSafe(L, 'quentin', { name: 'T1-Bases', desc: 'Bases de données Tier 1', approval: true, approvers: ['sofiane'] });
    P.vSetMember(L, 'quentin', 'T1-Bases', 'g:Ops-T1', ['list', 'use', 'retrieve']);
    P.vSetMember(L, 'quentin', 'T1-Bases', 'u:sofiane', ['list', 'approve']);
    P.vPlatform(L, 'quentin', 'mssql', { rotate: 30, oneTime: true, exclusive: true });
    const a = sql(L) || P.vOnboard(L, 'quentin', { safe: 'T1-Bases', platform: 'mssql', address: 'srv-sql01.aurora.local', user: 'sa' });
    const r = P.vRequest(L, 'hugo', a.id, 'Mise à jour du schéma billetterie', 'CHG-20431', 120);
    P.tick(L, 3); P.vDecide(L, 'sofiane', r.id, true, 'Changement validé au CAB du 14/12');
    P.tick(L, 2); P.vCheckout(L, 'hugo', a.id, 'CHG-20431');
    P.tick(L, 25); P.vCheckin(L, 'hugo', a.id);
    P.vSetMember(L, 'quentin', 'Reseau', 'u:ondalis', ['list', 'use'], L.now + 8 * HOUR);
    P.vPlatform(L, 'quentin', 'panos', { record: true });
  },
};

/* ---------- Mission 4 : isoler le Tier 0 ---------- */
const T0ACC = ['u:adm-ql01', 'u:adm-sb01', 'c:PAW-QL01', 'c:PAW-SB01', 'c:SRV-AD01', 'c:SRV-AD02'];
const m4 = {
  id: 'pam-4', n: 4, title: 'Un silo pour le Tier 0', level: 'Intermédiaire', mins: 30,
  routers: { 'paw-ql01': {} }, consoles: [], firstWindow: 't:paw-ql01',
  brief: `<p>L’audit a montré que <code>adm-ql01</code> s’est connecté la semaine dernière sur <code>PC-LEA</code> pour dépanner une imprimante. Son ticket Kerberos et son empreinte NTLM sont restés dans la mémoire d’un poste Tier 2. Karim veut une règle que personne ne puisse contourner « pour aller vite ».</p>
<ul><li>Place les deux comptes d’administration T0 dans <b>Protected Users</b> : plus de NTLM, plus de délégation, plus de DES ni de RC4, TGT de 4 h.</li>
<li>Crée la stratégie d’authentification <b>T0-Admins</b> (TGT 240 min, appliquée) et le silo <b>T0-Silo</b> (appliqué) qui réunit les deux comptes, les deux PAW et les deux contrôleurs.</li>
<li>Restreins T0-Admins : les comptes ne peuvent obtenir un TGT que <b>depuis un appareil du silo</b>.</li>
<li>Rien de cela ne fonctionne sans la prise en charge des <b>revendications et du blindage Kerberos</b> : côté KDC sur les contrôleurs, côté client sur les PAW et sur les contrôleurs eux-mêmes.</li>
<li>Garde une porte de secours : le compte <code>Administrator</code> reste hors de Protected Users et hors du silo.</li></ul>`,
  objectives: [
    o('adm-ql01 et adm-sb01 sont membres de Protected Users', L => ['adm-ql01', 'adm-sb01'].every(s => P.inGroup(L, 'u:' + s, 'Protected Users'))),
    o('Stratégie T0-Admins appliquée : TGT 240 min, connexion limitée aux appareils de T0-Silo', L => { const p = L.ad.authPolicies['T0-Admins']; return !!p && p.enforce && p.userTGT && p.userTGT <= 240 && same(P.sddlSilo(p.allowedFrom), 'T0-Silo'); }),
    o('Silo T0-Silo appliqué : comptes T0, PAW et contrôleurs accordés et assignés', L => { const s = L.ad.silos['T0-Silo']; return !!s && s.enforce && same(s.userPolicy, 'T0-Admins') && T0ACC.every(k => { const x = P.siloOf(L, k); return x && x.name === 'T0-Silo'; }); }),
    o('Revendications et blindage Kerberos actifs : KDC des DC, clients PAW et DC', L => P.kdcClaims(L) && ['PAW-QL01', 'PAW-SB01', 'SRV-AD01', 'SRV-AD02'].every(n => P.clientArmor(L, comp(L, n)))),
    o('adm-ql01 ouvre une session sur PAW-QL01 et SRV-AD01, mais plus sur PC-LEA ni SRV-VENTE01', L => P.canLogon(L, 'adm-ql01', 'PAW-QL01').ok && P.canLogon(L, 'adm-ql01', 'SRV-AD01').ok && !P.canLogon(L, 'adm-ql01', 'PC-LEA').ok && !P.canLogon(L, 'adm-ql01', 'SRV-VENTE01').ok && !P.canLogon(L, 'adm-ql01', 'PC-LEA').weak),
    o('Compte de secours Administrator hors de Protected Users et hors du silo', L => !P.inGroup(L, 'u:Administrator', 'Protected Users') && !P.siloOf(L, 'u:Administrator') && P.ev(L, 'silo-assign')),
  ],
  hints: [
    '<code>Add-ADGroupMember -Identity "Protected Users" -Members adm-ql01,adm-sb01</code>. Le compte <code>Administrator</code> reste dehors : c’est ta clé de secours si Kerberos se bloque.',
    '<code>New-ADAuthenticationPolicy -Name T0-Admins -UserTGTLifetimeMins 240 -Enforce</code>, puis <code>New-ADAuthenticationPolicySilo -Name T0-Silo -UserAuthenticationPolicy T0-Admins -ComputerAuthenticationPolicy T0-Admins -ServiceAuthenticationPolicy T0-Admins -Enforce</code>.',
    'Un compte appartient au silo s’il est <b>accordé</b> (<code>Grant-ADAuthenticationPolicySiloAccess</code>) <b>et</b> assigné (<code>Set-ADAccountAuthenticationPolicySilo</code>). Les comptes ordinateurs s’écrivent avec <code>$</code> : <code>PAW-QL01$</code>. Un pipeline <code>"adm-ql01","PAW-QL01$" | ForEach-Object { … -Account $_ }</code> traite toute la liste.',
    'La restriction : <code>Set-ADAuthenticationPolicy -Identity T0-Admins -UserAllowedToAuthenticateFrom \'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-Silo"))\'</code>. Puis les GPO : <code>EnableCbacAndArmor=1</code> sous <code>…\\Policies\\System\\KDC\\Parameters</code> (Default Domain Controllers Policy) et sous <code>…\\Policies\\System\\Kerberos\\Parameters</code> (T0-PAW et Default Domain Controllers Policy).',
  ],
  solution: {
    'paw-ql01': script(
      'Get-ADGroupMember -Identity "Protected Users"',
      'Add-ADGroupMember -Identity "Protected Users" -Members adm-ql01,adm-sb01',
      'New-ADAuthenticationPolicy -Name T0-Admins -Description "Comptes Tier 0" -UserTGTLifetimeMins 240 -Enforce -ProtectedFromAccidentalDeletion $true',
      'New-ADAuthenticationPolicySilo -Name T0-Silo -UserAuthenticationPolicy T0-Admins -ComputerAuthenticationPolicy T0-Admins -ServiceAuthenticationPolicy T0-Admins -Enforce',
      '"adm-ql01","adm-sb01","PAW-QL01$","PAW-SB01$","SRV-AD01$","SRV-AD02$" | ForEach-Object { Grant-ADAuthenticationPolicySiloAccess -Identity T0-Silo -Account $_ }',
      '"adm-ql01","adm-sb01","PAW-QL01$","PAW-SB01$","SRV-AD01$","SRV-AD02$" | ForEach-Object { Set-ADAccountAuthenticationPolicySilo -Identity $_ -AuthenticationPolicySilo T0-Silo -AuthenticationPolicy T0-Admins }',
      'Set-ADAuthenticationPolicy -Identity T0-Admins -UserAllowedToAuthenticateFrom \'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-Silo"))\'',
      'Set-GPRegistryValue -Name "Default Domain Controllers Policy" -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\KDC\\Parameters" -ValueName EnableCbacAndArmor -Type DWord -Value 1',
      'Set-GPRegistryValue -Name "Default Domain Controllers Policy" -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\KDC\\Parameters" -ValueName CbacAndArmorLevel -Type DWord -Value 1',
      'Set-GPRegistryValue -Name "Default Domain Controllers Policy" -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Kerberos\\Parameters" -ValueName EnableCbacAndArmor -Type DWord -Value 1',
      'Set-GPRegistryValue -Name T0-PAW -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Kerberos\\Parameters" -ValueName EnableCbacAndArmor -Type DWord -Value 1',
      'Get-ADAuthenticationPolicySilo -Identity T0-Silo',
      'Invoke-Command -ComputerName SRV-AD01 -ScriptBlock { hostname }',
      'klist'),
  },
};

/* ---------- Mission 5 : un gMSA pour la billetterie ---------- */
const m5 = {
  id: 'pam-5', n: 5, title: 'Le compte de service qui ne change jamais', level: 'Intermédiaire', mins: 25,
  routers: { 'paw-ql01': {} }, consoles: [], firstWindow: 't:paw-ql01',
  brief: `<p>Le service <b>BilletSync</b> de <code>SRV-BILLET01</code> tourne sous <code>svc-billet</code>, un compte utilisateur créé par Ondalis en 2020. Son mot de passe n’a jamais changé, il n’accepte que RC4 et il porte des SPN : n’importe quel utilisateur du domaine peut demander un ticket de service et tenter de casser ce mot de passe hors ligne (<i>Kerberoasting</i>, MITRE ATT&amp;CK T1558.003).</p>
<ul><li>Vérifie que la forêt dispose d’une racine <b>KDS</b> utilisable.</li>
<li>Crée le groupe <code>gMSA-Billet-Hotes</code> (dans <code>OU=Groupes</code>) contenant <code>SRV-BILLET01$</code>, puis le gMSA <b>gmsa-billet</b> : AES256 uniquement, mot de passe récupérable par ce seul groupe.</li>
<li>Déplace les SPN <code>HTTP/billet.aurora.local</code> et <code>HTTP/billet</code> de svc-billet vers le gMSA : un SPN doit être unique dans la forêt.</li>
<li>Sur SRV-BILLET01 : rafraîchis le jeton de l’ordinateur sans redémarrer, teste le compte, bascule le service et redémarre-le.</li>
<li>Désactive svc-billet une fois le service rétabli.</li></ul>`,
  objectives: [
    o('gMSA gmsa-billet créé : AES256 uniquement, secret récupérable par gMSA-Billet-Hotes', L => { const m = L.ad.gmsa['gmsa-billet']; return !!m && m.enc === 'AES256_HMAC_SHA1' && m.principals.length === 1 && m.principals[0] === 'g:gMSA-Billet-Hotes' && P.members(L, 'gMSA-Billet-Hotes').includes('c:SRV-BILLET01'); }),
    o('SRV-BILLET01 peut récupérer le mot de passe géré (jeton Kerberos rafraîchi)', L => P.gmsaCan(L, 'SRV-BILLET01', 'gmsa-billet')),
    o('Les SPN HTTP/billet.aurora.local et HTTP/billet ne sont portés que par le gMSA', L => ['HTTP/billet.aurora.local', 'HTTP/billet'].every(s => { const ow = P.spnOwners(L, s); return ow.length === 1 && ow[0] === 'm:gmsa-billet'; })),
    o('BilletSync tourne sous AURORA\\gmsa-billet$', L => { const s = comp(L, 'SRV-BILLET01').services.BilletSync; return same(s.account, 'AURORA\\gmsa-billet$') && s.status === 'Running'; }),
    o('svc-billet désactivé, plus aucun compte utilisateur kerberoastable', L => !user(L, 'svc-billet').enabled && Object.values(L.ad.users).every(u => !u.enabled || !u.spn.length || u.sam === 'krbtgt')),
  ],
  hints: [
    '<code>Get-KdsRootKey</code> doit renvoyer une clé dont l’<code>EffectiveTime</code> est passée d’au moins 10 heures. Ensuite <code>Get-ADUser svc-billet -Properties ServicePrincipalName,PasswordLastSet,msDS-SupportedEncryptionTypes</code> pour mesurer le risque.',
    '<code>New-ADGroup -Name gMSA-Billet-Hotes -GroupScope Global -GroupCategory Security -Path "OU=Groupes,DC=aurora,DC=local"</code>, <code>Add-ADGroupMember … -Members SRV-BILLET01$</code>, puis <code>New-ADServiceAccount -Name gmsa-billet -DNSHostName gmsa-billet.aurora.local -PrincipalsAllowedToRetrieveManagedPassword gMSA-Billet-Hotes -KerberosEncryptionType AES256</code>.',
    'Les SPN : d’abord <code>Set-ADUser svc-billet -ServicePrincipalNames @{Remove=\'HTTP/billet.aurora.local\',\'HTTP/billet\'}</code>, ensuite <code>Set-ADServiceAccount gmsa-billet -ServicePrincipalNames @{Add=…}</code>. Dans l’autre ordre, AD refuse le doublon.',
    'Le serveur ne voit sa nouvelle appartenance qu’avec un nouveau jeton : <code>Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { klist purge -li 0x3e7 }</code>. Puis <code>Test-ADServiceAccount</code>, <code>sc.exe config BilletSync obj= \'AURORA\\gmsa-billet$\' password= \'\'</code> (pas <code>sc</code>, alias de Set-Content), <code>Restart-Service</code>.',
  ],
  solution: {
    'paw-ql01': script(
      'Get-KdsRootKey | Select-Object KeyId,EffectiveTime',
      'Get-ADUser -Identity svc-billet -Properties ServicePrincipalName,PasswordLastSet,msDS-SupportedEncryptionTypes | Format-List Name,ServicePrincipalName,PasswordLastSet,msDS-SupportedEncryptionTypes',
      'New-ADGroup -Name gMSA-Billet-Hotes -GroupScope Global -GroupCategory Security -Path "OU=Groupes,DC=aurora,DC=local" -Description "Hotes autorises a recuperer gmsa-billet"',
      'Add-ADGroupMember -Identity gMSA-Billet-Hotes -Members SRV-BILLET01$',
      'New-ADServiceAccount -Name gmsa-billet -DNSHostName gmsa-billet.aurora.local -PrincipalsAllowedToRetrieveManagedPassword gMSA-Billet-Hotes -KerberosEncryptionType AES256 -ManagedPasswordIntervalInDays 30',
      'Set-ADUser -Identity svc-billet -ServicePrincipalNames @{Remove=\'HTTP/billet.aurora.local\',\'HTTP/billet\'}',
      'Set-ADServiceAccount -Identity gmsa-billet -ServicePrincipalNames @{Add=\'HTTP/billet.aurora.local\',\'HTTP/billet\'}',
      'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { klist purge -li 0x3e7 }',
      'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Test-ADServiceAccount -Identity gmsa-billet }',
      'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { sc.exe config BilletSync obj= \'AURORA\\gmsa-billet$\' password= \'\' }',
      'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Restart-Service -Name BilletSync }',
      'Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Get-Service -Name BilletSync }',
      'Disable-ADAccount -Identity svc-billet',
      'Get-ADServiceAccount -Identity gmsa-billet'),
  },
};

/* ---------- Mission 6 : Entra PIM au Microsoft Graph ---------- */
const tgt = { s: "Target = @{ Caller = 'EndUser'; Operations = @('All'); Level = 'Assignment' }" };
const m6 = {
  id: 'pam-6', n: 6, title: 'Administrateur général à la demande', level: 'Avancé', mins: 35,
  routers: { 'paw-ql01': {} }, consoles: ['pim'], firstWindow: 't:paw-ql01',
  brief: `<p>Dans le tenant <code>aurorasport.onmicrosoft.com</code>, six comptes détiennent le rôle <b>Administrateur général</b> en permanence, dont le compte quotidien de Karim et celui du prestataire. Microsoft recommande moins de cinq administrateurs généraux, des comptes d’urgence exclus, et l’élévation <b>juste à temps</b> pour tous les autres.</p>
<ul><li>Connecte-toi au Microsoft Graph avec les seules permissions nécessaires.</li>
<li>Rends <code>adm-ql01</code> et <code>adm-sb01</code> <b>éligibles</b> pour 180 jours, puis supprime toutes les attributions <b>actives permanentes</b> sauf celles des deux comptes d’urgence.</li>
<li>Karim (compte quotidien) et Ondalis ne doivent plus avoir aucune attribution du rôle.</li>
<li>Règles d’activation : 4 h au plus, MFA, justification et numéro de ticket, <b>approbation</b> par Karim.</li>
<li>Crée une <b>revue d’accès</b> trimestrielle du rôle, relue par Karim, avec refus par défaut appliqué automatiquement.</li></ul>
<p>La console PIM du navigateur partage le même tenant : elle te sert à vérifier chaque étape.</p>`,
  objectives: [
    o('Plus aucune attribution active permanente du rôle hors comptes d’urgence', L => { const ids = P.permanentActive(L, GA).map(a => a.principalId).sort(); return eq(ids, [ID.u1, ID.u2].sort()); }),
    o('adm-ql01 et adm-sb01 éligibles au rôle, pour 180 jours au plus', L => [ID.q, ID.s].every(id => L.entra.assign.some(a => a.principalId === id && a.roleId === GA && a.kind === 'eligible' && a.end != null && a.end > L.now && a.end - L.now <= 181 * DAY))),
    o('Karim et Ondalis n’ont plus aucune attribution Administrateur général', L => [ID.k, ID.o].every(id => !P.hasRole(L, id, GA))),
    o('Activation : 4 h maximum, MFA, justification et ticket obligatoires', L => { const s = L.entra.settings[GA]; return P.isoDur(s.maxDur) <= 4 * HOUR && s.mfa && s.justif && s.ticket; }),
    o('Activation soumise à l’approbation de Karim', L => { const s = L.entra.settings[GA]; return s.approval && s.approvers.includes(ID.k); }),
    o('Revue d’accès trimestrielle du rôle : relecteur Karim, refus par défaut appliqué automatiquement', L => L.entra.reviews.some(r => r.roleId === GA && r.reviewers.includes(ID.k) && r.autoApply && r.defaultEnabled && r.defaultDecision === 'Deny' && /monthly \/ 3$/i.test(r.recurrence))),
  ],
  hints: [
    '<code>Connect-MgGraph -Scopes "RoleManagement.ReadWrite.Directory","RoleManagementPolicy.ReadWrite.Directory","AccessReview.ReadWrite.All"</code>. Récupère l’identifiant du rôle : <code>$ga = (Get-MgRoleManagementDirectoryRoleDefinition -Filter "displayName eq \'Global Administrator\'").Id</code>.',
    'Les identifiants des personnes : <code>$q = (Get-MgUser -UserId adm-ql01@aurora-sport.fr).Id</code>. Une attribution éligible se crée par <code>New-MgRoleManagementDirectoryRoleEligibilityScheduleRequest -BodyParameter @{ Action = \'adminAssign\'; PrincipalId = …; RoleDefinitionId = $ga; DirectoryScopeId = \'/\'; Justification = …; ScheduleInfo = @{ … Expiration = @{ Type = \'afterDuration\'; Duration = \'P180D\' } } }</code>.',
    'Les attributions actives directes se suppriment par leur identifiant : <code>Get-MgRoleManagementDirectoryRoleAssignment -Filter "roleDefinitionId eq \'$ga\' and principalId eq \'$_\'"</code> dans un <code>ForEach-Object</code>, puis <code>Remove-MgRoleManagementDirectoryRoleAssignment -UnifiedRoleAssignmentId $_.Id</code>.',
    'La stratégie du rôle : <code>$pol = Get-MgPolicyRoleManagementPolicyAssignment -Filter "scopeId eq \'/\' and scopeType eq \'DirectoryRole\' and roleDefinitionId eq \'$ga\'"</code>, puis <code>Update-MgPolicyRoleManagementPolicyRule</code> sur <code>Expiration_EndUser_Assignment</code>, <code>Enablement_EndUser_Assignment</code> et <code>Approval_EndUser_Assignment</code>. La revue : <code>New-MgIdentityGovernanceAccessReviewDefinition</code> avec un <code>principalResourceMembershipsScope</code>.',
  ],
  solution: {
    'paw-ql01': script(
      'Connect-MgGraph -Scopes "RoleManagement.ReadWrite.Directory","RoleManagementPolicy.ReadWrite.Directory","AccessReview.ReadWrite.All" -NoWelcome',
      'Get-MgContext | Select-Object Account,Scopes',
      '$ga = (Get-MgRoleManagementDirectoryRoleDefinition -Filter "displayName eq \'Global Administrator\'").Id',
      'Get-MgRoleManagementDirectoryRoleAssignment -Filter "roleDefinitionId eq \'$ga\'" -ExpandProperty Principal | Select-Object Id,PrincipalId,@{N=\'Nom\';E={$_.Principal.DisplayName}}',
      '$q = (Get-MgUser -UserId adm-ql01@aurora-sport.fr).Id',
      '$s = (Get-MgUser -UserId adm-sb01@aurora-sport.fr).Id',
      '$k = (Get-MgUser -UserId karim.belkacem@aurora-sport.fr).Id',
      '$o = (Get-MgUser -UserId adm-ondalis@aurora-sport.fr).Id',
      '$q,$s | ForEach-Object { New-MgRoleManagementDirectoryRoleEligibilityScheduleRequest -BodyParameter @{ Action = \'adminAssign\'; PrincipalId = $_; RoleDefinitionId = $ga; DirectoryScopeId = \'/\'; Justification = \'Revue PAM : passage en eligible\'; ScheduleInfo = @{ StartDateTime = \'2026-12-14T09:30:00Z\'; Expiration = @{ Type = \'afterDuration\'; Duration = \'P180D\' } } } }',
      '$q,$s,$k,$o | ForEach-Object { Get-MgRoleManagementDirectoryRoleAssignment -Filter "roleDefinitionId eq \'$ga\' and principalId eq \'$_\'" } | ForEach-Object { Remove-MgRoleManagementDirectoryRoleAssignment -UnifiedRoleAssignmentId $_.Id }',
      'Get-MgRoleManagementDirectoryRoleEligibilitySchedule -Filter "roleDefinitionId eq \'$ga\'"',
      '$pol = Get-MgPolicyRoleManagementPolicyAssignment -Filter "scopeId eq \'/\' and scopeType eq \'DirectoryRole\' and roleDefinitionId eq \'$ga\'"',
      `Update-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId -UnifiedRoleManagementPolicyRuleId 'Expiration_EndUser_Assignment' -BodyParameter @{ '@odata.type' = '#microsoft.graph.unifiedRoleManagementPolicyExpirationRule'; Id = 'Expiration_EndUser_Assignment'; IsExpirationRequired = $true; MaximumDuration = 'PT4H'; ${tgt.s} }`,
      `Update-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId -UnifiedRoleManagementPolicyRuleId 'Enablement_EndUser_Assignment' -BodyParameter @{ '@odata.type' = '#microsoft.graph.unifiedRoleManagementPolicyEnablementRule'; Id = 'Enablement_EndUser_Assignment'; EnabledRules = @('MultiFactorAuthentication','Justification','Ticketing'); ${tgt.s} }`,
      `Update-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId -UnifiedRoleManagementPolicyRuleId 'Approval_EndUser_Assignment' -BodyParameter @{ '@odata.type' = '#microsoft.graph.unifiedRoleManagementPolicyApprovalRule'; Id = 'Approval_EndUser_Assignment'; Setting = @{ IsApprovalRequired = $true; ApprovalMode = 'SingleStage'; ApprovalStages = @(@{ ApprovalStageTimeOutInDays = 1; IsApproverJustificationRequired = $true; PrimaryApprovers = @(@{ '@odata.type' = '#microsoft.graph.singleUser'; UserId = $k }) }) }; ${tgt.s} }`,
      '$review = @{ DisplayName = \'Revue trimestrielle - Administrateur general\'; Scope = @{ \'@odata.type\' = \'#microsoft.graph.principalResourceMembershipsScope\'; PrincipalScopes = @(@{ \'@odata.type\' = \'#microsoft.graph.accessReviewQueryScope\'; Query = \'/users\'; QueryType = \'MicrosoftGraph\' }); ResourceScopes = @(@{ \'@odata.type\' = \'#microsoft.graph.accessReviewQueryScope\'; Query = "/roleManagement/directory/roleDefinitions/$ga"; QueryType = \'MicrosoftGraph\' }) }; Reviewers = @(@{ Query = "/users/$k"; QueryType = \'MicrosoftGraph\' }); Settings = @{ MailNotificationsEnabled = $true; JustificationRequiredOnApproval = $true; DefaultDecisionEnabled = $true; DefaultDecision = \'Deny\'; InstanceDurationInDays = 14; AutoApplyDecisionsEnabled = $true; RecommendationsEnabled = $true; Recurrence = @{ Pattern = @{ Type = \'absoluteMonthly\'; Interval = 3 }; Range = @{ Type = \'noEnd\'; StartDate = \'2027-01-04\' } } } }',
      'New-MgIdentityGovernanceAccessReviewDefinition -BodyParameter $review'),
  },
};

/* ---------- Mission 7 : sudo et certificats SSH ---------- */
const m7 = {
  id: 'pam-7', n: 7, title: 'Root sans mot de passe partagé', level: 'Avancé', mins: 35,
  routers: { bastion: {}, web01: {} }, consoles: [], firstWindow: 't:web01', solOrder: ['bastion', 'web01'],
  brief: `<p>Sur <code>web01</code>, la règle sudo posée « en urgence » en 2023 donne un shell root sans mot de passe à tout le groupe <code>dev-web</code>, et Ondalis peut lancer <code>vim</code> en root : <code>:!/bin/sh</code> suffit pour sortir de l’éditeur. Les accès SSH reposent sur des clés statiques, dont celle d’un portable de 2023 jamais révoquée.</p>
<ul><li>Supprime la règle et remplace-la par <code>/etc/sudoers.d/10-web-ops</code> : le groupe <code>web-ops</code> peut recharger nginx, voir son état, tester sa configuration et éditer les sites avec <b>sudoedit</b>. Rien d’autre, et avec journalisation des entrées/sorties.</li>
<li>Valide avec <code>visudo</code> avant de fermer ta session : un sudoers invalide bloque <code>sudo</code> pour tout le monde.</li>
<li>Sur le <b>bastion</b>, crée l’autorité de certification utilisateur d’Aurora et signe la clé de Quentin pour le principal <code>web-ops</code>, valable 8 h.</li>
<li>Sur web01, fais confiance à cette AC avec un fichier de principaux par compte, retire la clé statique d’Ondalis, vérifie la syntaxe et recharge sshd.</li></ul>`,
  objectives: [
    o('Plus aucune règle sudo ne donne un shell root à dev-web ni à Ondalis', L => !P.sudoParse(L, 'web01').errors.length && !P.rootShell(L, 'web01', 'ines') && !P.rootShell(L, 'web01', 'ondalis')),
    o('web-ops (Hugo) recharge et teste nginx, édite les sites via sudoedit, sans shell root', L => ['/usr/bin/systemctl reload nginx', '/usr/sbin/nginx -t', 'sudoedit /etc/nginx/sites-available/billetterie'].every(c => P.sudoAllowed(L, 'web01', 'hugo', c).ok) && !P.rootShell(L, 'web01', 'hugo')),
    o('sudoers valide, fichiers en 0440, journalisation des entrées/sorties (log_output)', L => { const r = P.sudoParse(L, 'web01'); return !r.errors.length && !r.perms.length && P.sudoDefault(L, 'web01', 'log_output') && r.files.includes('/etc/sudoers.d/10-web-ops'); }),
    o('Clé privée de l’AC sur le bastion, lisible par root seul', L => { const f = L.lx.bastion.files['/etc/ssh/ca/user_ca']; return !!f && f.meta && f.meta.kind === 'priv' && f.mode === '0600' && f.owner === 'root'; }),
    o('Certificat de Quentin : principal web-ops, 8 h au plus, signé par l’AC d’Aurora', L => { const c = P.certMeta(L, 'bastion', '/home/quentin/.ssh/id_ed25519-cert.pub'); const ca = L.lx.bastion.files['/etc/ssh/ca/user_ca']; return !!c && !!ca && c.caFp === ca.meta.fp && c.principals.includes('web-ops') && c.to - c.from <= 8 * HOUR + 2 && c.to > L.now; }),
    o('sshd de web01 rechargé : AC de confiance et fichier de principaux par compte', L => { const a = L.lx.web01.ssh.active || {}; const f = a.trustedusercakeys && L.lx.web01.files[a.trustedusercakeys]; const ca = L.lx.bastion.files['/etc/ssh/ca/user_ca']; return !!f && !!ca && f.meta && f.meta.fp === ca.meta.fp && /%u/.test(a.authorizedprincipalsfile || ''); }),
    o('Quentin entre sur web01 par certificat ; la clé statique d’Ondalis est refusée', L => P.sshAuth(L, 'web01', 'quentin', P.cred(L, 'quentin')).method === 'cert' && !P.sshAuth(L, 'web01', 'ondalis', P.cred(L, 'ondalis', false)).ok),
  ],
  hints: [
    'Mesure d’abord : <code>sudo -l -U ines</code> et <code>sudo cat /etc/sudoers.d/90-dev</code>. Un « (ALL) NOPASSWD: ALL » ou un éditeur lancé en root, c’est un shell root.',
    'Écris le nouveau fichier avec un heredoc : <code>sudo tee /etc/sudoers.d/10-web-ops &lt;&lt;\'EOF\'</code> … <code>EOF</code>. Un <code>Cmnd_Alias</code> avec des chemins complets et des arguments exacts, <code>sudoedit</code> pour les fichiers, <code>Defaults log_output</code>. Puis <code>sudo chmod 0440</code> et <code>sudo visudo -c</code>. Attention : un nom de fichier contenant un point est ignoré.',
    'Sur le bastion : <code>sudo install -d -m 0700 /etc/ssh/ca</code>, <code>sudo ssh-keygen -t ed25519 -f /etc/ssh/ca/user_ca -C "Aurora user CA 2026" -N \'\'</code>, puis <code>sudo ssh-keygen -s /etc/ssh/ca/user_ca -I quentin-web-ops -n web-ops -V +8h -z 1001 ~/.ssh/id_ed25519.pub</code> et <code>ssh-keygen -L -f ~/.ssh/id_ed25519-cert.pub</code>.',
    'Sur web01 : récupère la clé <b>publique</b> de l’AC (<code>scp quentin@bastion:/etc/ssh/ca/user_ca.pub /tmp/</code>), installe-la dans <code>/etc/ssh</code>, écris <code>TrustedUserCAKeys</code> et <code>AuthorizedPrincipalsFile /etc/ssh/auth_principals/%u</code> dans <code>/etc/ssh/sshd_config.d/50-aurora-ca.conf</code>, crée <code>/etc/ssh/auth_principals/quentin</code>, supprime la clé d’Ondalis, puis <code>sudo sshd -t</code> et <code>sudo systemctl reload ssh</code>.',
  ],
  solution: {
    bastion: script(
      'sudo install -d -m 0700 /etc/ssh/ca',
      'sudo ssh-keygen -t ed25519 -f /etc/ssh/ca/user_ca -C "Aurora user CA 2026" -N \'\'',
      'sudo ls -l /etc/ssh/ca',
      'sudo ssh-keygen -s /etc/ssh/ca/user_ca -I quentin-web-ops -n web-ops -V +8h -z 1001 /home/quentin/.ssh/id_ed25519.pub',
      'sudo chown quentin:quentin /home/quentin/.ssh/id_ed25519-cert.pub',
      'ssh-keygen -L -f ~/.ssh/id_ed25519-cert.pub'),
    web01: script(
      'sudo -l -U ines',
      'sudo cat /etc/sudoers.d/90-dev',
      'sudo rm /etc/sudoers.d/90-dev',
      'sudo tee /etc/sudoers.d/10-web-ops <<\'EOF\'',
      'Defaults log_output',
      'Cmnd_Alias WEB_SVC = /usr/bin/systemctl reload nginx, /usr/bin/systemctl status nginx, /usr/sbin/nginx -t',
      '%web-ops ALL=(root) WEB_SVC, sudoedit /etc/nginx/sites-available/*',
      'EOF',
      'sudo chmod 0440 /etc/sudoers.d/10-web-ops',
      'sudo visudo -c',
      'sudo -l -U hugo',
      'scp quentin@bastion:/etc/ssh/ca/user_ca.pub /tmp/user_ca.pub',
      'sudo install -m 0644 /tmp/user_ca.pub /etc/ssh/user_ca.pub',
      'echo \'TrustedUserCAKeys /etc/ssh/user_ca.pub\' | sudo tee /etc/ssh/sshd_config.d/50-aurora-ca.conf',
      'echo \'AuthorizedPrincipalsFile /etc/ssh/auth_principals/%u\' | sudo tee -a /etc/ssh/sshd_config.d/50-aurora-ca.conf',
      'sudo install -d -m 0755 /etc/ssh/auth_principals',
      'echo web-ops | sudo tee /etc/ssh/auth_principals/quentin',
      'sudo rm /home/ondalis/.ssh/authorized_keys',
      'sudo sshd -t',
      'sudo systemctl reload ssh',
      'sudo sshd -T | grep -i -E "trustedusercakeys|authorizedprincipalsfile"'),
  },
};

/* ---------- Mission 8 : la nuit du match (boss) ---------- */
const m8 = {
  id: 'pam-8', n: 8, title: 'Boss : la veille du derby', level: 'Avancé', mins: 45,
  routers: { 'paw-ql01': {}, web01: {}, bastion: {} }, consoles: ['vault', 'pim'], firstWindow: 'c:vault',
  brief: `<p>Lundi 14 décembre, 10 h 10, veille du derby. Le SOC d’Ondalis vient d’appeler : le portable d’un de leurs techniciens a été volé samedi, avec sa clé SSH, son certificat et une session de navigateur ouverte. Depuis 9 h 20 :</p>
<ul><li>une session du coffre au nom d’<code>ondalis</code> est <b>ouverte sur fw01</b> et vient de publier une règle autorisant le RDP depuis Internet ;</li>
<li>le certificat SSH d’Ondalis (série <b>2002</b>, valable encore 25 jours) a servi à se connecter à <code>web01</code> ;</li>
<li><code>ondalis-adm</code> a ouvert une session RDP sur <code>SRV-BILLET01</code> avec le compte LAPS emprunté plus tôt ;</li>
<li>une demande d’activation <b>Administrateur général</b> au nom d’<code>adm-ondalis</code> attend l’approbation de Karim, justifiée « Intervention urgente billetterie ».</li></ul>
<p>Pendant la panne MFA de 9 h 00, Karim a ouvert l’enveloppe de bris de glace <code>urgence02</code>. Coupe l’attaquant partout, sans couper la billetterie ni tes propres accès, puis remets l’accès d’urgence en état.</p>`,
  objectives: [
    o('Demande d’activation d’Ondalis refusée et éligibilité au rôle retirée', L => L.entra.requests.some(r => r.principalId === ID.o && r.status === 'Denied') && !P.hasRole(L, ID.o, GA)),
    o('Session d’Ondalis sur fw01 coupée, secret admin@fw01 renouvelé', L => { const a = P.vAccount(L, 'fw01-admin'); return !L.vault.sessions.some(s => s.who === 'ondalis' && s.live) && !a.checkout && a.ver > L.init.vver['fw01-admin']; }),
    o('Certificat d’Ondalis (série 2002) révoqué sur web01, Quentin toujours accepté', L => !P.sshAuth(L, 'web01', 'ondalis', P.cred(L, 'ondalis')).ok && P.sshAuth(L, 'web01', 'quentin', P.cred(L, 'quentin')).ok && /2002/.test(JSON.stringify((L.lx.web01.files[(L.lx.web01.ssh.active || {}).revokedkeys] || {}).meta || {}))),
    o('Mot de passe LAPS de SRV-BILLET01 renouvelé après l’intrusion', L => { const lp = comp(L, 'SRV-BILLET01').laps; return lp.ver > L.init.laps['SRV-BILLET01'] && lp.updated > lp.authAt; }),
    o('ondalis-adm désactivé et retiré d’Ops-T1', L => !user(L, 'ondalis-adm').enabled && !L.ad.groups['Ops-T1'].members.includes('u:ondalis-adm')),
    o('Enveloppe urgence02 : secret renouvelé, rescellée par deux dépositaires, rapport rédigé', L => { const b = L.vault.bg.urgence02; return b.sealed && b.ver > L.init.bg.urgence02.ver && (b.sealedBy || []).length >= 2 && b.report.length >= 30; }),
  ],
  hints: [
    'Commence par ce qui agit en ce moment : dans le coffre, <b>Sessions</b> › la session d’Ondalis sur fw01 › Terminer la session, puis « Changer maintenant » sur le compte <code>fw01-admin</code>. Dans PIM (en tant que Karim), <b>Approuver les demandes</b> › Refuser avec une justification, puis retire l’attribution éligible d’Ondalis.',
    'Sur web01 : une liste de révocation. <code>echo \'serial: 2002\' &gt; /tmp/krl.spec</code>, <code>sudo ssh-keygen -k -f /etc/ssh/revoked_keys -s /etc/ssh/user_ca.pub /tmp/krl.spec</code>, <code>RevokedKeys /etc/ssh/revoked_keys</code> dans un fichier de <code>/etc/ssh/sshd_config.d/</code>, <code>sudo sshd -t</code>, <code>sudo systemctl reload ssh</code>. Le fichier doit exister avant le rechargement, sinon plus personne n’entre par clé.',
    'Sur PAW-QL01 : <code>Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Reset-LapsPassword }</code>, puis <code>Disable-ADAccount ondalis-adm</code> et <code>Remove-ADGroupMember Ops-T1 -Members ondalis-adm -Confirm:$false</code>.',
    'Coffre › <b>Bris de glace</b> › urgence02 : « Renouveler maintenant », rédige le rapport post-incident, puis deux dépositaires (Karim et Quentin, via le sélecteur d’identité) scellent l’enveloppe.',
  ],
  solutionSteps: [
    'Coffre (Quentin) › Sessions : terminer la session SES d’Ondalis sur fw01, puis Comptes › fw01-admin › Restituer et Changer maintenant.',
    'PIM (Karim) › Approuver les demandes : refuser la demande d’adm-ondalis avec la justification « Portable volé, demande frauduleuse ». Rôles › Administrateur général › Attributions éligibles : supprimer adm-ondalis.',
    'web01 : echo \'serial: 2002\' > /tmp/krl.spec ; sudo ssh-keygen -k -f /etc/ssh/revoked_keys -s /etc/ssh/user_ca.pub /tmp/krl.spec ; echo \'RevokedKeys /etc/ssh/revoked_keys\' | sudo tee /etc/ssh/sshd_config.d/40-revoked.conf ; sudo sshd -t ; sudo systemctl reload ssh.',
    'PAW-QL01 : Invoke-Command -ComputerName SRV-BILLET01 -ScriptBlock { Reset-LapsPassword } ; Disable-ADAccount ondalis-adm ; Remove-ADGroupMember Ops-T1 -Members ondalis-adm -Confirm:$false.',
    'Coffre › Bris de glace › urgence02 : renouveler le secret, rédiger le rapport post-incident, sceller en tant que Karim puis en tant que Quentin.',
  ],
  solve(L) {
    const s = L.vault.sessions.find(x => x.who === 'ondalis' && x.live);
    if (s) P.vTerminate(L, 'quentin', s.id);
    if (L.vault.accounts['fw01-admin'].checkout) P.vCheckin(L, 'quentin', 'fw01-admin');
    P.vRotate(L, 'fw01-admin', 'quentin', 'incident');
    const r = L.entra.requests.find(x => x.principalId === ID.o && x.status === 'PendingApproval');
    if (r) P.decide(L, r.id, ID.k, false, 'Portable volé chez Ondalis : demande frauduleuse');
    P.removeAssign(L, ID.o, GA, null, ID.k);
    const W = L.lx.web01, caFp = W.files['/etc/ssh/user_ca.pub'].meta.fp;
    W.files['/etc/ssh/revoked_keys'] = P.F('SSHKRL\n', { meta: { kind: 'krl', keys: [], serials: [{ ca: caFp, serial: 2002 }], ids: [], version: 1 } });
    W.files['/etc/ssh/sshd_config.d/40-revoked.conf'] = P.F('RevokedKeys /etc/ssh/revoked_keys\n');
    P.sshdReload(L, 'web01');
    P.lapsProcess(L, 'SRV-BILLET01', true);
    user(L, 'ondalis-adm').enabled = false;
    P.removeMember(L, 'Ops-T1', 'u:ondalis-adm');
    P.bgRotate(L, 'quentin', 'urgence02');
    P.bgReport(L, 'karim', 'urgence02', 'Ouverture le 14/12 à 9 h 00 par Karim : panne MFA, activation PIM impossible. Usage limité à la consultation des journaux de connexion. Secret renouvelé à 10 h 40.');
    P.bgSeal(L, 'karim', 'urgence02');
    P.bgSeal(L, 'quentin', 'urgence02');
  },
};

G.LABS = [m1, m2, m3, m4, m5, m6, m7, m8];
})(typeof window !== 'undefined' ? window : globalThis);
