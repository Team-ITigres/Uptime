/* Uptime · Azure — les 8 missions (G.LABS). Chaque mission se réalise entièrement au terminal (az, pwsh) ; le portail simulé
   partage le même état et reste une alternative. Les missions s'enchaînent : la mise en place d'une mission rejoue les
   solutions des précédentes, puis applique les événements survenus entre-temps (déploiements, incident). */
(function (G) {
'use strict';
const AZ = G.AZ; const { eq } = AZ.util;
const T = 'adm-ql01';
const RG = 'rg-billetterie-prod-frc';
const MG = n => AZ.mgId(n);
const sid = (L, n) => (AZ.subOf(L, n) || {}).id;
const rgId = (L, sub, rg) => AZ.rgIdOf(sid(L, sub), rg);
const prodRg = L => rgId(L, 'sub-aurora-prod', RG);
const ras = (L, who, role, scope) => AZ.api.ras(L, who, role, scope);
const guestId = L => AZ.userOf(L, AZ.GUEST.upn).id;
const ev = (L, n, f) => AZ.evHas(L, n, f);
const reach = (L, vm, ip, port) => AZ.reach(L, vm, ip, port);
const flowOf = (L, vm, ip, port) => { const v = AZ.vmByName(L, vm); if (!v) return {}; return AZ.flow(L, v, { dir: 'Inbound', proto: 'Tcp', srcIp: ip, srcPort: 50000, dstIp: AZ.nicOfVm(L, v).p.ip, dstPort: port }); };
const INTERNET = '203.0.113.50', BASTION = '10.40.1.5', WEB = '10.41.1.4';

// ----------------------------------------------------------------- événements entre les missions (réalisés par d'autres qu'Aurora-infra)
const as = (L, who, fn) => { const prev = L.d.login; L.d.login = { user: who }; try { fn(); } finally { L.d.login = prev; } };
const STAGE = {
  // avant la mission 5 : Hugo a déployé les deux VM avec le script d'Ondalis (az vm create par défaut : IP publique + NSG sur la carte)
  5: L => as(L, 'hugo.petit@aurora-sport.fr', () => {
    const d = L.d; const prod = sid(L, 'sub-aurora-prod');
    const nsg = AZ.addRes(d, { type: 'Microsoft.Network/networkSecurityGroups', sub: prod, rg: RG, name: 'nsg-bil-app', location: 'francecentral', tags: { env: 'prod' }, p: { rules: [AZ.rule('Allow-RDP-Any', 100, 'Inbound', 'Allow', 'Tcp', '*', '*', '*', '3389', 'Ondalis : accès support temporaire')] } });
    AZ.log(d, 'Microsoft.Network/networkSecurityGroups/write', nsg.id, { caller: AZ.GUEST.upn });
    const v = AZ.api.vnet(L, 'vnet-billetterie-prod-frc'); v.p.subnets.find(s => s.name === 'snet-app').nsg = nsg.id;
    const tags = { env: 'prod', owner: 'lea.martin', 'cost-center': 'CC-200', service: 'billetterie' };
    for (const [n, sn, size, pip] of [['vm-bil-web01', 'snet-web', 'Standard_B2s', true], ['vm-bil-app01', 'snet-app', 'Standard_D2s_v5', false]]) {
      const vm = AZ.vm0(d, prod, RG, n, { size, image: 'Ubuntu2404', vnet: 'vnet-billetterie-prod-frc', subnet: sn, zone: '1', pip, nicNsg: pip, tags });
      AZ.log(d, 'Microsoft.Compute/virtualMachines/write', vm.id);
    }
  }),
  // avant la mission 7 : le coffre du pilote, en stratégies d'accès, sans protection contre la purge
  7: L => as(L, AZ.GUEST.upn, () => {
    const d = L.d; const prod = sid(L, 'sub-aurora-prod');
    const kv = AZ.addRes(d, { type: 'Microsoft.KeyVault/vaults', sub: prod, rg: RG, name: 'kv-bil-prod-frc01', location: 'francecentral', tags: { env: 'prod' }, p: { rbac: false, purge: false, days: 90, publicAccess: 'Enabled', secrets: [{ name: 'sql-admin-password', value: 'Ondalis-Pilote-2026!', ver: AZ.util.hex('sv0', 32), enabled: true, t: -30000 }], policies: [{ oid: guestId(L), secrets: ['all'] }], uri: 'https://kv-bil-prod-frc01.vault.azure.net/' } });
    AZ.log(d, 'Microsoft.KeyVault/vaults/write', kv.id, { t: -30000 });
  }),
  // avant la mission 8 : l'incident du week-end
  8: L => {
    const d = L.d; const prod = sid(L, 'sub-aurora-prod'); const t0 = d.clock;
    d.ras.push({ id: AZ.util.guid('ra:boss'), pid: guestId(L), ptype: 'User', role: 'b24988ac-6180-42a0-ab88-20f7382dd24c', scope: prodRg(L), by: 'hugo.petit@aurora-sport.fr', t: t0 - 900 });
    AZ.log(d, 'Microsoft.Authorization/roleAssignments/write', prodRg(L), { caller: 'hugo.petit@aurora-sport.fr', t: t0 - 900 });
    const g = AZ.GUEST.upn;
    const nsg = AZ.api.nsg(L, 'nsg-bil-app'); nsg.p.rules.push(AZ.rule('Allow-RDP-Support', 120, 'Inbound', 'Allow', 'Tcp', '*', '*', '*', '3389', 'support Ondalis'));
    AZ.log(d, 'Microsoft.Network/networkSecurityGroups/securityRules/write', nsg.id + '/securityRules/Allow-RDP-Support', { caller: g, t: t0 - 700 });
    const v = AZ.addRes(d, { type: 'Microsoft.Network/virtualNetworks', sub: prod, rg: RG, name: 'vm-tmp-exportVNET', location: 'eastus', tags: {}, p: { prefixes: ['10.0.0.0/16'], subnets: [{ name: 'vm-tmp-exportSubnet', prefix: '10.0.0.0/24', nsg: null }], peerings: [] } });
    AZ.log(d, 'Microsoft.Network/virtualNetworks/write', v.id, { caller: g, t: t0 - 640 });
    const vm = AZ.vm0(d, prod, RG, 'vm-tmp-export', { size: 'Standard_D4s_v5', image: 'Ubuntu2404', vnet: 'vm-tmp-exportVNET', subnet: 'vm-tmp-exportSubnet', pip: true, nicNsg: true, tags: {} });
    vm.location = 'eastus'; for (const r of d.res) if (/vm-tmp-export/.test(r.name)) r.location = 'eastus';
    AZ.log(d, 'Microsoft.Compute/virtualMachines/write', vm.id, { caller: g, t: t0 - 630 });
    AZ.log(d, 'Microsoft.Compute/virtualMachines/runCommand/action', vm.id, { caller: g, t: t0 - 400 });
  },
};
function setupUpTo(n) {
  return L => { for (let k = 1; k <= n; k++) { if (STAGE[k]) STAGE[k](L); if (k < n) AZ.replay(L, LABS[k - 1].solution[T]); } };
}
const replaySolve = lab => L => AZ.replay(L, lab.solution[T]);

const LABS = [
// =================================================================== 1
{ id: 'azure-1', n: 1, title: 'Prendre pied dans le locataire', level: 'Fondation', mins: 15,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>Lundi matin, Karim te confie les clés du locataire Azure d'Aurora : quatre abonnements créés par Ondalis pendant le pilote, aucune règle commune. Avant de toucher à quoi que ce soit, il faut se connecter proprement et poser le premier groupe de ressources de la billetterie <b>selon la convention d'Aurora</b>.</p>
<ul><li>Connecte-toi avec ton compte <code>infra@aurora-sport.fr</code> (MFA obligatoire, pas de secret en clair) et fais l'inventaire des abonnements.</li>
<li>Travaille dans <b>sub-aurora-prod</b> et règle la sortie par défaut du CLI en tableau.</li>
<li>Crée <code>rg-billetterie-prod-frc</code> à Paris (<code>francecentral</code>) avec les quatre balises obligatoires : <code>env=prod</code>, <code>owner=lea.martin</code>, <code>cost-center=CC-200</code>, <code>service=billetterie</code>.</li>
<li>Le hub réseau (<code>rg-hub-network-frc</code>, abonnement <b>sub-aurora-connectivity</b>) porte tout le transit d'Aurora : pose un verrou qui empêche sa suppression.</li></ul>`,
  objectives: [
    { t: 'Session Azure CLI ouverte avec infra@aurora-sport.fr', c: L => !!L.d.login && L.d.login.user === 'infra@aurora-sport.fr' },
    { t: 'Abonnement actif : sub-aurora-prod', c: L => (AZ.curSub(L) || {}).name === 'sub-aurora-prod' },
    { t: 'Sortie par défaut du CLI réglée sur « table »', c: L => L.d.config.output === 'table' },
    { t: 'rg-billetterie-prod-frc existe dans sub-aurora-prod, région francecentral', c: L => { const g = AZ.api.rg(L, RG, 'sub-aurora-prod'); return !!g && g.location === 'francecentral'; } },
    { t: 'Les quatre balises obligatoires ont les bonnes valeurs', c: L => { const g = AZ.api.rg(L, RG, 'sub-aurora-prod'); return !!g && g.tags.env === 'prod' && g.tags.owner === 'lea.martin' && g.tags['cost-center'] === 'CC-200' && g.tags.service === 'billetterie'; } },
    { t: 'Verrou CanNotDelete posé sur rg-hub-network-frc', c: L => L.d.locks.some(k => eq(k.scope, rgId(L, 'sub-aurora-connectivity', 'rg-hub-network-frc')) && k.level === 'CanNotDelete') },
  ],
  hints: [
    'Tout commence par <code>az login</code>. Sur un poste sans navigateur intégré, <code>--use-device-code</code> affiche un code à saisir sur <code>microsoft.com/devicelogin</code>.',
    'L\'abonnement par défaut n\'est pas forcément le bon : <code>az account list -o table</code> puis <code>az account set --subscription &lt;nom&gt;</code>. Le format de sortie se règle une fois pour toutes avec <code>az config set core.output=table</code>.',
    '<code>az group create</code> attend <code>--name</code>, <code>--location</code> et accepte <code>--tags clé=valeur clé=valeur…</code> (séparées par des espaces, pas des virgules).',
    'Le verrou se pose sur le groupe du hub, qui vit dans un autre abonnement : <code>az lock create --name lock-hub-nodelete --lock-type CanNotDelete --resource-group rg-hub-network-frc --subscription sub-aurora-connectivity</code>.',
  ],
  solution: { [T]: [
    'az login --use-device-code',
    'az account list -o table',
    'az account set --subscription sub-aurora-prod',
    'az config set core.output=table',
    'az group create --name rg-billetterie-prod-frc --location francecentral --tags env=prod owner=lea.martin cost-center=CC-200 service=billetterie',
    'az group show --name rg-billetterie-prod-frc --query tags -o json',
    'az lock create --name lock-hub-nodelete --lock-type CanNotDelete --resource-group rg-hub-network-frc --subscription sub-aurora-connectivity --notes "Hub réseau partagé : suppression interdite"',
    'az lock list --resource-group rg-hub-network-frc --subscription sub-aurora-connectivity',
  ].join('\n') },
  solutionSteps: ['Terminal : <code>az login --use-device-code</code>, puis <code>az account set --subscription sub-aurora-prod</code> et <code>az config set core.output=table</code>.', 'Portail : Groupes de ressources → Créer, nom <code>rg-billetterie-prod-frc</code>, région France Central, onglet Balises : les quatre balises.', 'Portail : rg-hub-network-frc → Verrous (menu Paramètres) → Ajouter, type de verrou « Supprimer » (CanNotDelete).'],
},
// =================================================================== 2
{ id: 'azure-2', n: 2, title: 'Une hiérarchie qui porte la gouvernance', level: 'Fondation', mins: 20,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>Les quatre abonnements sont accrochés directement au <b>Tenant Root Group</b> : impossible d'y appliquer une règle à un ensemble cohérent sans tout toucher. Tu poses la hiérarchie de groupes d'administration recommandée par le Cloud Adoption Framework, en version allégée pour Aurora.</p>
<ul><li>Sous la racine : <code>mg-aurora</code> (nom affiché « Aurora »).</li>
<li>Sous <code>mg-aurora</code> : <code>mg-platform</code>, <code>mg-landingzones</code>, <code>mg-sandbox</code>.</li>
<li>Range les abonnements : connectivité → plateforme ; production et développement → zones d'accueil ; bac à sable → sandbox.</li></ul>
<p>Cette fois, fais-le en <b>PowerShell</b> (<code>pwsh</code>, module Az.Resources) : c'est la langue de Quentin et des runbooks d'Aurora.</p>`,
  objectives: [
    { t: 'mg-aurora existe directement sous le Tenant Root Group', c: L => { const m = AZ.api.mg(L, 'mg-aurora'); return !!m && m.parent === AZ.TENANT.id; } },
    { t: 'mg-platform, mg-landingzones et mg-sandbox sont enfants de mg-aurora', c: L => ['mg-platform', 'mg-landingzones', 'mg-sandbox'].every(n => { const m = AZ.api.mg(L, n); return !!m && m.parent === 'mg-aurora'; }) },
    { t: 'sub-aurora-connectivity est rangé sous mg-platform', c: L => (AZ.subOf(L, 'sub-aurora-connectivity') || {}).mg === 'mg-platform' },
    { t: 'sub-aurora-prod et sub-aurora-dev sont rangés sous mg-landingzones', c: L => ['sub-aurora-prod', 'sub-aurora-dev'].every(n => (AZ.subOf(L, n) || {}).mg === 'mg-landingzones') },
    { t: 'sub-aurora-sandbox est rangé sous mg-sandbox', c: L => (AZ.subOf(L, 'sub-aurora-sandbox') || {}).mg === 'mg-sandbox' },
  ],
  hints: [
    'Passe en PowerShell avec <code>pwsh</code>. <code>Get-AzManagementGroup</code> liste les groupes existants : seul le Tenant Root Group (nommé par l\'ID du locataire) est là.',
    '<code>New-AzManagementGroup -GroupId \'mg-aurora\' -DisplayName \'Aurora\'</code> crée un groupe sous la racine. Pour un enfant, ajoute <code>-ParentId \'/providers/Microsoft.Management/managementGroups/mg-aurora\'</code> (un ID complet, pas un simple nom).',
    'Le déplacement d\'un abonnement se fait avec <code>New-AzManagementGroupSubscription -GroupId &lt;groupe&gt; -SubscriptionId &lt;GUID&gt;</code>. Récupère le GUID avec <code>$s = Get-AzSubscription -SubscriptionName \'…\'</code> puis <code>$s.Id</code>.',
    'Vérifie avec <code>Get-AzManagementGroup -GroupId \'mg-aurora\' -Expand</code>, puis <code>exit</code> pour revenir à bash.',
  ],
  solution: { [T]: [
    'pwsh',
    'Get-AzManagementGroup',
    "New-AzManagementGroup -GroupId 'mg-aurora' -DisplayName 'Aurora'",
    "New-AzManagementGroup -GroupId 'mg-platform' -DisplayName 'Plateforme' -ParentId '/providers/Microsoft.Management/managementGroups/mg-aurora'",
    "New-AzManagementGroup -GroupId 'mg-landingzones' -DisplayName 'Zones d''accueil' -ParentId '/providers/Microsoft.Management/managementGroups/mg-aurora'",
    "New-AzManagementGroup -GroupId 'mg-sandbox' -DisplayName 'Bac à sable' -ParentId '/providers/Microsoft.Management/managementGroups/mg-aurora'",
    "$conn = Get-AzSubscription -SubscriptionName 'sub-aurora-connectivity'",
    "New-AzManagementGroupSubscription -GroupId 'mg-platform' -SubscriptionId $conn.Id",
    "$prod = Get-AzSubscription -SubscriptionName 'sub-aurora-prod'",
    "New-AzManagementGroupSubscription -GroupId 'mg-landingzones' -SubscriptionId $prod.Id",
    "$dev = Get-AzSubscription -SubscriptionName 'sub-aurora-dev'",
    "New-AzManagementGroupSubscription -GroupId 'mg-landingzones' -SubscriptionId $dev.Id",
    "$sbx = Get-AzSubscription -SubscriptionName 'sub-aurora-sandbox'",
    "New-AzManagementGroupSubscription -GroupId 'mg-sandbox' -SubscriptionId $sbx.Id",
    "Get-AzManagementGroup -GroupId 'mg-aurora' -Expand",
    'exit',
  ].join('\n') },
  solutionSteps: ['Portail : Groupes d\'administration → Créer « mg-aurora » sous la racine, puis les trois enfants en choisissant mg-aurora comme groupe d\'administration parent.', 'Portail : ouvre chaque groupe → « Ajouter un abonnement » dans la barre de commandes et choisis l\'abonnement correspondant.'],
},
// =================================================================== 3
{ id: 'azure-3', n: 3, title: 'Le moindre privilège, pour de vrai', level: 'Intermédiaire', mins: 30,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>L'audit des accès est sévère : le compte invité d'Ondalis est <b>Owner</b> de l'abonnement de production, Léa a un rôle <b>Contributor</b> attribué directement à son nom sur tout l'abonnement, et la direction n'a aucun accès en lecture.</p>
<p>Karim tranche : « Ondalis garde de quoi redémarrer les VM de la billetterie, rien de plus. Les accès passent par des groupes. »</p>
<ul><li>Retire l'Owner d'Ondalis et le Contributor direct de Léa sur <code>sub-aurora-prod</code>.</li>
<li>Crée un rôle personnalisé <b>« Opérateur VM billetterie »</b> : lecture, démarrage, redémarrage et désallocation des VM, rien d'autre, assignable uniquement sur <code>${RG}</code>. Attribue-le au compte d'Ondalis sur ce groupe.</li>
<li><code>grp-az-billetterie-ops</code> reçoit <b>Virtual Machine Contributor</b> sur ce groupe de ressources (pas plus haut).</li>
<li><code>grp-az-readers</code> reçoit <b>Reader</b> sur <code>mg-aurora</code> : une attribution, tous les abonnements.</li>
<li>Ne touche pas au compte d'urgence <code>bg-admin01</code> : il garde Owner à la racine.</li></ul>`,
  objectives: [
    { t: 'Le compte invité d\'Ondalis n\'a plus aucun rôle Owner', c: L => !ras(L, AZ.GUEST.upn, 'Owner').length },
    { t: 'Léa n\'a plus de Contributor direct sur sub-aurora-prod', c: L => !ras(L, 'lea.martin', 'Contributor', AZ.api.subScope(L, 'sub-aurora-prod')).length },
    { t: 'Rôle « Opérateur VM billetterie » : lecture/start/restart/deallocate seulement, assignable sur le groupe de la billetterie', c: L => { const d = L.d.defs.find(x => x.roleName === 'Opérateur VM billetterie'); if (!d) return false; const ok = a => AZ.permits(d, a); return ok('Microsoft.Compute/virtualMachines/start/action') && ok('Microsoft.Compute/virtualMachines/deallocate/action') && ok('Microsoft.Compute/virtualMachines/restart/action') && ok('Microsoft.Compute/virtualMachines/read') && !ok('Microsoft.Compute/virtualMachines/write') && !ok('Microsoft.Compute/virtualMachines/delete') && !ok('Microsoft.Authorization/roleAssignments/write') && d.scopes.length === 1 && eq(d.scopes[0], prodRg(L)); } },
    { t: 'Ondalis a ce rôle personnalisé sur rg-billetterie-prod-frc', c: L => ras(L, AZ.GUEST.upn, 'Opérateur VM billetterie', prodRg(L)).length === 1 },
    { t: 'grp-az-billetterie-ops : Virtual Machine Contributor sur le groupe de ressources', c: L => ras(L, 'grp-az-billetterie-ops', 'Virtual Machine Contributor', prodRg(L)).length === 1 },
    { t: 'grp-az-readers : Reader sur mg-aurora', c: L => ras(L, 'grp-az-readers', 'Reader', MG('mg-aurora')).length === 1 },
    { t: 'Le compte d\'urgence garde Owner sur le Tenant Root Group', c: L => ras(L, AZ.BREAKGLASS, 'Owner', MG(AZ.TENANT.id)).length === 1 },
  ],
  hints: [
    'Fais d\'abord l\'état des lieux : <code>az role assignment list --all -o table</code>. Le paramètre <code>--query "[?principalType==\'User\']"</code> isole les attributions faites à des personnes plutôt qu\'à des groupes.',
    'Un invité a un UPN en <code>#EXT#</code> peu pratique : récupère son ID d\'objet avec <code>az ad user list --filter "userType eq \'Guest\'" --query "[0].id" -o tsv</code> et range-le dans une variable. Pour supprimer : <code>az role assignment delete --assignee $OID --role Owner --scope /subscriptions/$PROD</code>.',
    'Un rôle personnalisé se décrit en JSON (<code>Name</code>, <code>Description</code>, <code>Actions</code>, <code>NotActions</code>, <code>AssignableScopes</code>). Écris-le avec <code>cat &gt; vm-operator.json &lt;&lt;EOF</code> … <code>EOF</code> (sans guillemets autour de EOF, <code>$RG</code> est remplacé), puis <code>az role definition create --role-definition @vm-operator.json</code>.',
    'Pour un groupe, passe son ID : <code>GID=$(az ad group show --group grp-az-billetterie-ops --query id -o tsv)</code> puis <code>az role assignment create --assignee-object-id $GID --assignee-principal-type Group --role "Virtual Machine Contributor" --scope $RG</code>. Même logique pour <code>grp-az-readers</code> avec <code>--scope /providers/Microsoft.Management/managementGroups/mg-aurora</code>.',
  ],
  solution: { [T]: [
    'az role assignment list --all --query "[?principalType==\'User\'].{qui:principalName, role:roleDefinitionName, portee:scope}" -o table',
    'PROD=$(az account show --name sub-aurora-prod --query id -o tsv)',
    'RG=/subscriptions/$PROD/resourceGroups/rg-billetterie-prod-frc',
    'OID=$(az ad user list --filter "userType eq \'Guest\'" --query "[0].id" -o tsv)',
    'az role assignment delete --assignee $OID --role Owner --scope /subscriptions/$PROD',
    'az role assignment delete --assignee lea.martin@aurora-sport.fr --role Contributor --scope /subscriptions/$PROD',
    'cat > vm-operator.json <<EOF',
    '{',
    '  "Name": "Opérateur VM billetterie",',
    '  "Description": "Démarrer, redémarrer et désallouer les VM de la billetterie, sans pouvoir les créer, les modifier ni les supprimer.",',
    '  "Actions": [',
    '    "Microsoft.Compute/virtualMachines/read",',
    '    "Microsoft.Compute/virtualMachines/instanceView/read",',
    '    "Microsoft.Compute/virtualMachines/start/action",',
    '    "Microsoft.Compute/virtualMachines/restart/action",',
    '    "Microsoft.Compute/virtualMachines/deallocate/action",',
    '    "Microsoft.Resources/subscriptions/resourceGroups/read"',
    '  ],',
    '  "NotActions": [],',
    '  "AssignableScopes": ["$RG"]',
    '}',
    'EOF',
    'az role definition create --role-definition @vm-operator.json',
    'az role assignment create --assignee-object-id $OID --assignee-principal-type User --role "Opérateur VM billetterie" --scope $RG',
    'GID=$(az ad group show --group grp-az-billetterie-ops --query id -o tsv)',
    'az role assignment create --assignee-object-id $GID --assignee-principal-type Group --role "Virtual Machine Contributor" --scope $RG',
    'READERS=$(az ad group show --group grp-az-readers --query id -o tsv)',
    'az role assignment create --assignee-object-id $READERS --assignee-principal-type Group --role Reader --scope /providers/Microsoft.Management/managementGroups/mg-aurora',
    'az role assignment list --scope $RG --include-inherited -o table',
  ].join('\n') },
  solutionSteps: ['Portail : abonnement sub-aurora-prod → Contrôle d\'accès (IAM) → onglet Attributions de rôles : coche Owner (Support Ondalis) et Contributor (Léa Martin), puis Supprimer.', 'Portail : rg-billetterie-prod-frc → Contrôle d\'accès (IAM) → Ajouter → Ajouter un rôle personnalisé : nom « Opérateur VM billetterie », autorisations virtualMachines/read, start/action, restart/action et deallocate/action, étendue attribuable = le groupe (ou le fichier JSON au terminal).', 'Portail : rg-billetterie-prod-frc → IAM → Ajouter une attribution de rôle : « Opérateur VM billetterie » pour Ondalis, « Virtual Machine Contributor » pour grp-az-billetterie-ops ; mg-aurora → IAM → « Reader » pour grp-az-readers.'],
},
// =================================================================== 4
{ id: 'azure-4', n: 4, title: 'Un spoke dans le hub', level: 'Intermédiaire', mins: 25,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>La billetterie a besoin de son réseau. Le plan d'adressage d'Aurora réserve <b>10.40.0.0/16</b> au hub, <b>10.41.0.0/16</b> à la billetterie de production, <b>10.42.0.0/16</b> à la billetterie de développement et <b>10.44.0.0/16</b> à la boutique : jamais de chevauchement, sinon pas d'appairage possible.</p>
<ul><li>Crée <code>vnet-billetterie-prod-frc</code> (10.41.0.0/16, francecentral) dans <code>${RG}</code>, avec trois sous-réseaux : <code>snet-web</code> 10.41.1.0/24, <code>snet-app</code> 10.41.2.0/24, <code>snet-data</code> 10.41.3.0/24.</li>
<li>Appaire-le au hub <code>vnet-hub-frc</code> (abonnement <b>sub-aurora-connectivity</b>) <b>dans les deux sens</b>, en autorisant le trafic transféré (le futur pare-feu du hub en aura besoin).</li></ul>`,
  objectives: [
    { t: 'vnet-billetterie-prod-frc existe dans rg-billetterie-prod-frc (10.41.0.0/16, francecentral)', c: L => { const v = AZ.api.vnet(L, 'vnet-billetterie-prod-frc'); return !!v && eq(v.rg, RG) && v.location === 'francecentral' && v.p.prefixes.length === 1 && v.p.prefixes[0] === '10.41.0.0/16'; } },
    { t: 'Sous-réseaux snet-web, snet-app et snet-data avec les préfixes du plan', c: L => { const v = AZ.api.vnet(L, 'vnet-billetterie-prod-frc'); const p = n => ((v && v.p.subnets.find(s => s.name === n)) || {}).prefix; return p('snet-web') === '10.41.1.0/24' && p('snet-app') === '10.41.2.0/24' && p('snet-data') === '10.41.3.0/24'; } },
    { t: 'Aucun chevauchement avec les autres VNet d\'Aurora', c: L => !!AZ.api.vnet(L, 'vnet-billetterie-prod-frc') && !AZ.api.overlapsAny(L, 'vnet-billetterie-prod-frc') },
    { t: 'Appairage spoke → hub à l\'état Connected', c: L => (AZ.api.peering(L, 'vnet-billetterie-prod-frc', 'vnet-hub-frc') || {}).state === 'Connected' },
    { t: 'Appairage hub → spoke à l\'état Connected', c: L => (AZ.api.peering(L, 'vnet-hub-frc', 'vnet-billetterie-prod-frc') || {}).state === 'Connected' },
    { t: 'Trafic transféré autorisé dans les deux sens', c: L => !!(AZ.api.peering(L, 'vnet-billetterie-prod-frc', 'vnet-hub-frc') || {}).fwd && !!(AZ.api.peering(L, 'vnet-hub-frc', 'vnet-billetterie-prod-frc') || {}).fwd },
  ],
  hints: [
    'Vérifie d\'abord ce qui existe : <code>az network vnet list --subscription sub-aurora-connectivity -o table</code> (et <code>sub-aurora-dev</code>). Le préfixe 10.42.0.0/16 est déjà pris.',
    '<code>az network vnet create</code> sait créer le premier sous-réseau (<code>--subnet-name</code>, <code>--subnet-prefixes</code>) ; les autres se créent avec <code>az network vnet subnet create --vnet-name … --address-prefixes …</code>.',
    'Un appairage entre deux abonnements exige l\'<b>ID complet</b> du VNet distant : <code>HUB=$(az network vnet show -g rg-hub-network-frc -n vnet-hub-frc --subscription sub-aurora-connectivity --query id -o tsv)</code>.',
    'Un appairage se crée de chaque côté : tant que le retour n\'existe pas, l\'état reste <code>Initiated</code>. Côté hub, n\'oublie pas <code>--subscription sub-aurora-connectivity</code>, et <code>--allow-forwarded-traffic</code> des deux côtés.',
  ],
  solution: { [T]: [
    'az network vnet list --subscription sub-aurora-connectivity -o table',
    'az network vnet list --subscription sub-aurora-dev -o table',
    'az network vnet create -g rg-billetterie-prod-frc -n vnet-billetterie-prod-frc --address-prefixes 10.41.0.0/16 --subnet-name snet-web --subnet-prefixes 10.41.1.0/24 --location francecentral',
    'az network vnet subnet create -g rg-billetterie-prod-frc --vnet-name vnet-billetterie-prod-frc -n snet-app --address-prefixes 10.41.2.0/24',
    'az network vnet subnet create -g rg-billetterie-prod-frc --vnet-name vnet-billetterie-prod-frc -n snet-data --address-prefixes 10.41.3.0/24',
    'HUB=$(az network vnet show -g rg-hub-network-frc -n vnet-hub-frc --subscription sub-aurora-connectivity --query id -o tsv)',
    'SPOKE=$(az network vnet show -g rg-billetterie-prod-frc -n vnet-billetterie-prod-frc --query id -o tsv)',
    'az network vnet peering create -g rg-billetterie-prod-frc --vnet-name vnet-billetterie-prod-frc -n peer-billetterie-to-hub --remote-vnet $HUB --allow-vnet-access --allow-forwarded-traffic',
    'az network vnet peering create -g rg-hub-network-frc --vnet-name vnet-hub-frc -n peer-hub-to-billetterie --remote-vnet $SPOKE --allow-vnet-access --allow-forwarded-traffic --subscription sub-aurora-connectivity',
    'az network vnet peering list -g rg-hub-network-frc --vnet-name vnet-hub-frc --subscription sub-aurora-connectivity -o table',
  ].join('\n') },
  solutionSteps: ['Portail : Réseaux virtuels → Créer : onglet Adresses IP, espace 10.41.0.0/16 et les sous-réseaux snet-web, snet-app, snet-data (ou après coup : Sous-réseaux → + Sous-réseau).', 'Portail : vnet-billetterie-prod-frc → Appairages → Ajouter, réseau virtuel distant vnet-hub-frc, « Autoriser le trafic transféré » coché, appairage créé aussi sur le hub.'],
},
// =================================================================== 5
{ id: 'azure-5', n: 5, title: 'Fermer les portes, ouvrir les bonnes', level: 'Intermédiaire', mins: 30,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>Hugo a déployé <code>vm-bil-web01</code> (frontal, IP publique) et <code>vm-bil-app01</code> (API) avec le script d'Ondalis. Résultat : le frontal n'accepte pas HTTPS mais expose SSH à Internet via le NSG créé sur sa carte réseau, et le NSG du sous-réseau applicatif laisse passer RDP depuis n'importe où.</p>
<p>Objectif : un NSG <b>par sous-réseau</b>, des règles lisibles, et la preuve par Network Watcher.</p>
<ul><li><code>nsg-bil-web</code> associé à <code>snet-web</code> : HTTPS depuis Internet, SSH seulement depuis <code>AzureBastionSubnet</code> (10.40.1.0/26). Plus de NSG sur la carte du frontal.</li>
<li><code>nsg-bil-app</code> : plus de RDP ; 8080 depuis <code>snet-web</code>, SSH depuis le Bastion, et tout le reste du trafic interne refusé.</li>
<li>Vérifie au moins un flux avec <code>az network watcher test-ip-flow</code>.</li></ul>`,
  objectives: [
    { t: 'nsg-bil-web est associé au sous-réseau snet-web', c: L => { const n = AZ.api.nsg(L, 'nsg-bil-web'); const v = AZ.api.vnet(L, 'vnet-billetterie-prod-frc'); return !!n && !!v && eq((v.p.subnets.find(s => s.name === 'snet-web') || {}).nsg, n.id); } },
    { t: 'Internet → vm-bil-web01:443 autorisé', c: L => reach(L, 'vm-bil-web01', INTERNET, 443) === 'Allow' },
    { t: 'Internet → vm-bil-web01:22 refusé', c: L => reach(L, 'vm-bil-web01', INTERNET, 22) === 'Deny' },
    { t: 'SSH depuis le Bastion (10.40.1.0/26) autorisé par une règle explicite sur les deux VM', c: L => ['vm-bil-web01', 'vm-bil-app01'].every(n => { const f = flowOf(L, n, BASTION, 22); return f.access === 'Allow' && /^securityRules\//.test(f.rule); }) },
    { t: 'Internet → vm-bil-app01:3389 refusé', c: L => reach(L, 'vm-bil-app01', INTERNET, 3389) === 'Deny' },
    { t: 'Frontal → API : 8080 autorisé, 22 refusé (micro-segmentation)', c: L => reach(L, 'vm-bil-app01', WEB, 8080) === 'Allow' && reach(L, 'vm-bil-app01', WEB, 22) === 'Deny' },
    { t: 'Un flux vérifié avec Network Watcher (test-ip-flow)', c: L => ev(L, 'ipflow') },
  ],
  hints: [
    'Commence par regarder : <code>az network nic show -g rg-billetterie-prod-frc -n vm-bil-web01VMNic --query networkSecurityGroup</code> et <code>az network nsg rule list -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -o table</code>. En entrée, le NSG du sous-réseau puis celui de la carte s\'appliquent : <b>les deux</b> doivent autoriser.',
    '<code>az network nsg rule create</code> : <code>--priority</code> (100 à 4096, la plus petite gagne), <code>--source-address-prefixes</code> (un préfixe ou une étiquette de service comme <code>Internet</code>), <code>--destination-port-ranges</code>. Attention : sans ce dernier, la CLI met 80 par défaut.',
    'Associer un NSG à un sous-réseau : <code>az network vnet subnet update … -n snet-web --network-security-group nsg-bil-web</code>. Retirer celui de la carte : <code>az network nic update -g … -n vm-bil-web01VMNic --remove networkSecurityGroup</code>, puis le supprimer.',
    'La règle par défaut <code>AllowVnetInBound</code> (65000) laisse tout passer entre VNet appairés : ajoute une règle <code>Deny</code> de <code>VirtualNetwork</code> vers <code>VirtualNetwork</code> en priorité 4000, après tes autorisations. Teste : <code>az network watcher test-ip-flow -g … --vm vm-bil-web01 --direction Inbound --protocol TCP --local 10.41.1.4:22 --remote 203.0.113.10:50000</code>.',
  ],
  solution: { [T]: [
    'az network nic show -g rg-billetterie-prod-frc -n vm-bil-web01VMNic --query networkSecurityGroup.id -o tsv',
    'az network nsg create -g rg-billetterie-prod-frc -n nsg-bil-web --tags env=prod service=billetterie',
    'az network nsg rule create -g rg-billetterie-prod-frc --nsg-name nsg-bil-web -n Allow-HTTPS-Internet --priority 100 --direction Inbound --access Allow --protocol Tcp --source-address-prefixes Internet --destination-port-ranges 443',
    'az network nsg rule create -g rg-billetterie-prod-frc --nsg-name nsg-bil-web -n Allow-SSH-Bastion --priority 110 --direction Inbound --access Allow --protocol Tcp --source-address-prefixes 10.40.1.0/26 --destination-port-ranges 22',
    'az network vnet subnet update -g rg-billetterie-prod-frc --vnet-name vnet-billetterie-prod-frc -n snet-web --network-security-group nsg-bil-web',
    'az network nic update -g rg-billetterie-prod-frc -n vm-bil-web01VMNic --remove networkSecurityGroup',
    'az network nsg delete -g rg-billetterie-prod-frc -n vm-bil-web01NSG',
    'az network nsg rule list -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -o table',
    'az network nsg rule delete -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -n Allow-RDP-Any',
    'az network nsg rule create -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -n Allow-8080-Web --priority 100 --protocol Tcp --source-address-prefixes 10.41.1.0/24 --destination-port-ranges 8080',
    'az network nsg rule create -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -n Allow-SSH-Bastion --priority 110 --protocol Tcp --source-address-prefixes 10.40.1.0/26 --destination-port-ranges 22',
    "az network nsg rule create -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -n Deny-VNet-Inbound --priority 4000 --access Deny --protocol '*' --source-address-prefixes VirtualNetwork --destination-address-prefixes VirtualNetwork --destination-port-ranges '*'",
    'az network watcher test-ip-flow -g rg-billetterie-prod-frc --vm vm-bil-web01 --direction Inbound --protocol TCP --local 10.41.1.4:22 --remote 203.0.113.10:50000',
    'az network watcher test-ip-flow -g rg-billetterie-prod-frc --vm vm-bil-app01 --direction Inbound --protocol TCP --local 10.41.2.4:8080 --remote 10.41.1.4:50000',
  ].join('\n') },
  solutionSteps: ['Portail : Groupes de sécurité réseau → Créer nsg-bil-web, puis Règles de sécurité de trafic entrant → Ajouter 443 (Internet) et 22 (10.40.1.0/26), et Sous-réseaux → Associer snet-web.', 'Portail : interface réseau vm-bil-web01VMNic → Groupe de sécurité réseau → Dissocier, puis supprimer vm-bil-web01NSG.', 'Portail : nsg-bil-app → Règles de sécurité de trafic entrant : coche Allow-RDP-Any puis Supprimer, ajoute 8080 depuis 10.41.1.0/24, 22 depuis le Bastion, refus VirtualNetwork en 4000.', 'Portail : Network Watcher → Vérification des flux IP.'],
},
// =================================================================== 6
{ id: 'azure-6', n: 6, title: 'Des VM sans porte sur la rue', level: 'Intermédiaire', mins: 30,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>La billetterie passe en haute disponibilité avant la vente des abonnements 2027. Règle d'Aurora : <b>aucune VM avec une IP publique</b>, administration par <b>Azure Bastion</b> et connexion SSH avec les comptes Entra ID, pas avec des clés qui traînent.</p>
<ul><li>Déploie Bastion (SKU Standard, IP publique Standard <code>pip-bas-hub-frc</code>) dans le hub, sur <code>AzureBastionSubnet</code>.</li>
<li>Retire l'IP publique de <code>vm-bil-web01</code> et supprime-la.</li>
<li>Crée <code>vm-bil-app02</code> : Ubuntu 24.04, <code>Standard_D2s_v5</code>, <b>zone 2</b> (app01 est en zone 1), dans <code>snet-app</code>, sans IP publique ni NSG de carte, avec les balises de la billetterie.</li>
<li>Installe l'extension de connexion Entra sur app02 ; <code>grp-az-billetterie-ops</code> reçoit <b>Virtual Machine User Login</b> sur le groupe, l'équipe plateforme <b>Virtual Machine Administrator Login</b>. Prouve que tu entres par Bastion avec ton compte Entra.</li>
<li>Au passage : <code>vm-bil-dev01</code> est « arrêtée » depuis deux jours mais toujours facturée. Règle ça.</li></ul>`,
  objectives: [
    { t: 'Bastion bas-hub-frc (Standard) déployé dans vnet-hub-frc', c: L => { const b = AZ.api.res(L, 'Microsoft.Network/bastionHosts', 'bas-hub-frc'); return !!b && b.p.sku === 'Standard' && eq(b.p.vnet, (AZ.api.vnet(L, 'vnet-hub-frc') || {}).id); } },
    { t: 'vm-bil-web01 n\'a plus d\'IP publique et l\'adresse a été supprimée', c: L => { const vm = AZ.api.vm(L, 'vm-bil-web01'); return !!vm && !AZ.nicOfVm(L, vm).p.pip && !AZ.api.res(L, 'Microsoft.Network/publicIPAddresses', 'vm-bil-web01PublicIP'); } },
    { t: 'vm-bil-app02 : Standard_D2s_v5, zone 2, dans snet-app, sans IP publique ni NSG de carte', c: L => { const vm = AZ.api.vm(L, 'vm-bil-app02'); if (!vm) return false; const nic = AZ.nicOfVm(L, vm); return vm.p.size === 'Standard_D2s_v5' && vm.p.zone === '2' && nic.p.subnet === 'snet-app' && eq(nic.p.vnet, (AZ.api.vnet(L, 'vnet-billetterie-prod-frc') || {}).id) && !nic.p.pip && !nic.p.nsg && vm.tags['cost-center'] === 'CC-200'; } },
    { t: 'Extension AADSSHLoginForLinux installée sur vm-bil-app02', c: L => { const vm = AZ.api.vm(L, 'vm-bil-app02'); return !!vm && vm.p.ext.includes('AADSSHLoginForLinux'); } },
    { t: 'Rôles de connexion : User Login pour grp-az-billetterie-ops, Administrator Login pour grp-az-platform-admins', c: L => ras(L, 'grp-az-billetterie-ops', 'Virtual Machine User Login', prodRg(L)).length === 1 && ras(L, 'grp-az-platform-admins', 'Virtual Machine Administrator Login', prodRg(L)).length === 1 },
    { t: 'Connexion SSH Entra réussie sur vm-bil-app02 via Bastion', c: L => ev(L, 'bastion_ssh', e => e.ok && e.vm === 'vm-bil-app02' && e.auth === 'aad') },
    { t: 'vm-bil-dev01 désallouée (plus de calcul facturé)', c: L => (AZ.api.vm(L, 'vm-bil-dev01') || { p: {} }).p.power === 'deallocated' },
  ],
  hints: [
    'Bastion exige un sous-réseau nommé exactement <code>AzureBastionSubnet</code> d\'au moins /26 (il existe dans le hub) et une IP publique <b>Standard</b> statique : <code>az network public-ip create … --sku Standard</code>, puis <code>az network bastion create … --sku Standard</code>, le tout avec <code>--subscription sub-aurora-connectivity</code>.',
    'Une IP publique attachée ne se supprime pas : détache-la d\'abord de la configuration IP de la carte (<code>az network nic ip-config update --nic-name vm-bil-web01VMNic -n ipconfigvm-bil-web01 --remove publicIpAddress</code>).',
    '<code>az vm create</code> crée par défaut une IP publique et un NSG de carte : passe <code>--public-ip-address ""</code> et <code>--nsg ""</code>. Zone : <code>--zone 2</code>. L\'extension : <code>az vm extension set --publisher Microsoft.Azure.ActiveDirectory -n AADSSHLoginForLinux</code>.',
    'Owner ne donne <b>pas</b> le droit de se connecter à une VM (c\'est une dataAction) : attribue « Virtual Machine Administrator Login » à ton équipe, puis <code>az network bastion ssh --name bas-hub-frc --resource-group rg-hub-network-frc --target-resource-id &lt;ID de app02&gt; --auth-type AAD --subscription sub-aurora-connectivity</code>. Pour dev01 : <code>stop</code> n\'arrête pas la facture, <code>deallocate</code> oui.',
  ],
  solution: { [T]: [
    'az vm list -d -o table',
    'az network public-ip create -g rg-hub-network-frc -n pip-bas-hub-frc --sku Standard --location francecentral --subscription sub-aurora-connectivity',
    'az network bastion create -g rg-hub-network-frc -n bas-hub-frc --vnet-name vnet-hub-frc --public-ip-address pip-bas-hub-frc --sku Standard --location francecentral --subscription sub-aurora-connectivity',
    'az network nic ip-config update -g rg-billetterie-prod-frc --nic-name vm-bil-web01VMNic -n ipconfigvm-bil-web01 --remove publicIpAddress',
    'az network public-ip delete -g rg-billetterie-prod-frc -n vm-bil-web01PublicIP',
    'az vm create -g rg-billetterie-prod-frc -n vm-bil-app02 --image Ubuntu2404 --size Standard_D2s_v5 --zone 2 --vnet-name vnet-billetterie-prod-frc --subnet snet-app --public-ip-address "" --nsg "" --admin-username azureuser --generate-ssh-keys --tags env=prod owner=lea.martin cost-center=CC-200 service=billetterie',
    'az vm extension set -g rg-billetterie-prod-frc --vm-name vm-bil-app02 -n AADSSHLoginForLinux --publisher Microsoft.Azure.ActiveDirectory',
    'RGID=$(az group show -n rg-billetterie-prod-frc --query id -o tsv)',
    'OPS=$(az ad group show --group grp-az-billetterie-ops --query id -o tsv)',
    'az role assignment create --assignee-object-id $OPS --assignee-principal-type Group --role "Virtual Machine User Login" --scope $RGID',
    'PLAT=$(az ad group show --group grp-az-platform-admins --query id -o tsv)',
    'az role assignment create --assignee-object-id $PLAT --assignee-principal-type Group --role "Virtual Machine Administrator Login" --scope $RGID',
    'APP02=$(az vm show -g rg-billetterie-prod-frc -n vm-bil-app02 --query id -o tsv)',
    'az network bastion ssh --name bas-hub-frc --resource-group rg-hub-network-frc --target-resource-id $APP02 --auth-type AAD --subscription sub-aurora-connectivity',
    'az vm deallocate -g rg-billetterie-dev-frc -n vm-bil-dev01 --subscription sub-aurora-dev',
    'az vm list -d --subscription sub-aurora-dev -o table',
  ].join('\n') },
  solutionSteps: ['Portail : Bastions → Créer : groupe rg-hub-network-frc, niveau Standard, réseau vnet-hub-frc, nouvelle adresse IP publique pip-bas-hub-frc.', 'Portail : vm-bil-web01 → Paramètres réseau → Dissocier l\'adresse IP publique, puis supprimer la ressource vm-bil-web01PublicIP.', 'Portail : Machines virtuelles → Créer : zone 2, Ubuntu Server 24.04, Standard_D2s_v5, ports d\'entrée publics Aucun ; Mise en réseau : snet-app, IP publique Aucun, NSG de carte Aucun ; Gestion : « Se connecter avec Microsoft Entra ID » ; Balises : les quatre balises.', 'Portail : rg-billetterie-prod-frc → IAM → Virtual Machine User Login pour grp-az-billetterie-ops et Virtual Machine Administrator Login pour grp-az-platform-admins, puis vm-bil-app02 → Bastion → type d\'authentification Microsoft Entra ID → Se connecter.', 'Portail : vm-bil-dev01 → Arrêter (le portail désalloue la VM).'],
},
// =================================================================== 7
{ id: 'azure-7', n: 7, title: 'Plus aucun mot de passe dans le code', level: 'Avancé', mins: 30,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>L'API de la billetterie lit sa chaîne de connexion dans un fichier de configuration… copié depuis le coffre <code>kv-bil-prod-frc01</code> qu'Ondalis a créé pendant le pilote. Ce coffre utilise l'ancien modèle de <b>stratégies d'accès</b> (Ondalis y a tous les droits) et n'est pas protégé contre la purge.</p>
<ul><li>Passe le coffre au modèle d'autorisation <b>RBAC</b> et active la <b>protection contre la purge</b>.</li>
<li>Écris le secret <code>bil-db-conn</code> (chaîne de connexion de la base, authentification par identité managée) : il te faudra le bon rôle sur le coffre.</li>
<li>Donne à <code>vm-bil-app01</code> une <b>identité managée attribuée par le système</b> et le rôle <b>Key Vault Secrets User</b> limité au coffre.</li>
<li>Prouve depuis la VM (run-command) que l'application lit le secret avec son jeton, sans aucun mot de passe.</li></ul>`,
  objectives: [
    { t: 'kv-bil-prod-frc01 utilise le modèle RBAC', c: L => !!(AZ.api.kv(L, 'kv-bil-prod-frc01') || { p: {} }).p.rbac },
    { t: 'Protection contre la purge activée', c: L => !!(AZ.api.kv(L, 'kv-bil-prod-frc01') || { p: {} }).p.purge },
    { t: 'Le secret bil-db-conn existe dans le coffre', c: L => ((AZ.api.kv(L, 'kv-bil-prod-frc01') || { p: { secrets: [] } }).p.secrets || []).some(s => s.name === 'bil-db-conn') },
    { t: 'vm-bil-app01 a une identité managée attribuée par le système', c: L => !!(AZ.api.vm(L, 'vm-bil-app01') || { p: { identity: {} } }).p.identity.system },
    { t: 'L\'identité de vm-bil-app01 a Key Vault Secrets User sur le coffre seulement', c: L => { const vm = AZ.api.vm(L, 'vm-bil-app01'); const kv = AZ.api.kv(L, 'kv-bil-prod-frc01'); if (!vm || !kv || !vm.p.identity.system) return false; const l = L.d.ras.filter(a => a.pid === vm.p.identity.system); return l.length === 1 && eq(l[0].scope, kv.id) && (AZ.roleOf(L, l[0].role) || {}).roleName === 'Key Vault Secrets User'; } },
    { t: 'Lecture réussie de bil-db-conn depuis la VM avec son identité managée', c: L => ev(L, 'runcmd', e => e.kind === 'secret' && e.ok && e.vm === 'vm-bil-app01' && e.name === 'bil-db-conn') },
  ],
  hints: [
    'Regarde l\'état du coffre : <code>az keyvault show -n kv-bil-prod-frc01 --query "properties.{rbac:enableRbacAuthorization, purge:enablePurgeProtection}" -o json</code>. Les deux réglages se changent avec <code>az keyvault update</code> (la protection contre la purge est irréversible : c\'est voulu).',
    'Owner de l\'abonnement ne suffit pas pour écrire un secret en mode RBAC : le plan de données veut un rôle « Key Vault * ». Récupère ton ID (<code>az ad signed-in-user show --query id -o tsv</code>) et attribue-toi <b>Key Vault Secrets Officer</b> sur l\'ID du coffre.',
    '<code>az vm identity assign -g … -n vm-bil-app01</code> crée l\'identité système ; son <code>principalId</code> se lit avec <code>az vm show … --query identity.principalId -o tsv</code>. Rôle à donner : <b>Key Vault Secrets User</b>, portée = ID du coffre, <code>--assignee-principal-type ServicePrincipal</code>.',
    'Depuis la VM, l\'application obtient un jeton sur l\'IMDS (<code>http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&amp;resource=https%3A%2F%2Fvault.azure.net</code>, en-tête <code>Metadata:true</code>) puis appelle <code>https://kv-bil-prod-frc01.vault.azure.net/secrets/bil-db-conn?api-version=7.4</code>. Mets le script entre apostrophes pour que ton propre bash ne l\'interprète pas.',
  ],
  solution: { [T]: [
    'az keyvault show -n kv-bil-prod-frc01 --query "properties.{rbac:enableRbacAuthorization, purge:enablePurgeProtection, retention:softDeleteRetentionInDays}" -o json',
    'az keyvault update -n kv-bil-prod-frc01 --enable-rbac-authorization true',
    'az keyvault update -n kv-bil-prod-frc01 --enable-purge-protection true',
    'KV=$(az keyvault show -n kv-bil-prod-frc01 --query id -o tsv)',
    'ME=$(az ad signed-in-user show --query id -o tsv)',
    'az role assignment create --assignee-object-id $ME --assignee-principal-type User --role "Key Vault Secrets Officer" --scope $KV',
    'az keyvault secret set --vault-name kv-bil-prod-frc01 --name bil-db-conn --value "Server=tcp:sql-bil-prod.aurora.local,1433;Database=billetterie;Authentication=Active Directory Managed Identity"',
    'az vm identity assign -g rg-billetterie-prod-frc -n vm-bil-app01',
    'MI=$(az vm show -g rg-billetterie-prod-frc -n vm-bil-app01 --query identity.principalId -o tsv)',
    'az role assignment create --assignee-object-id $MI --assignee-principal-type ServicePrincipal --role "Key Vault Secrets User" --scope $KV',
    `az vm run-command invoke -g rg-billetterie-prod-frc -n vm-bil-app01 --command-id RunShellScript --scripts 'TOKEN=$(curl -s -H Metadata:true "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https%3A%2F%2Fvault.azure.net" | jq -r .access_token); curl -s -H "Authorization: Bearer $TOKEN" "https://kv-bil-prod-frc01.vault.azure.net/secrets/bil-db-conn?api-version=7.4"'`,
  ].join('\n') },
  solutionSteps: ['Portail : kv-bil-prod-frc01 → Configuration d\'accès → « Contrôle d\'accès en fonction du rôle Azure » puis Appliquer ; Propriétés → activer la protection contre le vidage, puis Enregistrer.', 'Portail : kv-bil-prod-frc01 → Contrôle d\'accès (IAM) → Key Vault Secrets Officer pour toi, puis Secrets → Générer/Importer.', 'Portail : vm-bil-app01 → Identité → onglet Affecté par le système : État Activé ; coffre → IAM → Key Vault Secrets User pour l\'identité managée de la VM.', 'Terminal : test depuis la VM avec az vm run-command invoke.'],
},
// =================================================================== 8
{ id: 'azure-8', n: 8, title: 'Boss : le week-end d\'Ondalis', level: 'Avancé', mins: 40,
  routers: { [T]: {} }, consoles: ['portal'], firstWindow: 't:' + T,
  brief: `<p>Lundi 9 h. Thomas, de la finance, signale une ligne inattendue dans les coûts : une VM <code>Standard_D4s_v5</code> en <b>East US</b>. Et Léa a vu passer une alerte : RDP ouvert sur le sous-réseau applicatif de la billetterie.</p>
<p>Tu as les droits, le journal d'activité et la gouvernance posée ces dernières semaines. À toi de <b>comprendre, contenir et empêcher que ça recommence</b> :</p>
<ul><li>Identifie dans le journal d'activité qui a fait quoi sur <code>${RG}</code> depuis hier.</li>
<li>Retire l'accès élargi accordé à Ondalis (il ne doit garder que son rôle d'opérateur), referme le flux RDP, supprime <b>toutes</b> les ressources créées hors de France.</li>
<li>Rends la chose impossible : stratégie <b>Allowed locations</b> (francecentral, francesouth) sur <code>mg-aurora</code>, en mode Deny, et prouve qu'elle bloque une création aux États-Unis.</li>
<li>Pose un verrou de non-suppression sur le groupe de la billetterie.</li></ul>`,
  objectives: [
    { t: 'Journal d\'activité du groupe de la billetterie consulté', c: L => ev(L, 'activity', e => e.rg && eq(e.rg, RG)) },
    { t: 'Ondalis ne garde que « Opérateur VM billetterie » (plus de Contributor)', c: L => { const l = L.d.ras.filter(a => a.pid === guestId(L)); return l.length === 1 && (AZ.roleOf(L, l[0].role) || {}).roleName === 'Opérateur VM billetterie'; } },
    { t: 'RDP depuis Internet refusé vers vm-bil-app01 et règle fautive supprimée', c: L => reach(L, 'vm-bil-app01', INTERNET, 3389) === 'Deny' && !AZ.api.nsg(L, 'nsg-bil-app').p.rules.some(r => r.name === 'Allow-RDP-Support') },
    { t: 'Plus aucune ressource de sub-aurora-prod hors de France', c: L => { const p = sid(L, 'sub-aurora-prod'); return !L.d.res.some(r => r.sub === p && !['francecentral', 'francesouth'].includes(r.location)); } },
    { t: 'Allowed locations (francecentral, francesouth) attribuée sur mg-aurora en mode Deny appliqué', c: L => L.d.pas.some(pa => eq(pa.scope, MG('mg-aurora')) && pa.def === 'e56962a6-4747-49cd-b67b-bf8b01975c4c' && pa.enforcement === 'Default' && AZ.effectOf(pa) === 'deny' && JSON.stringify((AZ.paramOf(pa, 'listOfAllowedLocations') || []).slice().sort()) === JSON.stringify(['francecentral', 'francesouth'])) },
    { t: 'Une création hors de France a été refusée par la stratégie', c: L => ev(L, 'policy_denied', e => !['francecentral', 'francesouth'].includes(e.location)) },
    { t: 'Verrou CanNotDelete sur rg-billetterie-prod-frc', c: L => L.d.locks.some(k => eq(k.scope, prodRg(L)) && k.level === 'CanNotDelete') },
  ],
  hints: [
    '<code>az monitor activity-log list -g rg-billetterie-prod-frc --offset 1d -o table</code> montre les écritures des dernières 24 h ; un <code>--query "[?caller!=\'infra@aurora-sport.fr\']"</code> isole ce qui ne vient pas de toi. Deux auteurs apparaissent : qui a donné l\'accès, qui l\'a utilisé.',
    '<code>az role assignment list --scope &lt;ID du groupe&gt; -o table</code> montre le Contributor accordé à Ondalis ; supprime-le avec <code>az role assignment delete</code> (et l\'ID d\'objet de l\'invité). La règle RDP s\'appelle autrement que la précédente : liste les règles de <code>nsg-bil-app</code>.',
    'Supprimer une VM ne supprime ni sa carte, ni son IP publique, ni son NSG, ni le VNet créé par défaut : <code>az resource list -g rg-billetterie-prod-frc --location eastus -o table</code> te donne la liste, à supprimer dans l\'ordre VM → carte → IP publique / NSG → VNet.',
    'La définition intégrée <b>Allowed locations</b> a pour ID <code>e56962a6-4747-49cd-b67b-bf8b01975c4c</code> et un paramètre <code>listOfAllowedLocations</code> : <code>--params \'{"listOfAllowedLocations":{"value":["francecentral","francesouth"]}}\'</code>. Teste ensuite un <code>az vm create … --location eastus</code> : il doit échouer en <code>RequestDisallowedByPolicy</code>.',
  ],
  solution: { [T]: [
    'az monitor activity-log list -g rg-billetterie-prod-frc --offset 1d --query "[?caller!=\'infra@aurora-sport.fr\'].{quand:eventTimestamp, qui:caller, operation:operationName.value, ressource:resourceId}" -o table',
    'RGID=$(az group show -n rg-billetterie-prod-frc --query id -o tsv)',
    'az role assignment list --scope $RGID -o table',
    'OID=$(az ad user list --filter "userType eq \'Guest\'" --query "[0].id" -o tsv)',
    'az role assignment delete --assignee $OID --role Contributor --scope $RGID',
    'az network nsg rule list -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -o table',
    'az network nsg rule delete -g rg-billetterie-prod-frc --nsg-name nsg-bil-app -n Allow-RDP-Support',
    'az resource list -g rg-billetterie-prod-frc --location eastus -o table',
    'az vm delete -g rg-billetterie-prod-frc -n vm-tmp-export --yes',
    'az network nic delete -g rg-billetterie-prod-frc -n vm-tmp-exportVMNic',
    'az network public-ip delete -g rg-billetterie-prod-frc -n vm-tmp-exportPublicIP',
    'az network nsg delete -g rg-billetterie-prod-frc -n vm-tmp-exportNSG',
    'az network vnet delete -g rg-billetterie-prod-frc -n vm-tmp-exportVNET',
    'az policy definition show --name e56962a6-4747-49cd-b67b-bf8b01975c4c --query "{nom:displayName, mode:mode}" -o json',
    `az policy assignment create --name allowed-locations --display-name "Régions autorisées (France)" --scope /providers/Microsoft.Management/managementGroups/mg-aurora --policy e56962a6-4747-49cd-b67b-bf8b01975c4c --params '{"listOfAllowedLocations":{"value":["francecentral","francesouth"]}}'`,
    'az vm create -g rg-billetterie-prod-frc -n vm-test-policy --image Ubuntu2404 --location eastus --public-ip-address "" --nsg "" --generate-ssh-keys',
    'az lock create --name lock-billetterie-nodelete --lock-type CanNotDelete --resource-group rg-billetterie-prod-frc --notes "Production billetterie"',
    'az policy state summarize --management-group mg-aurora',
  ].join('\n') },
  solutionSteps: ['Portail : Moniteur | Journal d\'activité, pastille « Groupe de ressources » sur rg-billetterie-prod-frc.', 'Portail : rg-billetterie-prod-frc → IAM → Attributions de rôles : coche le Contributor d\'Ondalis puis Supprimer ; nsg-bil-app → Règles de sécurité de trafic entrant → supprimer Allow-RDP-Support.', 'Portail : supprimer vm-tmp-export, puis sa carte, son IP publique, son NSG et son VNet.', 'Portail : Stratégie → Attributions → Attribuer une stratégie « Allowed locations » sur mg-aurora ; terminal : tenter une création en eastus.', 'Portail : rg-billetterie-prod-frc → Verrous → Ajouter, type « Supprimer » (CanNotDelete).'],
},
];
LABS.forEach((lab, i) => { lab.setup = setupUpTo(i + 1); lab.solve = replaySolve(lab); });
G.LABS = LABS;
AZ.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
