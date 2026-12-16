/* Uptime · Azure — modèle pur (sans DOM) du locataire Azure d'Aurora : Entra ID (utilisateurs, groupes, principaux de service),
   hiérarchie de groupes d'administration, abonnements, groupes de ressources, Azure Resource Manager (identifiants, verrous,
   balises), RBAC (rôles intégrés réels, rôles personnalisés, attributions héritées), réseau (VNet, sous-réseaux, appairages,
   NSG avec règles par défaut et évaluation de flux), machines virtuelles, Bastion, identités managées, Key Vault (plan de
   contrôle et plan de données), Azure Policy (effets Deny / Audit / AuditIfNotExists / Modify) et journal d'activité.
   Le terminal (az, pwsh) et le portail simulé mutent le même état L.d via les opérations AZ.op.*. */
(function (G) {
'use strict';
const AZ = G.AZ = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const hs = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const hex = (s, n) => { let o = '', i = 0; while (o.length < n) o += hs(s + '#' + (i++)).toString(16).padStart(8, '0'); return o.slice(0, n); };
const guid = s => { const h = hex(s, 32); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) % 4]}${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const lc = s => String(s == null ? '' : s).toLowerCase();
const eq = (a, b) => lc(a) === lc(b);
const uniq = a => [...new Set(a)];
AZ.util = { clone, hs, hex, guid, lc, eq, uniq };

class AzErr extends Error { constructor(code, msg, o) { super(msg); this.code = code; Object.assign(this, o || {}); } }
AZ.Err = AzErr;
const fail = (code, msg, o) => { throw new AzErr(code, msg, o); };

// ----------------------------------------------------------------- IPv4 / CIDR
const ip2n = ip => { const p = String(ip).trim().split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return ((+p[0]) * 16777216) + (+p[1]) * 65536 + (+p[2]) * 256 + (+p[3]); };
const n2ip = n => [Math.floor(n / 16777216) % 256, Math.floor(n / 65536) % 256, Math.floor(n / 256) % 256, n % 256].join('.');
function cidr(s) {
  const m = String(s == null ? '' : s).trim().match(/^(\d+\.\d+\.\d+\.\d+)(?:\/(\d{1,2}))?$/); if (!m) return null;
  const bits = m[2] == null ? 32 : +m[2]; if (bits > 32) return null; const n = ip2n(m[1]); if (n == null) return null;
  const size = Math.pow(2, 32 - bits); const net = Math.floor(n / size) * size;
  return { net, bits, size, first: net, last: net + size - 1, aligned: net === n, text: `${n2ip(net)}/${bits}` };
}
const inC = (ip, c) => { const n = typeof ip === 'number' ? ip : ip2n(ip); const k = typeof c === 'string' ? cidr(c) : c; return n != null && !!k && n >= k.first && n <= k.last; };
const overlap = (a, b) => { const x = cidr(a), y = cidr(b); return !!x && !!y && x.first <= y.last && y.first <= x.last; };
const within = (inner, outer) => { const x = cidr(inner), y = cidr(outer); return !!x && !!y && x.first >= y.first && x.last <= y.last; };
const PRIVATE = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '100.64.0.0/10'];
const isPrivate = ip => PRIVATE.some(c => inC(ip, c));
// Azure réserve 5 adresses par sous-réseau : réseau, passerelle par défaut (.1), deux pour le DNS Azure (.2 et .3), diffusion.
const usable = c => { const k = cidr(c); return k ? Math.max(0, k.size - 5) : 0; };
AZ.ip = { ip2n, n2ip, cidr, inC, overlap, within, isPrivate, usable, PRIVATE };

// ===================================================================== catalogues réels
const TENANT = { id: 'f3a8c2d1-6b4e-4c7a-9e21-5d0b7a3c8e14', domain: 'aurora-sport.fr', initial: 'aurorasport.onmicrosoft.com', name: 'Aurora' };
const CLI_APPID = '04b07795-8ddb-461a-bbee-02f9e1bf7b46'; // application « Microsoft Azure CLI »
AZ.TENANT = TENANT; AZ.CLI_APPID = CLI_APPID;

const REGIONS = {
  francecentral: { name: 'France Central', city: 'Paris', zones: 3, pair: 'francesouth', geo: 'France', open: true },
  francesouth: { name: 'France South', city: 'Marseille', zones: 0, pair: 'francecentral', geo: 'France', open: true, restricted: true },
  westeurope: { name: 'West Europe', city: 'Pays-Bas', zones: 3, pair: 'northeurope', geo: 'Europe', open: true },
  northeurope: { name: 'North Europe', city: 'Irlande', zones: 3, pair: 'westeurope', geo: 'Europe', open: true },
  germanywestcentral: { name: 'Germany West Central', city: 'Francfort', zones: 3, pair: 'germanynorth', geo: 'Allemagne', open: true },
  swedencentral: { name: 'Sweden Central', city: 'Gävle', zones: 3, pair: 'swedensouth', geo: 'Suède', open: true },
  eastus: { name: 'East US', city: 'Virginie', zones: 3, pair: 'westus', geo: 'États-Unis', open: true },
  westus: { name: 'West US', city: 'Californie', zones: 0, pair: 'eastus', geo: 'États-Unis', open: true },
};
AZ.REGIONS = REGIONS;

const SIZES = {
  Standard_B1s: { vcpu: 1, mem: 1, temp: 4, disks: 2, fam: 'B', note: 'Burstable : crédits CPU, pour du très léger.' },
  Standard_B2s: { vcpu: 2, mem: 4, temp: 8, disks: 4, fam: 'B', note: 'Burstable : bon pour un frontal peu chargé, pas pour une charge CPU continue.' },
  Standard_B2ms: { vcpu: 2, mem: 8, temp: 16, disks: 4, fam: 'B', note: 'Burstable, plus de mémoire.' },
  Standard_D2s_v5: { vcpu: 2, mem: 8, temp: 0, disks: 4, fam: 'D', note: 'Usage général, Intel, sans disque temporaire local.' },
  Standard_D4s_v5: { vcpu: 4, mem: 16, temp: 0, disks: 8, fam: 'D', note: 'Usage général, Intel, sans disque temporaire local.' },
  Standard_D8s_v5: { vcpu: 8, mem: 32, temp: 0, disks: 16, fam: 'D', note: 'Usage général, Intel.' },
  Standard_D2ds_v5: { vcpu: 2, mem: 8, temp: 75, disks: 4, fam: 'D', note: 'Usage général avec disque temporaire SSD local (le « d »).' },
  Standard_D2as_v5: { vcpu: 2, mem: 8, temp: 0, disks: 4, fam: 'D', note: 'Usage général, AMD (le « a »).' },
  Standard_E4s_v5: { vcpu: 4, mem: 32, temp: 0, disks: 8, fam: 'E', note: 'Optimisée mémoire (bases de données, caches).' },
  Standard_F4s_v2: { vcpu: 4, mem: 8, temp: 32, disks: 16, fam: 'F', note: 'Optimisée calcul.' },
  Standard_NC4as_T4_v3: { vcpu: 4, mem: 28, temp: 176, disks: 8, fam: 'N', note: 'GPU NVIDIA T4 : coûteuse, quota à demander.' },
};
AZ.SIZES = SIZES;

const IMAGES = {
  Ubuntu2404: { publisher: 'Canonical', offer: 'ubuntu-24_04-lts', sku: 'server', os: 'Linux', gen: 2 },
  Ubuntu2204: { publisher: 'Canonical', offer: '0001-com-ubuntu-server-jammy', sku: '22_04-lts-gen2', os: 'Linux', gen: 2 },
  Debian12: { publisher: 'Debian', offer: 'debian-12', sku: '12-gen2', os: 'Linux', gen: 2 },
  RHELRaw8LVMGen2: { publisher: 'RedHat', offer: 'RHEL', sku: '8-lvm-gen2', os: 'Linux', gen: 2 },
  Win2022Datacenter: { publisher: 'MicrosoftWindowsServer', offer: 'WindowsServer', sku: '2022-datacenter-g2', os: 'Windows', gen: 2 },
  Win2025Datacenter: { publisher: 'MicrosoftWindowsServer', offer: 'WindowsServer', sku: '2025-datacenter-g2', os: 'Windows', gen: 2 },
};
AZ.IMAGES = IMAGES;
const urnOf = a => { const i = IMAGES[a]; return i ? `${i.publisher}:${i.offer}:${i.sku}:latest` : a; };
AZ.urnOf = urnOf;

// ----------------------------------------------------------------- rôles intégrés (GUID et permissions réels, listes abrégées)
const ROLE = (id, name, desc, actions, o = {}) => ({ id, roleName: name, roleType: 'BuiltInRole', description: desc, actions, notActions: o.notActions || [], dataActions: o.dataActions || [], notDataActions: o.notDataActions || [], scopes: ['/'] });
const ROLES = [
  ROLE('8e3af657-a8ff-443c-a75c-2fe8c4bcb635', 'Owner', 'Grants full access to manage all resources, including the ability to assign roles in Azure RBAC.', ['*']),
  ROLE('b24988ac-6180-42a0-ab88-20f7382dd24c', 'Contributor', 'Grants full access to manage all resources, but does not allow you to assign roles in Azure RBAC, manage assignments in Azure Blueprints, or share image galleries.', ['*'], { notActions: ['Microsoft.Authorization/*/Delete', 'Microsoft.Authorization/*/Write', 'Microsoft.Authorization/elevateAccess/Action', 'Microsoft.Blueprint/blueprintAssignments/write', 'Microsoft.Blueprint/blueprintAssignments/delete', 'Microsoft.Compute/galleries/share/action', 'Microsoft.Subscription/cancel/action', 'Microsoft.Subscription/enable/action'] }),
  ROLE('acdd72a7-3385-48ef-bd42-f606fba81ae7', 'Reader', 'View all resources, but does not allow you to make any changes.', ['*/read']),
  ROLE('18d7d88d-d35e-4fb5-a5c3-7773c20a72d9', 'User Access Administrator', 'Lets you manage user access to Azure resources.', ['*/read', 'Microsoft.Authorization/*', 'Microsoft.Support/*']),
  ROLE('f58310d9-a9f6-439a-9e8d-f62e7b41a168', 'Role Based Access Control Administrator', 'Manage access to Azure resources by assigning roles using Azure RBAC. This role does not allow you to manage access using other ways, such as Azure Policy.', ['Microsoft.Authorization/roleAssignments/write', 'Microsoft.Authorization/roleAssignments/delete', '*/read', 'Microsoft.Support/*']),
  ROLE('9980e02c-c2be-4d73-94e8-173b1dc7cf3c', 'Virtual Machine Contributor', 'Create and manage virtual machines, manage disks, install and run software, reset password of the root user of the virtual machine using VM extensions, and manage local user accounts using VM extensions. This role does not grant you management access to the virtual network or storage account the virtual machines are connected to.', ['Microsoft.Authorization/*/read', 'Microsoft.Compute/availabilitySets/*', 'Microsoft.Compute/locations/*', 'Microsoft.Compute/virtualMachines/*', 'Microsoft.Compute/virtualMachineScaleSets/*', 'Microsoft.Compute/disks/write', 'Microsoft.Compute/disks/read', 'Microsoft.Compute/disks/delete', 'Microsoft.Network/networkInterfaces/*', 'Microsoft.Network/virtualNetworks/read', 'Microsoft.Network/virtualNetworks/subnets/join/action', 'Microsoft.Network/publicIPAddresses/read', 'Microsoft.Network/networkSecurityGroups/read', 'Microsoft.Network/networkSecurityGroups/join/action', 'Microsoft.Resources/deployments/*', 'Microsoft.Resources/subscriptions/resourceGroups/read', 'Microsoft.Insights/alertRules/*', 'Microsoft.Support/*']),
  ROLE('4d97b98b-1d4f-4787-a291-c67834d212e7', 'Network Contributor', 'Lets you manage networks, but not access to them.', ['Microsoft.Authorization/*/read', 'Microsoft.Insights/alertRules/*', 'Microsoft.Network/*', 'Microsoft.ResourceHealth/availabilityStatuses/read', 'Microsoft.Resources/deployments/*', 'Microsoft.Resources/subscriptions/resourceGroups/read', 'Microsoft.Support/*']),
  ROLE('1c0163c0-47e6-4577-8991-ea5c82e286e4', 'Virtual Machine Administrator Login', 'View Virtual Machines in the portal and login as administrator', ['Microsoft.Network/publicIPAddresses/read', 'Microsoft.Network/virtualNetworks/read', 'Microsoft.Network/loadBalancers/read', 'Microsoft.Network/networkInterfaces/read', 'Microsoft.Compute/virtualMachines/*/read', 'Microsoft.HybridCompute/machines/*/read'], { dataActions: ['Microsoft.Compute/virtualMachines/login/action', 'Microsoft.Compute/virtualMachines/loginAsAdmin/action', 'Microsoft.HybridCompute/machines/login/action', 'Microsoft.HybridCompute/machines/loginAsAdmin/action'] }),
  ROLE('fb879df8-f326-4884-b1cf-06f3ad86be52', 'Virtual Machine User Login', 'View Virtual Machines in the portal and login as a regular user.', ['Microsoft.Network/publicIPAddresses/read', 'Microsoft.Network/virtualNetworks/read', 'Microsoft.Network/loadBalancers/read', 'Microsoft.Network/networkInterfaces/read', 'Microsoft.Compute/virtualMachines/*/read', 'Microsoft.HybridCompute/machines/*/read'], { dataActions: ['Microsoft.Compute/virtualMachines/login/action', 'Microsoft.HybridCompute/machines/login/action'] }),
  ROLE('00482a5a-887f-4fb3-b363-3b7fe8e74483', 'Key Vault Administrator', 'Perform all data plane operations on a key vault and all objects in it, including certificates, keys, and secrets. Cannot manage key vault resources or manage role assignments. Only works for key vaults that use the \'Azure role-based access control\' permission model.', ['Microsoft.Authorization/*/read', 'Microsoft.Insights/alertRules/*', 'Microsoft.Resources/deployments/*', 'Microsoft.Resources/subscriptions/resourceGroups/read', 'Microsoft.Support/*', 'Microsoft.KeyVault/checkNameAvailability/read', 'Microsoft.KeyVault/deletedVaults/read', 'Microsoft.KeyVault/locations/*/read', 'Microsoft.KeyVault/vaults/*/read', 'Microsoft.KeyVault/operations/read'], { dataActions: ['Microsoft.KeyVault/vaults/*'] }),
  ROLE('b86a8fe4-44ce-4948-aee5-eccb2c155cd7', 'Key Vault Secrets Officer', 'Perform any action on the secrets of a key vault, except manage permissions. Only works for key vaults that use the \'Azure role-based access control\' permission model.', ['Microsoft.Authorization/*/read', 'Microsoft.Insights/alertRules/*', 'Microsoft.Resources/deployments/*', 'Microsoft.Resources/subscriptions/resourceGroups/read', 'Microsoft.Support/*', 'Microsoft.KeyVault/checkNameAvailability/read', 'Microsoft.KeyVault/deletedVaults/read', 'Microsoft.KeyVault/locations/*/read', 'Microsoft.KeyVault/vaults/*/read', 'Microsoft.KeyVault/operations/read'], { dataActions: ['Microsoft.KeyVault/vaults/secrets/*'] }),
  ROLE('4633458b-17de-408a-b874-0445c86b69e6', 'Key Vault Secrets User', 'Read secret contents. Only works for key vaults that use the \'Azure role-based access control\' permission model.', [], { dataActions: ['Microsoft.KeyVault/vaults/secrets/getSecret/action', 'Microsoft.KeyVault/vaults/secrets/readMetadata/action'] }),
  ROLE('21090545-7ca7-4776-b22c-e363652d74d2', 'Key Vault Reader', 'Read metadata of key vaults and its certificates, keys, and secrets. Cannot read sensitive values such as secret contents or key material.', ['Microsoft.Authorization/*/read', 'Microsoft.Insights/alertRules/*', 'Microsoft.Resources/deployments/*', 'Microsoft.Resources/subscriptions/resourceGroups/read', 'Microsoft.Support/*', 'Microsoft.KeyVault/checkNameAvailability/read', 'Microsoft.KeyVault/deletedVaults/read', 'Microsoft.KeyVault/locations/*/read', 'Microsoft.KeyVault/vaults/*/read', 'Microsoft.KeyVault/operations/read'], { dataActions: ['Microsoft.KeyVault/vaults/*/read', 'Microsoft.KeyVault/vaults/secrets/readMetadata/action'] }),
  ROLE('43d0d8ad-25c7-4714-9337-8ba259a9fe05', 'Monitoring Reader', 'Can read all monitoring data.', ['*/read', 'Microsoft.OperationalInsights/workspaces/search/action', 'Microsoft.Support/*']),
  ROLE('36243c78-bf99-498c-9df9-86d9f8d28608', 'Resource Policy Contributor', 'Users with rights to create/modify resource policy, create support ticket and read resources/hierarchy.', ['*/read', 'Microsoft.Authorization/policyassignments/*', 'Microsoft.Authorization/policydefinitions/*', 'Microsoft.Authorization/policyexemptions/*', 'Microsoft.Authorization/policysetdefinitions/*', 'Microsoft.PolicyInsights/*', 'Microsoft.Support/*']),
];
AZ.ROLES = ROLES;

