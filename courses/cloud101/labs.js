/* Uptime · Cloud 101 — les 8 missions (G.LABS). Console AWS, portail Azure et terminal AWS/Azure partagent le même état ; solve(L) applique la solution complète.
   Les missions s'enchaînent : la mission N suppose les précédentes réussies (bases B.* rejouées dans setup). */
(function (G) {
'use strict';
const CL = G.CL; const api = CL.api; const { TYPES } = CL; const HP = CL.HPM;
const act = (L, op, a) => CL.act(L, op, a);
const evHas = (L, n, f) => CL.evHas(L, n, f);
const recsOf = (L, kind) => CL.recs(L).filter(r => r.kind === kind);
const applyKind = (L, kind, pred) => { for (const r of recsOf(L, kind)) if (!pred || pred(r)) act(L, 'rec.apply', { id: r.id }); };
const run = L => CL.costs(L).total;
const MAILS = ['karim.haddad@aurora-sport.fr'];
const acctId = n => (CL.ACCOUNTS.find(a => a.name === n) || {}).id;
const vmsOf = (L, f) => L.d.res.filter(r => r.type === 'vm' && (!f || f(r)));
const bud = (L, name, amount, scope, alerts) => act(L, 'budget.create', { name, amount, scope: scope || {}, alerts: alerts || [{ pct: 80, type: 'actual', to: MAILS }, { pct: 100, type: 'forecast', to: MAILS }] });

// ---- bases : état atteint en réussissant la mission correspondante
const B = {
  tags: L => { act(L, 'policy.tags', { required: CL.STD_TAGS.slice(), mode: 'audit' }); api.fixTags(L); act(L, 'policy.tags', { required: CL.STD_TAGS.slice(), mode: 'deny' }); },
  clean: L => { applyKind(L, 'orphan'); applyKind(L, 'oldsnap'); applyKind(L, 'ip'); applyKind(L, 'idle'); applyKind(L, 'schedule'); },
  right: L => { applyKind(L, 'rightsize'); applyKind(L, 'spot'); },
  commit: L => { const s = api.steady(L); for (const k of Object.keys(s.types)) act(L, 'commit.buy', { kind: 'ri', term: 1, pay: 'none', type: k, count: s.types[k], region: 'eu-west-3' }); },
  gov: L => {
    act(L, 'account.create', { name: 'aurora-security', env: 'security', owner: 'karim.haddad', ou: 'Sécurité' });
    for (const a of L.d.accounts.filter(x => x.env !== 'mgmt' && !L.d.budgets.some(b => b.scope && b.scope.acct === x.id))) bud(L, 'Budget ' + a.name, a.env === 'security' ? 300 : 9000, { acct: a.id });
    const x = L.d.res.find(r => r.name === 'sbx-gpu-essai'); if (x) act(L, 'vm.terminate', { id: x.id, force: true });
    act(L, 'gov.regions', { regions: ['eu-west-3', 'eu-west-1', 'eu-central-1', 'fr-sov-1'] }); act(L, 'res.move', { id: L.d.res.find(r => r.name === 'aurora-exports-billetterie').id, region: 'eu-west-3' });
    act(L, 'gov.set', { key: 'denyPublic', value: true }); act(L, 'bucket.private', { id: L.d.res.find(r => r.name === 'aurora-dev-artefacts').id });
    act(L, 'gov.set', { key: 'mfa', value: true }); act(L, 'gov.set', { key: 'iac', value: true }); act(L, 'gov.sbx', { days: 14 });
    act(L, 'logs.retention', { id: L.d.res.find(r => /audit/.test(r.name)).id, days: 365 }); act(L, 'gov.set', { key: 'auditMin', value: true });
  },
};
const mark = L => { L.d._run0 = run(L); L.d._prod = vmsOf(L, r => ['acc-prod', 'acc-tick', 'acc-data'].includes(r.acct)).map(r => r.id); L.d._n0 = { disks: L.d.res.filter(r => r.type === 'disk' && !r.attach).length }; };
const prodIntact = L => (L.d._prod || []).every(id => { const r = L.d.res.find(x => x.id === id); return r && r.state === 'running'; });
const saved = L => (L.d._run0 || 0) - run(L);
const E = n => CL.util.eur(n, 0);
const D = L => L.d;
const orgBudget = L => L.d.budgets.find(b => !b.scope || (!b.scope.acct && !b.scope.svc && !b.scope.tag));
const budOf = (L, f) => L.d.budgets.find(f);
const hasForecast = b => !!b && b.alerts.some(a => a.type === 'forecast' && a.to.length);
const committedOD = L => L.d.commits.reduce((a, c) => a + (c.kind === 'ri' ? c.count * TYPES[c.type].p : c.hourly / (1 - CL.COMMIT.sp[c.term][c.pay])), 0);
const upfront = L => L.d.commits.reduce((a, c) => { const m = CL.costs(L).lines.find(l => l.res === c.id); const full = (m ? m.amount : 0) * 12 * c.term; return a + (c.pay === 'all' ? full : c.pay === 'partial' ? full / 2 : 0); }, 0);

const P = CL.provider;
const terminal = lines => ({ 'adm-ql01': lines.join('\n') });
const json = value => "'" + JSON.stringify(value) + "'";
const period = 'Start=2026-11-01,End=2026-12-01';
const ce = 'aws ce get-cost-and-usage --time-period ' + period + ' --granularity MONTHLY --metrics UnblendedCost';
const budgetAccount = ' --account-id ' + P.accountNumbers['acc-mgmt'];
function awsBudgetLine(name, amount, account, thresholds = [80, 100], tag) {
  const budget = { BudgetName: name, BudgetLimit: { Amount: String(amount), Unit: 'EUR' }, TimeUnit: 'MONTHLY', BudgetType: 'COST' };
  if (account) budget.CostFilters = { LinkedAccount: [P.accountNumbers[account]] };
  if (tag) budget.CostFilters = { TagKeyValue: [tag] };
  const notices = thresholds.map(n => ({
    Notification: { NotificationType: n === 100 ? 'FORECASTED' : 'ACTUAL', ComparisonOperator: 'GREATER_THAN', Threshold: n, ThresholdType: 'PERCENTAGE' },
    Subscribers: [{ SubscriptionType: 'EMAIL', Address: MAILS[0] }],
  }));
  return 'aws budgets create-budget' + budgetAccount + ' --budget ' + json(budget) + ' --notifications-with-subscribers ' + json(notices);
}
const costQuery = {
  type: 'ActualCost', timeframe: 'MonthToDate',
  dataset: { granularity: 'None', aggregation: { totalCost: { name: 'PreTaxCost', function: 'Sum' } }, grouping: [{ type: 'Dimension', name: 'ServiceName' }] },
};
const decisionState = setup => CL.createLab({ setup });
const original = decisionState();
const tagged = decisionState(B.tags);
const cleaned = decisionState(L => { B.tags(L); B.clean(L); });
const instanceFilter = " --query 'Reservations[].Instances[].InstanceId'";
const azGroup = ' -g aurora-dev';
const sandbox = tagged.d.res.filter(r => r.type === 'vm' && r.acct === 'acc-sbx' && r.state === 'running' && r.cpuP95 < 5);
const devVM = r => azGroup + ' --name ' + r.name;
const auditLog = '/aurora/audit/trail';
const orgTagPolicy = {
  Version: '2012-10-17',
  Statement: CL.STD_TAGS.map(k => ({
    Effect: 'Deny', Action: 'ec2:RunInstances', Resource: 'arn:aws:ec2:*:*:instance/*',
    Condition: { Null: { ['aws:RequestTag/' + k]: 'true' } },
  })),
};
function tagCorrections() {
  const grouped = new Map();
  const lines = [];
  for (const r of CL.api.compliance(original).bad) {
    const tags = { ...CL.suggestTags(original, r) };
    // Azure met à jour les tags du disque indépendamment de la VM.
    if (P.isAzure(r)) {
      lines.push('az tag update --resource-id ' + P.azureId(r) + ' --operation Merge --tags ' +
        Object.entries(tags).map(([k, v]) => k + '=' + v).join(' '));
      continue;
    }
    const ec2 = ['vm', 'disk', 'snap', 'ip'].includes(r.type);
    const key = JSON.stringify([ec2, tags]);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(r);
  }
  for (const [key, list] of grouped) {
    const [ec2, tags] = JSON.parse(key);
    const entries = Object.entries(tags);
    lines.push(ec2
      ? 'aws ec2 create-tags --resources ' + list.map(P.awsId).join(' ') + ' --tags ' + entries.map(([k, v]) => 'Key=' + k + ',Value=' + v).join(' ')
      : 'cloud tag set ' + list.map(r => r.id).join(' ') + ' ' + entries.map(([k, v]) => '--tag ' + k + '=' + v).join(' '));
  }
  return lines;
}
const cliSolutions = {
  2: terminal([
    ce + ' --group-by Type=TAG,Key=cost-center',
    'aws resourcegroupstaggingapi get-resources --tag-filters Key=cost-center,Values=CC-200',
    'cloud tag audit',
    ...tagCorrections(),
    'aws organizations list-roots',
    'aws organizations create-policy --name RequireEC2Tags --description "Require cost allocation tags" --type SERVICE_CONTROL_POLICY --content ' + json(orgTagPolicy),
    'aws organizations attach-policy --policy-id ' + P.policyId + ' --target-id ' + P.policyRoot,
    'aws organizations list-policies-for-target --filter SERVICE_CONTROL_POLICY --target-id ' + P.policyRoot,
    'az policy assignment create --name require-env --scope ' + P.azScope + ' --policy ' + P.requireTagPolicy + ' --params ' + json({ tagName: { value: 'env' } }),
    'az policy assignment list --scope ' + P.azScope,
    'cloud tag audit --summary',
    'aws ec2 run-instances --image-id ami-0123456789abcdef0 --instance-type m6i.large --count 1',
  ]),
  3: terminal([
    'aws sts get-caller-identity',
    'aws organizations list-accounts',
    ce + ' --group-by Type=DIMENSION,Key=LINKED_ACCOUNT',
    ce + ' --group-by Type=DIMENSION,Key=SERVICE --filter ' + json({ Dimensions: { Key: 'LINKED_ACCOUNT', Values: [P.accountNumbers['acc-tick']] } }),
    'az account show',
    'az consumption usage list --start-date 2026-11-01 --end-date 2026-11-20',
    'az rest --method post --url "' + 'https://management.azure.com' + P.azScope + '/providers/Microsoft.CostManagement/query?api-version=2025-03-01" --body ' + json(costQuery),
    awsBudgetLine('Billetterie mensuel', 7500, 'acc-tick'),
    awsBudgetLine('Organisation Aurora', 21000, null, [50, 80, 100]),
    awsBudgetLine('Environnements dev', 1800, null, [80, 100], 'user:env$dev'),
    awsBudgetLine('Sandbox', 700, 'acc-sbx'),
    'aws budgets describe-budgets' + budgetAccount + " --query 'Budgets[].BudgetName'",
  ]),
  4: terminal([
    'az advisor recommendation list --category Cost',
    'aws ec2 describe-volumes --filters Name=status,Values=available',
    'az disk list --query "[?diskState==\'Unattached\']"',
    ...tagged.d.res.filter(r => r.type === 'disk' && !r.attach).map(r => P.isAzure(r)
      ? 'az disk delete' + devVM(r) + ' --yes' : 'aws ec2 delete-volume --volume-id ' + P.awsId(r)),
    'aws ec2 describe-snapshots --owner-ids self',
    ...CL.recs(tagged).filter(r => r.kind === 'oldsnap').map(r => 'aws ec2 delete-snapshot --snapshot-id ' + r.res),
    'aws ec2 describe-addresses',
    ...tagged.d.res.filter(r => r.type === 'ip' && !r.attach).map(r => 'aws ec2 release-address --allocation-id ' + P.awsId(r)),
    'aws ec2 describe-instances --region eu-west-3 --filters Name=tag:env,Values=sandbox Name=instance-state-name,Values=running' + instanceFilter,
    'aws ec2 describe-instances --region us-east-1 --filters Name=tag:env,Values=sandbox Name=instance-state-name,Values=running' + instanceFilter,
    ...['eu-west-3', 'us-east-1'].map(region => 'aws ec2 stop-instances --region ' + region + ' --instance-ids ' +
      sandbox.filter(r => r.region === region).map(P.awsId).join(' ')),
    'az vm list --show-details --query "[?powerState==\'VM running\']"',
    'aws rds describe-db-instances --db-instance-identifier db-dev',
    'cloud advisor apply --kind schedule --yes',
    'aws ec2 describe-volumes --filters Name=status,Values=available',
    'az disk list --query "[?diskState==\'Unattached\']"',
  ]),
  5: terminal([
    'aws compute-optimizer get-ec2-instance-recommendations',
    'az advisor recommendation list --category Cost',
    'az vm list --query "[].hardwareProfile.vmSize"',
    ...CL.recs(cleaned).filter(rec => rec.kind === 'rightsize').flatMap(rec => {
      const r = CL.api.res(cleaned, rec.res);
      if (P.isAzure(r)) return [
        'az vm deallocate' + devVM(r),
        'az vm resize' + devVM(r) + ' --size ' + P.azureSku[rec.args.type],
        'az vm start' + devVM(r),
      ];
      return [
        'aws ec2 stop-instances --instance-ids ' + r.id,
        'aws ec2 wait instance-stopped --instance-ids ' + r.id,
        'aws ec2 modify-instance-attribute --instance-id ' + r.id + ' --instance-type Value=' + P.sku[rec.args.type],
        'aws ec2 start-instances --instance-ids ' + r.id,
      ];
    }),
    'aws ec2 describe-instances --filters Name=tag:workload,Values=batch' + instanceFilter,
    'cloud advisor apply --kind spot --max-risk moyen --yes',
    'aws ec2 describe-instances --filters Name=tag:workload,Values=batch --query "Reservations[].Instances[].InstanceLifecycle"',
  ]),
  6: terminal([
    'aws savingsplans describe-savings-plans',
    'az reservations reservation-order list',
    'aws ce get-reservation-purchase-recommendation --service "Amazon Elastic Compute Cloud - Compute" --term-in-years ONE_YEAR --payment-option NO_UPFRONT --lookback-period-in-days SIXTY_DAYS',
    ...Object.entries(CL.steady(decisionState(L => { B.tags(L); B.clean(L); B.right(L); })).types).flatMap(([type, count]) => [
      'aws ec2 describe-reserved-instances-offerings --region eu-west-3 --instance-type ' + P.sku[type] + ' --offering-type "No Upfront" --offering-class standard --no-include-marketplace',
      'aws ec2 purchase-reserved-instances-offering --region eu-west-3 --reserved-instances-offering-id ' + P.offeringId(type) + ' --instance-count ' + count,
    ]),
    'aws ec2 describe-reserved-instances --region eu-west-3',
    'aws ce get-reservation-utilization --time-period ' + period,
  ]),
  7: terminal([
    'cloud gov check',
    'cloud account create --name aurora-security --env security --owner karim.haddad --ou Sécurité',
    'aws organizations list-accounts',
    awsBudgetLine('Prod', 6000, 'acc-prod', [100]),
    awsBudgetLine('Billetterie', 7500, 'acc-tick', [100]),
    awsBudgetLine('Data', 3200, 'acc-data', [100]),
    'az consumption budget create --budget-name Dev --category cost --amount 2800 --start-date 2026-11-01 --end-date 2027-11-01 --time-grain monthly',
    awsBudgetLine('Sandbox', 1500, 'acc-sbx', [100]),
    awsBudgetLine('Sécurité', 300, 'acc-security', [100]),
    'az consumption budget list',
    'aws ec2 terminate-instances --region us-east-1 --instance-ids ' + CL.api.res(original, 'sbx-gpu-essai').id,
    'cloud policy regions --allow eu-west-3,eu-west-1,eu-central-1,fr-sov-1',
    'cloud gov move aurora-exports-billetterie --region eu-west-3',
    'cloud policy set --deny-public true --mfa true --iac true',
    'aws s3api put-public-access-block --bucket aurora-dev-artefacts --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true',
    'aws s3api put-bucket-lifecycle-configuration --bucket aurora-dev-artefacts --lifecycle-configuration ' +
      json({ Rules: [{ ID: 'Artefacts-froids', Filter: { Prefix: '' }, Status: 'Enabled', Transitions: [{ Days: 30, StorageClass: 'STANDARD_IA' }] }] }),
    'aws s3api get-bucket-lifecycle-configuration --bucket aurora-dev-artefacts',
    'cloud policy sandbox --ttl 14',
    'aws logs describe-log-groups --log-group-name-prefix ' + auditLog,
    'aws logs put-retention-policy --log-group-name ' + auditLog + ' --retention-in-days 365',
    'cloud policy set --audit-lock true',
    'cloud gov check',
  ]),
};

G.LABS = [
// ======================================================================= 1
{ id: 'cloud101-1', n: 1, title: 'Qui paie quoi ?', level: 'Fondation', mins: 15,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  brief: `<p>Karim reçoit la facture cloud de novembre et ne sait pas la lire : <b>18 986 € prévus</b>, répartis sur cinq comptes. Il veut trois réponses avant la réunion de jeudi : quel compte coûte le plus, de quoi est faite la facture de la billetterie, et <b>qui est responsable des coûts non balisés</b>.</p><ul><li>Dans <b>Cost Explorer</b> (console AWS), regroupe d'abord par <b>Compte lié</b>.</li><li>Filtre le compte lié <code>aurora-billetterie</code>, regroupe par <b>Service</b>, puis enregistre ce rapport dans la bibliothèque.</li><li>Dans le terminal, fais apparaître la part <b>« sans tag »</b> avec <code>aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY --metrics UnblendedCost --group-by Type=TAG,Key=cost-center</code>.</li><li>Dans <b>Factures</b>, filtre sur le service <b>Réseau</b> : c'est là que se cachent les transferts sortants.</li></ul>`,
  setup: L => { L.d._seed = 1; },
  objectives: [
    { t: 'Cost Explorer a été regroupé par compte lié', c: L => evHas(L, 'explorer', e => e.groupBy === 'account') },
    { t: 'Le compte aurora-billetterie est isolé et regroupé par service', c: L => evHas(L, 'explorer', e => e.groupBy === 'service' && e.filter && (e.filter.acct || []).includes('acc-tick')) },
    { t: 'Un rapport « billetterie par service » est enregistré (filtre compte + regroupement)', c: L => L.d.views.some(v => v.groupBy === 'service' && (v.filter.acct || []).includes('acc-tick')) },
    { t: 'La part sans balise cost-center a été révélée (regroupement par balise cost-center)', c: L => evHas(L, 'cost_summary', e => e.groupBy === 'tag:cost-center') || evHas(L, 'explorer', e => e.groupBy === 'tag:cost-center') },
    { t: 'La facture a été filtrée sur le service Réseau', c: L => evHas(L, 'invoice_view', e => e.filter && (e.filter.svc || []).includes('Réseau')) },
  ],
  hints: ['Volet de navigation → <b>Cost Explorer</b>. Dans « Paramètres du rapport », section « Regrouper par », choisis la dimension <b>Compte lié</b>. Le plus gros poste n\'est pas forcément celui qu\'on imagine.', 'Pour le rapport : filtre <b>Compte lié</b> = aurora-billetterie, dimension <b>Service</b>, puis <b>Enregistrer dans la bibliothèque de rapports</b> et donne-lui un nom.', 'Dans le terminal : <code>aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY --metrics UnblendedCost --group-by Type=TAG,Key=cost-center</code> ; la clé <code>cost-center$</code> (valeur vide) est ce que personne ne porte.', 'Page <b>Factures</b> : liste « Service » → <b>Réseau</b> (ou la ligne Réseau de l\'onglet « Frais par service »). En CLI : <code>cloud cost invoice --service Réseau</code>.'],
  solutionSteps: ['Cost Explorer : regrouper par Compte lié.', 'Filtrer le compte lié aurora-billetterie, regrouper par Service, enregistrer le rapport dans la bibliothèque.', 'Terminal : aws ce get-cost-and-usage --time-period Start=2026-11-01,End=2026-12-01 --granularity MONTHLY --metrics UnblendedCost --group-by Type=TAG,Key=cost-center.', 'Factures : filtrer le service Réseau.'],
  solve: (L) => { act(L, 'ev', { name: 'explorer', data: { groupBy: 'account', filter: {} } }); const f = { acct: ['acc-tick'] }; act(L, 'ev', { name: 'explorer', data: { groupBy: 'service', filter: f } }); act(L, 'view.save', { name: 'Billetterie par service', groupBy: 'service', filter: f, gran: 'daily' }); act(L, 'ev', { name: 'cost_summary', data: { groupBy: 'tag:cost-center', filter: {} } }); act(L, 'ev', { name: 'invoice_view', data: { filter: { svc: ['Réseau'] } } }); },
},
// ======================================================================= 2
{ id: 'cloud101-2', n: 2, title: 'Un propriétaire pour chaque euro', level: 'Fondation', mins: 20,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  brief: `<p><b>52 % des ressources</b> seulement sont correctement balisées. Ce qui n'a pas de propriétaire ne se refacture pas et ne se nettoie pas. Karim valide ta politique : quatre clés obligatoires, appliquées <b>strictement</b>.</p><ul><li>Exiger <code>env</code>, <code>owner</code>, <code>service</code> et <code>cost-center</code>.</li><li>Corriger le stock : clés mal casées (<code>Env</code>), valeurs invalides (<code>CC200</code>, <code>production</code>), tags absents.</li><li>Passer la politique en mode <b>refus</b>, puis vérifier qu'un lancement sans tags échoue.</li></ul>`,
  objectives: [
    { t: 'La politique exige les quatre clés env, owner, service, cost-center', c: L => CL.STD_TAGS.every(k => L.d.tagPolicy.required.includes(k)) },
    { t: 'Au moins 95 % des ressources respectent la politique', c: L => api.compliance(L).ratio >= 0.95 },
    { t: 'Moins de 3 % de la facture reste non attribuable au cost-center', c: L => api.allocate(L, 'cost-center').unallocRatio < 0.03 },
    { t: 'La politique est en mode refus', c: L => L.d.tagPolicy.mode === 'deny' },
    { t: 'Un lancement sans tags a été refusé par la politique (preuve dans le journal)', c: L => evHas(L, 'create_denied', e => e.why === 'TagPolicyViolation') },
  ],
  hints: ['<b>Balises de répartition des coûts</b> liste les ressources non conformes et le motif. Les clés sont <b>sensibles à la casse</b> : « Env » n\'est pas « env ».', '« Appliquer les valeurs suggérées » déduit env du compte et le centre de coûts du service : relis-les, puis applique-les à la sélection.', 'Cherche d\'abord à corriger, <b>puis</b> passe en mode refus : en mode refus, une ressource déjà existante n\'est pas touchée, mais une balise invalide devient impossible à écrire.', 'En CLI, corrige avec <code>aws ec2 create-tags</code> et <code>az tag update --operation Merge</code>. Attache le SCP avec <code>aws organizations attach-policy</code>, puis lance <code>aws ec2 run-instances</code> sans <code>--tag-specifications</code> pour observer le refus.'],
  solution: cliSolutions[2],
  solutionSteps: ['Balises de répartition des coûts, Stratégie de balises : cocher les 4 clés, Enregistrer la stratégie.', 'Tableau « Ressources non conformes » : tout sélectionner → Appliquer les valeurs suggérées.', 'Choisir le mode Refus, Enregistrer la stratégie.', 'Compute Optimizer → Lancer une instance sans balises : refusée.'],
  solve: (L) => { act(L, 'policy.tags', { required: CL.STD_TAGS.slice(), mode: 'audit' }); api.fixTags(L); act(L, 'policy.tags', { required: CL.STD_TAGS.slice(), mode: 'deny' }); try { act(L, 'vm.create', { name: 'test-01', type: 'gp.medium', acct: 'acc-dev', tags: {} }); } catch (e) { /* refus attendu */ } },
},
// ======================================================================= 3
{ id: 'cloud101-3', n: 3, title: 'Des budgets qui parlent', level: 'Intermédiaire', mins: 20,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); },
  brief: `<p>Les tags sont propres : on peut enfin poser des garde-fous. Karim veut être <b>prévenu avant</b> de dépasser, pas après. Pose les budgets suivants, chacun avec au moins une alerte <b>prévisionnelle</b> et un destinataire.</p><ul><li><code>aurora-billetterie</code> : entre <b>7 000 et 8 500 €</b> (pics de saison, mais pas de chèque en blanc).</li><li>Toute l'organisation : entre <b>19 000 et 24 000 €</b>, avec au moins <b>trois seuils</b> d'alerte.</li><li>Périmètre tag <code>env=dev</code> : <b>2 000 € maximum</b>.</li><li><code>aurora-sandbox</code> : <b>800 € maximum</b>.</li></ul>`,
  objectives: [
    { t: 'Budget aurora-billetterie entre 7 000 et 8 500 € avec une alerte prévisionnelle', c: L => { const b = budOf(L, x => x.scope && x.scope.acct === 'acc-tick'); return !!b && b.amount >= 7000 && b.amount <= 8500 && hasForecast(b); } },
    { t: 'Budget d\'organisation entre 19 000 et 24 000 € avec au moins 3 seuils dont un prévisionnel', c: L => { const b = orgBudget(L); return !!b && b.amount >= 19000 && b.amount <= 24000 && b.alerts.length >= 3 && hasForecast(b); } },
    { t: 'Budget env=dev plafonné à 2 000 € maximum avec alerte prévisionnelle', c: L => { const b = budOf(L, x => x.scope && x.scope.tag && x.scope.tag.k === 'env' && x.scope.tag.v === 'dev'); return !!b && b.amount <= 2000 && b.amount >= 1000 && hasForecast(b); } },
    { t: 'Budget aurora-sandbox à 800 € maximum avec alerte prévisionnelle', c: L => { const b = budOf(L, x => x.scope && x.scope.acct === 'acc-sbx'); return !!b && b.amount <= 800 && b.amount >= 300 && hasForecast(b); } },
    { t: 'Au moins une alerte est déjà déclenchée par la trajectoire (le budget sandbox mord)', c: L => L.d.budgets.some(b => CL.budgetStatus(L, b).fired.length > 0) },
  ],
  hints: ['Volet de navigation → <b>Budgets</b> → <b>Créer un budget</b> (budget de coûts). À l\'étape « Définir votre budget », l\'<b>Étendue du budget</b> se choisit : toutes les dépenses, compte lié, service ou balise.', 'À l\'étape « Configurer les alertes » : 80 % <b>Réel</b> et 100 % <b>Prévu</b>. Pour l\'organisation, ajoute un seuil à 50 % réel : le troisième.', 'Un budget réel qui alerte à 100 % prévient trop tard ; la <b>prévision</b> alerte tant qu\'on peut encore agir.', 'En CLI, utilise <code>aws budgets create-budget</code> avec un document <code>--budget</code> et <code>--notifications-with-subscribers</code>. La billetterie se sélectionne avec <code>CostFilters.LinkedAccount</code> et la prévision avec <code>NotificationType: FORECASTED</code>.'],
  solution: cliSolutions[3],
  solutionSteps: ['Budgets → Créer un budget : billetterie 7 500 €, étendue « Filtrer par compte lié » aurora-billetterie, seuils 80 % Réel et 100 % Prévu.', 'Budget organisation 21 000 € (toutes les dépenses) : 50 % Réel, 80 % Réel, 100 % Prévu.', 'Budget env=dev 1 800 € (étendue « Filtrer par balise » env = dev), seuil Prévu.', 'Budget sandbox 700 € (compte lié aurora-sandbox), seuil Prévu.'],
  solve: (L) => { bud(L, 'Billetterie mensuel', 7500, { acct: 'acc-tick' }); bud(L, 'Organisation Aurora', 21000, {}, [{ pct: 50, type: 'actual', to: MAILS }, { pct: 80, type: 'actual', to: MAILS }, { pct: 100, type: 'forecast', to: MAILS }]); bud(L, 'Environnements dev', 1800, { tag: { k: 'env', v: 'dev' } }); bud(L, 'Sandbox', 700, { acct: 'acc-sbx' }); },
},
// ======================================================================= 4
{ id: 'cloud101-4', n: 4, title: 'Chasse au gaspillage', level: 'Intermédiaire', mins: 25,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); bud(L, 'Organisation', 21000, {}); mark(L); },
  brief: `<p>Le budget <b>sandbox</b> et le budget <b>dev</b> sonnent déjà. Thomas a laissé des machines tourner, les volumes de tests ne sont jamais supprimés, personne n'a touché aux instantanés depuis dix mois. Fais le ménage <b>sans toucher à la production</b>.</p><ul><li>Volumes non attachés, instantanés de plus de 180 jours, adresses IPv4 inutilisées.</li><li>Machines de sandbox inactives (CPU p95 &lt; 5 %).</li><li>Environnements dev et test : <b>heures de bureau</b> seulement.</li><li>Gagner au moins <b>2 000 €</b> par mois sans arrêter une seule instance de production.</li></ul>`,
  objectives: [
    { t: 'Plus aucun volume non attaché', c: L => !L.d.res.some(r => r.type === 'disk' && !r.attach) },
    { t: 'Plus aucun instantané de plus de 180 jours', c: L => !L.d.res.some(r => r.type === 'snap' && r.ageDays > 180) },
    { t: 'Plus aucune adresse IPv4 publique inutilisée', c: L => !L.d.res.some(r => r.type === 'ip' && !r.attach) },
    { t: 'Aucune instance de sandbox inactive ne tourne encore', c: L => !vmsOf(L, r => r.acct === 'acc-sbx' && r.state === 'running' && r.cpuP95 < 5).length },
    { t: 'Les environnements de développement et de test sont planifiés (heures de bureau)', c: L => !vmsOf(L, r => r.acct === 'acc-dev' && r.state === 'running' && !r.sched).length && L.d.res.filter(r => r.type === 'db' && r.acct === 'acc-dev').every(r => r.sched === 'office') },
    { t: 'La production est intacte (toutes les instances prod tournent)', c: L => prodIntact(L) },
    { t: 'La facture mensuelle prévue a baissé d\'au moins 2 000 €', c: L => saved(L) >= 2000 },
  ],
  hints: ['<b>Cost Optimization Hub</b> trie les opportunités par économie. Les types « Volume orphelin », « Instantané ancien », « IP inutilisée » sont sans risque : clique la tuile, sélectionne tout, puis « Appliquer la sélection ».', 'Les machines de sandbox à UC p95 &lt; 5 % relèvent de « Ressource inactive ». Stoppe-les : le disque reste facturé, mais pas le calcul.', 'Pour le développement : type « Planification ». Pense aussi à la base <code>db-dev</code>. Les VM de dev sont dans l\'abonnement Azure aurora-dev : le portail Azure propose la même action (Ressources → Planifier l\'arrêt automatique).', 'Terminal : repère les volumes AWS avec <code>aws ec2 describe-volumes --filters Name=status,Values=available</code> et les disques Azure avec <code>az disk list --query &quot;[?diskState==\'Unattached\']&quot;</code>. Relis les cibles avant de les supprimer. Applique le planning partagé avec la commande FinOps <code>cloud advisor apply --kind schedule --yes</code>.'],
  solution: cliSolutions[4],
  solutionSteps: ['Cost Optimization Hub : tuile « Volume orphelin », tout sélectionner, Appliquer la sélection.', 'Idem pour « Instantané ancien » et « IP inutilisée ».', 'Appliquer « Ressource inactive » (sandbox).', 'Appliquer « Planification » (dev et test, base incluse).'],
  solve: L => B.clean(L),
},
// ======================================================================= 5
{ id: 'cloud101-5', n: 5, title: 'Taille juste, prix juste', level: 'Intermédiaire', mins: 25,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); B.clean(L); bud(L, 'Organisation', 21000, {}); mark(L); },
  brief: `<p>Le ménage est fait, reste le <b>surdimensionnement</b>. Les instances ont été choisies « pour être tranquille ». Le p95 mesuré sur 14 jours dit autre chose. Mais attention : une instance mal réduite est une panne, pas une économie.</p><ul><li>Redimensionne ce qui est réellement surdimensionné (CPU p95 &lt; 70 % et mémoire p95 &lt; 75 % <b>après</b> réduction).</li><li><code>dwh-01</code> semble inactive côté CPU : regarde sa <b>mémoire</b> avant de décider.</li><li>Les <b>lots sans état</b> (<code>workload=batch</code>) tolèrent le Spot ; rien d'autre.</li><li>Économie visée : <b>1 500 €</b> par mois de plus.</li></ul>`,
  objectives: [
    { t: 'Plus aucune instance surdimensionnée (recommandation de redimensionnement épuisée)', c: L => !vmsOf(L, r => r.state === 'running' && CL.rsTarget(r)).length },
    { t: 'Aucune instance n\'a été réduite au point de dépasser les seuils (70 % CPU, 75 % mémoire)', c: L => L.ev.some(e => e.n === 'vm_resize') && !L.ev.some(e => e.n === 'vm_resize' && !e.fits) },
    { t: 'dwh-01 (limitée par la mémoire) n\'a pas été réduite', c: L => { const r = api.res(L, 'dwh-01'); return !!r && r.size === 'mem.2xlarge'; } },
    { t: 'Tous les lots sans état (workload=batch) tournent en Spot', c: L => vmsOf(L, r => r.tags.workload === 'batch').every(r => r.pricing === 'spot') && vmsOf(L, r => r.tags.workload === 'batch').length > 0 },
    { t: 'Aucune instance avec état (stateful) n\'est en Spot', c: L => !vmsOf(L, r => r.stateful && r.pricing === 'spot').length },
    { t: 'La facture mensuelle prévue a baissé d\'au moins 1 500 € supplémentaires', c: L => saved(L) >= 1500 },
  ],
  hints: ['<b>Compute Optimizer</b> donne un résultat par instance (Surprovisionnée, Optimisée) et le type recommandé ; la fiche d\'une instance montre l\'utilisation sur 14 jours. Seuils : 70 % d\'UC et 75 % de mémoire au p95.', '<code>dwh-01</code> : UC p95 16 % mais mémoire p95 83 %. Réduire la taille mémoire la ferait swapper : l\'économie serait une panne. Laisse-la.', 'Le Spot se justifie pour <code>etl-01/02</code> et <code>tick-worker-*</code> (<code>workload=batch</code>, sans état). Jamais pour AD, bases ou <code>dwh-01</code>.', 'Compare <code>aws compute-optimizer get-ec2-instance-recommendations</code> et <code>az advisor recommendation list --category Cost</code>. Arrête l’instance EC2 avant <code>modify-instance-attribute --instance-type</code> et redémarre-la après. Côté Azure, pratique <code>az vm deallocate</code>, <code>az vm resize --size</code>, puis <code>az vm start</code>. Le passage en Spot utilise le redéploiement simulé par la console AWS (Compute Optimizer, « Passer en Spot »).'],
  solution: cliSolutions[5],
  solutionSteps: ['Compute Optimizer : ouvrir dwh-01, constater la mémoire à 83 % au p95, la laisser.', 'Cost Optimization Hub : tuile « Redimensionnement », appliquer la sélection.', 'Passer les lots sans état (workload=batch) en Spot, risque moyen accepté en connaissance de cause.'],
  solve: L => B.right(L),
},
// ======================================================================= 6
{ id: 'cloud101-6', n: 6, title: 'Engagements sans regret', level: 'Avancé', mins: 30,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); B.clean(L); B.right(L); bud(L, 'Organisation', 21000, {}); mark(L); },
  brief: `<p>La charge est propre et dimensionnée juste : c'est le moment, et seulement maintenant, d'acheter de l'engagement. Karim pose les règles : <b>on ne s'engage que sur le socle stable</b>, un an maximum tant que l'architecture bouge, et pas plus de <b>6 000 €</b> de cash immédiat.</p><ul><li>Couvre entre <b>80 % et 102 %</b> du socle stable détecté (équivalent tarif à la demande).</li><li>Chaque engagement doit être utilisé à <b>95 %</b> au moins.</li><li>Économie nette d'au moins <b>350 €</b> par mois.</li><li>Rien sur les instances à pics de la billetterie ni sur le dev : elles ne font pas partie du socle.</li></ul>`,
  objectives: [
    { t: 'Les engagements couvrent entre 80 % et 102 % du socle stable (équivalent à la demande)', c: L => { const s = api.steady(L).hourly; const c = committedOD(L); return s > 0 && c >= 0.8 * s && c <= 1.02 * s; } },
    { t: 'Chaque engagement est utilisé à 95 % au moins', c: L => { const st = CL.costs(L).stat; const all = st.ri.concat(st.sp); return all.length > 0 && all.every(x => x.util >= 0.95); } },
    { t: 'Économie nette des engagements d\'au moins 350 € par mois', c: L => CL.costs(L).stat.saved >= 350 },
    { t: 'Tous les engagements sont limités à 1 an', c: L => L.d.commits.length > 0 && L.d.commits.every(c => c.term === 1) },
    { t: 'Cash immédiat inférieur ou égal à 6 000 €', c: L => L.d.commits.length > 0 && upfront(L) <= 6000 },
  ],
  hints: ['<b>Savings Plans et réservations</b> affiche la « base stable » : instances 24 h/24 hors Spot, pics, dev et lots. C\'est elle, et elle seule, qu\'on couvre.', 'Utilise l\'<b>Analyseur d\'achat</b> : l\'utilisation doit rester ≥ 95 %. Un engagement trop gros fait payer du vide.', 'Réservation = remise maximale sur un type précis ; Savings Plan = souplesse. Pour un socle qui ne bouge pas, des réservations 1 an <b>sans avance</b> suffisent.', 'Compare <code>aws savingsplans describe-savings-plans</code> et <code>az reservations reservation-order list</code>. Pour une réservation EC2, repère l’identifiant avec <code>aws ec2 describe-reserved-instances-offerings</code>, puis achète la quantité requise avec <code>purchase-reserved-instances-offering</code> dans la région de l’offre.'],
  solution: cliSolutions[6],
  solutionSteps: ['Savings Plans et réservations : lire la base stable détectée.', 'Pour chaque type recommandé : Analyser, puis acheter des instances réservées 1 an sans paiement initial.', 'Vérifier l\'utilisation (100 %) et l\'économie nette.'],
  solve: L => B.commit(L),
},
// ======================================================================= 7
{ id: 'cloud101-7', n: 7, title: 'La landing zone d\'Aurora', level: 'Avancé', mins: 30,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); B.clean(L); L.d.budgets.length = 0; mark(L); },
  brief: `<p>L'audit interne a listé ce qui manque au socle : <b>un compte de sécurité</b>, des budgets partout, des régions hors Europe, un compartiment exposé publiquement, aucune MFA obligatoire, des bacs à sable immortels, un journal d'audit conservé 90 jours. À toi de poser les garde-fous.</p><ul><li>Créer <code>aurora-security</code> (rôle <code>security</code>).</li><li>Un budget par compte de charge de travail.</li><li>Régions limitées à l'UE et au cloud souverain, rien en <code>us-east-1</code> (migrer ou supprimer), données personnelles en UE.</li><li>Blocage de l'accès public ; MFA ; déploiement par IaC ; bac à sable ≤ 14 jours ; audit ≥ 365 jours et verrouillé.</li><li>En terminal, configure aussi la transition des artefacts internes vers S3 Standard-IA après 30 jours.</li></ul>`,
  objectives: [
    { t: 'Un compte de rôle security existe (journalisation et sécurité séparées des charges)', c: L => L.d.accounts.some(a => a.env === 'security') },
    { t: 'Chaque compte de charge de travail a son budget', c: L => CL.controls(L).find(x => x.id === 'budget').ok },
    { t: 'Régions limitées à l\'UE et au souverain, et plus aucune ressource hors périmètre ni donnée personnelle hors UE', c: L => CL.controls(L).find(x => x.id === 'regions').ok && !CL.placement(L).some(p => p.kind === 'eu' || p.kind === 'region') },
    { t: 'L\'accès public au stockage est bloqué et plus aucun compartiment non public n\'est exposé', c: L => CL.controls(L).find(x => x.id === 'public').ok },
    { t: 'MFA obligatoire et déploiement par infrastructure as code', c: L => L.d.gov.mfa && L.d.gov.iac },
    { t: 'Bac à sable limité à 14 jours et journal d\'audit conservé 365 jours, verrouillé', c: L => L.d.gov.sbxTtl > 0 && L.d.gov.sbxTtl <= 14 && CL.controls(L).find(x => x.id === 'audit').ok && L.d.gov.auditMin },
  ],
  hints: ['<b>Control Tower → Contrôles</b> liste les 10 contrôles et ce qui reste à faire. Le compte de sécurité se crée dans l\'onglet <b>Comptes</b>.', 'Retirer <code>us-east-1</code> n\'efface rien : l\'onglet <b>Régions et données</b> liste les écarts. La VM <code>sbx-gpu-essai</code> n\'a plus de raison d\'être ; l\'export billetterie contient des données personnelles : il doit revenir en UE.', 'Avant de verrouiller l\'audit, porte sa rétention à 365 jours : une règle ne peut pas être verrouillée si elle est déjà violée.', 'Utilise <code>az consumption budget create</code> pour l’abonnement dev, <code>aws logs put-retention-policy</code> pour l’audit et <code>aws s3api put-public-access-block</code> pour les artefacts internes. Contrôle les garde-fous transverses dans la console AWS (Control Tower) ou avec <code>cloud gov check</code>. Le budget de l\'abonnement Azure peut aussi se créer dans le portail Azure (Budgets → Ajouter).'],
  solution: cliSolutions[7],
  solutionSteps: ['Créer le compte aurora-security.', 'Créer un budget sur chacun des six comptes de charge.', 'Terminer sbx-gpu-essai, limiter les régions, rapatrier l\'export billetterie en UE.', 'Bloquer l\'accès public (et rendre privé aurora-dev-artefacts), exiger MFA et IaC.', 'Bac à sable 14 jours ; audit à 365 jours puis verrouillé.'],
  solve: L => B.gov(L),
},
// ======================================================================= 8
{ id: 'cloud101-8', n: 8, title: 'Le choix de Karim', level: 'Avancé', mins: 40,
  routers: { 'adm-ql01': {} }, consoles: ['finops'], firstWindow: 'c:finops',
  setup: L => { B.tags(L); B.gov(L); L.d.budgets.length = 0; act(L, 'gov.regions', { regions: ['eu-west-3', 'eu-west-1', 'eu-central-1'] }); const f = a => ({ name: a.name + ' — budget', id: a.id }); bud(L, 'Organisation', 18000, {}); bud(L, 'Billetterie', 5500, { acct: 'acc-tick' }); bud(L, 'Prod', 5200, { acct: 'acc-prod' }); bud(L, 'Data', 2200, { acct: 'acc-data' }); bud(L, 'Dev', 1600, { acct: 'acc-dev' }); bud(L, 'Sandbox', 500, { acct: 'acc-sbx' }); bud(L, 'Sécurité', 300, { acct: L.d.accounts.find(a => a.env === 'security').id }); mark(L); },
  brief: `<p>Jeudi, Karim présente au comité de direction. Il veut <b>un dossier sans faille</b> : la facture sous contrôle, le coût par billet sous le seuil, les données au bon endroit, la décision cloud ou sur site argumentée, la sortie possible. Tu as tout vu dans ce cours : c'est un <b>audit complet sous contrainte</b>.</p><ul><li>Aucun budget en <b>dépassement prévu</b> (six budgets serrés sont posés).</li><li>Billetterie : coût pour 1 000 billets <b>≤ 12,00 €</b> sans toucher aux volumes saisis.</li><li>Rapport de <b>showback</b> publié par cost-center, moins de 3 % non alloué.</li><li>Données : plus aucune ressource mal placée (la paie va en région souveraine).</li><li>TCO : hypothèse de couverture d'engagement ≥ 0,6 et stratégie retenue = la moins chère.</li><li>Réversibilité : 5 critères sur 6 au moins. Garde-fous 10/10. Production intacte.</li></ul>`,
  objectives: [
    { t: 'Plus aucun budget en dépassement prévu', c: L => L.d.budgets.length >= 5 && L.d.budgets.every(b => CL.budgetStatus(L, b).fc <= b.amount) },
    { t: 'Billetterie : coût inférieur ou égal à 12,00 € pour 1 000 billets (volumes inchangés)', c: L => L.d.kpi.tickets === 412000 && CL.unit(L).per1000 <= 12 },
    { t: 'Rapport de showback publié par cost-center avec moins de 3 % non alloué', c: L => !!L.d.report && L.d.report.key === 'cost-center' && L.d.report.unalloc < 0.03 && CL.allocate(L).unallocRatio < 0.03 },
    { t: 'Plus aucune ressource mal placée (région, données personnelles, données sensibles)', c: L => CL.placement(L).length === 0 },
    { t: 'Décision TCO enregistrée = stratégie la moins chère, avec couverture d\'engagement ≥ 0,6', c: L => L.d.tco.cover >= 0.6 && L.d.tco.decision === CL.tco(L).best },
    { t: 'Réversibilité : au moins 5 critères sur 6 et garde-fous 10/10', c: L => CL.EXIT.filter(e => L.d.exit[e[0]]).length >= 5 && CL.controls(L).every(c => c.ok) },
    { t: 'La production est intacte (toutes les instances prod tournent)', c: L => prodIntact(L) },
  ],
  hints: ['Commence par la facture : <b>Cost Optimization Hub</b> donne ~7 500 € d\'économies. Le gros du coût billetterie : lots en Spot, journaux en debug, QA 24 h/24, base stable en réservation.', 'Le coût unitaire se joue sur trois leviers : niveau de journalisation, Spot, engagements sur la base stable (<code>tick-web-01..04</code> tournent 24 h/24). Les instances à pics restent à la demande.', 'Placement : activer <code>fr-sov-1</code> dans les régions autorisées avant de déplacer <code>aurora-rh-paie</code>. Le TCO se décide <b>après</b> avoir saisi la couverture réelle.', 'Réversibilité et contrôles : Control Tower → onglet Réversibilité. Publie le rapport de showback (Catégories de coûts) seulement quand le non catégorisé est sous 3 %.'],
  solutionSteps: ['Cost Optimization Hub : appliquer les opportunités à faible risque, puis passer les lots en Spot.', 'Acheter les réservations 1 an sur le socle stable (y compris tick-web-01..04).', 'Autoriser fr-sov-1 et déplacer aurora-rh-paie ; vérifier le placement.', 'TCO : couverture 0,7, retenir la stratégie la moins chère.', 'Cocher 5 critères de réversibilité, publier le rapport de showback.'],
  solve: L => { B.clean(L); B.right(L); applyKind(L, 'loglevel'); applyKind(L, 'logret'); applyKind(L, 'tier'); applyKind(L, 'cdn'); B.commit(L); act(L, 'gov.regions', { regions: ['eu-west-3', 'eu-west-1', 'eu-central-1', 'fr-sov-1'] }); act(L, 'res.move', { id: L.d.res.find(r => r.name === 'aurora-rh-paie').id, region: 'fr-sov-1' }); act(L, 'tco.set', { key: 'cover', value: 0.7 }); act(L, 'tco.decide', { strategy: CL.tco(L).best }); for (const k of ['formats', 'backup', 'iac', 'contract', 'egress']) act(L, 'exit.set', { key: k, value: true }); act(L, 'alloc.set', { key: 'cost-center', mode: 'showback', shared: 'proportional' }); act(L, 'report.publish', {}); },
},
];
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
