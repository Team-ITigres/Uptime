/* Uptime · Terraform — les 8 missions (G.LABS). Chaque mission se résout entièrement au terminal adm-ql01 (champ `solution`,
   rejoué tel quel par ENGINE.exec) ; la console Atelier (éditeur .tf, plan, état, backend, cloud) partage le même état L.
   Les objectifs lisent l'état réel : objets AWS simulés, état Terraform (local ou S3), fichiers, dépôt git. */
(function (G) {
'use strict';
const TF = G.TF; const H = TF.HOME; const I = H + '/infra';
const RT = 'adm-ql01';
const tfv = (o = {}) => `terraform {
  required_version = ">= 1.10"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }${o.random ? `
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }` : ''}
  }
}

provider "aws" {
  region = "eu-west-3"${o.tags ? `

  default_tags {
    tags = {
${Object.entries(o.tags).map(([k, v]) => `      ${k.padEnd(Math.max(...Object.keys(o.tags).map(x => x.length)))} = "${v}"`).join('\n')}
    }
  }` : ''}
}
`;
const W = (L, p, c) => TF.write(L, p, c);
// Relecture de la solution dans un terminal neuf (utilisée par solve : mêmes commandes réelles que l'apprenant)
const ENG = G.ENGINE; // référence gardée : G.ENGINE change quand un autre cours se charge
function replay(lab) { return (L) => { const E = ENG; for (const r of (lab.solOrder || Object.keys(lab.solution))) { const S = E.session(L, r); for (const ln of String(lab.solution[r]).split('\n')) E.exec(S, ln); } }; }
const A = TF.api;
const tagged = (o, k, v) => !!(o && o.tags_all && o.tags_all[k] === v);
const instAt = (L, dir, addr, ws) => A.inst(L, dir, addr, ws);
const ev = (L, n, f) => A.ev(L, n, f);

// ===================================================================== réseau de base partagé (VPC + sous-réseau) pour les missions 3, 5, 7
const NET = (cidr, name) => `resource "aws_vpc" "main" {
  cidr_block           = "${cidr}.0.0/16"
  enable_dns_hostnames = true

  tags = {
    Name = "${name}"
  }
}

resource "aws_subnet" "app" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "${cidr}.1.0/24"
  availability_zone = "eu-west-3a"

  tags = {
    Name = "${name}-app-a"
  }
}
`;
const AMI = 'ami-0c1f3a9e7d42b5168';

const LABS = [
// ===================================================================== 1
{
  id: 'terraform-1', n: 1, title: 'Premier socle : le compartiment des artefacts', level: 'Fondation', mins: 20,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/artefacts', route: 'files',
  setup(L) { W(L, I + '/artefacts/README.md', `# Ticket INFRA-412 — Compartiment des artefacts\n\nDemandeur : Karim (DSI)\n\nLes binaires de la billetterie et les exports de build doivent être stockés\ndans un compartiment S3 dédié, créé et décrit en Terraform (fini la console) :\n\n- nom : aurora-sport-artefacts (région eu-west-3, Paris)\n- versionnement activé (on doit pouvoir revenir à une version précédente)\n- aucun accès public, sous aucun prétexte\n- étiquettes communes : Projet = artefacts, Gere_par = terraform\n\nContrainte : fournisseur hashicorp/aws en version 6.x, Terraform >= 1.10.\n`); },
  brief: `<p>Karim veut un compartiment S3 pour les artefacts de build, <b>décrit en code</b> et non plus cliqué dans la console. Le répertoire <code>~/infra/artefacts</code> ne contient que le ticket (<code>cat README.md</code>).</p>
<ul><li>Écris <code>versions.tf</code> (contraintes de version, fournisseur <code>aws</code> en <code>eu-west-3</code>, <code>default_tags</code>) et <code>main.tf</code> (compartiment, versionnement, blocage de l'accès public).</li>
<li>Déroule le cycle complet : <code>terraform init</code>, <code>fmt</code>, <code>validate</code>, <code>plan -out</code>, puis <code>apply</code> du plan enregistré.</li></ul>
<p>Écris les fichiers avec l'éditeur de la console <b>Atelier</b> ou directement au terminal avec <code>cat &gt; fichier &lt;&lt;'EOF'</code>.</p>`,
  objectives: [
    { t: 'Le fichier de verrouillage .terraform.lock.hcl fixe hashicorp/aws en version 6.x', c: L => /^6\./.test((A.lock(L, I + '/artefacts')['hashicorp/aws'] || {}).version || '') },
    { t: 'Le compartiment aurora-sport-artefacts existe et porte les étiquettes Projet = artefacts et Gere_par = terraform', c: L => { const b = A.bucket(L, 'aurora-sport-artefacts'); return tagged(b, 'Projet', 'artefacts') && tagged(b, 'Gere_par', 'terraform'); } },
    { t: 'Le versionnement du compartiment est activé (Enabled)', c: L => A.versioning(L, 'aurora-sport-artefacts') === 'Enabled' },
    { t: 'Les quatre protections d\'accès public sont actives', c: L => { const p = A.pab(L, 'aurora-sport-artefacts'); return !!p && p.block_public_acls && p.block_public_policy && p.ignore_public_acls && p.restrict_public_buckets; } },
    { t: 'L\'état contient les trois ressources et un nouveau plan ne propose aucun changement', c: L => A.state(L, I + '/artefacts').length === 3 && A.clean(L, I + '/artefacts') },
    { t: 'Le code est valide et au format canonique (terraform fmt -check passerait)', c: L => A.valid(L, I + '/artefacts') && A.fmtOk(L, I + '/artefacts') && A.state(L, I + '/artefacts').length > 0 },
  ],
  hints: [
    'Commence par lire le ticket : <code>cat README.md</code>. Un projet Terraform se compose d\'un bloc <code>terraform { required_providers { … } }</code>, d\'un bloc <code>provider "aws"</code> et de blocs <code>resource</code>.',
    'Depuis la version 4 du fournisseur AWS, le versionnement et le blocage public sont des ressources séparées : <code>aws_s3_bucket_versioning</code> (bloc <code>versioning_configuration { status = "Enabled" }</code>) et <code>aws_s3_bucket_public_access_block</code> (quatre booléens à <code>true</code> : <code>block_public_acls</code>, <code>block_public_policy</code>, <code>ignore_public_acls</code>, <code>restrict_public_buckets</code>, plus <code>bucket</code>).',
    'Les étiquettes communes se posent une fois dans le fournisseur : <code>default_tags { tags = { Projet = "artefacts", Gere_par = "terraform" } }</code>. Référence le compartiment avec <code>aws_s3_bucket.artefacts.id</code>.',
    'Enchaîne <code>terraform init</code>, <code>terraform fmt</code>, <code>terraform validate</code>, <code>terraform plan -out=tfplan</code> puis <code>terraform apply tfplan</code>. Termine par <code>terraform plan</code> : il doit répondre « No changes ».',
  ],
  solution: { [RT]: `cat README.md
cat > versions.tf <<'EOF'
terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = {
      source = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "eu-west-3"
  default_tags {
    tags = {
      Projet = "artefacts"
      Gere_par = "terraform"
    }
  }
}
EOF
cat > main.tf <<'EOF'
resource "aws_s3_bucket" "artefacts" {
  bucket = "aurora-sport-artefacts"
}

resource "aws_s3_bucket_versioning" "artefacts" {
  bucket = aws_s3_bucket.artefacts.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "artefacts" {
  bucket                  = aws_s3_bucket.artefacts.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
EOF
terraform init
terraform fmt
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
terraform state list
terraform plan` },
  solutionSteps: ['Lire le ticket (README.md) et créer versions.tf : required_version, fournisseur hashicorp/aws ~> 6.0, région eu-west-3 et default_tags.', 'Créer main.tf : aws_s3_bucket, aws_s3_bucket_versioning (Enabled) et aws_s3_bucket_public_access_block (quatre booléens à true).', 'terraform init (installe le fournisseur et crée .terraform.lock.hcl), terraform fmt, terraform validate.', 'terraform plan -out=tfplan, relire les 3 créations, puis terraform apply tfplan ; un dernier terraform plan doit afficher « No changes ».'],
},
// ===================================================================== 2
{
  id: 'terraform-2', n: 2, title: 'Le réseau de la billetterie : variables, for_each et sorties', level: 'Fondation', mins: 25,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/reseau', route: 'files',
  setup(L) { W(L, I + '/reseau/versions.tf', tfv({ tags: { Projet: 'billetterie', Gere_par: 'terraform' } })); W(L, I + '/reseau/README.md', `# Réseau de la billetterie\n\nSofiane a besoin d'un VPC dédié pour la nouvelle billetterie du stade.\n\n- VPC 10.40.0.0/16, nommé vpc-billetterie-<env>\n- deux sous-réseaux applicatifs, un par zone de disponibilité :\n    a -> 10.40.1.0/24 (eu-west-3a)\n    b -> 10.40.2.0/24 (eu-west-3b)\n- l'environnement (prod ou staging, rien d'autre) doit être une variable\n- exposer en sortie l'identifiant du VPC et ceux des sous-réseaux (pour l'équipe applicative)\n`); TF.init(L, I + '/reseau', {}); },
  brief: `<p>Sofiane prépare la nouvelle billetterie du stade : il lui faut un <b>VPC</b> et <b>deux sous-réseaux</b>, un par zone. Le fichier <code>versions.tf</code> est prêt et initialisé ; à toi d'écrire un code <b>paramétré</b>, pas un copier-coller.</p>
<ul><li><code>variables.tf</code> : une variable <code>env</code> validée (prod ou staging), et une variable <code>subnets</code> de type <code>map(string)</code>.</li>
<li><code>terraform.tfvars</code> fixe <code>env = "prod"</code> ; <code>main.tf</code> crée le VPC et les sous-réseaux avec <code>for_each</code>.</li>
<li><code>outputs.tf</code> publie <code>vpc_id</code> et <code>subnet_ids</code>.</li></ul>`,
  objectives: [
    { t: 'Le VPC 10.40.0.0/16 existe et s\'appelle vpc-billetterie-prod', c: L => A.cloud(L, 'aws_vpc').some(v => v.cidr_block === '10.40.0.0/16' && tagged(v, 'Name', 'vpc-billetterie-prod')) },
    { t: 'Deux sous-réseaux 10.40.1.0/24 (eu-west-3a) et 10.40.2.0/24 (eu-west-3b) dans ce VPC', c: L => { const v = A.cloud(L, 'aws_vpc').find(x => x.cidr_block === '10.40.0.0/16'); const s = A.cloud(L, 'aws_subnet').filter(x => v && x.vpc_id === v.id); return s.some(x => x.cidr_block === '10.40.1.0/24' && x.availability_zone === 'eu-west-3a') && s.some(x => x.cidr_block === '10.40.2.0/24' && x.availability_zone === 'eu-west-3b'); } },
    { t: 'Les sous-réseaux sont gérés par for_each : aws_subnet.app["a"] et aws_subnet.app["b"] dans l\'état', c: L => !!instAt(L, I + '/reseau', 'aws_subnet.app["a"]') && !!instAt(L, I + '/reseau', 'aws_subnet.app["b"]') },
    { t: 'La variable env porte un bloc validation et terraform.tfvars la fixe à "prod"', c: L => { const m = A.mod(L, I + '/reseau'); return !!(m.variables.env && m.variables.env.validations.length) && A.has(L, I + '/reseau/terraform.tfvars', /^\s*env\s*=\s*"prod"/m); } },
    { t: 'Les sorties vpc_id et subnet_ids (2 entrées) sont publiées dans l\'état', c: L => { const o = A.outputs(L, I + '/reseau'); const v = A.cloud(L, 'aws_vpc').find(x => x.cidr_block === '10.40.0.0/16'); return !!(o.vpc_id && v && o.vpc_id.value === v.id && o.subnet_ids && Object.keys(o.subnet_ids.value || {}).length === 2); } },
    { t: 'Un nouveau plan ne propose aucun changement', c: L => A.state(L, I + '/reseau').length === 3 && A.clean(L, I + '/reseau') },
  ],
  hints: [
    'Une variable se déclare avec <code>variable "env" { type = string }</code> ; un bloc <code>validation { condition = contains(["prod", "staging"], var.env) error_message = "…" }</code> refuse toute autre valeur dès le plan.',
    'Pour les sous-réseaux : <code>variable "subnets" { type = map(string) default = { a = "10.40.1.0/24", b = "10.40.2.0/24" } }</code> puis <code>for_each = var.subnets</code> dans la ressource ; <code>each.key</code> vaut « a » ou « b », <code>each.value</code> le CIDR.',
    'La zone se construit par interpolation : <code>availability_zone = "eu-west-3${each.key}"</code>. Le nom du VPC : <code>Name = "vpc-billetterie-${var.env}"</code>.',
    'Sorties : <code>output "vpc_id" { value = aws_vpc.main.id }</code> et <code>output "subnet_ids" { value = { for k, s in aws_subnet.app : k => s.id } }</code>. Puis <code>terraform plan</code>, <code>terraform apply -auto-approve</code> et <code>terraform output</code>.',
  ],
  solution: { [RT]: `cat README.md
cat > variables.tf <<'EOF'
variable "env" {
  description = "Environnement : prod ou staging"
  type        = string

  validation {
    condition     = contains(["prod", "staging"], var.env)
    error_message = "L'environnement doit être prod ou staging."
  }
}

variable "subnets" {
  description = "Sous-réseaux applicatifs : zone => CIDR"
  type        = map(string)
  default = {
    a = "10.40.1.0/24"
    b = "10.40.2.0/24"
  }
}
EOF
echo 'env = "prod"' > terraform.tfvars
cat > main.tf <<'EOF'
resource "aws_vpc" "main" {
  cidr_block           = "10.40.0.0/16"
  enable_dns_hostnames = true

  tags = {
    Name = "vpc-billetterie-\${var.env}"
  }
}

resource "aws_subnet" "app" {
  for_each = var.subnets

  vpc_id            = aws_vpc.main.id
  cidr_block        = each.value
  availability_zone = "eu-west-3\${each.key}"

  tags = {
    Name = "billetterie-\${var.env}-\${each.key}"
  }
}
EOF
cat > outputs.tf <<'EOF'
output "vpc_id" {
  value = aws_vpc.main.id
}

output "subnet_ids" {
  value = { for k, s in aws_subnet.app : k => s.id }
}
EOF
terraform fmt
terraform validate
terraform plan -var env=production
terraform plan
terraform apply -auto-approve
terraform output
terraform state list` },
  solutionSteps: ['variables.tf : variable env avec validation contains(["prod", "staging"], var.env) ; variable subnets de type map(string).', 'terraform.tfvars : env = "prod".', 'main.tf : aws_vpc.main (10.40.0.0/16, Name vpc-billetterie-${var.env}) et aws_subnet.app avec for_each = var.subnets.', 'outputs.tf : vpc_id et subnet_ids (expression for). terraform plan puis apply ; terraform output affiche les identifiants.'],
},
// ===================================================================== 3
{
  id: 'terraform-3', n: 3, title: 'Dérive : quelqu\'un a cliqué dans la console', level: 'Intermédiaire', mins: 25,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/web', route: 'cloud',
  setup(L) {
    const d = I + '/web'; W(L, d + '/versions.tf', tfv({ tags: { Projet: 'vitrine', Gere_par: 'terraform' } }));
    W(L, d + '/reseau.tf', NET('10.30', 'vpc-vitrine'));
    W(L, d + '/web.tf', `resource "aws_security_group" "web" {
  name        = "web-vitrine"
  description = "HTTPS public de la vitrine"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.web.id
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
  description       = "HTTPS public"
}

resource "aws_instance" "web" {
  ami                    = "${AMI}"
  instance_type          = "t3.small"
  subnet_id              = aws_subnet.app.id
  vpc_security_group_ids = [aws_security_group.web.id]

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name = "srv-web01"
  }
}

resource "aws_s3_bucket" "logs" {
  bucket = "aurora-sport-web-logs"
}

output "web_sg_id" {
  value = aws_security_group.web.id
}
`);
    TF.boot(L, d); TF.gitInit(L, d, true, 'Vitrine : réseau, serveur web, journaux');
    const inst = A.cloud(L, 'aws_instance')[0]; inst.instance_type = 't3.large'; inst.tags_all = Object.assign({}, inst.tags_all, { DerniereSauvegarde: '2026-12-15T23:00:00Z' });
    delete L.cloud.r.aws_s3_bucket['aurora-sport-web-logs'];
    L.cloud.r.aws_vpc_security_group_ingress_rule['sgr-0b7e41c9d2a35f816'] = { id: 'sgr-0b7e41c9d2a35f816', security_group_rule_id: 'sgr-0b7e41c9d2a35f816', arn: `arn:aws:ec2:eu-west-3:${TF.ACCOUNT}:security-group-rule/sgr-0b7e41c9d2a35f816`, security_group_id: inst.vpc_security_group_ids[0], ip_protocol: 'tcp', from_port: 22, to_port: 22, cidr_ipv4: '0.0.0.0/0', cidr_ipv6: null, referenced_security_group_id: null, description: 'debug hugo temporaire', region: 'eu-west-3', tags: null, tags_all: {} };
    W(L, d + '/INCIDENT.md', `# Main courante — nuit du 15 au 16 décembre\n\n22:40  Hugo (Service Desk) : la vitrine rame, j'ai passé srv-web01 en t3.large dans la console.\n22:55  Hugo : ouvert le SSH (22) depuis partout pour que Thomas puisse regarder, à refermer.\n23:00  Sauvegarde nocturne : l'outil de sauvegarde pose l'étiquette DerniereSauvegarde sur l'instance.\n07:10  Ondalis : « ménage » dans S3, suppression de aurora-sport-web-logs (« vide, inutile »).\n\nDécision de Karim (08:30) : la vitrine revient en t3.small, le SSH ouvert au monde est\ninacceptable, le compartiment de journaux doit exister. L'étiquette de sauvegarde doit rester.\n`);
  },
  brief: `<p>Nuit agitée sur la vitrine : la main courante (<code>cat INCIDENT.md</code>) liste trois modifications faites <b>à la main</b>, hors Terraform. Le code, lui, n'a pas bougé.</p>
<ul><li>Constate la <b>dérive</b> sans rien modifier : <code>terraform plan -refresh-only</code>.</li>
<li>Remets l'infrastructure en conformité avec le code, mais <b>sans</b> arracher l'étiquette posée par l'outil de sauvegarde : c'est une donnée légitime gérée ailleurs.</li>
<li>Une modification est <b>invisible</b> pour Terraform. Trouve-la avec l'AWS CLI et corrige-la.</li></ul>`,
  objectives: [
    { t: 'La dérive a été constatée avec un plan en mode refresh-only', c: L => ev(L, 'plan', e => e.refreshOnly && e.drift > 0) },
    { t: 'srv-web01 est revenue en t3.small', c: L => A.cloud(L, 'aws_instance').some(i => i.tags_all && i.tags_all.Name === 'srv-web01' && i.instance_type === 't3.small') },
    { t: 'L\'étiquette DerniereSauvegarde est conservée, grâce à ignore_changes dans le code', c: L => A.cloud(L, 'aws_instance').some(i => i.tags_all && i.tags_all.DerniereSauvegarde) && A.anyTf(L, I + '/web', /ignore_changes\s*=\s*\[[^\]]*tags\["DerniereSauvegarde"\]/) },
    { t: 'Le compartiment aurora-sport-web-logs existe de nouveau', c: L => !!A.bucket(L, 'aurora-sport-web-logs') },
    { t: 'Plus aucune règle n\'ouvre le port 22 au monde entier sur le groupe web', c: L => { const sg = A.cloud(L, 'aws_security_group').find(g => g.name === 'web-vitrine'); return !!sg && !A.cloud(L, 'aws_vpc_security_group_ingress_rule').some(r => r.security_group_id === sg.id && r.from_port <= 22 && r.to_port >= 22 && r.cidr_ipv4 === '0.0.0.0/0'); } },
    { t: 'Un nouveau plan ne détecte ni dérive ni changement', c: L => A.clean(L, I + '/web') },
  ],
  hints: [
    '<code>terraform plan -refresh-only</code> compare l\'état aux objets réels sans rien proposer de changer : tu y verras le type d\'instance, l\'étiquette ajoutée et le compartiment supprimé.',
    'Pour qu\'une étiquette posée par un autre outil ne soit plus « corrigée » à chaque plan : bloc <code>lifecycle { ignore_changes = [tags["DerniereSauvegarde"]] }</code> dans <code>aws_instance.web</code>.',
    'La règle SSH ouverte par Hugo n\'a jamais été déclarée dans le code : Terraform ne la voit pas. Liste les règles réelles : <code>aws ec2 describe-security-group-rules --filters Name=group-id,Values=$(terraform output -raw web_sg_id)</code> (le shell remplace <code>$(…)</code> par la sortie de la commande qu\'il contient, ici l\'identifiant du groupe).',
    'Supprime-la avec <code>aws ec2 revoke-security-group-ingress --group-id … --security-group-rule-ids sgr-…</code>, puis <code>terraform apply</code> (réponds <code>yes</code>) et vérifie avec un dernier <code>terraform plan</code>.',
  ],
  solution: { [RT]: `cat INCIDENT.md
terraform plan -refresh-only
terraform plan
cat > web.tf <<'EOF'
resource "aws_security_group" "web" {
  name        = "web-vitrine"
  description = "HTTPS public de la vitrine"
  vpc_id      = aws_vpc.main.id
}

resource "aws_vpc_security_group_ingress_rule" "https" {
  security_group_id = aws_security_group.web.id
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
  description       = "HTTPS public"
}

resource "aws_instance" "web" {
  ami                    = "${AMI}"
  instance_type          = "t3.small"
  subnet_id              = aws_subnet.app.id
  vpc_security_group_ids = [aws_security_group.web.id]

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name = "srv-web01"
  }

  lifecycle {
    ignore_changes = [tags["DerniereSauvegarde"]]
  }
}

resource "aws_s3_bucket" "logs" {
  bucket = "aurora-sport-web-logs"
}

output "web_sg_id" {
  value = aws_security_group.web.id
}
EOF
terraform validate
aws ec2 describe-security-group-rules --filters Name=group-id,Values=$(terraform output -raw web_sg_id)
aws ec2 revoke-security-group-ingress --group-id $(terraform output -raw web_sg_id) --security-group-rule-ids sgr-0b7e41c9d2a35f816
terraform apply
yes
terraform plan
git diff --stat` },
  solutionSteps: ['Lire INCIDENT.md puis terraform plan -refresh-only : dérive du type d\'instance, étiquette ajoutée, compartiment supprimé.', 'Ajouter lifecycle { ignore_changes = [tags["DerniereSauvegarde"]] } à aws_instance.web.', 'Repérer la règle SSH hors Terraform (aws ec2 describe-security-group-rules) et la révoquer (aws ec2 revoke-security-group-ingress).', 'terraform apply : retour en t3.small et recréation du compartiment ; terraform plan final sans changement.'],
},
// ===================================================================== 4
{
  id: 'terraform-4', n: 4, title: 'Reprendre l\'existant : importer le legs d\'Ondalis', level: 'Intermédiaire', mins: 25,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/billetterie', route: 'cloud',
  setup(L) {
    const tmp = I + '/.ondalis-tmp'; W(L, tmp + '/versions.tf', tfv());
    W(L, tmp + '/main.tf', `resource "aws_vpc" "legacy" {\n  cidr_block = "10.50.0.0/16"\n  tags = { Name = "vpc-billetterie-legacy" }\n}\nresource "aws_s3_bucket" "x" {\n  bucket = "aurora-billetterie-exports"\n  tags = { Projet = "billetterie", Proprietaire = "ondalis" }\n}\nresource "aws_s3_bucket_versioning" "x" {\n  bucket = aws_s3_bucket.x.id\n  versioning_configuration {\n    status = "Enabled"\n  }\n}\nresource "aws_security_group" "x" {\n  name        = "billetterie-admin"\n  description = "Admin access - ticketing"\n  vpc_id      = aws_vpc.legacy.id\n  tags = { Projet = "billetterie" }\n}\n`);
    TF.boot(L, tmp); TF.FSx.rm(L, tmp);
    const sgT = L.cloud.r.aws_security_group; const sg = Object.values(sgT).find(g => g.name === 'billetterie-admin'); delete sgT[sg.id]; sg.id = 'sg-0d4e7a1b9c36f2e58'; sg.arn = `arn:aws:ec2:eu-west-3:${TF.ACCOUNT}:security-group/${sg.id}`; sgT[sg.id] = sg;
    TF.bucketMeta(L, 'aurora-billetterie-exports').obj['exports/2026-12-14.csv'] = [{ vid: 'v1', body: 'commande;match;montant\n', t: '2026-12-14T23:10:00Z', size: 24 }];
    L.meta = { sg: sg.id };
    const d = I + '/billetterie'; W(L, d + '/versions.tf', tfv()); W(L, d + '/README.md', `# Reprise de la billetterie (fin de contrat Ondalis)\n\nOndalis a créé à la main, il y a deux ans :\n- le compartiment aurora-billetterie-exports (exports comptables, VERSIONNÉ, contient des données !)\n- son versionnement\n- le groupe de sécurité billetterie-admin (sg-0d4e7a1b9c36f2e58)\n\nObjectif : que ces trois objets soient gérés par Terraform, sans les recréer ni\nles modifier. Le code doit refléter exactement l'existant.\n`);
    TF.init(L, d, {});
  },
  brief: `<p>Le contrat d'Ondalis se termine : trois objets de la billetterie ont été créés <b>à la main</b> et ne figurent dans aucun code (<code>cat README.md</code>). Le compartiment contient des exports comptables : le recréer serait une faute grave.</p>
<ul><li>Déclare des blocs <code>import</code> (Terraform ≥ 1.5) pour le compartiment, son versionnement et le groupe de sécurité.</li>
<li>Laisse Terraform <b>générer</b> la configuration correspondante, relis-la, puis applique : le plan doit annoncer des <b>imports</b>, aucune création.</li></ul>`,
  objectives: [
    { t: 'aws_s3_bucket.exports est dans l\'état avec l\'identifiant aurora-billetterie-exports', c: L => { const i = instAt(L, I + '/billetterie', 'aws_s3_bucket.exports'); return !!i && i.attrs.id === 'aurora-billetterie-exports'; } },
    { t: 'aws_s3_bucket_versioning.exports est dans l\'état et le versionnement reste Enabled', c: L => !!instAt(L, I + '/billetterie', 'aws_s3_bucket_versioning.exports') && A.versioning(L, 'aurora-billetterie-exports') === 'Enabled' },
    { t: 'aws_security_group.admin est dans l\'état avec l\'identifiant sg-0d4e7a1b9c36f2e58', c: L => { const i = instAt(L, I + '/billetterie', 'aws_security_group.admin'); return !!i && i.attrs.id === 'sg-0d4e7a1b9c36f2e58'; } },
    { t: 'Rien n\'a été recréé : le groupe garde son identifiant et l\'export comptable est intact', c: L => !!A.obj(L, 'aws_security_group', 'sg-0d4e7a1b9c36f2e58') && !!A.s3obj(L, 'aurora-billetterie-exports', 'exports/2026-12-14.csv') && !!instAt(L, I + '/billetterie', 'aws_s3_bucket.exports') },
    { t: 'Les trois ressources sont décrites dans un fichier .tf du projet', c: L => ['aws_s3_bucket.exports', 'aws_s3_bucket_versioning.exports', 'aws_security_group.admin'].every(k => !!A.mod(L, I + '/billetterie').resources[k]) },
    { t: 'Un nouveau plan ne propose aucun changement', c: L => A.state(L, I + '/billetterie').length === 3 && A.clean(L, I + '/billetterie') },
  ],
  hints: [
    'Un bloc d\'import : <code>import { to = aws_s3_bucket.exports  id = "aurora-billetterie-exports" }</code> (un argument par ligne). L\'identifiant attendu dépend du type : nom du compartiment pour S3, <code>sg-…</code> pour un groupe.',
    'Si tu écrivais simplement un <code>resource "aws_s3_bucket"</code> avec ce nom puis <code>apply</code>, AWS répondrait <code>BucketAlreadyOwnedByYou</code> : on n\'adopte pas un objet en le recréant.',
    '<code>terraform plan -generate-config-out=generated.tf</code> écrit les blocs <code>resource</code> correspondant aux imports dont la configuration manque. Relis le fichier avec <code>cat generated.tf</code>.',
    'Applique ensuite (<code>terraform apply -auto-approve</code>) : « 3 imported, 0 added ». Vérifie avec <code>terraform state list</code> puis <code>terraform plan</code>.',
  ],
  solution: { [RT]: `cat README.md
aws s3 ls
aws ec2 describe-security-groups --group-ids sg-0d4e7a1b9c36f2e58
cat > imports.tf <<'EOF'
import {
  to = aws_s3_bucket.exports
  id = "aurora-billetterie-exports"
}

import {
  to = aws_s3_bucket_versioning.exports
  id = "aurora-billetterie-exports"
}

import {
  to = aws_security_group.admin
  id = "sg-0d4e7a1b9c36f2e58"
}
EOF
terraform plan -generate-config-out=generated.tf
cat generated.tf
terraform validate
terraform apply -auto-approve
terraform state list
terraform state show aws_security_group.admin
terraform plan` },
  solutionSteps: ['Lire le README, vérifier les objets réels (aws s3 ls, aws ec2 describe-security-groups).', 'Écrire imports.tf : trois blocs import (to, id).', 'terraform plan -generate-config-out=generated.tf, relire la configuration générée.', 'terraform apply : 3 imports, aucune création ; terraform plan final sans changement.'],
},
// ===================================================================== 5
{
  id: 'terraform-5', n: 5, title: 'Refactoriser sans rien détruire : module et moved', level: 'Intermédiaire', mins: 30,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/vitrine', route: 'graph',
  setup(L) {
    const d = I + '/vitrine'; W(L, d + '/versions.tf', tfv({ tags: { Projet: 'vitrine', Gere_par: 'terraform' } })); W(L, d + '/reseau.tf', NET('10.31', 'vpc-front'));
    const srv = n => `resource "aws_instance" "${n}" {\n  ami           = "${AMI}"\n  instance_type = "t3.small"\n  subnet_id     = aws_subnet.app.id\n\n  metadata_options {\n    http_tokens = "required"\n  }\n\n  tags = {\n    Name = "srv-${n}"\n    Role = "front"\n  }\n}\n`;
    W(L, d + '/serveurs.tf', srv('web1') + '\n' + srv('web2'));
    TF.boot(L, d); TF.gitInit(L, d, true, 'Front vitrine : deux serveurs');
    L.meta = { web1: instAt(L, d, 'aws_instance.web1').attrs.id, web2: instAt(L, d, 'aws_instance.web2').attrs.id };
  },
  brief: `<p>Le front de la vitrine tourne sur deux serveurs déclarés par copier-coller dans <code>serveurs.tf</code>. Pour la billetterie, il en faudra cinq de plus : il est temps d'en faire un <b>module</b> réutilisable.</p>
<ul><li>Crée le module local <code>modules/serveur</code> (variables, ressource, sortie) et appelle-le avec <code>for_each</code>.</li>
<li>Les deux serveurs sont <b>en production</b> : le plan doit annoncer des <b>déplacements</b>, jamais une destruction. Utilise des blocs <code>moved</code>.</li></ul>`,
  objectives: [
    { t: 'Le module modules/serveur déclare ses variables et une sortie', c: L => { const m = A.mod(L, I + '/vitrine/modules/serveur'); return !!(m.variables.nom && Object.keys(m.outputs).length && Object.keys(m.resources).length); } },
    { t: 'L\'état contient module.web["web1"] et module.web["web2"]', c: L => !!instAt(L, I + '/vitrine', 'module.web["web1"].aws_instance.this') && !!instAt(L, I + '/vitrine', 'module.web["web2"].aws_instance.this') },
    { t: 'Les deux serveurs n\'ont pas été recréés (mêmes identifiants d\'instance)', c: L => { const a = instAt(L, I + '/vitrine', 'module.web["web1"].aws_instance.this'), b = instAt(L, I + '/vitrine', 'module.web["web2"].aws_instance.this'); return !!(a && b && L.meta && a.attrs.id === L.meta.web1 && b.attrs.id === L.meta.web2 && A.obj(L, 'aws_instance', L.meta.web1) && A.obj(L, 'aws_instance', L.meta.web2)); } },
    { t: 'Les blocs moved documentent le refactoring dans le code', c: L => A.mod(L, I + '/vitrine').moved.length >= 2 },
    { t: 'Plus aucune ressource aux anciennes adresses aws_instance.web1 et web2', c: L => !instAt(L, I + '/vitrine', 'aws_instance.web1') && !instAt(L, I + '/vitrine', 'aws_instance.web2') && A.state(L, I + '/vitrine').length >= 4 },
    { t: 'Un nouveau plan ne propose aucun changement', c: L => A.clean(L, I + '/vitrine') && !!instAt(L, I + '/vitrine', 'module.web["web1"].aws_instance.this') },
  ],
  hints: [
    'Un module local est un simple répertoire de fichiers .tf : <code>mkdir -p modules/serveur</code>, puis <code>variables.tf</code> (<code>nom</code>, <code>subnet_id</code>…), <code>main.tf</code> (<code>resource "aws_instance" "this"</code>) et <code>outputs.tf</code>.',
    'Dans la racine : <code>module "web" { source = "./modules/serveur"  for_each = toset(["web1", "web2"])  nom = each.key  subnet_id = aws_subnet.app.id }</code>. Supprime ensuite l\'ancien <code>serveurs.tf</code>.',
    'Sans indication, Terraform voit deux adresses disparaître et deux apparaître : 2 destructions, 2 créations. Le bloc <code>moved { from = aws_instance.web1  to = module.web["web1"].aws_instance.this }</code> lui dit que c\'est le même objet.',
    'Un nouveau module impose <code>terraform init</code>. Le plan doit afficher « has moved to » et <code>Plan: 0 to add, 0 to change, 0 to destroy.</code> avant que tu appliques.',
  ],
  solution: { [RT]: `cat serveurs.tf
terraform state list
mkdir -p modules/serveur
cat > modules/serveur/variables.tf <<'EOF'
variable "nom" {
  description = "Nom court du serveur (web1, web2...)"
  type        = string
}

variable "subnet_id" {
  type = string
}

variable "type" {
  type    = string
  default = "t3.small"
}
EOF
cat > modules/serveur/main.tf <<'EOF'
resource "aws_instance" "this" {
  ami           = "${AMI}"
  instance_type = var.type
  subnet_id     = var.subnet_id

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name = "srv-\${var.nom}"
    Role = "front"
  }
}
EOF
cat > modules/serveur/outputs.tf <<'EOF'
output "id" {
  value = aws_instance.this.id
}
EOF
cat > serveurs.tf <<'EOF'
module "web" {
  source   = "./modules/serveur"
  for_each = toset(["web1", "web2"])

  nom       = each.key
  subnet_id = aws_subnet.app.id
}

moved {
  from = aws_instance.web1
  to   = module.web["web1"].aws_instance.this
}

moved {
  from = aws_instance.web2
  to   = module.web["web2"].aws_instance.this
}
EOF
terraform plan
terraform init
terraform validate
terraform plan
terraform apply -auto-approve
terraform state list
terraform plan
git add -A
git commit -m "Front : module serveur et blocs moved"` },
  solutionSteps: ['Créer modules/serveur (variables.tf, main.tf avec aws_instance.this, outputs.tf).', 'Remplacer serveurs.tf par un appel module "web" avec for_each = toset(["web1", "web2"]).', 'Ajouter deux blocs moved (aws_instance.webN vers module.web["webN"].aws_instance.this).', 'terraform init (installation du module), terraform plan : deux « has moved to », 0 destruction ; terraform apply puis commit.'],
},
// ===================================================================== 6
{
  id: 'terraform-6', n: 6, title: 'État partagé : backend S3 et verrou coincé', level: 'Avancé', mins: 30,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/socle', route: 'backend',
  setup(L) {
    const r = I + '/reseau'; W(L, r + '/versions.tf', tfv({ tags: { Projet: 'billetterie', Gere_par: 'terraform' } }));
    W(L, r + '/backend.tf', `terraform {\n  backend "s3" {\n    bucket       = "aurora-tfstate"\n    key          = "reseau/terraform.tfstate"\n    region       = "eu-west-3"\n    encrypt      = true\n    use_lockfile = true\n  }\n}\n`);
    W(L, r + '/main.tf', NET('10.40', 'vpc-billetterie-prod')); TF.boot(L, r);
    TF.s3.put(L, 'aurora-tfstate', 'reseau/terraform.tfstate.tflock', JSON.stringify({ ID: '6f1d2c3b-8e4a-4f7b-a9d1-3c5e7f9a2b4d', Operation: 'OperationTypeApply', Info: '', Who: 'gitlab-runner@ci-runner-02', Version: TF.TFV, Created: '2026-12-15T18:42:07.512934117Z', Path: 'aurora-tfstate/reseau/terraform.tfstate' }));
    const d = I + '/socle'; W(L, d + '/versions.tf', tfv({ tags: { Projet: 'socle', Gere_par: 'terraform' } }));
    W(L, d + '/main.tf', `resource "aws_s3_bucket" "artefacts" {\n  bucket = "aurora-sport-artefacts"\n}\n\nresource "aws_s3_bucket_versioning" "artefacts" {\n  bucket = aws_s3_bucket.artefacts.id\n\n  versioning_configuration {\n    status = "Enabled"\n  }\n}\n\nresource "aws_s3_bucket_public_access_block" "artefacts" {\n  bucket                  = aws_s3_bucket.artefacts.id\n  block_public_acls       = true\n  block_public_policy     = true\n  ignore_public_acls      = true\n  restrict_public_buckets = true\n}\n\nresource "aws_s3_bucket" "exports" {\n  bucket = "aurora-sport-exports-bi"\n}\n`);
    TF.boot(L, d); TF.gitInit(L, d);
    W(L, d + '/NOTE.md', `# Socle — passage au travail en équipe\n\nL'état de ce projet est encore un fichier local sur adm-ql01 : personne d'autre ne peut\ntravailler dessus et la perte du poste signifierait la perte de l'état.\n\nCible : backend S3 « aurora-tfstate » (versionné, déjà créé au démarrage du compte),\nclé socle/terraform.tfstate, chiffrement, verrouillage natif S3 (use_lockfile).\nPuis : dépôt git propre (.gitignore), premier commit.\n\nPar ailleurs, Sofiane signale que le projet ../reseau est bloqué depuis hier soir :\nle pipeline CI « deploy-reseau » a été tué pendant un apply (runner redémarré).\nIl confirme qu'aucun job n'est en cours (pipeline #4812 annulé, runner vide).\n`);
  },
  brief: `<p>Deux chantiers liés au <b>travail en équipe</b> (<code>cat NOTE.md</code>) :</p>
<ul><li>Le projet <code>~/infra/socle</code> a un état <b>local</b>. Migre-le vers le backend S3 partagé, avec chiffrement et <b>verrouillage natif</b> (<code>use_lockfile</code>), puis nettoie et versionne le dépôt <b>sans</b> jamais committer d'état.</li>
<li>Le projet <code>~/infra/reseau</code> est bloqué par un <b>verrou</b> laissé par un job CI tué. Sofiane a vérifié qu'aucun job ne tourne : libère-le proprement.</li></ul>`,
  objectives: [
    { t: 'socle utilise le backend S3 avec chiffrement et use_lockfile = true', c: L => { const b = A.backend(L, I + '/socle'); return b.type === 's3' && b.cfg.bucket === 'aurora-tfstate' && b.cfg.key === 'socle/terraform.tfstate' && b.cfg.use_lockfile === true && b.cfg.encrypt === true; } },
    { t: 'L\'objet S3 socle/terraform.tfstate contient les quatre ressources', c: L => { const o = A.s3obj(L, 'aurora-tfstate', 'socle/terraform.tfstate'); try { return !!o && TF.instances(JSON.parse(o.body)).length === 4; } catch (e) { return false; } } },
    { t: 'Plus aucun état local exploitable dans ~/infra/socle (ni terraform.tfstate ni sa sauvegarde)', c: L => !TF.FSx.get(L, I + '/socle/terraform.tfstate') && !TF.FSx.get(L, I + '/socle/terraform.tfstate.backup') && !!A.s3obj(L, 'aurora-tfstate', 'socle/terraform.tfstate') },
    { t: 'Le verrou de reseau a été levé par terraform force-unlock (pas en supprimant l\'objet à la main)', c: L => !A.lockHeld(L, I + '/reseau') && ev(L, 'force-unlock', e => e.id === '6f1d2c3b-8e4a-4f7b-a9d1-3c5e7f9a2b4d') && !ev(L, 's3rm', e => /\.tflock$/.test(e.key)) },
    { t: 'Le dépôt socle ignore .terraform/ et les états, et le commit contient backend.tf et .terraform.lock.hcl', c: L => { const g = I + '/socle'; return TF.git.ignored(L, g, '.terraform/providers/x') && TF.git.ignored(L, g, 'terraform.tfstate') && TF.git.ignored(L, g, 'terraform.tfstate.backup') && A.committed(L, g, 'backend.tf') && A.committed(L, g, '.terraform.lock.hcl') && !A.committed(L, g, 'terraform.tfstate'); } },
    { t: 'Les deux projets planifient de nouveau sans erreur ni changement', c: L => A.backend(L, I + '/socle').type === 's3' && !A.lockHeld(L, I + '/reseau') && A.clean(L, I + '/socle') && A.clean(L, I + '/reseau') },
  ],
  hints: [
    'Le backend se déclare dans un bloc <code>terraform { backend "s3" { bucket = "aurora-tfstate"  key = "socle/terraform.tfstate"  region = "eu-west-3"  encrypt = true  use_lockfile = true } }</code>. Les valeurs doivent être littérales : pas de variables dans un backend.',
    'Changer de backend impose <code>terraform init</code> : Terraform propose de copier l\'état existant (« Do you want to copy existing state to the new backend? ») ; réponds <code>yes</code>, vérifie avec <code>aws s3 ls s3://aurora-tfstate/socle/</code>, puis supprime <code>terraform.tfstate</code> et <code>terraform.tfstate.backup</code>.',
    'Côté reseau : <code>cd ../reseau</code> puis <code>terraform plan</code> affiche « Error acquiring the state lock » avec l\'ID, l\'auteur et la date du verrou. Une fois qu\'on sait qu\'aucun processus ne le détient : <code>terraform force-unlock &lt;ID&gt;</code>.',
    'Dépôt : un <code>.gitignore</code> avec <code>.terraform/</code>, <code>*.tfstate</code>, <code>*.tfstate.*</code>, <code>tfplan</code> ; puis <code>git add .</code>, <code>git status</code> (vérifie qu\'aucun état n\'apparaît) et <code>git commit</code>.',
  ],
  solution: { [RT]: `cat NOTE.md
ls -la
cat > backend.tf <<'EOF'
terraform {
  backend "s3" {
    bucket       = "aurora-tfstate"
    key          = "socle/terraform.tfstate"
    region       = "eu-west-3"
    encrypt      = true
    use_lockfile = true
  }
}
EOF
terraform plan
terraform init
yes
aws s3 ls s3://aurora-tfstate/socle/
terraform state list
rm terraform.tfstate terraform.tfstate.backup
terraform plan
cd ../reseau
terraform plan
aws s3 ls s3://aurora-tfstate/reseau/
terraform force-unlock 6f1d2c3b-8e4a-4f7b-a9d1-3c5e7f9a2b4d
yes
terraform plan
cd ../socle
cat > .gitignore <<'EOF'
.terraform/
*.tfstate
*.tfstate.*
tfplan
crash.log
EOF
git status
git add .
git status
git commit -m "Socle : état sur S3 chiffré avec verrou natif"
git log --oneline` },
  solutionSteps: ['Écrire backend.tf (S3, clé socle/terraform.tfstate, encrypt, use_lockfile).', 'terraform init et accepter la copie de l\'état ; vérifier l\'objet dans S3 ; supprimer l\'état local et sa sauvegarde.', 'Dans ../reseau : lire l\'erreur de verrou, confirmer l\'absence de job, terraform force-unlock <ID>.', 'Ajouter .gitignore, git add, vérifier git status (aucun état), git commit.'],
},
// ===================================================================== 7
{
  id: 'terraform-7', n: 7, title: 'Préproduction : espaces de travail', level: 'Avancé', mins: 30,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/app', route: 'backend',
  setup(L) {
    const d = I + '/app'; W(L, d + '/versions.tf', tfv({ tags: { Projet: 'app-billetterie', Gere_par: 'terraform' } }));
    W(L, d + '/backend.tf', `terraform {\n  backend "s3" {\n    bucket       = "aurora-tfstate"\n    key          = "app/terraform.tfstate"\n    region       = "eu-west-3"\n    encrypt      = true\n    use_lockfile = true\n  }\n}\n`);
    W(L, d + '/reseau.tf', NET('10.60', 'vpc-app'));
    W(L, d + '/app.tf', `resource "aws_s3_bucket" "medias" {\n  bucket = "aurora-app-medias-prod"\n}\n\nresource "aws_instance" "app" {\n  ami           = "${AMI}"\n  instance_type = "t3.small"\n  subnet_id     = aws_subnet.app.id\n\n  metadata_options {\n    http_tokens = "required"\n  }\n\n  tags = {\n    Name = "srv-app-prod"\n  }\n}\n`);
    TF.boot(L, d); L.meta = { prod: instAt(L, d, 'aws_instance.app').attrs.id };
    W(L, d + '/DEMANDE.md', `# Préproduction de l'application billetterie\n\nThomas (commercial) veut montrer la nouvelle billetterie à un club partenaire\navant la mise en production. Karim valide une préproduction « staging » :\n- mêmes ressources que la production, mais instance t3.micro (coût)\n- noms suffixés : aurora-app-medias-staging, srv-app-staging\n- la production (espace de travail « default ») ne doit pas bouger d'un octet\n\nLe réseau 10.60.0.0/16 est propre à chaque environnement.\nNe duplique pas le code : un seul répertoire, plusieurs états.\n`);
  },
  brief: `<p>La billetterie a besoin d'une <b>préproduction</b> identique à la production, en plus petit (<code>cat DEMANDE.md</code>). Un seul code, deux états : c'est le rôle des <b>espaces de travail</b> (workspaces) de la CLI.</p>
<ul><li>Rends le code dépendant de <code>terraform.workspace</code> sans changer quoi que ce soit en production (le plan de « default » doit rester vide).</li>
<li>Crée l'espace <code>staging</code>, déploie-le, puis reviens sur <code>default</code>.</li></ul>`,
  objectives: [
    { t: 'L\'espace de travail staging existe (état env:/staging/app/terraform.tfstate dans S3)', c: L => A.ws(L, I + '/app').includes('staging') && !!A.s3obj(L, 'aurora-tfstate', 'env:/staging/app/terraform.tfstate') },
    { t: 'La préproduction tourne : aurora-app-medias-staging et srv-app-staging en t3.micro', c: L => !!A.bucket(L, 'aurora-app-medias-staging') && A.cloud(L, 'aws_instance').some(i => i.tags_all && i.tags_all.Name === 'srv-app-staging' && i.instance_type === 't3.micro') },
    { t: 'La production n\'a pas bougé : même instance srv-app-prod en t3.small, compartiment prod présent', c: L => { const i = L.meta && A.obj(L, 'aws_instance', L.meta.prod); return !!i && i.instance_type === 't3.small' && i.tags_all.Name === 'srv-app-prod' && !!A.bucket(L, 'aurora-app-medias-prod') && A.ws(L, I + '/app').includes('staging'); } },
    { t: 'Le code s\'appuie sur terraform.workspace (un seul répertoire pour les deux environnements)', c: L => A.anyTf(L, I + '/app', /terraform\.workspace/) && !A.anyTf(L, I + '/app', /"aurora-app-medias-(prod|staging)"/) },
    { t: 'L\'espace courant est revenu sur default', c: L => A.wsCur(L, I + '/app') === 'default' && A.ws(L, I + '/app').includes('staging') },
    { t: 'Les deux espaces planifient sans changement', c: L => A.ws(L, I + '/app').includes('staging') && A.clean(L, I + '/app', 'default') && A.clean(L, I + '/app', 'staging') },
  ],
  hints: [
    '<code>terraform.workspace</code> vaut « default » en production. Un local fait la traduction : <code>env = terraform.workspace == "default" ? "prod" : terraform.workspace</code>.',
    'Les tailles par environnement tiennent dans une table : <code>taille = { prod = "t3.small", staging = "t3.micro" }</code>, puis <code>instance_type = local.taille[local.env]</code> et <code>bucket = "aurora-app-medias-${local.env}"</code>.',
    'Avant de créer staging, vérifie que <code>terraform plan</code> en default répond « No changes » : si un nom change en production, ton expression est fausse.',
    '<code>terraform workspace new staging</code>, <code>terraform apply -auto-approve</code>, <code>terraform workspace list</code>, puis <code>terraform workspace select default</code>.',
  ],
  solution: { [RT]: `cat DEMANDE.md
terraform workspace list
cat > locals.tf <<'EOF'
locals {
  env = terraform.workspace == "default" ? "prod" : terraform.workspace

  taille = {
    prod    = "t3.small"
    staging = "t3.micro"
  }
}
EOF
cat > app.tf <<'EOF'
resource "aws_s3_bucket" "medias" {
  bucket = "aurora-app-medias-\${local.env}"
}

resource "aws_instance" "app" {
  ami           = "${AMI}"
  instance_type = local.taille[local.env]
  subnet_id     = aws_subnet.app.id

  metadata_options {
    http_tokens = "required"
  }

  tags = {
    Name = "srv-app-\${local.env}"
  }
}
EOF
terraform fmt
terraform plan
terraform workspace new staging
terraform plan
terraform apply -auto-approve
terraform workspace list
terraform state list
aws s3 ls s3://aurora-tfstate --recursive
terraform workspace select default
terraform workspace show
terraform plan` },
  solutionSteps: ['locals.tf : env dérivé de terraform.workspace et table des tailles.', 'app.tf : noms et type d\'instance calculés depuis local.env ; vérifier que le plan en default est vide.', 'terraform workspace new staging puis terraform apply.', 'terraform workspace select default ; les deux espaces planifient sans changement.'],
},
// ===================================================================== 8
{
  id: 'terraform-8', n: 8, title: 'Revue de changement : la base de la billetterie', level: 'Avancé', mins: 40,
  routers: { [RT]: {} }, consoles: ['atelier'], firstWindow: 't:' + RT, cwd: I + '/billetterie-db', route: 'git',
  setup(L) {
    const d = I + '/billetterie-db'; W(L, d + '/versions.tf', tfv({ random: true, tags: { Projet: 'billetterie', Gere_par: 'terraform' } }));
    W(L, d + '/backend.tf', `terraform {\n  backend "s3" {\n    bucket       = "aurora-tfstate"\n    key          = "billetterie-db/terraform.tfstate"\n    region       = "eu-west-3"\n    encrypt      = true\n    use_lockfile = true\n  }\n}\n`);
    W(L, d + '/.gitignore', '.terraform/\n*.tfstate\n*.tfstate.*\ntfplan\n');
    W(L, d + '/db.tf', `resource "random_password" "db" {\n  length  = 32\n  special = true\n}\n\nresource "aws_db_instance" "main" {\n  identifier          = "billetterie-prod"\n  engine              = "postgres"\n  engine_version      = "17.6"\n  instance_class      = "db.t4g.small"\n  allocated_storage   = 50\n  storage_encrypted   = true\n  username            = "billetterie"\n  password            = random_password.db.result\n  skip_final_snapshot = false\n  final_snapshot_identifier = "billetterie-prod-final"\n}\n`.replace('  final_snapshot_identifier = "billetterie-prod-final"', '  final_snapshot_identifier = "billetterie-prod-final"'));
    W(L, d + '/outputs.tf', `output "db_endpoint" {\n  value = aws_db_instance.main.endpoint\n}\n`);
    TF.boot(L, d); TF.gitInit(L, d, true, 'Base billetterie (PostgreSQL 17)');
    L.meta = { db: instAt(L, d, 'aws_db_instance.main').attrs.id };
    // proposition d'Ondalis, non commitée : renommage brut, identifiant modifié, mot de passe exposé, format négligé
    W(L, d + '/db.tf', `resource "random_password" "db" {\n  length  = 32\n  special = true\n}\n\n# Ondalis : renommage pour la lisibilité + nouvelle classe demandée par Karim\nresource "aws_db_instance" "billetterie" {\n  identifier          = "billetterie-prod-v2"\n  engine              = "postgres"\n  engine_version      = "17.6"\n  instance_class      = "db.t4g.medium"\n  allocated_storage   = 50\n  storage_encrypted   = true\n  username            = "billetterie"\n  password            = random_password.db.result\n  skip_final_snapshot = false\n  final_snapshot_identifier = "billetterie-prod-final"\n}\n`);
    W(L, d + '/outputs.tf', `output "db_endpoint" {\n  value = aws_db_instance.billetterie.endpoint\n}\n\noutput "db_password" {\n    value = random_password.db.result\n}\n`);
    W(L, d + '/REVUE.md', `# Revue de la proposition d'Ondalis — avant le match de samedi\n\nOndalis a modifié db.tf et outputs.tf directement sur adm-ql01 (non commité).\nKarim valide UNIQUEMENT : passage en db.t4g.medium (pic de ventes attendu).\n\nRègles non négociables pour la base de la billetterie :\n- la base ne doit être ni détruite ni recréée (aucune perte de données) ;\n- elle doit être protégée contre la suppression, côté AWS ET côté Terraform ;\n- le mot de passe ne doit jamais s'afficher en clair dans un plan ou une sortie ;\n- le code livré est formaté, valide, appliqué et commité.\n`);
  },
  brief: `<p>Samedi, match à guichets fermés. Ondalis a laissé une modification de la base de la billetterie <b>non commitée</b> (<code>cat REVUE.md</code>, <code>git diff</code>). Elle mélange une demande légitime et plusieurs pièges.</p>
<ul><li>Lis le plan comme un relecteur : repère tout ce qui <b>détruit</b> ou <b>expose</b>.</li>
<li>Garde la montée en <code>db.t4g.medium</code>, protège la base (AWS <b>et</b> Terraform), conserve son adresse dans l'état sans la recréer, masque le mot de passe.</li>
<li>Livre un code formaté, valide, appliqué et commité.</li></ul>`,
  objectives: [
    { t: 'La base est la même instance (même identifiant de ressource) et s\'appelle toujours billetterie-prod', c: L => { const db = L.meta && A.obj(L, 'aws_db_instance', L.meta.db); return !!db && db.identifier === 'billetterie-prod' && A.cloud(L, 'aws_db_instance').length === 1 && !!instAt(L, I + '/billetterie-db', 'aws_db_instance.billetterie'); } },
    { t: 'La montée en db.t4g.medium est acceptée par RDS (classe demandée sur l\'instance)', c: L => { const db = L.meta && A.obj(L, 'aws_db_instance', L.meta.db); return !!db && db.instance_class === 'db.t4g.medium'; } },
    { t: 'Double protection : deletion_protection active dans AWS et prevent_destroy dans le code', c: L => { const db = L.meta && A.obj(L, 'aws_db_instance', L.meta.db); const r = A.mod(L, I + '/billetterie-db').resources['aws_db_instance.billetterie']; return !!db && db.deletion_protection === true && !!r && r.lifecycle.prevent_destroy === true; } },
    { t: 'L\'état suit la base à sa nouvelle adresse aws_db_instance.billetterie (bloc moved)', c: L => !!instAt(L, I + '/billetterie-db', 'aws_db_instance.billetterie') && !instAt(L, I + '/billetterie-db', 'aws_db_instance.main') && A.mod(L, I + '/billetterie-db').moved.length > 0 },
    { t: 'La sortie db_password existe et est marquée sensible', c: L => { const o = A.outputs(L, I + '/billetterie-db').db_password; return !!o && o.sensitive === true; } },
    { t: 'Le code est formaté et un nouveau plan ne propose aucun changement', c: L => A.fmtOk(L, I + '/billetterie-db') && A.clean(L, I + '/billetterie-db') && !!instAt(L, I + '/billetterie-db', 'aws_db_instance.billetterie') },
    { t: 'Le travail est commité : arbre de travail propre et un commit de plus', c: L => A.commits(L, I + '/billetterie-db') >= 2 && A.gitClean(L, I + '/billetterie-db') },
  ],
  hints: [
    'Commence par <code>git diff</code> puis <code>terraform plan</code>. Le plan échoue d\'abord sur la sortie <code>db_password</code> (valeur sensible exposée) ; une fois la sortie corrigée, il annonce la destruction de <code>aws_db_instance.main</code> et la création de <code>aws_db_instance.billetterie</code> : exactement ce qu\'il faut refuser.',
    'Renommer une ressource dans le code sans le dire à Terraform = détruire et recréer. Le bloc <code>moved { from = aws_db_instance.main  to = aws_db_instance.billetterie }</code> conserve l\'objet. Et l\'<code>identifier</code> force le remplacement : remets <code>billetterie-prod</code> (<code>sed -i</code>).',
    'Protection : <code>deletion_protection = true</code> (côté AWS) et <code>lifecycle { prevent_destroy = true }</code> (côté Terraform). Sortie : <code>sensitive = true</code> dans <code>output "db_password"</code>.',
    'Termine par <code>terraform fmt</code>, <code>terraform validate</code>, <code>terraform plan -out=tfplan</code> (seulement « updated in-place »), <code>terraform apply tfplan</code>, puis <code>git add</code> et <code>git commit</code>.',
  ],
  solution: { [RT]: `cat REVUE.md
git status
git diff
terraform plan
sed -i 's/"billetterie-prod-v2"/"billetterie-prod"/' db.tf
cat >> db.tf <<'EOF'

moved {
  from = aws_db_instance.main
  to   = aws_db_instance.billetterie
}
EOF
sed -i 's/^  final_snapshot_identifier = "billetterie-prod-final"$/  final_snapshot_identifier = "billetterie-prod-final"\\n  deletion_protection = true\\n\\n  lifecycle {\\n    prevent_destroy = true\\n  }/' db.tf
cat db.tf
cat > outputs.tf <<'EOF'
output "db_endpoint" {
  value = aws_db_instance.billetterie.endpoint
}

output "db_password" {
  value     = random_password.db.result
  sensitive = true
}
EOF
terraform fmt
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
terraform output
terraform state list
terraform plan
git diff --stat
git add db.tf outputs.tf REVUE.md
git commit -m "Base billetterie : db.t4g.medium, protection, moved, sortie sensible"
git status` },
  solutionSteps: ['Lire REVUE.md, git diff, terraform plan : repérer le remplacement (renommage + identifier) et l\'erreur de sortie sensible.', 'Remettre identifier = "billetterie-prod", ajouter moved (main vers billetterie), deletion_protection = true et lifecycle { prevent_destroy = true }.', 'Marquer output "db_password" sensitive = true ; terraform fmt et validate.', 'terraform plan -out=tfplan (mise à jour en place uniquement), terraform apply tfplan, commit.'],
},
];
for (const l of LABS) { l.solve = replay(l); }
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