// ----------------------------------------------------------------- définitions Azure Policy intégrées (GUID réels)
const POLICIES = [
  { id: 'e56962a6-4747-49cd-b67b-bf8b01975c4c', name: 'Allowed locations', cat: 'General', mode: 'Indexed', effect: 'deny', params: { listOfAllowedLocations: { type: 'Array', req: true } }, desc: 'This policy enables you to restrict the locations your organization can specify when deploying resources. Use to enforce your geo-compliance requirements. Excludes resource groups, Microsoft.AzureActiveDirectory/b2cDirectories, and resources that use the \'global\' region.' },
  { id: 'e765b5de-1225-4ba3-bd56-1ac6695af988', name: 'Allowed locations for resource groups', cat: 'General', mode: 'All', effect: 'deny', params: { listOfAllowedLocations: { type: 'Array', req: true } }, desc: 'This policy enables you to restrict the locations your organization can create resource groups in. Use to enforce your geo-compliance requirements.' },
  { id: '96670d01-0a4d-4649-9c89-2d3abc0a5025', name: 'Require a tag on resource groups', cat: 'Tags', mode: 'All', effect: 'deny', params: { tagName: { type: 'String', req: true } }, desc: 'Enforces existence of a tag on resource groups.' },
  { id: '1e30110a-5ceb-460c-a204-c1c3969c6d62', name: 'Require a tag and its value on resources', cat: 'Tags', mode: 'Indexed', effect: 'deny', params: { tagName: { type: 'String', req: true }, tagValue: { type: 'String', req: true } }, desc: 'Enforces a required tag and its value. Does not apply to resource groups.' },
  { id: 'ea3f2387-9b95-492a-a190-fcdc54f7b070', name: 'Inherit a tag from the resource group if missing', cat: 'Tags', mode: 'Indexed', effect: 'modify', params: { tagName: { type: 'String', req: true } }, desc: 'Adds the specified tag with its value from the parent resource group when any resource missing this tag is created or updated. Existing resources can be remediated by triggering a remediation task. If the tag exists with a different value it will not be changed.' },
  { id: '6c112d4e-5bc7-47ae-a041-ea2d9dccd749', name: 'Not allowed resource types', cat: 'General', mode: 'All', effect: 'deny', params: { listOfResourceTypesNotAllowed: { type: 'Array', req: true }, effect: { type: 'String', allowed: ['Audit', 'Deny', 'Disabled'], def: 'Deny' } }, desc: 'Restrict which resource types can be deployed in your environment. Limiting resource types can reduce the complexity and attack surface of your environment while also helping to manage costs.' },
  { id: 'cccc23c7-8427-4f53-ad12-b6a63eb452b3', name: 'Allowed virtual machine size SKUs', cat: 'Compute', mode: 'Indexed', effect: 'deny', params: { listOfAllowedSKUs: { type: 'Array', req: true } }, desc: 'This policy enables you to specify a set of virtual machine size SKUs that your organization can deploy.' },
  { id: '0b60c0b2-2dc2-4e1c-b5c9-abbed971de53', name: 'Key vaults should have deletion protection enabled', cat: 'Key Vault', mode: 'Indexed', effect: 'audit', params: { effect: { type: 'String', allowed: ['Audit', 'Deny', 'Disabled'], def: 'Audit' } }, desc: 'Malicious deletion of a key vault can lead to permanent data loss. You can prevent permanent data loss by enabling purge protection and soft delete.' },
  { id: '12d4fa5e-1f9f-4c21-97a9-b99b3c6611b5', name: 'Azure Key Vault should use RBAC permission model', cat: 'Key Vault', mode: 'Indexed', effect: 'audit', params: { effect: { type: 'String', allowed: ['Audit', 'Deny', 'Disabled'], def: 'Audit' } }, desc: 'Enable RBAC permission model across Key Vaults.' },
  { id: '22730e10-96f6-4aac-ad84-9383d35b5917', name: 'Management ports should be closed on your virtual machines', cat: 'Security Center', mode: 'All', effect: 'auditifnotexists', params: { effect: { type: 'String', allowed: ['AuditIfNotExists', 'Disabled'], def: 'AuditIfNotExists' } }, desc: 'Open remote management ports are exposing your VM to a high level of risk from Internet-based attacks. These attacks attempt to brute force credentials to gain admin access to the machine.' },
];
AZ.POLICIES = POLICIES;
const polDef = ref => { const r = lc(ref).split('/').pop(); return POLICIES.find(p => lc(p.id) === r || lc(p.name) === lc(ref)); };
AZ.polDef = polDef;

// ----------------------------------------------------------------- NSG : règles par défaut (non supprimables)
const DEFAULT_RULES = [
  { name: 'AllowVnetInBound', priority: 65000, direction: 'Inbound', access: 'Allow', protocol: '*', src: 'VirtualNetwork', srcPort: '*', dst: 'VirtualNetwork', dstPort: '*', desc: 'Allow inbound traffic from all VMs in VNET' },
  { name: 'AllowAzureLoadBalancerInBound', priority: 65001, direction: 'Inbound', access: 'Allow', protocol: '*', src: 'AzureLoadBalancer', srcPort: '*', dst: '*', dstPort: '*', desc: 'Allow inbound traffic from azure load balancer' },
  { name: 'DenyAllInBound', priority: 65500, direction: 'Inbound', access: 'Deny', protocol: '*', src: '*', srcPort: '*', dst: '*', dstPort: '*', desc: 'Deny all inbound traffic' },
  { name: 'AllowVnetOutBound', priority: 65000, direction: 'Outbound', access: 'Allow', protocol: '*', src: 'VirtualNetwork', srcPort: '*', dst: 'VirtualNetwork', dstPort: '*', desc: 'Allow outbound traffic from all VMs to all VMs in VNET' },
  { name: 'AllowInternetOutBound', priority: 65001, direction: 'Outbound', access: 'Allow', protocol: '*', src: '*', srcPort: '*', dst: 'Internet', dstPort: '*', desc: 'Allow outbound traffic from all VMs to Internet' },
  { name: 'DenyAllOutBound', priority: 65500, direction: 'Outbound', access: 'Deny', protocol: '*', src: '*', srcPort: '*', dst: '*', dstPort: '*', desc: 'Deny all outbound traffic' },
];
AZ.DEFAULT_RULES = DEFAULT_RULES;
const SERVICE_TAGS = ['Internet', 'VirtualNetwork', 'AzureLoadBalancer', 'AzureCloud', 'Storage', 'Sql', 'AzureMonitor', 'AzureKeyVault', 'GatewayManager', 'AzureBastion'];
AZ.SERVICE_TAGS = SERVICE_TAGS;
const HOST_IP = '168.63.129.16';

// ===================================================================== personnages et monde initial
const USERS = [
  ['infra', 'Responsable infrastructure (toi)', 'Member'], ['karim.haddad', 'Karim Haddad', 'Member'], ['quentin.magnan', 'Quentin Magnan', 'Member'],
  ['sofiane.benali', 'Sofiane Benali', 'Member'], ['lea.martin', 'Léa Martin', 'Member'], ['hugo.petit', 'Hugo Petit', 'Member'], ['thomas.roux', 'Thomas Roux', 'Member'],
];
const GUEST = { upn: 'support_ondalis.fr#EXT#@aurorasport.onmicrosoft.com', mail: 'support@ondalis.fr', name: 'Support Ondalis' };
const BREAKGLASS = 'bg-admin01@aurorasport.onmicrosoft.com';
const GROUPS = [
  ['grp-az-platform-admins', 'Équipe plateforme Azure (infra, Quentin)', ['infra', 'quentin.magnan']],
  ['grp-az-billetterie-ops', 'Exploitation de la billetterie (Léa, Hugo)', ['lea.martin', 'hugo.petit']],
  ['grp-az-readers', 'Lecture seule sur tout Azure (direction, finance, commerce)', ['karim.haddad', 'thomas.roux', 'sofiane.benali']],
  ['grp-az-finops', 'Suivi des coûts', ['karim.haddad']],
];
const SUBS = [
  ['sub-aurora-connectivity', '9b1f6c2e-3d4a-4f8b-a1c7-2e5d8f0b6a31', 'Réseau central : hub, Bastion, futures passerelles'],
  ['sub-aurora-prod', '4c7e2a91-8d3b-4e6f-b2a5-7f1c9d0e3b82', 'Applications de production (billetterie, boutique)'],
  ['sub-aurora-dev', '6e2d9b4f-1a7c-4d3e-8f5b-0c9a2e7d1f63', 'Développement et recette'],
  ['sub-aurora-sandbox', '2a9f4e7c-5b1d-4c8a-9e3f-6d2b8a0c4e15', 'Bac à sable : essais, durée de vie courte'],
];
AZ.GUEST = GUEST; AZ.BREAKGLASS = BREAKGLASS;
const upnOf = u => u.includes('@') ? u : `${u}@${TENANT.domain}`;

const T0 = Date.UTC(2026, 11, 16, 8, 0, 0); // mercredi 16 décembre 2026, 9 h 00 à Paris
const iso = min => new Date(T0 + min * 60000).toISOString().replace(/\.000Z$/, '.0000000Z');
AZ.iso = iso;

function build(L) {
  const d = L.d = { tenant: clone(TENANT), clock: 0, login: null, config: { output: 'json', group: '', location: '' }, ctxSub: null,
    users: [], groups: [], sps: [], subs: [], mgs: [], defs: [], ras: [], rgs: [], res: [], locks: [], pas: [], act: [], providers: {}, ipSeq: 17 };
  for (const [u, n, t] of USERS) d.users.push({ id: guid('user:' + u), upn: upnOf(u), name: n, type: t, mail: upnOf(u) });
  d.users.push({ id: guid('user:ondalis'), upn: GUEST.upn, name: GUEST.name, type: 'Guest', mail: GUEST.mail });
  d.users.push({ id: guid('user:bg'), upn: BREAKGLASS, name: 'Compte d\'urgence 01', type: 'Member', mail: BREAKGLASS });
  for (const [n, desc, mem] of GROUPS) d.groups.push({ id: guid('group:' + n), name: n, desc, members: mem.map(m => guid('user:' + m)) });
  d.mgs.push({ name: TENANT.id, display: 'Tenant Root Group', parent: null, by: 'system', t: -90000 });
  for (const [n, id, desc] of SUBS) d.subs.push({ id, name: n, desc, state: 'Enabled', mg: TENANT.id });
  for (const s of d.subs) d.providers[s.id] = { 'Microsoft.Compute': 'Registered', 'Microsoft.Network': 'Registered', 'Microsoft.KeyVault': 'Registered', 'Microsoft.ManagedIdentity': 'Registered', 'Microsoft.Storage': 'Registered', 'Microsoft.Insights': 'Registered', 'Microsoft.PolicyInsights': s.name === 'sub-aurora-sandbox' ? 'NotRegistered' : 'Registered', 'Microsoft.Management': 'Registered', 'Microsoft.ContainerService': 'NotRegistered', 'Microsoft.Web': 'NotRegistered' };
  const sub = n => d.subs.find(s => s.name === n).id;
  const grp = n => guid('group:' + n), usr = u => guid('user:' + u);
  // héritage du pilote Ondalis : attributions trop larges et directes
  const ra0 = (pid, ptype, role, scope, by, t) => d.ras.push({ id: guid(`ra:${pid}:${role}:${scope}`), pid, ptype, role, scope, by: by || 'support_ondalis.fr#EXT#@aurorasport.onmicrosoft.com', t: t == null ? -40000 : t });
  const ROOT = mgId(TENANT.id);
  ra0(usr('bg'), 'User', '8e3af657-a8ff-443c-a75c-2fe8c4bcb635', ROOT, BREAKGLASS, -88000);
  for (const s of d.subs) ra0(grp('grp-az-platform-admins'), 'Group', '8e3af657-a8ff-443c-a75c-2fe8c4bcb635', `/subscriptions/${s.id}`, BREAKGLASS, -60000);
  ra0(usr('ondalis'), 'User', '8e3af657-a8ff-443c-a75c-2fe8c4bcb635', `/subscriptions/${sub('sub-aurora-prod')}`);
  ra0(usr('lea.martin'), 'User', 'b24988ac-6180-42a0-ab88-20f7382dd24c', `/subscriptions/${sub('sub-aurora-prod')}`);
  ra0(usr('thomas.roux'), 'User', '8e3af657-a8ff-443c-a75c-2fe8c4bcb635', `/subscriptions/${sub('sub-aurora-sandbox')}`);
  ra0(grp('grp-az-finops'), 'Group', '43d0d8ad-25c7-4714-9337-8ba259a9fe05', `/subscriptions/${sub('sub-aurora-prod')}`);
  // groupes de ressources et ressources existants (pilote)
  const conn = sub('sub-aurora-connectivity'), prod = sub('sub-aurora-prod'), dev = sub('sub-aurora-dev'), sbx = sub('sub-aurora-sandbox');
  const by = GUEST.upn;
  rg0(d, conn, 'rg-hub-network-frc', 'francecentral', { env: 'prod', owner: 'quentin.magnan', 'cost-center': 'CC-300', service: 'reseau' });
  vnet0(d, conn, 'rg-hub-network-frc', 'vnet-hub-frc', 'francecentral', ['10.40.0.0/16'], [['GatewaySubnet', '10.40.0.0/27'], ['AzureBastionSubnet', '10.40.1.0/26'], ['AzureFirewallSubnet', '10.40.2.0/26'], ['snet-mgmt', '10.40.3.0/24']], { env: 'prod', service: 'reseau' });
  rg0(d, prod, 'rg-boutique-prod-frc', 'francecentral', { env: 'prod', owner: 'sofiane.benali', 'cost-center': 'CC-100', service: 'boutique' });
  vnet0(d, prod, 'rg-boutique-prod-frc', 'vnet-boutique-prod-frc', 'francecentral', ['10.44.0.0/16'], [['snet-app', '10.44.1.0/24']], { env: 'prod', service: 'boutique' });
  rg0(d, dev, 'rg-billetterie-dev-frc', 'francecentral', { env: 'dev', owner: 'lea.martin' });
  vnet0(d, dev, 'rg-billetterie-dev-frc', 'vnet-billetterie-dev-frc', 'francecentral', ['10.42.0.0/16'], [['snet-dev', '10.42.1.0/24']], { env: 'dev' });
  vm0(d, dev, 'rg-billetterie-dev-frc', 'vm-bil-dev01', { size: 'Standard_D4s_v5', image: 'Ubuntu2404', vnet: 'vnet-billetterie-dev-frc', subnet: 'snet-dev', zone: '1', power: 'stopped', pip: false, nicNsg: false, tags: { env: 'dev', owner: 'lea.martin' } });
  rg0(d, sbx, 'rg-sbx-thomas', 'westeurope', { env: 'sandbox', owner: 'thomas.roux' });
  // journal : traces du pilote (génération par code, pas de liste brute)
  const hist = [[-44000, by, 'Microsoft.Resources/subscriptions/resourceGroups/write', `/subscriptions/${conn}/resourceGroups/rg-hub-network-frc`], [-43990, by, 'Microsoft.Network/virtualNetworks/write', resId(conn, 'rg-hub-network-frc', 'Microsoft.Network/virtualNetworks', 'vnet-hub-frc')],
    [-40000, by, 'Microsoft.Authorization/roleAssignments/write', `/subscriptions/${prod}`], [-39990, by, 'Microsoft.Authorization/roleAssignments/write', `/subscriptions/${prod}`],
    [-30000, upnOf('lea.martin'), 'Microsoft.Compute/virtualMachines/write', resId(dev, 'rg-billetterie-dev-frc', 'Microsoft.Compute/virtualMachines', 'vm-bil-dev01')],
    [-2900, upnOf('lea.martin'), 'Microsoft.Compute/virtualMachines/powerOff/action', resId(dev, 'rg-billetterie-dev-frc', 'Microsoft.Compute/virtualMachines', 'vm-bil-dev01')]];
  for (const [t, c, op, rid] of hist) log(d, op, rid, { caller: c, t });
  d.clock = 0;
}
function rg0(d, sub, name, loc, tags) { d.rgs.push({ sub, name, location: loc, tags: Object.assign({}, tags || {}) }); }
function addRes(d, r) { r.tags = r.tags || {}; r.p = r.p || {}; r.id = resId(r.sub, r.rg, r.type, r.name); d.res.push(r); return r; }
function vnet0(d, sub, rg, name, loc, prefixes, subnets, tags) {
  return addRes(d, { type: 'Microsoft.Network/virtualNetworks', sub, rg, name, location: loc, tags, p: { prefixes: prefixes.slice(), subnets: subnets.map(([n, p]) => ({ name: n, prefix: p, nsg: null })), peerings: [] } });
}
function vm0(d, sub, rg, name, o) {
  const vnet = d.res.find(r => r.type === 'Microsoft.Network/virtualNetworks' && eq(r.name, o.vnet) && eq(r.rg, rg)) || d.res.find(r => r.type === 'Microsoft.Network/virtualNetworks' && eq(r.name, o.vnet));
  const sn = vnet.p.subnets.find(s => eq(s.name, o.subnet));
  const ipAddr = nextIp(d, vnet, sn);
  let pip = null, nsg = null;
  if (o.pip) pip = addRes(d, { type: 'Microsoft.Network/publicIPAddresses', sub, rg, name: name + 'PublicIP', location: vnet.location, tags: {}, p: { ip: o.pipAddr || pubIp(d), sku: 'Standard', alloc: 'Static', zones: o.zone ? [o.zone] : [], assoc: null } });
  if (o.nicNsg) nsg = addRes(d, { type: 'Microsoft.Network/networkSecurityGroups', sub, rg, name: name + 'NSG', location: vnet.location, tags: {}, p: { rules: IMAGES[o.image].os === 'Windows' ? [rule('rdp', 1000, 'Inbound', 'Allow', 'Tcp', '*', '*', '*', '3389')] : [rule('default-allow-ssh', 1000, 'Inbound', 'Allow', 'Tcp', '*', '*', '*', '22')] } });
  const nic = addRes(d, { type: 'Microsoft.Network/networkInterfaces', sub, rg, name: name + 'VMNic', location: vnet.location, tags: {}, p: { vnet: vnet.id, subnet: sn.name, ip: ipAddr, pip: pip ? pip.id : null, nsg: nsg ? nsg.id : null, vm: null, ipcfg: 'ipconfig' + name } });
  if (pip) pip.p.assoc = nic.id;
  const vm = addRes(d, { type: 'Microsoft.Compute/virtualMachines', sub, rg, name, location: vnet.location, tags: Object.assign({}, o.tags || {}), p: { size: o.size, image: o.image, os: IMAGES[o.image].os, zone: o.zone || null, power: o.power || 'running', nic: nic.id, admin: o.admin || 'azureuser', identity: { system: null, user: [] }, ext: [], security: 'TrustedLaunch', disk: { sku: o.diskSku || 'Premium_LRS', gb: IMAGES[o.image].os === 'Windows' ? 127 : 30, name: `${name}_OsDisk_1_${hex('disk:' + name, 32)}` }, auth: o.auth || 'ssh' } });
  nic.p.vm = vm.id;
  return vm;
}
AZ.vm0 = vm0; AZ.rg0 = rg0; AZ.addRes = addRes;
function rule(name, priority, direction, access, protocol, src, srcPort, dst, dstPort, desc) { return { name, priority, direction, access, protocol, src, srcPort, dst, dstPort, desc: desc || '' }; }
AZ.rule = rule;
function nextIp(d, vnet, sn) {
  const c = cidr(sn.prefix); const used = d.res.filter(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.vnet, vnet.id) && eq(r.p.subnet, sn.name)).map(r => ip2n(r.p.ip));
  for (let n = c.first + 4; n < c.last; n++) if (!used.includes(n)) return n2ip(n);
  fail('SubnetIsFull', `Subnet ${sn.name} with address prefix ${sn.prefix} does not have enough capacity for 1 IP addresses.`);
}
function pubIp(d) { d.ipSeq = (d.ipSeq || 17) + 1; return `20.199.${80 + (d.ipSeq % 40)}.${(d.ipSeq * 37) % 250 + 3}`; }

// ===================================================================== identifiants ARM et recherche
const mgId = n => `/providers/Microsoft.Management/managementGroups/${n}`;
const rgIdOf = (sub, rg) => `/subscriptions/${sub}/resourceGroups/${rg}`;
const resId = (sub, rg, type, name) => `/subscriptions/${sub}/resourceGroups/${rg}/providers/${type}/${name}`;
AZ.mgId = mgId; AZ.rgIdOf = rgIdOf; AZ.resId = resId;
function parseId(id) {
  const s = String(id || ''); const o = {};
  let m = s.match(/^\/providers\/Microsoft\.Management\/managementGroups\/([^/]+)$/i); if (m) return { kind: 'mg', mg: m[1] };
  m = s.match(/^\/subscriptions\/([^/]+)(?:\/resourceGroups\/([^/]+)(?:\/providers\/([^/]+\/[^/]+)\/([^/]+)(?:\/([^/]+)\/([^/]+))?)?)?\/?$/i);
  if (!m) return null; o.sub = m[1]; o.kind = 'sub';
  if (m[2]) { o.rg = m[2]; o.kind = 'rg'; }
  if (m[3]) { o.type = m[3]; o.name = m[4]; o.kind = 'res'; }
  if (m[5]) { o.child = m[5]; o.childName = m[6]; o.kind = 'child'; }
  return o;
}
AZ.parseId = parseId;
const subOf = (L, ref) => L.d.subs.find(s => eq(s.id, ref) || eq(s.name, ref));
const rgOf = (L, sub, name) => L.d.rgs.find(r => eq(r.sub, sub) && eq(r.name, name));
const resOf = (L, type, sub, rg, name) => L.d.res.find(r => eq(r.type, type) && (!sub || eq(r.sub, sub)) && (!rg || eq(r.rg, rg)) && eq(r.name, name));
const byId = (L, id) => L.d.res.find(r => eq(r.id, id));
const userOf = (L, ref) => L.d.users.find(u => eq(u.upn, ref) || eq(u.id, ref) || eq(u.mail, ref) || eq(u.upn.split('@')[0], ref));
const groupOf = (L, ref) => L.d.groups.find(g => eq(g.name, ref) || eq(g.id, ref));
const spOf = (L, ref) => L.d.sps.find(s => eq(s.id, ref) || eq(s.name, ref) || eq(s.appId, ref));
const mgOf = (L, ref) => L.d.mgs.find(m => eq(m.name, ref) || eq(mgId(m.name), ref) || (m.display && eq(m.display, ref) && m.parent !== null));
const roleOf = (L, ref) => { const r = lc(ref).split('/').pop(); return ROLES.concat(L.d.defs).find(x => lc(x.id) === r || lc(x.roleName) === lc(ref)); };
const me = L => userOf(L, 'infra');
Object.assign(AZ, { subOf, rgOf, resOf, byId, userOf, groupOf, spOf, mgOf, roleOf, me });
const principal = (L, id) => { const u = L.d.users.find(x => eq(x.id, id)); if (u) return { id, type: 'User', name: u.upn, display: u.name }; const g = L.d.groups.find(x => eq(x.id, id)); if (g) return { id, type: 'Group', name: g.name, display: g.name }; const s = L.d.sps.find(x => eq(x.id, id)); if (s) return { id, type: 'ServicePrincipal', name: s.appId, display: s.name }; return { id, type: 'Unknown', name: '', display: '(identité supprimée)' }; };
AZ.principal = principal;
const curSub = L => L.d.ctxSub ? L.d.subs.find(s => s.id === L.d.ctxSub) : null;
AZ.curSub = curSub;

// chaîne d'ascendance d'une portée (de la plus précise à la racine)
function ancestors(L, scope) {
  const out = []; const p = parseId(scope); if (!p) { if (scope === '/') return ['/']; return out; }
  if (p.kind === 'mg') { let m = mgOf(L, p.mg); if (!m) return out; while (m) { out.push(mgId(m.name)); m = m.parent ? L.d.mgs.find(x => x.name === m.parent) : null; } out.push('/'); return out; }
  if (p.kind === 'child') { out.push(scope); }
  if (p.kind === 'res' || p.kind === 'child') out.push(resId(p.sub, p.rg, p.type, p.name));
  if (p.rg) out.push(rgIdOf(p.sub, p.rg));
  out.push(`/subscriptions/${p.sub}`);
  const s = subOf(L, p.sub); if (s) out.push(...ancestors(L, mgId(s.mg)));
  return uniq(out);
}
AZ.ancestors = ancestors;
const scopeCovers = (L, outer, inner) => ancestors(L, inner).some(a => eq(a, outer));
AZ.scopeCovers = scopeCovers;
function scopeLabel(L, scope) {
  const p = parseId(scope); if (scope === '/') return 'Racine (/)'; if (!p) return scope;
  if (p.kind === 'mg') { const m = mgOf(L, p.mg); return m && !m.parent ? 'Tenant Root Group' : `Groupe d'administration ${p.mg}`; }
  const s = subOf(L, p.sub); const sn = s ? s.name : p.sub;
  if (p.kind === 'sub') return `Abonnement ${sn}`;
  if (p.kind === 'rg') return `Groupe de ressources ${p.rg} (${sn})`;
  return `${p.name} (${p.type.split('/').pop()}, ${p.rg})`;
}
AZ.scopeLabel = scopeLabel;

// ===================================================================== RBAC : évaluation des permissions
const wild = p => new RegExp('^' + String(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
const permits = (def, action, data) => {
  const allow = data ? def.dataActions : def.actions, deny = data ? def.notDataActions : def.notActions;
  return (allow || []).some(a => wild(a).test(action)) && !(deny || []).some(a => wild(a).test(action));
};
AZ.permits = permits;
const principalsOf = (L, pid) => [pid].concat(L.d.groups.filter(g => g.members.some(m => eq(m, pid))).map(g => g.id));
AZ.principalsOf = principalsOf;
function effectiveAssignments(L, pid, scope) { const ids = principalsOf(L, pid).map(lc); const anc = ancestors(L, scope).map(lc); return L.d.ras.filter(a => ids.includes(lc(a.pid)) && anc.includes(lc(a.scope))); }
AZ.effectiveAssignments = effectiveAssignments;
function can(L, pid, action, scope, data) { return effectiveAssignments(L, pid, scope).some(a => { const d = roleOf(L, a.role); return d && permits(d, action, data); }); }
AZ.can = can;

// ===================================================================== journal d'événements (observation) et journal d'activité
function ev(L, n, x) { L.ev.push(Object.assign({ n }, x || {})); if (L.ev.length > 500) L.ev.shift(); }
const evHas = (L, n, f) => L.ev.some(e => e.n === n && (!f || f(e)));
AZ.ev = ev; AZ.evHas = evHas;
const OPNAMES = {
  'Microsoft.Resources/subscriptions/resourceGroups/write': 'Update resource group', 'Microsoft.Resources/subscriptions/resourceGroups/delete': 'Delete resource group',
  'Microsoft.Network/virtualNetworks/write': 'Create or Update Virtual Network', 'Microsoft.Network/virtualNetworks/delete': 'Delete Virtual Network',
  'Microsoft.Network/virtualNetworks/subnets/write': 'Create or Update Virtual Network Subnet', 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings/write': 'Create or Update Virtual Network Peering',
  'Microsoft.Network/networkSecurityGroups/write': 'Create or Update Network Security Group', 'Microsoft.Network/networkSecurityGroups/delete': 'Delete Network Security Group',
  'Microsoft.Network/networkSecurityGroups/securityRules/write': 'Create or Update Security Rule', 'Microsoft.Network/networkSecurityGroups/securityRules/delete': 'Delete Security Rule',
  'Microsoft.Network/networkInterfaces/write': 'Create or Update Network Interface', 'Microsoft.Network/networkInterfaces/delete': 'Delete Network Interface', 'Microsoft.Network/publicIPAddresses/write': 'Create or Update Public Ip Address', 'Microsoft.Network/publicIPAddresses/delete': 'Delete Public Ip Address',
  'Microsoft.Network/bastionHosts/write': 'Create or Update Bastion Host', 'Microsoft.Compute/virtualMachines/write': 'Create or Update Virtual Machine', 'Microsoft.Compute/virtualMachines/delete': 'Delete Virtual Machine',
  'Microsoft.Compute/virtualMachines/start/action': 'Start Virtual Machine', 'Microsoft.Compute/virtualMachines/powerOff/action': 'Power Off Virtual Machine', 'Microsoft.Compute/virtualMachines/deallocate/action': 'Deallocate Virtual Machine', 'Microsoft.Compute/virtualMachines/restart/action': 'Restart Virtual Machine',
  'Microsoft.Compute/virtualMachines/extensions/write': 'Create or Update Virtual Machine Extension', 'Microsoft.Compute/virtualMachines/runCommand/action': 'Run Command on Virtual Machine',
  'Microsoft.Authorization/roleAssignments/write': 'Create role assignment', 'Microsoft.Authorization/roleAssignments/delete': 'Delete role assignment', 'Microsoft.Authorization/roleDefinitions/write': 'Create or update custom role definition',
  'Microsoft.Authorization/locks/write': 'Create management lock', 'Microsoft.Authorization/locks/delete': 'Delete management lock',
  'Microsoft.Authorization/policyAssignments/write': 'Create policy assignment', 'Microsoft.Authorization/policyAssignments/delete': 'Delete policy assignment',
  'Microsoft.KeyVault/vaults/write': 'Update Key Vault', 'Microsoft.KeyVault/vaults/delete': 'Delete Key Vault', 'Microsoft.ManagedIdentity/userAssignedIdentities/write': 'Create/Update User Assigned Identity',
  'Microsoft.Management/managementGroups/write': 'Create or Update Management Group', 'Microsoft.Management/managementGroups/subscriptions/write': 'Add Subscription to Management Group',
};
AZ.OPNAMES = OPNAMES;
function log(d, op, rid, o) {
  o = o || {}; const t = o.t != null ? o.t : (d.clock += 1 + (hs(op + rid + d.act.length) % 3));
  const p = parseId(rid) || {}; const caller = o.caller || (d.login ? d.login.user : upnOf('infra'));
  d.act.push({ id: guid('act:' + d.act.length + op + rid + t), t, caller, op, rid, sub: p.sub || null, rg: p.rg || null, status: o.status || 'Succeeded', level: o.status === 'Failed' ? 'Error' : 'Informational', note: o.note || '' });
  if (d.act.length > 400) d.act.shift();
}
AZ.log = log;

// ===================================================================== verrous et stratégies (contrôles préalables à une écriture)
function locksOn(L, scope) { const anc = ancestors(L, scope).map(lc); return L.d.locks.filter(k => anc.includes(lc(k.scope))); }
AZ.locksOn = locksOn;
function guardLock(L, scope, kind) {
  const ls = locksOn(L, scope).filter(k => kind === 'delete' ? true : k.level === 'ReadOnly'); if (!ls.length) return;
  fail('ScopeLocked', `The scope '${scope}' cannot perform ${kind} operation because following scope(s) are locked: '${uniq(ls.map(k => k.scope)).join("', '")}'. Please remove the lock and try again.`);
}
AZ.guardLock = guardLock;
const paramOf = (pa, k) => { const d = polDef(pa.def); const v = pa.params && pa.params[k]; if (v && typeof v === 'object' && !Array.isArray(v) && 'value' in v) return v.value; if (v != null) return v; return d && d.params[k] && d.params[k].def; };
AZ.paramOf = paramOf;
const effectOf = pa => { const d = polDef(pa.def); if (!d) return 'disabled'; const e = paramOf(pa, 'effect'); return lc(e || d.effect); };
AZ.effectOf = effectOf;
const assignsFor = (L, scope) => { const anc = ancestors(L, scope).map(lc); return L.d.pas.filter(a => anc.includes(lc(a.scope)) && !(a.notScopes || []).some(n => anc.includes(lc(n)))); };
AZ.assignsFor = assignsFor;
// évalue une définition contre une « requête » (création / mise à jour) ou une ressource existante : renvoie true si conforme
function evalDef(L, pa, x) {
  const d = polDef(pa.def); if (!d) return true;
  switch (d.id) {
    case 'e56962a6-4747-49cd-b67b-bf8b01975c4c': return x.kind === 'rg' || lc(x.location) === 'global' || (paramOf(pa, 'listOfAllowedLocations') || []).map(lc).includes(lc(x.location));
    case 'e765b5de-1225-4ba3-bd56-1ac6695af988': return x.kind !== 'rg' || (paramOf(pa, 'listOfAllowedLocations') || []).map(lc).includes(lc(x.location));
    case '96670d01-0a4d-4649-9c89-2d3abc0a5025': return x.kind !== 'rg' || Object.keys(x.tags || {}).some(k => eq(k, paramOf(pa, 'tagName')));
    case '1e30110a-5ceb-460c-a204-c1c3969c6d62': return x.kind === 'rg' || Object.keys(x.tags || {}).some(k => eq(k, paramOf(pa, 'tagName')) && x.tags[k] === paramOf(pa, 'tagValue'));
    case '6c112d4e-5bc7-47ae-a041-ea2d9dccd749': return !(paramOf(pa, 'listOfResourceTypesNotAllowed') || []).some(t => eq(t, x.type));
    case 'cccc23c7-8427-4f53-ad12-b6a63eb452b3': return x.type !== 'Microsoft.Compute/virtualMachines' || (paramOf(pa, 'listOfAllowedSKUs') || []).some(s => eq(s, x.p && x.p.size));
    case '0b60c0b2-2dc2-4e1c-b5c9-abbed971de53': return x.type !== 'Microsoft.KeyVault/vaults' || !!(x.p && x.p.purge);
    case '12d4fa5e-1f9f-4c21-97a9-b99b3c6611b5': return x.type !== 'Microsoft.KeyVault/vaults' || !!(x.p && x.p.rbac);
    case '22730e10-96f6-4aac-ad84-9383d35b5917': return x.type !== 'Microsoft.Compute/virtualMachines' || !x.id || !managementExposed(L, x);
    case 'ea3f2387-9b95-492a-a190-fcdc54f7b070': { if (x.kind === 'rg') return true; const t = paramOf(pa, 'tagName'); const g = rgOf(L, x.sub, x.rg); return !g || g.tags[t] == null || (x.tags || {})[t] != null; }
  }
  return true;
}
AZ.evalDef = evalDef;
const RG_DEFS = ['e765b5de-1225-4ba3-bd56-1ac6695af988', '96670d01-0a4d-4649-9c89-2d3abc0a5025'];
const applies = (pa, x) => { const d = polDef(pa.def); if (!d) return false; return x.kind === 'rg' ? RG_DEFS.includes(d.id) : !RG_DEFS.includes(d.id); };
// contrôle Deny + application des Modify au moment de l'écriture
function guardPolicy(L, x) {
  const scope = x.kind === 'rg' ? rgIdOf(x.sub, x.name) : resId(x.sub, x.rg, x.type, x.name);
  const hits = [];
  for (const pa of assignsFor(L, scope)) {
    if (pa.enforcement === 'DoNotEnforce' || !applies(pa, x)) continue;
    const eff = effectOf(pa);
    if (eff === 'modify') { const t = paramOf(pa, 'tagName'); const g = rgOf(L, x.sub, x.rg); if (g && g.tags[t] != null && (x.tags || {})[t] == null) { x.tags = Object.assign({}, x.tags, { [t]: g.tags[t] }); } continue; }
    if (eff === 'deny' && !evalDef(L, pa, x)) hits.push(pa);
  }
  if (hits.length) {
    const ids = hits.map(pa => ({ policyAssignment: { name: pa.display || pa.name, id: paId(pa) }, policyDefinition: { name: polDef(pa.def).name, id: `/providers/Microsoft.Authorization/policyDefinitions/${polDef(pa.def).id}`, version: '1.0.0' } }));
    ev(L, 'policy_denied', { name: x.name, type: x.type || 'Microsoft.Resources/resourceGroups', location: x.location, assignments: hits.map(h => h.name) });
    log(L.d, x.kind === 'rg' ? 'Microsoft.Resources/subscriptions/resourceGroups/write' : x.type + '/write', scope, { status: 'Failed', note: 'RequestDisallowedByPolicy' });
    fail('RequestDisallowedByPolicy', `Resource '${x.name}' was disallowed by policy. Reasons: '${hits.map(h => h.nonCompliance || polDef(h.def).name).join("', '")}'. See error details for policy resource IDs.\nTarget: '${x.name}'\nAdditional Information:Type: PolicyViolation\nInfo: {\n    "evaluationDetails": {},\n    "policyIdentifiers": ${JSON.stringify(ids)}\n}`);
  }
}
AZ.guardPolicy = guardPolicy;
const paId = pa => `${pa.scope}/providers/Microsoft.Authorization/policyAssignments/${pa.name}`;
AZ.paId = paId;
const POL_TYPES = ['Microsoft.Network/virtualNetworks', 'Microsoft.Network/networkSecurityGroups', 'Microsoft.Network/publicIPAddresses', 'Microsoft.Compute/virtualMachines', 'Microsoft.KeyVault/vaults', 'Microsoft.Network/bastionHosts', 'Microsoft.ManagedIdentity/userAssignedIdentities', 'Microsoft.Network/networkInterfaces'];
// conformité : résultat par ressource pour chaque attribution
function compliance(L, pa) {
  const out = []; const eff = effectOf(pa); if (eff === 'disabled') return out;
  const inScope = id => scopeCovers(L, pa.scope, id) && !(pa.notScopes || []).some(n => scopeCovers(L, n, id));
  for (const g of L.d.rgs) { const x = { kind: 'rg', sub: g.sub, name: g.name, location: g.location, tags: g.tags }; const id = rgIdOf(g.sub, g.name); if (inScope(id) && applies(pa, x)) out.push({ id, name: g.name, type: 'Microsoft.Resources/subscriptions/resourceGroups', ok: evalDef(L, pa, x) }); }
  for (const r of L.d.res) { if (!POL_TYPES.includes(r.type)) continue; const x = Object.assign({ kind: 'res' }, r); if (inScope(r.id) && applies(pa, x)) out.push({ id: r.id, name: r.name, type: r.type, ok: evalDef(L, pa, x) }); }
  return out;
}
AZ.compliance = compliance;

// ===================================================================== réseau : appairages, préfixes, évaluation NSG
function peeringState(L, vnet, pe) {
  const rem = byId(L, pe.remote); if (!rem) return 'Disconnected';
  const back = rem.p.peerings.find(x => eq(x.remote, vnet.id)); return back ? 'Connected' : 'Initiated';
}
AZ.peeringState = peeringState;
const vnets = L => L.d.res.filter(r => r.type === 'Microsoft.Network/virtualNetworks');
AZ.vnets = vnets;
// espace « VirtualNetwork » vu depuis un VNet : ses préfixes + ceux des VNet appairés (état Connected)
function vnetSpace(L, vnet) { const out = vnet.p.prefixes.slice(); for (const pe of vnet.p.peerings) if (peeringState(L, vnet, pe) === 'Connected') { const r = byId(L, pe.remote); if (r) out.push(...r.p.prefixes); } return out; }
AZ.vnetSpace = vnetSpace;
function tagMatch(L, vnet, ip, pfx) {
  const p = String(pfx).trim(); if (p === '*' || lc(p) === 'any') return true;
  if (eq(p, 'VirtualNetwork')) return ip === HOST_IP || vnetSpace(L, vnet).some(c => inC(ip, c));
  if (eq(p, 'AzureLoadBalancer')) return ip === HOST_IP;
  if (eq(p, 'Internet')) return ip !== HOST_IP && !vnetSpace(L, vnet).some(c => inC(ip, c)) && !isPrivate(ip);
  if (SERVICE_TAGS.some(t => eq(t, p))) return false;
  return cidr(p) ? inC(ip, p) : false;
}
const portMatch = (spec, port) => String(spec).split(',').map(s => s.trim()).some(s => { if (s === '*') return true; const m = s.match(/^(\d+)-(\d+)$/); if (m) return port >= +m[1] && port <= +m[2]; return +s === port; });
const protoMatch = (r, pr) => r.protocol === '*' || lc(r.protocol) === 'any' || eq(r.protocol, pr);
const listOf = v => Array.isArray(v) ? v : String(v == null ? '*' : v).split(',').map(s => s.trim()).filter(Boolean);
AZ.listOf = listOf;
function ruleMatches(L, vnet, r, f) {
  const src = listOf(r.src), dst = listOf(r.dst);
  return eq(r.direction, f.dir) && protoMatch(r, f.proto) && src.some(s => tagMatch(L, vnet, f.srcIp, s)) && dst.some(s => tagMatch(L, vnet, f.dstIp, s)) && listOf(r.srcPort).some(s => portMatch(s, f.srcPort)) && listOf(r.dstPort).some(s => portMatch(s, f.dstPort));
}
function nsgDecide(L, vnet, nsg, f) {
  const rules = nsg.p.rules.filter(r => eq(r.direction, f.dir)).slice().sort((a, b) => a.priority - b.priority).concat(DEFAULT_RULES.filter(r => eq(r.direction, f.dir)));
  for (const r of rules) if (ruleMatches(L, vnet, r, f)) return { access: r.access, rule: (DEFAULT_RULES.includes(r) ? 'defaultSecurityRules/' : 'securityRules/') + r.name, nsg: nsg.name };
  return { access: 'Deny', rule: 'defaultSecurityRules/DenyAllInBound', nsg: nsg.name };
}
AZ.nsgDecide = nsgDecide;
const nicOfVm = (L, vm) => byId(L, vm.p.nic);
const subnetOfNic = (L, nic) => { const v = byId(L, nic.p.vnet); return v ? { vnet: v, sn: v.p.subnets.find(s => eq(s.name, nic.p.subnet)) } : null; };
AZ.nicOfVm = nicOfVm; AZ.subnetOfNic = subnetOfNic;
function vmByName(L, name, rg) { return L.d.res.find(r => r.type === 'Microsoft.Compute/virtualMachines' && eq(r.name, name) && (!rg || eq(r.rg, rg))); }
AZ.vmByName = vmByName;
// flux évalué au niveau de la VM : entrant = NSG du sous-réseau puis NSG de la carte ; sortant = carte puis sous-réseau
function flow(L, vm, f) {
  const nic = nicOfVm(L, vm); if (!nic) return { access: 'Deny', rule: 'no-nic' };
  const loc = subnetOfNic(L, nic); if (!loc || !loc.sn) return { access: 'Deny', rule: 'no-subnet' };
  const sNsg = loc.sn.nsg ? byId(L, loc.sn.nsg) : null; const nNsg = nic.p.nsg ? byId(L, nic.p.nsg) : null;
  const ordered = f.dir === 'Inbound' ? [sNsg, nNsg] : [nNsg, sNsg]; let last = null;
  for (const n of ordered) { if (!n) continue; const r = nsgDecide(L, loc.vnet, n, f); if (r.access === 'Deny') return r; last = r; }
  return last || { access: 'Allow', rule: '(no NSG associated)' };
}
AZ.flow = flow;
// raccourci pour les objectifs : accès d'un client distant vers un port de la VM
function reach(L, vmName, remoteIp, port, proto) {
  const vm = vmByName(L, vmName); if (!vm) return 'Absent'; const nic = nicOfVm(L, vm); if (!nic) return 'Absent';
  return flow(L, vm, { dir: 'Inbound', proto: proto || 'Tcp', srcIp: remoteIp, srcPort: 50000, dstIp: nic.p.ip, dstPort: port }).access;
}
AZ.reach = reach;
function managementExposed(L, vm) { const nic = nicOfVm(L, vm); return !!(nic && nic.p.pip) && [22, 3389].some(p => reach(L, vm.name, '203.0.113.50', p) === 'Allow'); }
AZ.managementExposed = managementExposed;

// ===================================================================== opérations (écritures) — appelées par az, pwsh et le portail
const OP = AZ.op = {};
const who = L => L.d.login ? L.d.login.user : upnOf('infra');
const mePid = L => (userOf(L, who(L)) || me(L)).id;
AZ.mePid = mePid; AZ.who = who;
function needLogin(L) { if (!L.d.login) fail('NotLoggedIn', "Please run 'az login' to setup account."); }
AZ.needLogin = needLogin;
function needSub(L, ref) { const s = ref ? subOf(L, ref) : curSub(L); if (!s) fail('SubscriptionNotFound', ref ? `Subscription '${ref}' not found. Check the spelling and casing and try again.` : 'No subscription found. Run \'az account set\' to select a subscription.'); return s; }
AZ.needSub = needSub;
function needRg(L, sub, name) { const g = rgOf(L, sub, name); if (!g) fail('ResourceGroupNotFound', `Resource group '${name}' could not be found.`); return g; }
AZ.needRg = needRg;
function authz(L, action, scope) { if (!can(L, mePid(L), action, scope)) fail('AuthorizationFailed', `The client '${who(L)}' with object id '${mePid(L)}' does not have authorization to perform action '${action}' over scope '${scope}' or the scope is invalid. If access was recently granted, please refresh your credentials.`); }
AZ.authz = authz;

OP.login = L => { L.d.login = { user: upnOf('infra'), at: L.d.clock }; if (!L.d.ctxSub) L.d.ctxSub = L.d.subs.find(s => s.name === 'sub-aurora-connectivity').id; ev(L, 'login', {}); return L.d.subs; };
OP.logout = L => { L.d.login = null; L.d.ctxSub = null; };
OP.setSub = (L, ref) => { needLogin(L); const s = subOf(L, ref); if (!s) fail('SubscriptionNotFound', `The subscription of '${ref}' doesn't exist in cloud 'AzureCloud'.`); L.d.ctxSub = s.id; ev(L, 'account_set', { sub: s.name }); return s; };
OP.config = (L, key, val) => { const k = lc(key); if (k === 'core.output') { if (!['json', 'jsonc', 'table', 'tsv', 'yaml', 'yamlc', 'none'].includes(val)) fail('InvalidArgumentValue', `'${val}' is not a valid value for 'core.output'. Allowed values: json, jsonc, none, table, tsv, yaml, yamlc.`); L.d.config.output = val; } else if (k === 'defaults.group') L.d.config.group = val; else if (k === 'defaults.location') L.d.config.location = val; else L.d.config[k] = val; ev(L, 'config', { key: k, val }); };

// --- groupes de ressources
OP.rgCreate = (L, sub, name, location, tags) => {
  needLogin(L); if (!/^[-\w._()]{1,90}$/.test(name) || /\.$/.test(name)) fail('InvalidResourceGroup', 'The provided resource group name has these invalid characters. The name can only be a letter, digit, \'-\', \'.\', \'(\', \')\' or \'_\'.');
  if (!REGIONS[lc(location)]) fail('LocationNotAvailableForResourceGroup', `The provided location '${location}' is not available for resource group. List of available regions is '${Object.keys(REGIONS).join(',')}'.`);
  const ex = rgOf(L, sub, name);
  if (ex && !eq(ex.location, location)) fail('InvalidResourceGroupLocation', `Invalid resource group location '${lc(location)}'. The Resource group already exists in location '${ex.location}'.`);
  authz(L, 'Microsoft.Resources/subscriptions/resourceGroups/write', `/subscriptions/${sub}`);
  const x = { kind: 'rg', sub, name, location: lc(location), tags: Object.assign({}, ex ? ex.tags : {}, tags || {}) };
  guardPolicy(L, x); if (ex) { if (tags) ex.tags = x.tags; } else L.d.rgs.push({ sub, name, location: lc(location), tags: x.tags });
  log(L.d, 'Microsoft.Resources/subscriptions/resourceGroups/write', rgIdOf(sub, name)); return rgOf(L, sub, name);
};
OP.rgTags = (L, sub, name, tags, mode) => {
  const g = needRg(L, sub, name); guardLock(L, rgIdOf(sub, name), 'write');
  const next = mode === 'replace' ? Object.assign({}, tags) : mode === 'delete' ? Object.fromEntries(Object.entries(g.tags).filter(([k]) => !(k in tags))) : Object.assign({}, g.tags, tags);
  guardPolicy(L, { kind: 'rg', sub, name: g.name, location: g.location, tags: next }); g.tags = next; log(L.d, 'Microsoft.Resources/subscriptions/resourceGroups/write', rgIdOf(sub, g.name)); return g;
};
OP.rgDelete = (L, sub, name) => {
  const g = needRg(L, sub, name); const id = rgIdOf(sub, g.name);
  const inner = L.d.locks.filter(k => scopeCovers(L, id, k.scope) || scopeCovers(L, k.scope, id)); if (inner.length) fail('ScopeLocked', `The scope '${id}' cannot perform delete operation because following scope(s) are locked: '${inner.map(k => k.scope).join("', '")}'. Please remove the lock and try again.`);
  authz(L, 'Microsoft.Resources/subscriptions/resourceGroups/delete', id);
  L.d.res = L.d.res.filter(r => !(eq(r.sub, sub) && eq(r.rg, g.name))); L.d.rgs = L.d.rgs.filter(x => x !== g); L.d.ras = L.d.ras.filter(a => !(scopeCovers(L, id, a.scope)));
  log(L.d, 'Microsoft.Resources/subscriptions/resourceGroups/delete', id);
};
OP.resTags = (L, r, tags, mode) => { guardLock(L, r.id, 'write'); const next = mode === 'replace' ? Object.assign({}, tags) : mode === 'delete' ? Object.fromEntries(Object.entries(r.tags).filter(([k]) => !(k in tags))) : Object.assign({}, r.tags, tags); const x = Object.assign({ kind: 'res' }, r, { tags: next }); guardPolicy(L, x); r.tags = x.tags; log(L.d, r.type + '/write', r.id); return r; };

// --- verrous
OP.lockCreate = (L, scope, name, level, notes) => {
  needLogin(L); if (!['CanNotDelete', 'ReadOnly'].includes(level)) fail('InvalidArgumentValue', `'${level}' is not a valid value for '--lock-type'. Allowed values: CanNotDelete, ReadOnly.`);
  authz(L, 'Microsoft.Authorization/locks/write', scope);
  const ex = L.d.locks.find(k => eq(k.scope, scope) && eq(k.name, name)); if (ex) { ex.level = level; ex.notes = notes || ex.notes; } else L.d.locks.push({ name, level, scope, notes: notes || '' });
  log(L.d, 'Microsoft.Authorization/locks/write', scope); return L.d.locks.find(k => eq(k.scope, scope) && eq(k.name, name));
};
OP.lockDelete = (L, scope, name) => { const k = L.d.locks.find(x => eq(x.scope, scope) && eq(x.name, name)); if (!k) fail('LockNotFound', `The lock '${name}' could not be found.`); authz(L, 'Microsoft.Authorization/locks/delete', scope); L.d.locks = L.d.locks.filter(x => x !== k); log(L.d, 'Microsoft.Authorization/locks/delete', scope); };

// --- groupes d'administration
OP.mgCreate = (L, name, display, parentRef) => {
  needLogin(L); if (!/^[-\w().]{1,90}$/.test(name)) fail('BadRequest', `The management group name '${name}' is invalid.`);
  const parent = parentRef ? mgOf(L, parentRef) : L.d.mgs.find(m => !m.parent); if (!parent) fail('NotFound', `Parent management group '${parentRef}' not found.`);
  let m = L.d.mgs.find(x => eq(x.name, name));
  if (m) { if (!m.parent) fail('BadRequest', 'The root management group cannot be updated.'); if (m.parent !== parent.name) { if (scopeCovers(L, mgId(m.name), mgId(parent.name))) fail('BadRequest', 'The parent management group cannot be a descendant of the group itself.'); m.parent = parent.name; } if (display) m.display = display; }
  else {
    let depth = 1, p = parent; while (p && p.parent) { depth++; p = L.d.mgs.find(x => x.name === p.parent); }
    if (depth > 6) fail('BadRequest', 'The management group hierarchy depth exceeds the maximum of 6 levels (excluding the root level).');
    m = { name, display: display || name, parent: parent.name, by: mePid(L), t: L.d.clock }; L.d.mgs.push(m);
    // le créateur reçoit automatiquement le rôle Owner sur le nouveau groupe
    L.d.ras.push({ id: guid('ra:creator:' + name + L.d.clock), pid: mePid(L), ptype: 'User', role: '8e3af657-a8ff-443c-a75c-2fe8c4bcb635', scope: mgId(name), by: who(L), t: L.d.clock, auto: true });
  }
  log(L.d, 'Microsoft.Management/managementGroups/write', mgId(name)); return m;
};
OP.mgDelete = (L, name) => { const m = mgOf(L, name); if (!m || !m.parent) fail('NotFound', `Management group '${name}' not found.`); if (L.d.mgs.some(x => x.parent === m.name) || L.d.subs.some(s => s.mg === m.name)) fail('BadRequest', `Management group '${name}' has children. Move or delete all child resources before deleting the management group.`); L.d.mgs = L.d.mgs.filter(x => x !== m); L.d.ras = L.d.ras.filter(a => !eq(a.scope, mgId(m.name))); L.d.pas = L.d.pas.filter(a => !eq(a.scope, mgId(m.name))); log(L.d, 'Microsoft.Management/managementGroups/write', mgId(m.name)); };
OP.mgMoveSub = (L, mgRef, subRef) => {
  needLogin(L); const m = mgOf(L, mgRef); if (!m) fail('NotFound', `Management group '${mgRef}' not found.`); const s = subOf(L, subRef); if (!s) fail('SubscriptionNotFound', `Subscription '${subRef}' not found.`);
  authz(L, 'Microsoft.Management/managementGroups/subscriptions/write', mgId(m.name)); authz(L, 'Microsoft.Authorization/roleAssignments/write', `/subscriptions/${s.id}`);
  s.mg = m.name; log(L.d, 'Microsoft.Management/managementGroups/subscriptions/write', mgId(m.name)); return s;
};

// --- RBAC
OP.raCreate = (L, pid, ptype, roleRef, scope, desc) => {
  needLogin(L); const def = roleOf(L, roleRef); if (!def) fail('RoleDefinitionDoesNotExist', `Role '${roleRef}' doesn't exist.`);
  const pr = principal(L, pid); if (pr.type === 'Unknown') fail('PrincipalNotFound', `Principal ${pid} does not exist in the directory ${TENANT.id}. Check that you have the correct principal ID. If you are creating this principal and then immediately assigning a role, this error might be related to a replication delay. In this case, set the role assignment principalType property to a value, such as ServicePrincipal, User, or Group.`);
  if (ptype && !eq(ptype, pr.type)) fail('PrincipalTypeNotSupported', `The principal type '${ptype}' does not match the principal '${pid}' of type '${pr.type}'.`);
  if (!ancestors(L, scope).length) fail('InvalidScope', `The scope '${scope}' is not valid.`);
  if (!def.scopes.includes('/') && !def.scopes.some(s => scopeCovers(L, s, scope))) fail('InvalidCreateRoleAssignmentRequest', `The role ${def.roleName} is not available for assignment at the requested scope.`);
  authz(L, 'Microsoft.Authorization/roleAssignments/write', scope);
  const ex = L.d.ras.find(a => eq(a.pid, pid) && eq(a.role, def.id) && eq(a.scope, scope)); if (ex) fail('RoleAssignmentExists', 'The role assignment already exists.');
  const a = { id: guid(`ra:${pid}:${def.id}:${scope}:${L.d.clock}`), pid, ptype: pr.type, role: def.id, scope, by: who(L), t: L.d.clock, desc: desc || '' };
  L.d.ras.push(a); log(L.d, 'Microsoft.Authorization/roleAssignments/write', scope); return a;
};
OP.raDelete = (L, a) => { authz(L, 'Microsoft.Authorization/roleAssignments/delete', a.scope); L.d.ras = L.d.ras.filter(x => x !== a); log(L.d, 'Microsoft.Authorization/roleAssignments/delete', a.scope); };
OP.roleCreate = (L, spec) => {
  needLogin(L); const n = spec.Name || spec.roleName || spec.name; if (!n) fail('InvalidRoleDefinition', 'The role definition must have a name.');
  const scopes = spec.AssignableScopes || spec.assignableScopes || []; if (!scopes.length) fail('InvalidRoleDefinition', 'AssignableScopes cannot be empty.');
  for (const s of scopes) if (!ancestors(L, s).length) fail('InvalidAssignableScope', `The assignable scope '${s}' is not valid.`);
  if (scopes.filter(s => /managementGroups/i.test(s)).length > 1) fail('InvalidAssignableScope', 'Only one management group can be specified in assignable scopes.');
  if (ROLES.some(r => eq(r.roleName, n))) fail('RoleDefinitionWithSameNameExists', 'A role definition cannot be updated with a name that already exists.');
  const acts = spec.Actions || spec.actions || [], na = spec.NotActions || spec.notActions || [], da = spec.DataActions || spec.dataActions || [], nda = spec.NotDataActions || spec.notDataActions || [];
  for (const a of acts.concat(na)) if (!/^[A-Za-z*][\w.*-]*(\/[\w.*-]+)*$/.test(a)) fail('InvalidActionOrNotAction', `'${a}' does not match any of the actions supported by the providers.`);
  for (const s of scopes) authz(L, 'Microsoft.Authorization/roleDefinitions/write', s);
  let def = L.d.defs.find(r => eq(r.roleName, n));
  if (def) Object.assign(def, { description: spec.Description || spec.description || '', actions: acts, notActions: na, dataActions: da, notDataActions: nda, scopes });
  else { def = { id: guid('role:' + n), roleName: n, roleType: 'CustomRole', description: spec.Description || spec.description || '', actions: acts, notActions: na, dataActions: da, notDataActions: nda, scopes }; L.d.defs.push(def); }
  log(L.d, 'Microsoft.Authorization/roleDefinitions/write', scopes[0]); return def;
};
OP.roleDelete = (L, ref) => { const d = L.d.defs.find(r => eq(r.roleName, ref) || eq(r.id, ref)); if (!d) fail('RoleDefinitionDoesNotExist', `Role '${ref}' doesn't exist.`); if (L.d.ras.some(a => a.role === d.id)) fail('RoleDefinitionHasAssignments', 'There are existing role assignments referencing role. Remove them before deleting the role definition.'); L.d.defs = L.d.defs.filter(x => x !== d); };

// --- réseau
function addressCheck(prefixes) {
  for (const p of prefixes) { const c = cidr(p); if (!c || !/\//.test(p)) fail('InvalidAddressPrefixFormat', `Address prefix ${p} has an invalid format.`); if (!c.aligned) fail('NetcfgInvalidAddressPrefix', `Address prefix ${p} is not valid. The address prefix must be the base address of the prefix (did you mean ${c.text}?).`); }
}
OP.vnetCreate = (L, sub, rg, name, location, prefixes, subnet, tags) => {
  needLogin(L); const g = needRg(L, sub, rg); const loc = lc(location || g.location); if (!REGIONS[loc]) fail('LocationNotAvailableForResourceType', `The provided location '${location}' is not available for resource type 'Microsoft.Network/virtualNetworks'.`);
  addressCheck(prefixes); guardLock(L, rgIdOf(sub, g.name), 'write');
  if (resOf(L, 'Microsoft.Network/virtualNetworks', sub, rg, name)) fail('Conflict', `Virtual network ${name} already exists.`);
  const x = { kind: 'res', type: 'Microsoft.Network/virtualNetworks', sub, rg: g.name, name, location: loc, tags: Object.assign({}, tags || {}) }; guardPolicy(L, x);
  const v = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: loc, tags: x.tags, p: { prefixes: prefixes.slice(), subnets: [], peerings: [] } });
  if (subnet) OP.subnetCreate(L, v, subnet.name, subnet.prefix, null, true);
  log(L.d, 'Microsoft.Network/virtualNetworks/write', v.id); return v;
};
OP.vnetDelete = (L, v) => { guardLock(L, v.id, 'delete'); const nic = L.d.res.find(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.vnet, v.id)); if (nic) fail('InUseSubnetCannotBeDeleted', `Subnet ${nic.p.subnet} is in use by ${nic.id}/ipConfigurations/${nic.p.ipcfg} and cannot be deleted. In order to delete the subnet, delete all the resources within the subnet. See aka.ms/deletesubnet.`); L.d.res = L.d.res.filter(r => r !== v); log(L.d, 'Microsoft.Network/virtualNetworks/delete', v.id); };
OP.subnetCreate = (L, v, name, prefix, nsgId, quiet) => {
  addressCheck([prefix]); guardLock(L, v.id, 'write');
  if (!v.p.prefixes.some(p => within(prefix, p))) fail('NetcfgSubnetRangeOutsideVnet', `Subnet '${name}' is not valid because its IP address range is outside the IP address range of virtual network '${v.name}'.`);
  const c = cidr(prefix); if (c.bits > 29) fail('InvalidAddressPrefix', `Subnet ${name} has an address prefix ${prefix} that is too small. The smallest supported IPv4 subnet is /29.`);
  const clash = v.p.subnets.find(s => !eq(s.name, name) && overlap(s.prefix, prefix)); if (clash) fail('NetcfgSubnetRangesOverlap', `Subnet '${name}' is not valid because its IP address range overlaps with that of an existing subnet '${clash.name}' in virtual network '${v.name}'.`);
  if (eq(name, 'AzureBastionSubnet') && c.bits > 26) fail('NetcfgInvalidSubnet', 'Subnet AzureBastionSubnet must have a prefix of /26 or larger.');
  const ex = v.p.subnets.find(s => eq(s.name, name));
  if (ex) { if (ex.prefix !== c.text && L.d.res.some(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.vnet, v.id) && eq(r.p.subnet, name))) fail('InUseSubnetCannotBeUpdated', `Subnet ${name} is in use and cannot be updated.`); ex.prefix = c.text; if (nsgId) ex.nsg = nsgId; }
  else v.p.subnets.push({ name, prefix: c.text, nsg: nsgId || null });
  if (!quiet) log(L.d, 'Microsoft.Network/virtualNetworks/subnets/write', v.id + '/subnets/' + name); return v.p.subnets.find(s => eq(s.name, name));
};
OP.subnetNsg = (L, v, name, nsgId) => { const s = v.p.subnets.find(x => eq(x.name, name)); if (!s) fail('NotFound', `Subnet ${name} not found in virtual network ${v.name}.`); guardLock(L, v.id, 'write'); if (eq(name, 'GatewaySubnet') && nsgId) fail('NetcfgGatewaySubnetWithNsg', 'Network security group cannot be attached to the GatewaySubnet.'); if (nsgId) { const n = byId(L, nsgId); if (!n) fail('NotFound', `Network security group ${nsgId} not found.`); if (!eq(n.location, v.location)) fail('InvalidResourceReference', `Network security group ${n.name} must be in the same region as virtual network ${v.name}.`); } s.nsg = nsgId || null; log(L.d, 'Microsoft.Network/virtualNetworks/subnets/write', v.id + '/subnets/' + name); return s; };
OP.subnetDelete = (L, v, name) => { if (L.d.res.some(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.vnet, v.id) && eq(r.p.subnet, name))) fail('InUseSubnetCannotBeDeleted', `Subnet ${name} is in use by ${v.id}/subnets/${name} and cannot be deleted.`); v.p.subnets = v.p.subnets.filter(s => !eq(s.name, name)); log(L.d, 'Microsoft.Network/virtualNetworks/subnets/write', v.id); };
OP.peeringCreate = (L, v, name, remoteId, o) => {
  needLogin(L); const rem = byId(L, remoteId); if (!rem || rem.type !== 'Microsoft.Network/virtualNetworks') fail('ResourceNotFound', `The Resource 'Microsoft.Network/virtualNetworks/${String(remoteId).split('/').pop()}' under resource group '${(parseId(remoteId) || {}).rg || ''}' was not found. For more details please go to https://aka.ms/ARMResourceNotFoundFix`);
  if (eq(rem.id, v.id)) fail('CannotPeerVnetToItself', 'A virtual network cannot be peered with itself.');
  for (const a of v.p.prefixes) for (const b of rem.p.prefixes) if (overlap(a, b)) fail('VnetAddressSpacesOverlap', `Cannot create or update peering ${v.id}/virtualNetworkPeerings/${name}. Virtual networks ${v.id} and ${rem.id} cannot be peered because their address spaces overlap. Overlapping address prefixes: ${a}, ${b}`);
  const other = v.p.peerings.find(pe => eq(pe.remote, rem.id) && !eq(pe.name, name)); if (other) fail('PeeringAlreadyExists', `Peering ${other.name} already exists between ${v.name} and ${rem.name}.`);
  guardLock(L, v.id, 'write');
  const ex = v.p.peerings.find(pe => eq(pe.name, name)); const pe = { name, remote: rem.id, access: o.access !== false, fwd: !!o.fwd, gwTransit: !!o.gwTransit, useRemote: !!o.useRemote };
  if (pe.useRemote) fail('RemotePeeringDoesNotHaveGatewayTransit', `Peering ${name} cannot have UseRemoteGateways flag set to true because remote peering does not have AllowGatewayTransit flag set to true or no gateway exists in the remote virtual network.`);
  if (ex) Object.assign(ex, pe); else v.p.peerings.push(pe);
  log(L.d, 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings/write', v.id + '/virtualNetworkPeerings/' + name); return v.p.peerings.find(x => eq(x.name, name));
};
OP.peeringDelete = (L, v, name) => { const pe = v.p.peerings.find(x => eq(x.name, name)); if (!pe) fail('NotFound', `Peering ${name} not found.`); guardLock(L, v.id, 'write'); v.p.peerings = v.p.peerings.filter(x => x !== pe); log(L.d, 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings/write', v.id); };
OP.nsgCreate = (L, sub, rg, name, location, tags) => {
  needLogin(L); const g = needRg(L, sub, rg); guardLock(L, rgIdOf(sub, g.name), 'write'); if (resOf(L, 'Microsoft.Network/networkSecurityGroups', sub, rg, name)) fail('Conflict', `Network security group ${name} already exists.`);
  const x = { kind: 'res', type: 'Microsoft.Network/networkSecurityGroups', sub, rg: g.name, name, location: lc(location || g.location), tags: Object.assign({}, tags || {}) }; guardPolicy(L, x);
  const n = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: x.location, tags: x.tags, p: { rules: [] } }); log(L.d, 'Microsoft.Network/networkSecurityGroups/write', n.id); return n;
};
function validRule(r) {
  if (!(r.priority >= 100 && r.priority <= 4096)) fail('SecurityRuleInvalidPriority', `Security rule has invalid Priority. Value provided: ${r.priority} Allowed range 100-4096.`);
  if (!['Inbound', 'Outbound'].includes(r.direction)) fail('InvalidArgumentValue', `'${r.direction}' is not a valid value for '--direction'. Allowed values: Inbound, Outbound.`);
  if (!['Allow', 'Deny'].includes(r.access)) fail('InvalidArgumentValue', `'${r.access}' is not a valid value for '--access'. Allowed values: Allow, Deny.`);
  if (!['*', 'Tcp', 'Udp', 'Icmp', 'Esp', 'Ah'].includes(r.protocol)) fail('InvalidArgumentValue', `'${r.protocol}' is not a valid value for '--protocol'. Allowed values: *, Ah, Esp, Icmp, Tcp, Udp.`);
  for (const p of listOf(r.src).concat(listOf(r.dst))) if (p !== '*' && !SERVICE_TAGS.some(t => eq(t, p)) && !cidr(p)) fail('SecurityRuleInvalidAddressPrefix', `Security rule ${r.name} has invalid Address prefix. Value provided: ${p}`);
  for (const p of listOf(r.srcPort).concat(listOf(r.dstPort))) if (!/^(\*|\d{1,5}(-\d{1,5})?)$/.test(p)) fail('SecurityRuleInvalidPortRange', `Security rule ${r.name} has invalid Port range. Value provided: ${p}. Value should be an integer OR integer range with '-' delimiter. Valid range 0-65535.`);
}
AZ.validRule = validRule;
OP.ruleSet = (L, nsg, r) => {
  guardLock(L, nsg.id, 'write'); validRule(r);
  const clash = nsg.p.rules.find(x => x.priority === r.priority && eq(x.direction, r.direction) && !eq(x.name, r.name)); if (clash) fail('SecurityRuleConflict', `Security rule ${clash.name} conflicts with rule ${r.name}. Rules cannot have the same Priority and Direction. To learn more, see aka.ms/nsgrules.`);
  const i = nsg.p.rules.findIndex(x => eq(x.name, r.name)); if (i >= 0) nsg.p.rules[i] = r; else nsg.p.rules.push(r);
  log(L.d, 'Microsoft.Network/networkSecurityGroups/securityRules/write', nsg.id + '/securityRules/' + r.name); return r;
};
OP.ruleDelete = (L, nsg, name) => { if (DEFAULT_RULES.some(d => eq(d.name, name))) fail('CannotDeleteDefaultRule', `Default security rule ${name} cannot be deleted.`); const r = nsg.p.rules.find(x => eq(x.name, name)); if (!r) return null; guardLock(L, nsg.id, 'write'); nsg.p.rules = nsg.p.rules.filter(x => x !== r); log(L.d, 'Microsoft.Network/networkSecurityGroups/securityRules/delete', nsg.id + '/securityRules/' + name); return r; };
OP.nsgDelete = (L, nsg) => {
  guardLock(L, nsg.id, 'delete');
  const users = L.d.res.filter(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.nsg, nsg.id)).map(r => r.id).concat(vnets(L).flatMap(v => v.p.subnets.filter(s => eq(s.nsg, nsg.id)).map(s => v.id + '/subnets/' + s.name)));
  if (users.length) fail('InUseNetworkSecurityGroupCannotBeDeleted', `Network security group ${nsg.id} cannot be deleted because it is in use by the following resources: ${users.join(', ')}. In order to delete the Network security group, remove the association with the resource(s). To learn how to do this, see aka.ms/deletensg.`);
  L.d.res = L.d.res.filter(r => r !== nsg); log(L.d, 'Microsoft.Network/networkSecurityGroups/delete', nsg.id);
};
OP.nicNsg = (L, nic, nsgId) => { guardLock(L, nic.id, 'write'); nic.p.nsg = nsgId || null; log(L.d, 'Microsoft.Network/networkInterfaces/write', nic.id); return nic; };
OP.nicPip = (L, nic, pipId) => { guardLock(L, nic.id, 'write'); if (pipId) { const n = byId(L, pipId); if (!n) fail('NotFound', `Public IP address ${pipId} not found.`); if (n.p.assoc && !eq(n.p.assoc, nic.id)) fail('PublicIPAddressInUse', `Resource ${n.id} is referenced by resource ${n.p.assoc}.`); } const old = nic.p.pip && byId(L, nic.p.pip); if (old) old.p.assoc = null; nic.p.pip = pipId || null; if (pipId) byId(L, pipId).p.assoc = nic.id; log(L.d, 'Microsoft.Network/networkInterfaces/write', nic.id); return nic; };
OP.pipCreate = (L, sub, rg, name, location, sku, zones) => {
  needLogin(L); const g = needRg(L, sub, rg); if (sku && lc(sku) === 'basic') fail('BasicSkuPublicIpRetired', 'Basic SKU public IP addresses were retired on September 30, 2025. Use --sku Standard.');
  guardLock(L, rgIdOf(sub, g.name), 'write'); if (resOf(L, 'Microsoft.Network/publicIPAddresses', sub, rg, name)) fail('Conflict', `Public IP address ${name} already exists.`);
  const x = { kind: 'res', type: 'Microsoft.Network/publicIPAddresses', sub, rg: g.name, name, location: lc(location || g.location), tags: {} }; guardPolicy(L, x);
  const n = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: x.location, tags: x.tags, p: { ip: pubIp(L.d), sku: 'Standard', alloc: 'Static', zones: zones || [], assoc: null } });
  log(L.d, 'Microsoft.Network/publicIPAddresses/write', n.id); return n;
};
OP.pipDelete = (L, n) => { guardLock(L, n.id, 'delete'); if (n.p.assoc && byId(L, n.p.assoc)) fail('PublicIPAddressCannotBeDeleted', `Public IP address ${n.id} can not be deleted since it is still allocated to resource ${n.p.assoc}/ipConfigurations/${(byId(L, n.p.assoc).p || {}).ipcfg || 'ipconfig1'}. In order to delete the public IP, disassociate/detach the Public IP address from the resource.  To learn how to do this, see aka.ms/deletepublicip.`); L.d.res = L.d.res.filter(r => r !== n); log(L.d, 'Microsoft.Network/publicIPAddresses/delete', n.id); };
OP.bastionCreate = (L, sub, rg, name, vnetName, pipName, sku, location) => {
  needLogin(L); const g = needRg(L, sub, rg); const v = resOf(L, 'Microsoft.Network/virtualNetworks', sub, rg, vnetName); if (!v) fail('ResourceNotFound', `The Resource 'Microsoft.Network/virtualNetworks/${vnetName}' under resource group '${rg}' was not found.`);
  const sn = v.p.subnets.find(s => s.name === 'AzureBastionSubnet'); if (!sn) fail('BastionSubnetNotFound', `Subnet with name 'AzureBastionSubnet' must exist in virtual network ${vnetName} to create a bastion host.`);
  if (cidr(sn.prefix).bits > 26) fail('NetcfgInvalidSubnet', 'Subnet AzureBastionSubnet must have a prefix of /26 or larger.');
  const pip = resOf(L, 'Microsoft.Network/publicIPAddresses', sub, rg, pipName); if (!pip) fail('ResourceNotFound', `The Resource 'Microsoft.Network/publicIPAddresses/${pipName}' under resource group '${rg}' was not found.`);
  if (pip.p.assoc) fail('PublicIPAddressInUse', `Public IP ${pipName} is already in use.`);
  if (sku && !['Developer', 'Basic', 'Standard', 'Premium'].includes(sku)) fail('InvalidArgumentValue', `'${sku}' is not a valid value for '--sku'. Allowed values: Basic, Developer, Premium, Standard.`);
  if (L.d.res.some(r => r.type === 'Microsoft.Network/bastionHosts' && eq(r.p.vnet, v.id))) fail('Conflict', `A bastion host already exists in virtual network ${vnetName}.`);
  const x = { kind: 'res', type: 'Microsoft.Network/bastionHosts', sub, rg: g.name, name, location: lc(location || v.location), tags: {} }; guardPolicy(L, x);
  const b = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: x.location, tags: {}, p: { sku: sku || 'Standard', vnet: v.id, pip: pip.id, dns: `bst-${hex('bas:' + name, 8)}-${hex('bas2:' + name, 4)}.bastion.azure.com`, units: 2 } });
  pip.p.assoc = b.id; log(L.d, 'Microsoft.Network/bastionHosts/write', b.id); return b;
};

// --- machines virtuelles
OP.vmCreate = (L, sub, rg, name, o) => {
  needLogin(L); const g = needRg(L, sub, rg); guardLock(L, rgIdOf(sub, g.name), 'write');
  if (!IMAGES[o.image]) fail('InvalidArgumentValue', `Invalid image "${o.image}". Use a valid image URN, custom image name, custom image id, VHD blob URI, or pick an image from ['CentOS85Gen2', 'Debian11', 'Debian12', 'OpenSuseLeap154Gen2', 'RHELRaw8LVMGen2', 'SuseSles15SP5', 'Ubuntu2204', 'Ubuntu2404', 'FlatcarLinuxFreeGen2', 'Win2025Datacenter', 'Win2022Datacenter', 'Win2022AzureEditionCore', 'Win2019Datacenter', 'Win2016Datacenter'].\nSee vm create -h for more information on specifying an image.`);
  if (!SIZES[o.size]) fail('InvalidParameter', `The requested VM size ${o.size} is not available in the current region. The sizes available in the current region are: ${Object.keys(SIZES).join(',')}. Find out more on the available VM sizes in each region at https://aka.ms/azure-regions.`);
  const loc = lc(o.location || g.location); const reg = REGIONS[loc]; if (!reg) fail('LocationNotAvailableForResourceType', `The provided location '${o.location}' is not available for resource type 'Microsoft.Compute/virtualMachines'.`);
  if (o.zone && !reg.zones) fail('InvalidParameter', `The value '${o.zone}' of parameter 'zones' is invalid: the region '${loc}' does not support availability zones.`);
  if (o.zone && !/^[123]$/.test(o.zone)) fail('InvalidParameter', `The value '${o.zone}' of parameter 'zones' is invalid. Allowed values: 1, 2, 3.`);
  if (vmByName(L, name, g.name)) fail('Conflict', `Virtual machine ${name} already exists.`);
  if (IMAGES[o.image].os === 'Linux' && o.auth === 'password' && !o.password) fail('ValidationError', 'Please specify --admin-password when --authentication-type is password.');
  const v = o.vnet ? (resOf(L, 'Microsoft.Network/virtualNetworks', sub, g.name, o.vnet) || resOf(L, 'Microsoft.Network/virtualNetworks', sub, null, o.vnet)) : null;
  if (o.vnet && !v) fail('ResourceNotFound', `The Resource 'Microsoft.Network/virtualNetworks/${o.vnet}' under resource group '${g.name}' was not found. For more details please go to https://aka.ms/ARMResourceNotFoundFix`);
  if (v && !eq(v.location, loc)) fail('InvalidResourceReference', `Resource ${v.id} referenced by resource ${resId(sub, g.name, 'Microsoft.Network/networkInterfaces', name + 'VMNic')} was not found. Please make sure that the referenced resource exists, and that both resources are in the same region.`);
  const sn = v && (o.subnet ? v.p.subnets.find(s => eq(s.name, o.subnet)) : v.p.subnets[0]); if (v && !sn) fail('NotFound', `Subnet ${o.subnet} not found in virtual network ${v.name}.`);
  if (sn && /^(AzureBastionSubnet|GatewaySubnet|AzureFirewallSubnet)$/.test(sn.name)) fail('SubnetReservedForService', `Subnet ${sn.name} is reserved for an Azure service and cannot host network interfaces of virtual machines.`);
  const x = { kind: 'res', type: 'Microsoft.Compute/virtualMachines', sub, rg: g.name, name, location: loc, tags: Object.assign({}, o.tags || {}), p: { size: o.size } }; guardPolicy(L, x);
  if (o.pip) guardPolicy(L, { kind: 'res', type: 'Microsoft.Network/publicIPAddresses', sub, rg: g.name, name: name + 'PublicIP', location: loc, tags: {} });
  let vnet = v;
  if (!vnet) vnet = addRes(L.d, { type: 'Microsoft.Network/virtualNetworks', sub, rg: g.name, name: name + 'VNET', location: loc, tags: {}, p: { prefixes: ['10.0.0.0/16'], subnets: [{ name: name + 'Subnet', prefix: '10.0.0.0/24', nsg: null }], peerings: [] } });
  const vm = vm0(L.d, sub, g.name, name, { size: o.size, image: o.image, vnet: vnet.name, subnet: sn ? sn.name : vnet.p.subnets[0].name, zone: o.zone, pip: !!o.pip, nicNsg: !!o.nicNsg, tags: x.tags, admin: o.admin, auth: o.auth });
  vm.location = loc;
  if (o.identity || (o.userIdentities || []).length) OP.vmIdentity(L, vm, !!o.identity, o.userIdentities || [], true);
  const nic = nicOfVm(L, vm); for (const id of [nic.p.pip, nic.p.nsg, nic.id].filter(Boolean)) log(L.d, byId(L, id).type + '/write', id);
  log(L.d, 'Microsoft.Compute/virtualMachines/write', vm.id); return vm;
};
OP.vmPower = (L, vm, what) => {
  const op = { start: 'start', stop: 'powerOff', deallocate: 'deallocate', restart: 'restart' }[what]; guardLock(L, vm.id, 'write');
  if (what === 'restart' && vm.p.power !== 'running') fail('OperationNotAllowed', 'Operation \'restart\' is not allowed on VM since the VM is not running.');
  if (what === 'start' || what === 'restart') vm.p.power = 'running'; else if (what === 'stop') vm.p.power = 'stopped'; else vm.p.power = 'deallocated';
  log(L.d, `Microsoft.Compute/virtualMachines/${op}/action`, vm.id); return vm;
};
OP.vmResize = (L, vm, size) => { if (!SIZES[size]) fail('InvalidParameter', `The requested VM size ${size} is not available in the current region.`); guardLock(L, vm.id, 'write'); guardPolicy(L, Object.assign({ kind: 'res' }, vm, { p: { size } })); vm.p.size = size; log(L.d, 'Microsoft.Compute/virtualMachines/write', vm.id); return vm; };
OP.vmDelete = (L, vm) => {
  guardLock(L, vm.id, 'delete'); const nic = nicOfVm(L, vm);
  if (vm.p.identity.system) { const pid = vm.p.identity.system; L.d.sps = L.d.sps.filter(s => s.id !== pid); }
  L.d.res = L.d.res.filter(r => r !== vm); if (nic) nic.p.vm = null; // comme Azure : la carte, l'IP publique et le disque restent (deleteOption Detach)
  log(L.d, 'Microsoft.Compute/virtualMachines/delete', vm.id); return nic;
};
OP.nicDelete = (L, nic) => { guardLock(L, nic.id, 'delete'); if (nic.p.vm && byId(L, nic.p.vm)) fail('NicInUse', `Network Interface ${nic.id} is used by existing resource ${nic.p.vm}. In order to delete the network interface, it must be dissociated from the resource. To learn more, see aka.ms/deletenic.`); const pip = nic.p.pip && byId(L, nic.p.pip); if (pip) pip.p.assoc = null; L.d.res = L.d.res.filter(r => r !== nic); log(L.d, 'Microsoft.Network/networkInterfaces/delete', nic.id); };
OP.vmIdentity = (L, vm, system, users, quiet) => {
  guardLock(L, vm.id, 'write');
  if (system && !vm.p.identity.system) { const pid = guid('mi:' + vm.id); vm.p.identity.system = pid; L.d.sps.push({ id: pid, name: vm.name, appId: guid('mi-app:' + vm.id), kind: 'ManagedIdentity', alt: vm.id }); }
  for (const u of users || []) { const r = byId(L, u) || L.d.res.find(x => x.type === 'Microsoft.ManagedIdentity/userAssignedIdentities' && eq(x.name, u)); if (!r) fail('ResourceNotFound', `The Resource 'Microsoft.ManagedIdentity/userAssignedIdentities/${u}' was not found.`); if (!vm.p.identity.user.includes(r.id)) vm.p.identity.user.push(r.id); }
  if (!quiet) log(L.d, 'Microsoft.Compute/virtualMachines/write', vm.id); return vm.p.identity;
};
OP.vmIdentityRemove = (L, vm) => { const pid = vm.p.identity.system; vm.p.identity.system = null; L.d.sps = L.d.sps.filter(s => s.id !== pid); L.d.ras = L.d.ras.filter(a => a.pid !== pid); log(L.d, 'Microsoft.Compute/virtualMachines/write', vm.id); };
const EXT = { AADSSHLoginForLinux: { publisher: 'Microsoft.Azure.ActiveDirectory', os: 'Linux', ver: '1.0' }, AADLoginForWindows: { publisher: 'Microsoft.Azure.ActiveDirectory', os: 'Windows', ver: '2.0' }, AzureMonitorLinuxAgent: { publisher: 'Microsoft.Azure.Monitor', os: 'Linux', ver: '1.33' }, AzureMonitorWindowsAgent: { publisher: 'Microsoft.Azure.Monitor', os: 'Windows', ver: '1.30' }, CustomScript: { publisher: 'Microsoft.Azure.Extensions', os: 'Linux', ver: '2.1' } };
AZ.EXT = EXT;
OP.vmExtension = (L, vm, name, publisher) => {
  const e = EXT[name]; if (!e || !eq(e.publisher, publisher)) fail('NotFound', `Extension '${name}' with publisher '${publisher}' was not found. Run 'az vm extension image list' to see available extensions.`);
  if (e.os !== vm.p.os) fail('VMExtensionProvisioningError', `VM has reported a failure when processing extension '${name}'. Error message: "The extension is not supported on this operating system (${vm.p.os})."`);
  if (vm.p.power !== 'running') fail('OperationNotAllowed', 'Cannot modify extensions in the VM when the VM is not running.');
  guardLock(L, vm.id, 'write'); if (!vm.p.ext.includes(name)) vm.p.ext.push(name); log(L.d, 'Microsoft.Compute/virtualMachines/extensions/write', vm.id + '/extensions/' + name); return e;
};
OP.identityCreate = (L, sub, rg, name, location) => { needLogin(L); const g = needRg(L, sub, rg); const ex = resOf(L, 'Microsoft.ManagedIdentity/userAssignedIdentities', sub, rg, name); if (ex) return ex; const x = { kind: 'res', type: 'Microsoft.ManagedIdentity/userAssignedIdentities', sub, rg: g.name, name, location: lc(location || g.location), tags: {} }; guardPolicy(L, x); const r = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: x.location, tags: x.tags, p: { principalId: guid('uami:' + name + sub), clientId: guid('uami-c:' + name + sub) } }); L.d.sps.push({ id: r.p.principalId, name, appId: r.p.clientId, kind: 'ManagedIdentity', alt: r.id }); log(L.d, 'Microsoft.ManagedIdentity/userAssignedIdentities/write', r.id); return r; };

// --- Key Vault
OP.kvCreate = (L, sub, rg, name, o) => {
  needLogin(L); const g = needRg(L, sub, rg); if (!/^[a-zA-Z][a-zA-Z0-9-]{1,22}[a-zA-Z0-9]$/.test(name) || /--/.test(name)) fail('VaultNameNotValid', `The vault name '${name}' is invalid. A vault's name must be between 3-24 alphanumeric characters. The name must begin with a letter, end with a letter or digit, and not contain consecutive hyphens.`);
  if (L.d.res.some(r => r.type === 'Microsoft.KeyVault/vaults' && eq(r.name, name)) || (L.d.kvDeleted || []).some(k => eq(k.name, name))) fail('VaultAlreadyExists', `The vault name '${name}' is already in use. Vault names are globally unique so it is possible that the name is already taken. If you are sure that the vault name was not taken then it is possible that a vault with the same name was recently deleted but not purged after being placed in a recoverable state.`);
  const days = o.days == null ? 90 : +o.days; if (!(days >= 7 && days <= 90)) fail('BadRequest', 'The property "softDeleteRetentionInDays" has an invalid value. Value must be between 7 and 90.');
  guardLock(L, rgIdOf(sub, g.name), 'write');
  const x = { kind: 'res', type: 'Microsoft.KeyVault/vaults', sub, rg: g.name, name, location: lc(o.location || g.location), tags: o.tags || {}, p: { rbac: o.rbac !== false, purge: !!o.purge } }; guardPolicy(L, x);
  const r = addRes(L.d, { type: x.type, sub, rg: g.name, name, location: x.location, tags: x.tags, p: { rbac: o.rbac !== false, purge: !!o.purge, days, publicAccess: o.publicAccess || 'Enabled', secrets: [], policies: [], uri: `https://${lc(name)}.vault.azure.net/` } });
  log(L.d, 'Microsoft.KeyVault/vaults/write', r.id); return r;
};
OP.kvUpdate = (L, kv, o) => {
  guardLock(L, kv.id, 'write'); authz(L, 'Microsoft.KeyVault/vaults/write', kv.id);
  if (o.purge === false && kv.p.purge) fail('BadRequest', 'The property "enablePurgeProtection" cannot be set to false. Enabling the purge protection for a vault is an irreversible action.');
  if (o.days != null && kv.p.purge && +o.days !== kv.p.days) fail('BadRequest', 'The property "softDeleteRetentionInDays" cannot be changed once purge protection is enabled.');
  const next = Object.assign({}, kv.p); if (o.purge != null) next.purge = o.purge; if (o.rbac != null) next.rbac = o.rbac; if (o.publicAccess) next.publicAccess = o.publicAccess; if (o.days != null) next.days = +o.days;
  guardPolicy(L, Object.assign({ kind: 'res' }, kv, { p: next })); kv.p = next; log(L.d, 'Microsoft.KeyVault/vaults/write', kv.id); return kv;
};
OP.kvDelete = (L, kv) => { guardLock(L, kv.id, 'delete'); L.d.res = L.d.res.filter(r => r !== kv); (L.d.kvDeleted = L.d.kvDeleted || []).push({ name: kv.name, id: kv.id, location: kv.location, purgeProtected: kv.p.purge, days: kv.p.days, t: L.d.clock }); log(L.d, 'Microsoft.KeyVault/vaults/delete', kv.id); };
// plan de données : modèle RBAC ou stratégies d'accès héritées
const KV_PERM = { set: 'setSecret/action', get: 'getSecret/action', list: 'readMetadata/action', delete: 'delete' };
function kvData(L, kv, pid, op, secret) {
  if (kv.p.publicAccess === 'Disabled' && !L._fromVnet) fail('Forbidden', `Public network access is disabled and request is not from a trusted service nor via an approved private link.\nCaller: appid=${CLI_APPID};oid=${pid};iss=https://sts.windows.net/${TENANT.id}/\nVault: ${kv.name};location=${kv.location}`, { inner: 'ForbiddenByConnection' });
  if (kv.p.rbac) {
    const action = `Microsoft.KeyVault/vaults/secrets/${KV_PERM[op]}`;
    if (!can(L, pid, action, kv.id, true)) fail('Forbidden', `Caller is not authorized to perform action on resource.\nIf role assignments, deny assignments or role definitions were changed recently, please observe propagation time.\nCaller: appid=${CLI_APPID};oid=${pid};iss=https://sts.windows.net/${TENANT.id}/\nAction: '${action}'\nResource: '${lc(kv.id)}/secrets/${lc(secret || '')}'\nAssignment: (not found)\nDenyAssignmentId: null\nDecisionReason: null \nVault: ${kv.name};location=${kv.location}`, { inner: 'ForbiddenByRbac' });
  } else {
    const pol = kv.p.policies.find(x => principalsOf(L, pid).some(p => eq(p, x.oid))); const perms = pol ? pol.secrets : [];
    if (!perms.includes(op) && !perms.includes('all')) fail('Forbidden', `The user, group or application 'appid=${CLI_APPID};oid=${pid};iss=https://sts.windows.net/${TENANT.id}/' does not have secrets ${op} permission on key vault '${kv.name};location=${kv.location}'. For help resolving this issue, please see https://go.microsoft.com/fwlink/?linkid=2125287`, { inner: 'AccessDenied' });
  }
}
AZ.kvData = kvData;
OP.secretSet = (L, kv, name, value, pid) => { kvData(L, kv, pid || mePid(L), 'set', name); if (!/^[0-9a-zA-Z-]{1,127}$/.test(name)) fail('BadParameter', `The request URI contains an invalid name: ${name}`); let s = kv.p.secrets.find(x => eq(x.name, name)); const ver = hex(`sv:${name}:${value}:${L.d.clock}`, 32); if (s) { s.value = value; s.ver = ver; s.t = L.d.clock; } else { s = { name, value, ver, enabled: true, t: L.d.clock }; kv.p.secrets.push(s); } ev(L, 'secret_set', { kv: kv.name, name }); return s; };
OP.secretGet = (L, kv, name, pid) => { kvData(L, kv, pid || mePid(L), 'get', name); const s = kv.p.secrets.find(x => eq(x.name, name)); if (!s) fail('SecretNotFound', `A secret with (name/id) ${name} was not found in this key vault. If you recently deleted this secret you may be able to recover it using the correct recovery command. For help resolving this issue, please see https://go.microsoft.com/fwlink/?linkid=2125182`); return s; };
OP.secretList = (L, kv, pid) => { kvData(L, kv, pid || mePid(L), 'list', ''); return kv.p.secrets; };

// --- Azure Policy
OP.paCreate = (L, o) => {
  needLogin(L); const d = polDef(o.def); if (!d) fail('PolicyDefinitionNotFound', `The policy definition '${o.def}' could not be found.`);
  if (!ancestors(L, o.scope).length) fail('InvalidScope', `The scope '${o.scope}' is not valid.`);
  for (const [k, sp] of Object.entries(d.params)) if (sp.req && (o.params == null || o.params[k] == null)) fail('MissingPolicyParameter', `The policy assignment '${o.name}' is missing the parameter(s) '${k}' as defined in the policy definition '${d.id}'.`);
  for (const k of Object.keys(o.params || {})) if (!d.params[k]) fail('UndefinedPolicyParameter', `The policy assignment '${o.name}' has the parameter(s) '${k}' which are not defined in the policy definition '${d.id}'.`);
  for (const [k, v] of Object.entries(o.params || {})) { const val = v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v.value : v; if (d.params[k].type === 'Array' && !Array.isArray(val)) fail('InvalidPolicyParameterType', `The policy parameter '${k}' is not valid. Expected type 'Array' but got '${typeof val === 'string' ? 'String' : typeof val}'.`); if (d.params[k].allowed && !d.params[k].allowed.includes(val)) fail('InvalidPolicyParameters', `The value '${val}' is not allowed for policy parameter '${k}'. The allowed values are '${d.params[k].allowed.join(', ')}'.`); }
  const pa0 = { def: d.id, params: o.params || {} }; const eff = effectOf(pa0);
  if (['modify', 'deployifnotexists'].includes(eff) && !o.identity) fail('InvalidCreatePolicyAssignmentRequest', `The policy assignment '${o.name}' request is invalid. Policy assignments must include a 'managed identity' when assigning '${eff === 'modify' ? 'Modify' : 'DeployIfNotExists'}' policy definitions. Please see https://aka.ms/azurepolicyremediation for usage details.`);
  authz(L, 'Microsoft.Authorization/policyAssignments/write', o.scope);
  const ex = L.d.pas.find(a => eq(a.scope, o.scope) && eq(a.name, o.name));
  const pa = { name: o.name, display: o.display || d.name, scope: o.scope, def: d.id, params: o.params || {}, enforcement: o.enforcement || 'Default', notScopes: o.notScopes || [], identity: o.identity ? { type: 'SystemAssigned', principalId: guid('pa-mi:' + o.name + o.scope), location: o.location || 'francecentral' } : null, nonCompliance: o.message || '', by: who(L), t: L.d.clock };
  if (ex) Object.assign(ex, pa); else L.d.pas.push(pa);
  log(L.d, 'Microsoft.Authorization/policyAssignments/write', paId(pa)); return L.d.pas.find(a => eq(a.scope, o.scope) && eq(a.name, o.name));
};
OP.paDelete = (L, pa) => { authz(L, 'Microsoft.Authorization/policyAssignments/delete', pa.scope); L.d.pas = L.d.pas.filter(x => x !== pa); log(L.d, 'Microsoft.Authorization/policyAssignments/delete', paId(pa)); };
OP.providerRegister = (L, sub, ns) => { const p = L.d.providers[sub]; const k = Object.keys(p).find(x => eq(x, ns)); if (!k) fail('InvalidResourceNamespace', `The resource namespace '${ns}' is invalid.`); p[k] = 'Registered'; return k; };

// ===================================================================== représentations ARM (JSON renvoyé par az et le portail « Vue JSON »)
const ARM = AZ.arm = {};
ARM.sub = (L, s) => ({ cloudName: 'AzureCloud', homeTenantId: TENANT.id, id: s.id, isDefault: L.d.ctxSub === s.id, managedByTenants: [], name: s.name, state: s.state, tenantDefaultDomain: TENANT.domain, tenantDisplayName: TENANT.name, tenantId: TENANT.id, user: { name: who(L), type: 'user' } });
ARM.rg = (L, g) => ({ id: rgIdOf(g.sub, g.name), location: g.location, managedBy: null, name: g.name, properties: { provisioningState: 'Succeeded' }, tags: Object.keys(g.tags).length ? Object.assign({}, g.tags) : null, type: 'Microsoft.Resources/resourceGroups' });
ARM.lock = (L, k) => { const p = parseId(k.scope) || {}; return { id: `${k.scope}/providers/Microsoft.Authorization/locks/${k.name}`, level: k.level, name: k.name, notes: k.notes || null, owners: null, resourceGroup: p.rg || null, type: 'Microsoft.Authorization/locks' }; };
ARM.mg = (L, m, expand) => {
  const par = m.parent ? L.d.mgs.find(x => x.name === m.parent) : null;
  const o = { details: { managementGroupAncestors: null, parent: par ? { displayName: par.display, id: mgId(par.name), name: par.name } : null, updatedBy: m.by, updatedTime: iso(m.t || 0), version: 1 }, displayName: m.display, id: mgId(m.name), name: m.name, tenantId: TENANT.id, type: 'Microsoft.Management/managementGroups' };
  if (expand) o.children = ARM.mgChild(L, m, expand === 'recurse').children;
  return o;
};
ARM.mgChild = (L, m, deep = true) => ({ children: L.d.mgs.filter(x => x.parent === m.name).map(x => deep ? ARM.mgChild(L, x) : { children: null, displayName: x.display, id: mgId(x.name), name: x.name, type: 'Microsoft.Management/managementGroups' }).concat(L.d.subs.filter(s => s.mg === m.name).map(s => ({ children: null, displayName: s.name, id: `/subscriptions/${s.id}`, name: s.id, type: '/subscriptions' }))), displayName: m.display, id: mgId(m.name), name: m.name, type: 'Microsoft.Management/managementGroups' });
ARM.ra = (L, a) => { const d = roleOf(L, a.role) || { roleName: '', id: a.role }; const pr = principal(L, a.pid); const subM = String(a.scope).match(/^\/subscriptions\/[^/]+/); return { condition: null, conditionVersion: null, createdBy: guid('u:' + a.by), createdOn: iso(a.t || 0), delegatedManagedIdentityResourceId: null, description: a.desc || null, id: `${a.scope === '/' ? '' : a.scope}/providers/Microsoft.Authorization/roleAssignments/${a.id}`, name: a.id, principalId: a.pid, principalName: pr.name, principalType: pr.type, roleDefinitionId: `${subM ? subM[0] : ''}/providers/Microsoft.Authorization/roleDefinitions/${d.id}`, roleDefinitionName: d.roleName, scope: a.scope, type: 'Microsoft.Authorization/roleAssignments', updatedBy: guid('u:' + a.by), updatedOn: iso(a.t || 0) }; };
ARM.role = (L, d) => ({ assignableScopes: d.scopes, createdBy: null, createdOn: null, description: d.description, id: `/providers/Microsoft.Authorization/roleDefinitions/${d.id}`, name: d.id, permissions: [{ actions: d.actions, condition: null, conditionVersion: null, dataActions: d.dataActions, notActions: d.notActions, notDataActions: d.notDataActions }], roleName: d.roleName, roleType: d.roleType, type: 'Microsoft.Authorization/roleDefinitions', updatedBy: null, updatedOn: null });
const ref = id => id ? { id, resourceGroup: (parseId(id) || {}).rg } : null;
ARM.rule = (r, nsg, def) => {
  const sp = listOf(r.srcPort), dp = listOf(r.dstPort), sa = listOf(r.src), da = listOf(r.dst);
  return { access: r.access, description: r.desc || null, destinationAddressPrefix: da.length === 1 ? da[0] : null, destinationAddressPrefixes: da.length === 1 ? [] : da, destinationPortRange: dp.length === 1 ? dp[0] : null, destinationPortRanges: dp.length === 1 ? [] : dp, direction: r.direction, etag: `W/"${guid('etag:' + nsg.id + r.name)}"`, id: `${nsg.id}/${def ? 'defaultSecurityRules' : 'securityRules'}/${r.name}`, name: r.name, priority: r.priority, protocol: r.protocol, provisioningState: 'Succeeded', resourceGroup: nsg.rg, sourceAddressPrefix: sa.length === 1 ? sa[0] : null, sourceAddressPrefixes: sa.length === 1 ? [] : sa, sourcePortRange: sp.length === 1 ? sp[0] : null, sourcePortRanges: sp.length === 1 ? [] : sp, type: def ? 'Microsoft.Network/networkSecurityGroups/defaultSecurityRules' : 'Microsoft.Network/networkSecurityGroups/securityRules' };
};
ARM.subnet = (L, v, s) => ({ addressPrefix: s.prefix, defaultOutboundAccess: false, delegations: [], etag: `W/"${guid('etag:' + v.id + s.name)}"`, id: `${v.id}/subnets/${s.name}`, ipConfigurations: L.d.res.filter(r => r.type === 'Microsoft.Network/networkInterfaces' && eq(r.p.vnet, v.id) && eq(r.p.subnet, s.name)).map(r => ({ id: `${r.id}/ipConfigurations/${r.p.ipcfg}`, resourceGroup: r.rg })), name: s.name, networkSecurityGroup: ref(s.nsg), privateEndpointNetworkPolicies: 'Disabled', privateLinkServiceNetworkPolicies: 'Enabled', provisioningState: 'Succeeded', resourceGroup: v.rg, routeTable: null, type: 'Microsoft.Network/virtualNetworks/subnets' });
ARM.peering = (L, v, pe) => { const rem = byId(L, pe.remote); const st = peeringState(L, v, pe); return { allowForwardedTraffic: pe.fwd, allowGatewayTransit: pe.gwTransit, allowVirtualNetworkAccess: pe.access, doNotVerifyRemoteGateways: false, etag: `W/"${guid('etag:' + v.id + pe.name)}"`, id: `${v.id}/virtualNetworkPeerings/${pe.name}`, name: pe.name, peerCompleteVnets: true, peeringState: st, peeringSyncLevel: st === 'Connected' ? 'FullyInSync' : 'RemoteNotInSync', provisioningState: 'Succeeded', remoteAddressSpace: { addressPrefixes: rem ? rem.p.prefixes : [] }, remoteVirtualNetwork: { id: pe.remote, resourceGroup: (parseId(pe.remote) || {}).rg }, resourceGroup: v.rg, type: 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings', useRemoteGateways: pe.useRemote }; };
ARM.res = (L, r) => {
  const base = { etag: `W/"${guid('etag:' + r.id)}"`, id: r.id, location: r.location, name: r.name, provisioningState: 'Succeeded', resourceGroup: r.rg, tags: Object.keys(r.tags || {}).length ? Object.assign({}, r.tags) : null, type: r.type };
  switch (r.type) {
    case 'Microsoft.Network/virtualNetworks': return Object.assign({ addressSpace: { addressPrefixes: r.p.prefixes }, enableDdosProtection: false }, base, { privateEndpointVNetPolicies: 'Disabled', resourceGuid: guid('rg:' + r.id), subnets: r.p.subnets.map(s => ARM.subnet(L, r, s)), virtualNetworkPeerings: r.p.peerings.map(pe => ARM.peering(L, r, pe)) });
    case 'Microsoft.Network/networkSecurityGroups': return Object.assign({ defaultSecurityRules: DEFAULT_RULES.map(x => ARM.rule(x, r, true)) }, base, { networkInterfaces: L.d.res.filter(x => x.type === 'Microsoft.Network/networkInterfaces' && eq(x.p.nsg, r.id)).map(x => ({ id: x.id, resourceGroup: x.rg })), resourceGuid: guid('rg:' + r.id), securityRules: r.p.rules.slice().sort((a, b) => a.priority - b.priority).map(x => ARM.rule(x, r)), subnets: vnets(L).flatMap(v => v.p.subnets.filter(s => eq(s.nsg, r.id)).map(s => ({ id: `${v.id}/subnets/${s.name}`, resourceGroup: v.rg }))) });
    case 'Microsoft.Network/publicIPAddresses': { const as = r.p.assoc && byId(L, r.p.assoc); return Object.assign({ ddosSettings: { protectionMode: 'VirtualNetworkInherited' }, idleTimeoutInMinutes: 4 }, base, { ipAddress: r.p.ip, ipConfiguration: as ? { id: as.id + (as.type === 'Microsoft.Network/bastionHosts' ? '/bastionHostIpConfigurations/IpConf' : '/ipConfigurations/' + as.p.ipcfg), resourceGroup: as.rg } : null, ipTags: [], publicIPAddressVersion: 'IPv4', publicIPAllocationMethod: r.p.alloc, resourceGuid: guid('rg:' + r.id), sku: { name: r.p.sku, tier: 'Regional' }, zones: r.p.zones && r.p.zones.length ? r.p.zones : null }); }
    case 'Microsoft.Network/networkInterfaces': return Object.assign({ auxiliaryMode: 'None', disableTcpStateTracking: false, dnsSettings: { appliedDnsServers: [], dnsServers: [], internalDomainNameSuffix: `${hex('dns:' + r.sub, 26)}.parx.internal.cloudapp.net` }, enableAcceleratedNetworking: true, enableIPForwarding: false }, base, { ipConfigurations: [{ id: `${r.id}/ipConfigurations/${r.p.ipcfg}`, name: r.p.ipcfg, primary: true, privateIPAddress: r.p.ip, privateIPAddressVersion: 'IPv4', privateIPAllocationMethod: 'Dynamic', provisioningState: 'Succeeded', publicIPAddress: ref(r.p.pip), resourceGroup: r.rg, subnet: { id: `${r.p.vnet}/subnets/${r.p.subnet}`, resourceGroup: (parseId(r.p.vnet) || {}).rg }, type: 'Microsoft.Network/networkInterfaces/ipConfigurations' }], macAddress: hex('mac:' + r.id, 12).toUpperCase().replace(/(..)(?!$)/g, '$1-'), networkSecurityGroup: ref(r.p.nsg), nicType: 'Standard', primary: true, virtualMachine: ref(r.p.vm), vnetEncryptionSupported: false });
    case 'Microsoft.Network/bastionHosts': return Object.assign({ disableCopyPaste: false, dnsName: r.p.dns, enableFileCopy: false, enableIpConnect: false, enableKerberos: false, enableShareableLink: false, enableTunneling: false }, base, { ipConfigurations: [{ id: `${r.id}/bastionHostIpConfigurations/IpConf`, name: 'IpConf', privateIPAllocationMethod: 'Dynamic', publicIPAddress: { id: r.p.pip }, subnet: { id: `${r.p.vnet}/subnets/AzureBastionSubnet` } }], scaleUnits: r.p.units, sku: { name: r.p.sku } });
    case 'Microsoft.Compute/virtualMachines': { const im = IMAGES[r.p.image] || IMAGES.Ubuntu2404; const idn = r.p.identity; const it = idn.system && idn.user.length ? 'SystemAssigned, UserAssigned' : idn.system ? 'SystemAssigned' : idn.user.length ? 'UserAssigned' : null;
      return { additionalCapabilities: null, diagnosticsProfile: { bootDiagnostics: { enabled: true, storageUri: null } }, extendedLocation: null, hardwareProfile: { vmSize: r.p.size }, id: r.id, identity: it ? { principalId: idn.system, tenantId: idn.system ? TENANT.id : null, type: it, userAssignedIdentities: idn.user.length ? Object.fromEntries(idn.user.map(u => [u, { clientId: (byId(L, u) || { p: {} }).p.clientId, principalId: (byId(L, u) || { p: {} }).p.principalId }])) : null } : null, location: r.location, name: r.name, networkProfile: { networkInterfaces: [{ deleteOption: 'Detach', id: r.p.nic, primary: true, resourceGroup: (parseId(r.p.nic) || {}).rg }] }, osProfile: { adminUsername: r.p.admin, allowExtensionOperations: true, computerName: r.name, linuxConfiguration: r.p.os === 'Linux' ? { disablePasswordAuthentication: r.p.auth === 'ssh', patchSettings: { assessmentMode: 'ImageDefault', patchMode: 'ImageDefault' }, provisionVMAgent: true } : null, windowsConfiguration: r.p.os === 'Windows' ? { enableAutomaticUpdates: true, patchSettings: { assessmentMode: 'ImageDefault', patchMode: 'AutomaticByOS' }, provisionVMAgent: true } : null }, provisioningState: 'Succeeded', resourceGroup: r.rg, resources: r.p.ext.map(e => ({ id: `${r.id}/extensions/${e}`, name: e, publisher: EXT[e].publisher, typeHandlerVersion: EXT[e].ver, type: 'Microsoft.Compute/virtualMachines/extensions' })), securityProfile: { securityType: r.p.security, uefiSettings: { secureBootEnabled: true, vTpmEnabled: true } }, storageProfile: { dataDisks: [], diskControllerType: 'SCSI', imageReference: { exactVersion: '24.04.202611180', offer: im.offer, publisher: im.publisher, sku: im.sku, version: 'latest' }, osDisk: { caching: 'ReadWrite', createOption: 'FromImage', deleteOption: 'Detach', diskSizeGb: r.p.disk.gb, managedDisk: { id: resId(r.sub, r.rg, 'Microsoft.Compute/disks', r.p.disk.name), resourceGroup: r.rg, storageAccountType: r.p.disk.sku }, name: r.p.disk.name, osType: r.p.os } }, tags: Object.keys(r.tags).length ? Object.assign({}, r.tags) : null, timeCreated: iso(-20000), type: r.type, vmId: guid('vmid:' + r.id), zones: r.p.zone ? [r.p.zone] : null }; }
    case 'Microsoft.KeyVault/vaults': return { id: r.id, location: r.location, name: r.name, properties: { accessPolicies: r.p.policies.map(x => ({ applicationId: null, objectId: x.oid, permissions: { certificates: [], keys: [], secrets: x.secrets, storage: [] }, tenantId: TENANT.id })), createMode: null, enablePurgeProtection: r.p.purge || null, enableRbacAuthorization: r.p.rbac, enableSoftDelete: true, enabledForDeployment: false, enabledForDiskEncryption: false, enabledForTemplateDeployment: false, networkAcls: { bypass: 'AzureServices', defaultAction: r.p.publicAccess === 'Disabled' ? 'Deny' : 'Allow', ipRules: [], virtualNetworkRules: [] }, provisioningState: 'Succeeded', publicNetworkAccess: r.p.publicAccess, sku: { family: 'A', name: 'standard' }, softDeleteRetentionInDays: r.p.days, tenantId: TENANT.id, vaultUri: r.p.uri }, resourceGroup: r.rg, tags: Object.assign({}, r.tags), type: r.type };
    case 'Microsoft.ManagedIdentity/userAssignedIdentities': return { clientId: r.p.clientId, id: r.id, isolationScope: 'None', location: r.location, name: r.name, principalId: r.p.principalId, resourceGroup: r.rg, tags: Object.assign({}, r.tags), tenantId: TENANT.id, type: r.type };
  }
  return base;
};
ARM.pa = (L, pa) => ({ assignmentType: null, definitionVersion: '1.*.*', description: null, displayName: pa.display, enforcementMode: pa.enforcement, id: paId(pa), identity: pa.identity ? { principalId: pa.identity.principalId, tenantId: TENANT.id, type: 'SystemAssigned' } : null, location: pa.identity ? pa.identity.location : null, metadata: { assignedBy: pa.by, createdBy: guid('u:' + pa.by), createdOn: iso(pa.t || 0) }, name: pa.name, nonComplianceMessages: pa.nonCompliance ? [{ message: pa.nonCompliance }] : null, notScopes: pa.notScopes, parameters: Object.keys(pa.params || {}).length ? Object.fromEntries(Object.entries(pa.params).map(([k, v]) => [k, v && typeof v === 'object' && !Array.isArray(v) && 'value' in v ? v : { value: v }])) : null, policyDefinitionId: `/providers/Microsoft.Authorization/policyDefinitions/${pa.def}`, scope: pa.scope, type: 'Microsoft.Authorization/policyAssignments' });
ARM.pdef = d => ({ description: d.desc, displayName: d.name, id: `/providers/Microsoft.Authorization/policyDefinitions/${d.id}`, metadata: { category: d.cat, version: '1.0.0' }, mode: d.mode, name: d.id, parameters: Object.fromEntries(Object.entries(d.params).map(([k, v]) => [k, Object.assign({ type: v.type, metadata: { displayName: k } }, v.allowed ? { allowedValues: v.allowed } : {}, v.def ? { defaultValue: v.def } : {})])), policyType: 'BuiltIn', type: 'Microsoft.Authorization/policyDefinitions', version: '1.0.0' });
ARM.act = (L, a) => ({ authorization: { action: a.op, scope: a.rid }, caller: a.caller, category: { localizedValue: 'Administrative', value: 'Administrative' }, correlationId: guid('corr:' + a.id), eventDataId: a.id, eventTimestamp: iso(a.t), level: a.level, operationName: { localizedValue: OPNAMES[a.op] || a.op, value: a.op }, resourceGroupName: a.rg, resourceId: a.rid, status: { localizedValue: a.status, value: a.status }, subscriptionId: a.sub, submissionTimestamp: iso(a.t) });
ARM.user = u => ({ '@odata.context': 'https://graph.microsoft.com/v1.0/$metadata#users/$entity', businessPhones: [], displayName: u.name, givenName: null, id: u.id, jobTitle: null, mail: u.type === 'Guest' ? u.mail : u.upn, mobilePhone: null, officeLocation: null, preferredLanguage: 'fr-FR', surname: null, userPrincipalName: u.upn, userType: u.type });
ARM.group = (L, g) => ({ classification: null, createdDateTime: iso(-80000), description: g.desc, displayName: g.name, groupTypes: [], id: g.id, isAssignableToRole: null, mail: null, mailEnabled: false, mailNickname: g.name, securityEnabled: true, visibility: null });

// ===================================================================== JMESPath (sous-ensemble fidèle : chemins, projections, filtres, multisélections, fonctions usuelles)
const JP = AZ.jmes = {};
const JERR = m => new Error(`argument --query: invalid jmespath_type value: '${m}'`);
function jlex(s) {
  const T = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (s.startsWith('[?', i)) { T.push({ t: '[?' }); i += 2; continue; }
    if (s.startsWith('[]', i)) { T.push({ t: '[]' }); i += 2; continue; }
    if (s.startsWith('[*]', i)) { T.push({ t: '[]' }); i += 3; continue; }
    if (['==', '!=', '<=', '>=', '&&', '||'].includes(s.slice(i, i + 2))) { T.push({ t: s.slice(i, i + 2) }); i += 2; continue; }
    if ('.[]{}(),:|<>!@*&'.includes(c)) { T.push({ t: c }); i++; continue; }
    if (c === "'") { const j = s.indexOf("'", i + 1); if (j < 0) throw JERR(s); T.push({ t: 'lit', v: s.slice(i + 1, j) }); i = j + 1; continue; }
    if (c === '`') { const j = s.indexOf('`', i + 1); if (j < 0) throw JERR(s); let v = s.slice(i + 1, j); try { v = JSON.parse(v); } catch (e) { /* chaîne brute */ } T.push({ t: 'lit', v }); i = j + 1; continue; }
    if (c === '"') { const j = s.indexOf('"', i + 1); if (j < 0) throw JERR(s); T.push({ t: 'id', v: s.slice(i + 1, j) }); i = j + 1; continue; }
    if (/\d/.test(c) || (c === '-' && /\d/.test(s[i + 1] || ''))) { let j = i + 1; while (j < s.length && /\d/.test(s[j])) j++; T.push({ t: 'num', v: +s.slice(i, j) }); i = j; continue; }
    if (/[A-Za-z_]/.test(c)) { let j = i; while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++; T.push({ t: 'id', v: s.slice(i, j) }); i = j; continue; }
    throw JERR(s);
  }
  T.push({ t: 'eof' }); return T;
}
const PROJ = Symbol('proj');
function jparse(src) {
  const T = jlex(src); let k = 0; const pk = () => T[k], nx = () => T[k++];
  const exp = t => { if (pk().t !== t) throw JERR(src); return nx(); };
  function primary() {
    const t = pk();
    if (t.t === 'id' && T[k + 1].t === '(') { nx(); nx(); const args = []; while (pk().t !== ')') { if (pk().t === '&') { nx(); args.push({ k: 'ref', e: orx() }); } else args.push(orx()); if (pk().t === ',') nx(); else if (pk().t !== ')') throw JERR(src); } exp(')'); return { k: 'fn', n: t.v, args }; }
    if (t.t === 'id') { nx(); return { k: 'f', n: t.v }; }
    if (t.t === 'lit' || t.t === 'num') { nx(); return { k: 'lit', v: t.v }; }
    if (t.t === '@') { nx(); return { k: 'cur' }; }
    if (t.t === '*') { nx(); return { k: 'vals' }; }
    if (t.t === '(') { nx(); const e = orx(); exp(')'); return e; }
    if (t.t === '!') { nx(); return { k: 'not', e: postfix(primary()) }; }
    if (t.t === '{') { nx(); const kv = []; while (pk().t !== '}') { const key = nx(); if (key.t !== 'id') throw JERR(src); exp(':'); kv.push([key.v, orx()]); if (pk().t === ',') nx(); else if (pk().t !== '}') throw JERR(src); } exp('}'); return { k: 'hash', kv }; }
    if (t.t === '[') { nx(); if (pk().t === 'num') { const n = nx().v; exp(']'); return { k: 'idx', n, base: { k: 'cur' } }; } const l = []; while (pk().t !== ']') { l.push(orx()); if (pk().t === ',') nx(); else if (pk().t !== ']') throw JERR(src); } exp(']'); return { k: 'list', l }; }
    if (t.t === '[]') { nx(); return { k: 'flat', base: { k: 'cur' } }; }
    if (t.t === '[?') { nx(); const c = orx(); exp(']'); return { k: 'filter', c, base: { k: 'cur' } }; }
    throw JERR(src);
  }
  function postfix(e) {
    for (;;) {
      const t = pk();
      if (t.t === '.') { nx(); let r; if (pk().t === '{' || pk().t === '[') r = primary(); else if (pk().t === '*') { nx(); r = { k: 'vals' }; } else if (pk().t === 'id' && T[k + 1].t === '(') r = primary(); else r = { k: 'f', n: exp('id').v }; e = { k: 'sub', l: e, r }; continue; }
      if (t.t === '[]') { nx(); e = { k: 'flat', base: e }; continue; }
      if (t.t === '[?') { nx(); const c = orx(); exp(']'); e = { k: 'filter', c, base: e }; continue; }
      if (t.t === '[' && T[k + 1].t === 'num') { nx(); const n = nx().v; exp(']'); e = { k: 'idx', n, base: e }; continue; }
      return e;
    }
  }
  function cmp() { let l = postfix(primary()); const t = pk(); if (['==', '!=', '<', '>', '<=', '>='].includes(t.t)) { nx(); const r = postfix(primary()); l = { k: 'cmp', op: t.t, l, r }; } return l; }
  function andx() { let l = cmp(); while (pk().t === '&&') { nx(); l = { k: 'and', l, r: cmp() }; } return l; }
  function orx() { let l = andx(); while (pk().t === '||') { nx(); l = { k: 'or', l, r: andx() }; } while (pk().t === '|') { nx(); l = { k: 'pipe', l, r: andx() }; } return l; }
  const e = orx(); if (pk().t !== 'eof') throw JERR(src); return e;
}
const truthy = v => !(v == null || v === false || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length));
function jev(n, v) {
  switch (n.k) {
    case 'cur': return v;
    case 'lit': return n.v;
    case 'f': return v && typeof v === 'object' && !Array.isArray(v) ? (v[n.n] === undefined ? null : v[n.n]) : null;
    case 'vals': { if (!v || typeof v !== 'object' || Array.isArray(v)) return null; const out = Object.values(v); out[PROJ] = true; return out; }
    case 'sub': { const l = jev(n.l, v); if (Array.isArray(l) && l[PROJ]) { const out = l.map(x => jev(n.r, x)).filter(x => x != null); out[PROJ] = true; return out; } return l == null ? null : jev(n.r, l); }
    case 'flat': { const b = jev(n.base, v); if (!Array.isArray(b)) return null; const out = []; for (const x of b) { if (Array.isArray(x)) out.push(...x); else if (x != null) out.push(x); } out[PROJ] = true; return out; }
    case 'filter': { const b = jev(n.base, v); if (!Array.isArray(b)) return null; const out = b.filter(x => truthy(jev(n.c, x))); out[PROJ] = true; return out; }
    case 'idx': { const b = jev(n.base, v); if (!Array.isArray(b)) return null; const x = b[n.n < 0 ? b.length + n.n : n.n]; return x === undefined ? null : x; }
    case 'hash': { if (v == null) return null; const o = {}; for (const [k, e] of n.kv) o[k] = jev(e, v); return o; }
    case 'list': { if (v == null) return null; return n.l.map(e => jev(e, v)); }
    case 'cmp': { const a = jev(n.l, v), b = jev(n.r, v); switch (n.op) { case '==': return JSON.stringify(a) === JSON.stringify(b); case '!=': return JSON.stringify(a) !== JSON.stringify(b); case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; } return null; }
    case 'and': { const a = jev(n.l, v); return truthy(a) ? jev(n.r, v) : a; }
    case 'or': { const a = jev(n.l, v); return truthy(a) ? a : jev(n.r, v); }
    case 'not': return !truthy(jev(n.e, v));
    case 'pipe': { let l = jev(n.l, v); if (Array.isArray(l)) l = l.slice(); return jev(n.r, l); }
    case 'fn': {
      const a = n.args.map(x => x.k === 'ref' ? x : jev(x, v));
      switch (n.n) {
        case 'length': return a[0] == null ? null : Array.isArray(a[0]) || typeof a[0] === 'string' ? a[0].length : Object.keys(a[0]).length;
        case 'contains': return a[0] == null ? false : Array.isArray(a[0]) ? a[0].some(x => JSON.stringify(x) === JSON.stringify(a[1])) : String(a[0]).includes(a[1]);
        case 'starts_with': return String(a[0] == null ? '' : a[0]).startsWith(a[1]);
        case 'ends_with': return String(a[0] == null ? '' : a[0]).endsWith(a[1]);
        case 'join': return (a[1] || []).join(a[0]);
        case 'keys': return Object.keys(a[0] || {});
        case 'values': return Object.values(a[0] || {});
        case 'to_string': return typeof a[0] === 'string' ? a[0] : JSON.stringify(a[0]);
        case 'sort': return (a[0] || []).slice().sort();
        case 'sort_by': return (a[0] || []).slice().sort((x, y) => { const p = jev(a[1].e, x), q = jev(a[1].e, y); return p < q ? -1 : p > q ? 1 : 0; });
        case 'max': return a[0] && a[0].length ? Math.max(...a[0]) : null;
        case 'min': return a[0] && a[0].length ? Math.min(...a[0]) : null;
        case 'sum': return (a[0] || []).reduce((s, x) => s + x, 0);
        case 'not_null': return a.find(x => x != null) || null;
        case 'type': return Array.isArray(a[0]) ? 'array' : a[0] === null ? 'null' : typeof a[0];
      }
      throw new Error(`argument --query: invalid jmespath_type value: unknown function: ${n.n}()`);
    }
  }
  return null;
}
JP.search = (expr, data) => { const r = jev(jparse(expr), data); return Array.isArray(r) ? r.slice() : r; };

// ===================================================================== cycle de vie du laboratoire
function freshL() { return { d: null, ev: [], ui: { route: 'home' }, R: {}, shell: { env: {}, files: {}, history: [], pwsh: false, ps: {} }, rev: 0 }; }
function createLab(spec) {
  const L = freshL(); build(L);
  if (spec && typeof spec.setup === 'function') { L._setup = true; spec.setup(L, AZ); L._setup = false; L.ev.length = 0; L.shell.env = {}; L.shell.history = []; L.shell.pwsh = false; L.shell.ps = {}; L.ui = { route: 'home' }; L.R = {}; L.rev++; }
  return L;
}
AZ.createLab = createLab; AZ.build = build;
AZ.snapshot = L => JSON.stringify({ v: 1, d: L.d, ev: L.ev.slice(-300), ui: { route: (L.ui && L.ui.route) || 'home' }, sh: { env: L.shell.env, files: L.shell.files, history: L.shell.history.slice(-200), pwsh: !!L.shell.pwsh, ps: L.shell.ps || {} } });
AZ.restore = (spec, snap) => {
  let s; try { s = typeof snap === 'string' ? JSON.parse(snap) : snap; } catch (e) { return createLab(spec); }
  if (!s || s.v !== 1 || !s.d) return createLab(spec);
  const L = freshL(); L.d = s.d; L.ev = s.ev || []; L.ui = s.ui || { route: 'home' };
  L.shell = { env: (s.sh && s.sh.env) || {}, files: (s.sh && s.sh.files) || {}, history: (s.sh && s.sh.history) || [], pwsh: !!(s.sh && s.sh.pwsh), ps: (s.sh && s.sh.ps) || {} };
  return L;
};

// ===================================================================== assistants pour les objectifs (api)
const api = AZ.api = {
  sub: (L, n) => subOf(L, n), subId: (L, n) => (subOf(L, n) || {}).id,
  rg: (L, n, s) => L.d.rgs.find(g => eq(g.name, n) && (!s || eq(g.sub, (subOf(L, s) || {}).id))),
  res: (L, type, name) => L.d.res.find(r => eq(r.type, type) && eq(r.name, name)),
  vnet: (L, n) => L.d.res.find(r => r.type === 'Microsoft.Network/virtualNetworks' && eq(r.name, n)),
  nsg: (L, n) => L.d.res.find(r => r.type === 'Microsoft.Network/networkSecurityGroups' && eq(r.name, n)),
  vm: (L, n) => vmByName(L, n), kv: (L, n) => L.d.res.find(r => r.type === 'Microsoft.KeyVault/vaults' && eq(r.name, n)),
  mg: (L, n) => L.d.mgs.find(m => eq(m.name, n)), rootName: () => TENANT.id,
  user: (L, u) => userOf(L, u), group: (L, g) => groupOf(L, g), role: (L, r) => roleOf(L, r),
  ras: (L, who0, roleName, scope) => { const p = userOf(L, who0) || groupOf(L, who0) || spOf(L, who0); const pid = p ? p.id : who0; return L.d.ras.filter(a => eq(a.pid, pid) && (!roleName || eq((roleOf(L, a.role) || {}).roleName, roleName)) && (!scope || eq(a.scope, scope))); },
  rgScope: (L, sub, rg) => rgIdOf((subOf(L, sub) || {}).id, rg), subScope: (L, sub) => `/subscriptions/${(subOf(L, sub) || {}).id}`,
  reach: (L, vm, ip, port) => reach(L, vm, ip, port),
  peering: (L, vnet, remote) => { const v = api.vnet(L, vnet); const r = api.vnet(L, remote); if (!v || !r) return null; const pe = v.p.peerings.find(x => eq(x.remote, r.id)); return pe ? Object.assign({ state: peeringState(L, v, pe) }, pe) : null; },
  locks: (L, scope) => L.d.locks.filter(k => eq(k.scope, scope)), ev: (L, n, f) => evHas(L, n, f), pas: L => L.d.pas, compliance: (L, pa) => compliance(L, pa),
  overlapsAny: (L, vnetName) => { const v = api.vnet(L, vnetName); if (!v) return true; return vnets(L).some(o => o !== v && o.p.prefixes.some(a => v.p.prefixes.some(b => overlap(a, b)))); },
};
})(typeof window !== 'undefined' ? window : globalThis);
