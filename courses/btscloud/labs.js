/* Uptime · Cloud et conteneurs (BTS SIO SISR) — les 8 missions. Objectifs vérifiés sur l'état simulé, jamais sur la frappe.
   Côté cloud, le portail et la commande az agissent sur le même abonnement ; côté conteneurs, tout se fait au terminal. */
(function (G) {
'use strict';
const X = G.BCL, A = X.api, PW = X.PW, REG = X.REG, H0 = X.HOME;
const day = (m, d, h = 9, mn = 5) => Date.UTC(2028, m - 1, d, h - 2, mn) / 1000; // Paris, heure d'été
const tools = l => `<p><b>Ta boîte à outils</b></p><ul>${l.map(([c, d]) => `<li><code>${c}</code> : ${d}</li>`).join('')}</ul>`;
const both = '<p>Deux chemins, un seul abonnement : le <b>portail</b> ou le terminal <b>poste</b>. Choisis, ou mélange.</p>';
const run = L => (n => txt => X.replay(L, n, txt));
const web200 = (L, n) => A.ev(L, 'http', e => e.key === 'vm:' + n && e.code === 200 && (e.from === 'poste' || e.from === 'phone'));
const healthy = (L, h, c) => { const D = A.D(L, h), r = c && X.health(L, h, D, c, true); return !!r && r.status === 'healthy'; };
const rows = (L, h) => { const c = A.svcOf(L, h, 'base'), b = c && X.dbOf(A.D(L, h), c); return b ? b.rows : []; };
const allow = (L, g, ip, p) => !!g && X.decide(g, ip, p).access === 'Allow';
const web = (L, n) => A.res(L, 'nsg', n);

const S1 = `az login
az account show -o table
az group list -o table
az resource list -o table
az vm list -d -o table
az vm show -g rg-essais -n vm-essai-video --query hardwareProfile.vmSize -o tsv
az vm deallocate -g rg-essais -n vm-essai-video
az vm list -d -o table
az group update -n rg-essais --set tags.proprietaire=ondalis tags.fin=2028-05-31
az group show -n rg-essais
curl https://aurora-actus.azurewebsites.net`;
const S4 = `az group create -n rg-stages -l francecentral --tags projet=stages proprietaire=alternant
az network vnet create -g rg-stages -n vnet-stages --address-prefixes 10.60.0.0/16 --subnet-name snet-web --subnet-prefixes 10.60.1.0/24
az network vnet subnet create -g rg-stages --vnet-name vnet-stages -n snet-bdd --address-prefixes 10.60.2.0/24
az network vnet subnet list -g rg-stages --vnet-name vnet-stages -o table
az network nsg create -g rg-stages -n nsg-web
az network nsg rule create -g rg-stages --nsg-name nsg-web -n allow-http --priority 100 --access Allow --protocol Tcp --source-address-prefixes Internet --destination-port-ranges 80
az network nsg rule create -g rg-stages --nsg-name nsg-web -n allow-ssh-aurora --priority 200 --access Allow --protocol Tcp --source-address-prefixes ${X.AURORA}/32 --destination-port-ranges 22
az network nsg rule list -g rg-stages --nsg-name nsg-web -o table
az network vnet subnet update -g rg-stages --vnet-name vnet-stages -n snet-web --network-security-group nsg-web`;
const VMC = 'az vm create -g rg-stages -n vm-stages --image Ubuntu2404 --size Standard_B2ls_v2 --admin-username alternant --ssh-key-values ~/.ssh/id_ed25519.pub --vnet-name vnet-stages --subnet snet-web --nsg "" --tags projet=stages proprietaire=alternant';
const GETIP = 'IP=$(az vm show -d -g rg-stages -n vm-stages --query publicIps -o tsv)';
const S5 = `cat ~/.ssh/id_ed25519.pub
${VMC}
az vm list -d -g rg-stages -o table
${GETIP}
ssh alternant@$IP
yes
hostname
sudo apt update
sudo apt install -y nginx
systemctl status nginx
echo "<h1>Stages Aurora : ouverture le 15 mai</h1>" | sudo tee /var/www/html/index.html
curl http://localhost
exit
curl http://$IP`;
const S6 = `cd attente
ls -a
cat > Dockerfile <<'EOF'
FROM nginx:1.30-alpine
COPY site/ /usr/share/nginx/html/
EOF
docker build -t attente:1.0 .
docker images
docker run -d --name attente -p 8081:80 attente:1.0
docker ps
curl http://localhost:8081
sed -i "s/lundi 8 mai/lundi 15 mai/" site/index.html
docker build -t attente:1.1 .
docker stop attente
docker rm attente
docker run -d --name attente -p 8081:80 attente:1.1
curl http://localhost:8081
docker login ${REG}
alternant
${PW}
docker tag attente:1.1 ${REG}/stages/attente:1.1
docker push ${REG}/stages/attente:1.1`;
const S7 = `cd stages
cat compose.yaml
cat > .env <<'EOF'
VERSION=1.0
BDD_MOT_DE_PASSE=Plongeoir-Violet-77
EOF
cat > compose.yaml <<'EOF'
${X.COMPOSE_BON}EOF
docker compose config
docker compose up -d
docker compose ps
curl -d "prenom=Lina&stage=danse" http://localhost
docker compose down
docker volume ls
sed -i "s/VERSION=1.0/VERSION=1.1/" .env
docker compose up -d
docker compose logs web
curl http://localhost`;
const S8 = `${VMC}
${GETIP}
ssh alternant@$IP
yes
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo usermod -aG docker alternant
exit
scp -r ~/deploiement alternant@$IP:
ssh alternant@$IP
cd deploiement
cp env.exemple .env
sed -i "s/a-changer/Plongeoir-Violet-77/" .env
docker login ${REG}
alternant
${PW}
docker compose up -d
docker compose ps
curl -d "prenom=Noa&stage=escalade" http://localhost
sed -i "s/VERSION=1.1/VERSION=1.2/" .env
docker compose up -d
curl http://localhost
docker compose logs web
sed -i "s/VERSION=1.2/VERSION=1.1/" .env
docker compose up -d
curl http://localhost
exit
az vm resize -g rg-stages -n vm-stages --size Standard_D4s_v5
az vm list -d -g rg-stages -o table
curl http://$IP
cat > ~/deploiement/COMPTE-RENDU.md <<'EOF'
# Déploiement du site des stages, 3 mai 2028
- Machine vm-stages, France Central, Docker et Compose installés.
- Version en service : 1.1, avec sa base dans un volume.
- Essai de la 1.2 : erreur 500, colonne taille_maillot absente. Retour à la 1.1 en une minute, aucune inscription perdue.
- Taille portée à Standard_D4s_v5 pour l'ouverture du 15 mai. À réduire le 18 mai.
EOF`;
const ATT = X.PAGE_ATT.replace('lundi à 9 heures', 'lundi 8 mai à 9 heures');
const formation = (L, H) => { // les restes d'une formation, et une machine trop grosse
  const rg = 'rg-formation', old = L.clock; L.clock = L.t0 - 86400 * 30; H.op.rgCreate(L, { name: rg, region: 'francecentral' }); H.op.vnetCreate(L, { rg, name: 'vnet-formation', space: ['10.70.0.0/16'], subnets: [{ name: 'default', prefix: '10.70.0.0/24' }] }); const v = H.op.vmCreate(L, { rg, name: 'vm-planning', size: 'Standard_D8s_v5', image: 'Ubuntu2404', admin: 'quentin', key: 'ssh-ed25519 AAAA…quentin', vnet: 'vnet-formation', subnet: 'default', nsg: '', pip: false, gb: 64, portal: true, tags: { projet: 'planning', proprietaire: 'lea' } }); v.p.cpuAvg = 3.1;
  [1, 2].forEach(n => H.add(L, 'disk', rg, `vm-formation-${n}_OsDisk_1`, 'francecentral', { gb: 128, sku: 'StandardSSD_LRS', vm: null, note: `Disque du système de vm-formation-${n}, machine supprimée le 17 mars.` })); H.add(L, 'disk', rg, 'photos-club-2019-2024', 'francecentral', { gb: 256, sku: 'StandardSSD_LRS', vm: null, note: 'Seule copie des photos du club. À garder. Thomas, poste 214.' }, { proprietaire: 'thomas', garder: 'oui' }); H.op.pipCreate(L, { rg, name: 'vm-formation-1-ip' }); L.clock = old; H.op.vmPower(L, A.vm(L, 'vm-essai-video'), 'deallocate');
};

G.LABS = [
// ======================================================================= 1
{ id: 'btscloud-1', n: 1, t0: day(4, 3), title: 'L\'état des lieux', level: 'Fondation', mins: 15, tag: 'Lire',
  routers: { poste: {} }, consoles: ['portail'], firstWindow: 'c:portail', login: false,
  brief: `<p>Karim ouvre la facture du cloud et fronce les sourcils : « Il y a là-dedans une machine que personne ne connaît. » Ondalis l'a créée en janvier pour un essai de vidéo, puis l'a oubliée. Elle tourne jour et nuit.</p>
  <p class="bcl-safe"><b>Tu ne peux rien casser.</b> Rien n'est loué pour de vrai, et « Réinitialiser », en haut, remet tout à neuf.</p>
  <ol class="must"><li>Clique <b>Se connecter</b>.</li><li>Ouvre <b>Toutes les ressources</b> : tout ce qu'Aurora loue est là.</li><li>Clique <b>vm-essai-video</b> et lis sa taille.</li><li>Clique <b>Arrêter</b>, en haut, puis Oui.</li><li>Ouvre le groupe <b>rg-essais</b>, page <b>Étiquettes</b>. Ajoute <code>proprietaire</code> : <code>ondalis</code>, et <code>fin</code> : <code>2028-05-31</code>. Applique.</li><li>Vérifie que le site public d'Aurora marche encore : au terminal, <code>curl https://aurora-actus.azurewebsites.net</code>.</li></ol>
  <p>Ne supprime rien : Ondalis a jusqu'à fin mai pour récupérer ses fichiers.</p>${tools([['az login', 'se connecter'], ['az resource list -o table', 'tout lister, en tableau'], ['az vm list -d -o table', 'lister les machines et leur état'], ['az vm show -g rg-essais -n vm-essai-video', 'lire une fiche'], ['az vm deallocate -g … -n …', 'arrêter et rendre une machine'], ['az group update -n … --set tags.nom=valeur', 'poser une étiquette sur un groupe']])}`,
  objectives: [
    { t: 'Lister les ressources de l\'abonnement', c: L => A.ev(L, 'list', e => e.k === 'res' || e.k === 'vm') },
    { t: 'Lire la fiche de vm-essai-video', c: L => A.ev(L, 'vm-read', e => e.name === 'vm-essai-video') },
    { t: 'vm-essai-video est arrêtée et n\'est plus facturée', c: L => (A.vm(L, 'vm-essai-video') || { p: {} }).p.power === 'deallocated' },
    { t: 'Le groupe rg-essais porte les étiquettes proprietaire et fin', c: L => A.tagged(A.rg(L, 'rg-essais'), ['proprietaire', 'fin']) },
    { t: 'La machine et son disque existent toujours', c: L => { const v = A.vm(L, 'vm-essai-video'); return !!v && !!A.res(L, 'disk', v.p.disk) && v.p.power === 'deallocated'; } },
    { t: 'Le site aurora-actus répond, vérifié avec curl', c: L => A.ev(L, 'http', e => e.key === 'web' && e.code === 200) && !!A.res(L, 'web', 'aurora-actus') },
  ],
  hints: ['Le menu à trois barres, en haut à gauche, mène partout. « Toutes les ressources » liste ce qui existe, quel que soit le projet.', 'Une ressource vit toujours dans un groupe. La colonne « Groupe de ressources » te dit lequel : ici rg-essais.', 'Arrêter depuis le portail libère aussi la machine. Au terminal, il y a deux verbes différents : <code>stop</code> éteint seulement, <code>deallocate</code> éteint et rend.', 'Au terminal : <code>az login</code> te connecte, <code>az resource list -o table</code> liste, <code>az vm show -g rg-essais -n vm-essai-video</code> lit la fiche. <code>az vm deallocate -g rg-essais -n vm-essai-video</code> arrête et libère. <code>az group update -n rg-essais --set tags.proprietaire=ondalis tags.fin=2028-05-31</code> pose les deux étiquettes. Enfin, <code>curl https://aurora-actus.azurewebsites.net</code> teste le site.'],
  solutionSteps: ['Se connecter, puis Toutes les ressources.', 'vm-essai-video : lis la taille, puis Arrêter, Oui.', 'Groupe rg-essais, Étiquettes : proprietaire et fin, Appliquer.', 'Terminal poste : <code>curl https://aurora-actus.azurewebsites.net</code>.'],
  solution: { poste: S1 }, solve: L => { run(L)('poste')(S1); } },
// ======================================================================= 2
{ id: 'btscloud-2', n: 2, t0: day(4, 7), title: 'La facture qui grimpe', level: 'Fondation', mins: 22, tag: 'Coûts',
  routers: { poste: {} }, consoles: ['portail'], firstWindow: 'c:portail', login: true, prep: formation,
  brief: `<p>La machine oubliée est arrêtée, et pourtant la prévision du mois dépasse encore 400 euros. Karim te donne la matinée : « Trouve ce qui coûte pour rien. Mais ne me supprime pas les souvenirs du club. »</p>
  <ol class="must"><li>Ouvre <b>Gestion des coûts</b> : que paie-t-on le plus cher ?</li><li>Dans le groupe <b>rg-formation</b>, supprime les restes de la formation de mars : <b>deux</b> disques et <b>une</b> adresse publique. Lis chaque fiche avant.</li><li><b>vm-planning</b> sert tous les jours à Léa. Elle utilise 3 % de ses 8 processeurs et 5 Gio de mémoire. Donne-lui <b>2 processeurs et 8 Gio</b>. Léa est prévenue du redémarrage.</li><li>Crée un <b>budget</b> de <b>150 €</b> par mois, avec une alerte à <b>80 %</b> du réel pour <code>karim.haddad@aurora-sport.fr</code>.</li></ol>
  ${both}<p>Le budget se crée dans le portail.</p>${tools([['az disk list -o table', 'lister les disques et leur état'], ['az disk delete -g … -n …', 'supprimer un disque'], ['az network public-ip list -o table', 'lister les adresses publiques'], ['az network public-ip delete -g … -n …', 'supprimer une adresse'], ['az vm resize -g … -n … --size …', 'changer la taille d\'une machine']])}`,
  objectives: [
    { t: 'Consulter l\'analyse des coûts', c: L => A.ev(L, 'cost', e => e.tab === 'analyse') },
    { t: 'Les deux disques des machines supprimées ont disparu', c: L => ![1, 2].some(n => A.res(L, 'disk', `vm-formation-${n}_OsDisk_1`)) },
    { t: 'L\'adresse publique inutilisée a disparu', c: L => !A.res(L, 'pip', 'vm-formation-1-ip') },
    { t: 'Le disque des photos du club est toujours là', c: L => !!A.res(L, 'disk', 'photos-club-2019-2024') && (A.ev(L, 'del') || A.ev(L, 'cost')) },
    { t: 'vm-planning tourne avec 2 processeurs et 8 Gio', c: L => { const v = A.vm(L, 'vm-planning'), s = v && X.SIZES[v.p.size]; return !!s && s.cpu === 2 && s.mem === 8 && v.p.power === 'running'; } },
    { t: 'Un budget de 150 € prévient Karim à 80 % du réel', c: L => L.d.budgets.some(b => b.amount === 150 && b.alerts.some(a => a.type === 'Actual' && a.pct === 80 && a.mail.toLowerCase() === 'karim.haddad@aurora-sport.fr')) },
  ],
  hints: ['Dans l\'analyse, regroupe par ressource : la plus chère est en haut. Advisor, lui, liste les ressources qui ne servent à rien.', 'Un disque « Non attaché » n\'est branché à aucune machine. Il coûte quand même. Sa fiche dit d\'où il vient : l\'un des trois n\'est pas un déchet.', 'Pour vm-planning : page Taille. Deux tailles offrent 2 processeurs et 8 Gio ; la famille B convient à une charge irrégulière et coûte moins cher.', 'Au terminal : <code>az disk delete -g rg-formation -n vm-formation-1_OsDisk_1</code> supprime le premier disque (même chose avec 2), <code>az network public-ip delete -g rg-formation -n vm-formation-1-ip</code> supprime l\'adresse, <code>az vm resize -g rg-formation -n vm-planning --size Standard_B2s_v2</code> réduit la machine. Le budget : Gestion des coûts, Budgets, Ajouter ; 150, puis l\'onglet des alertes : Réel, 80, karim.haddad@aurora-sport.fr.'],
  solutionSteps: ['Gestion des coûts, Analyse des coûts.', 'Disques : vm-formation-1_OsDisk_1 et vm-formation-2_OsDisk_1, Supprimer. Garde photos-club-2019-2024.', 'Adresses IP publiques : vm-formation-1-ip, Supprimer.', 'vm-planning, Taille : Standard_B2s_v2, Redimensionner.', 'Gestion des coûts, Budgets, Ajouter : 150 €, alerte 80 % réel pour karim.haddad@aurora-sport.fr.'],
  solve: L => { X.ev(L, 'cost', { tab: 'analyse' }); run(L)('poste')('az disk delete -g rg-formation -n vm-formation-1_OsDisk_1 --yes\naz disk delete -g rg-formation -n vm-formation-2_OsDisk_1 --yes\naz network public-ip delete -g rg-formation -n vm-formation-1-ip\naz vm resize -g rg-formation -n vm-planning --size Standard_B2s_v2'); X.op.budget(L, { name: 'budget-projets', amount: 150, alerts: [{ type: 'Actual', pct: 80, mail: 'karim.haddad@aurora-sport.fr' }] }); } },
// ======================================================================= 3
{ id: 'btscloud-3', n: 3, t0: day(4, 10), title: 'Le dossier de choix', level: 'Intermédiaire', mins: 35, tag: 'Choisir et écrire',
  routers: {}, consoles: ['dossier'], firstWindow: 'c:dossier',
  brief: `<p>L'an dernier, le site des inscriptions est tombé quatre minutes après l'ouverture. Karim a reçu trois propositions. Il veut un dossier qu'il pourra signer ce soir : <b>une</b> solution, ses raisons, et des spécifications qu'un installateur peut suivre.</p>
  <ol class="must"><li>Lis les <b>cinq documents</b>.</li><li>Calcule le <b>coût sur trois ans</b> de chaque solution.</li><li>Vérifie les <b>cinq exigences</b>, solution par solution.</li><li>Choisis, <b>justifie avec un chiffre</b>, parle d'environnement, et dis la limite de ton choix.</li><li>Remplis les <b>spécifications techniques</b>, avec qui fait quoi.</li><li><b>Envoie</b> le dossier. Karim répond tout de suite ; corrige et renvoie si besoin.</li></ol>
  <p>Une calculatrice et un brouillon t'aideront. Rien ne presse.</p>`,
  objectives: [
    { t: 'Les cinq documents ont été lus', c: L => X.dossier.C.docs(L) }, { t: 'Le coût sur trois ans des trois solutions est juste', c: L => X.dossier.C.costs(L) }, { t: 'Les cinq exigences sont vérifiées pour les trois solutions', c: L => X.dossier.C.ex(L) }, { t: 'La solution retenue remplit toutes les exigences', c: L => X.dossier.C.pick(L) },
    { t: 'La décision est justifiée : chiffre, environnement ou éthique, limite', c: L => X.dossier.C.why(L) && X.dossier.C.env(L) && X.dossier.C.lim(L) }, { t: 'Les spécifications techniques et les responsabilités sont complètes', c: L => X.dossier.C.spec(L) }, { t: 'Le dossier est envoyé et Karim l\'accepte', c: L => !!L.dossier && L.dossier.sent > 0 && X.dossier.C.all(L) && A.ev(L, 'dossier', e => e.ok) },
  ],
  hints: ['Commence par le besoin, et garde-le sous les yeux. Chaque exigence se vérifie par une ligne précise d\'un autre document.', 'Coût sur trois ans : ce qui se paie une fois, plus trois fois le total d\'une année. La solution B a un prix <b>par mois</b>, la solution C un prix <b>par inscription</b> : ramène-les d\'abord à une année.', 'Une solution qui manque une exigence obligatoire est écartée, même si elle est moins chère ou plus simple. Une seule coche les cinq cases.', 'A : 3 900 + 600 + 3 × (180 + 420) = 6 300 €. B : 900 + 3 × (39 × 12 + 36 + 456) = 3 780 €. C : 250 + 3 × (1 290 + 2 400 × 0,60) = 8 440 €. Seule la B remplit tout. Spécifications : France Central, B2ls_v2 puis D4s_v5 le jour J, 80 et 443 publics, SSH par clé depuis Aurora, export chaque nuit ; système et données : Aurora ; matériel : le fournisseur.'],
  solutionSteps: ['Documents : ouvre les cinq.', 'Coût sur 3 ans : A 6 300, B 3 780, C 8 440.', 'Exigences : A échoue sur l\'affluence et le délai, C sur l\'Union européenne et l\'export. B passe partout.', 'Décision : B, avec un chiffre, une phrase sur l\'environnement et une limite.', 'Spécifications : voir l\'indice 4.', 'Avis de Karim : Envoyer.'],
  solve: L => X.dossier.solve(L) },
// ======================================================================= 4
{ id: 'btscloud-4', n: 4, t0: day(4, 12), title: 'Le terrain avant la maison', level: 'Intermédiaire', mins: 25, tag: 'Réseau cloud',
  routers: { poste: {} }, consoles: ['portail'], firstWindow: 'c:portail', login: true,
  brief: `<p>Karim a signé. Avant de louer la machine, tu prépares son réseau, comme sur la fiche :</p>
  <ul><li>groupe de ressources <b>rg-stages</b>, région <b>France Central</b>, étiquette <code>projet</code> : <code>stages</code> ;</li><li>réseau virtuel <b>vnet-stages</b>, <code>10.60.0.0/16</code> ;</li><li>deux sous-réseaux : <b>snet-web</b> <code>10.60.1.0/24</code> et <b>snet-bdd</b> <code>10.60.2.0/24</code> ;</li><li>groupe de sécurité <b>nsg-web</b>, posé sur <b>snet-web</b>.</li></ul>
  <p>Dans nsg-web : le port <b>80</b> est ouvert à tout internet, le port <b>22</b> à la seule adresse d'Aurora, <code>${X.AURORA}</code>. Rien d'autre.</p>${both}${tools([['az group create -n … -l francecentral --tags projet=stages', 'créer le groupe'], ['az network vnet create …', 'créer le réseau et son premier sous-réseau'], ['az network vnet subnet create …', 'ajouter un sous-réseau'], ['az network nsg create …', 'créer le groupe de sécurité'], ['az network nsg rule create …', 'ajouter une règle'], ['az network vnet subnet update … --network-security-group nsg-web', 'poser le filtre sur le sous-réseau']])}`,
  objectives: [
    { t: 'rg-stages existe en France, avec l\'étiquette projet', c: L => { const g = A.rg(L, 'rg-stages'); return !!g && g.region === 'francecentral' && A.tagged(g, ['projet']); } },
    { t: 'vnet-stages utilise 10.60.0.0/16', c: L => { const v = A.res(L, 'vnet', 'vnet-stages'); return !!v && v.rg === 'rg-stages' && v.p.space.includes('10.60.0.0/16'); } },
    { t: 'snet-web et snet-bdd ont les bonnes plages', c: L => (A.subnet(L, 'vnet-stages', 'snet-web') || {}).prefix === '10.60.1.0/24' && (A.subnet(L, 'vnet-stages', 'snet-bdd') || {}).prefix === '10.60.2.0/24' },
    { t: 'nsg-web laisse entrer le port 80 depuis tout internet', c: L => allow(L, web(L, 'nsg-web'), X.PHONE, 80) },
    { t: 'nsg-web laisse entrer le port 22 depuis Aurora', c: L => allow(L, web(L, 'nsg-web'), X.AURORA, 22) },
    { t: 'Personne d\'autre n\'atteint le port 22, ni aucun autre port', c: L => { const g = web(L, 'nsg-web'); return allow(L, g, X.AURORA, 22) && ![22, 3306, 3389, 8080].some(p => allow(L, g, X.PHONE, p)); } },
    { t: 'nsg-web protège snet-web', c: L => X.same((A.subnet(L, 'vnet-stages', 'snet-web') || {}).nsg, 'nsg-web') },
  ],
  hints: ['L\'ordre compte : le groupe d\'abord, puis le réseau, puis le filtre, et enfin le lien entre le filtre et le sous-réseau.', 'Un sous-réseau doit tenir dans son réseau, sans chevaucher son voisin. 10.60.1.0/24 va de 10.60.1.0 à 10.60.1.255.', 'Créer nsg-web ne protège encore rien : il faut le poser sur snet-web. Portail : vnet-stages, Sous-réseaux, colonne « Groupe de sécurité ». Une règle pour une seule adresse s\'écrit avec /32.', `Au terminal : <code>az network nsg rule create -g rg-stages --nsg-name nsg-web -n allow-ssh-aurora --priority 200 --access Allow --protocol Tcp --source-address-prefixes ${X.AURORA}/32 --destination-port-ranges 22</code> ouvre SSH à Aurora seulement (<code>-n</code> nomme la règle, <code>--priority</code> donne son rang). La même, avec 80 et <code>Internet</code>, ouvre le site. Puis <code>az network vnet subnet update -g rg-stages --vnet-name vnet-stages -n snet-web --network-security-group nsg-web</code> pose le filtre.`],
  solutionSteps: ['Groupes de ressources, Créer : rg-stages, France Central, étiquette projet.', 'Réseaux virtuels, Créer : vnet-stages, 10.60.0.0/16, premier sous-réseau snet-web 10.60.1.0/24.', 'vnet-stages, + Sous-réseau : snet-bdd, 10.60.2.0/24.', 'Groupes de sécurité réseau, Créer : nsg-web. Ajouter deux règles : 80 depuis Internet, 22 depuis l\'adresse d\'Aurora.', 'vnet-stages, Sous-réseaux : choisis nsg-web pour snet-web.'],
  solution: { poste: S4 }, solve: L => { run(L)('poste')(S4); } },
// ======================================================================= 5
{ id: 'btscloud-5', n: 5, t0: day(4, 13), title: 'Une machine à six cents kilomètres', level: 'Intermédiaire', mins: 28, tag: 'Machine cloud',
  routers: { poste: {} }, consoles: ['portail', 'visiteur'], firstWindow: 't:poste', login: true, prep: (L, H) => H.seedNet(L),
  brief: `<p>Le réseau est prêt. Loue la machine, installe un serveur web, et montre à Karim une première page publique.</p>
  <ul><li>machine <b>vm-stages</b>, dans rg-stages, image <b>Ubuntu 24.04</b>, taille <b>Standard_B2ls_v2</b> ;</li><li>sous-réseau <b>snet-web</b>, une adresse IP publique, <b>aucun</b> groupe de sécurité sur la carte : le sous-réseau est déjà filtré ;</li><li>compte <b>alternant</b>, avec <b>ta clé publique</b> ;</li><li>étiquettes <code>projet</code> et <code>proprietaire</code>.</li></ul>
  <p>Ensuite, connecte-toi en SSH, installe <b>nginx</b>, et remplace sa page d'accueil par une phrase qui contient le mot <b>stages</b>. Vérifie depuis l'extérieur : <code>curl</code> depuis ton poste, ou le téléphone du visiteur.</p>
  <p>Pour garder l'adresse dans une variable, sur ton poste : <code>${GETIP}</code>. <code>--query</code> choisit un champ, <code>-o tsv</code> l'affiche sans guillemets, <code>$(…)</code> garde la réponse. Ensuite, <code>$IP</code> vaut l'adresse.</p>`,
  objectives: [
    { t: 'vm-stages tourne : Ubuntu 24.04, Standard_B2ls_v2, dans snet-web', c: L => { const v = A.vm(L, 'vm-stages'), n = v && X.nicOf(L, v); return !!v && v.p.power === 'running' && v.p.image === 'Ubuntu2404' && v.p.size === 'Standard_B2ls_v2' && !!n && n.p.subnet === 'snet-web'; } },
    { t: 'Compte alternant, avec ta clé publique', c: L => { const v = A.vm(L, 'vm-stages'); return !!v && v.p.admin === 'alternant' && String(v.p.key).includes(X.PUB.split(' ')[1]); } },
    { t: 'Étiquettes projet et proprietaire posées', c: L => A.tagged(A.vm(L, 'vm-stages'), ['projet', 'proprietaire']) },
    { t: 'nginx est installé et redémarrera avec la machine', c: L => { const h = A.host(L, 'vm:vm-stages'), s = h && h.svc.nginx; return !!s && s.on && s.en; } },
    { t: 'La page d\'accueil parle des stages', c: L => /stages/i.test(A.file(L, 'vm:vm-stages', '/var/www/html/index.html') || '') },
    { t: 'La page s\'ouvre depuis l\'extérieur', c: L => web200(L, 'vm-stages') && A.open(L, 'vm-stages', X.PHONE, 80) },
    { t: 'SSH reste fermé au reste du monde', c: L => !!A.vm(L, 'vm-stages') && A.open(L, 'vm-stages', X.AURORA, 22) && !A.open(L, 'vm-stages', X.PHONE, 22) },
  ],
  hints: ['La commande <code>az vm create</code> demande beaucoup d\'options, mais chacune répond à une ligne de la fiche. Le portail pose les mêmes questions, onglet par onglet.', 'Deux pièges : le compte s\'appelle azureuser si tu ne dis rien, et sans <code>--nsg ""</code>, az crée un filtre qui ouvre le port 22 à tout le monde.', 'L\'adresse publique se lit avec <code>az vm list -d -o table</code>. À la première connexion, réponds <code>yes</code>. Une machine neuve ne connaît aucun paquet : <code>sudo apt update</code> d\'abord.', `<code>${VMC.replace(/"/g, '&quot;')}</code> crée la machine : <code>--image</code> le système, <code>--size</code> la taille, <code>--ssh-key-values</code> ta clé <b>publique</b>, <code>--nsg &quot;&quot;</code> aucun filtre en plus. Puis <code>ssh alternant@ADRESSE</code>, <code>sudo apt update</code>, <code>sudo apt install nginx</code>, et <code>echo "&lt;h1&gt;Stages Aurora&lt;/h1&gt;" | sudo tee /var/www/html/index.html</code> écrit la page.`],
  solutionSteps: ['Machines virtuelles, Créer : suis la fiche. Onglet Mise en réseau : vnet-stages, snet-web, groupe de sécurité de la carte : Aucun.', 'Terminal : <code>ssh alternant@ADRESSE</code>.', '<code>sudo apt update</code>, <code>sudo apt install nginx</code>.', '<code>echo "&lt;h1&gt;Stages Aurora&lt;/h1&gt;" | sudo tee /var/www/html/index.html</code>', '<code>exit</code>, puis <code>curl http://ADRESSE</code>, ou le téléphone du visiteur.'],
  solution: { poste: S5 }, solve: L => { run(L)('poste')(S5); } },
// ======================================================================= 6
{ id: 'btscloud-6', n: 6, t0: day(4, 18), title: 'La page d\'attente en boîte', level: 'Intermédiaire', mins: 28, tag: 'Construire une image',
  routers: { 'srv-docker': {} }, consoles: [], firstWindow: 't:srv-docker',
  prep: (L, H) => { const h = L.hosts['srv-docker']; H.put(h, H0 + '/attente/site/index.html', ATT); H.put(h, H0 + '/attente/site/style.css', 'body { font-family: sans-serif; text-align: center; background: #0b2545; color: #fff; }\nh1 { margin-top: 20vh; }\n'); H.put(h, H0 + '/attente/notes-equipe.txt', 'Interne : budget des stages 41 000 euros. Ne pas publier.\n'); },
  brief: `<p>En attendant l'ouverture, une page simple annoncera la date. Sofiane l'a écrite. Elle est sur <b>srv-docker</b>, dans <code>~/attente/site</code>. À toi d'en faire une <b>image</b> que l'on pourra lancer n'importe où.</p>
  <ol class="must"><li>Écris <code>~/attente/Dockerfile</code> : partir de <code>nginx:1.30-alpine</code>, copier <b>seulement</b> le dossier <code>site/</code> dans <code>/usr/share/nginx/html/</code>.</li><li>Construis <code>attente:1.0</code>. Lance-la : conteneur <b>attente</b>, port <b>8081</b> de la machine.</li><li>Teste avec <code>curl</code>. Aïe : le 8 mai est férié. L'ouverture est repoussée au lundi <b>15 mai</b>. Corrige la page, construis <code>attente:1.1</code>, remplace le conteneur.</li><li>Publie <code>${REG}/stages/attente:1.1</code> dans le registre d'Aurora.</li></ol>
  <p>Le fichier <code>notes-equipe.txt</code> ne doit jamais entrer dans une image.</p><p>Registre : compte <code>alternant</code>, mot de passe <code>${PW}</code>. Pour écrire un fichier : <code>nano Dockerfile</code>.</p>`,
  objectives: [
    { t: 'L\'image attente:1.0 existe, construite sur nginx:1.30-alpine', c: L => { const i = A.img(L, 'srv-docker', 'attente:1.0'); return !!i && i.built && i.baseKey === 'nginx:1.30-alpine' && !!i.files[X.NGX + '/style.css']; } },
    { t: 'L\'image attente:1.1 annonce le 15 mai', c: L => { const i = A.img(L, 'srv-docker', 'attente:1.1'); return !!i && /15 mai/.test(i.files[X.NGX + '/index.html'] || ''); } },
    { t: 'Les notes de l\'équipe ne sont dans aucune image', c: L => { const im = A.D(L, 'srv-docker').images.filter(i => i.built); return im.length > 0 && !im.some(i => Object.keys(i.files).some(f => /notes-equipe/.test(f))); } },
    { t: 'Le conteneur attente tourne avec la 1.1, sur le port 8081', c: L => { const c = A.ctr(L, 'srv-docker', 'attente'), i = A.img(L, 'srv-docker', 'attente:1.1'); return !!c && !!i && c.state === 'running' && c.imageId === i.id && c.ports.some(p => p.host === 8081 && p.cont === 80); } },
    { t: 'La page a été vérifiée avec curl', c: L => A.ev(L, 'http', e => e.port === 8081 && e.code === 200) },
    { t: 'stages/attente:1.1 est dans le registre d\'Aurora', c: L => { const r = L.registry[REG + '/stages/attente']; return !!r && !!r['1.1'] && /15 mai/.test(r['1.1'].img.files[X.NGX + '/index.html'] || ''); } },
  ],
  hints: ['Un Dockerfile de deux lignes suffit : une pour la base, une pour copier. Place-toi d\'abord dans <code>~/attente</code>.', '<code>docker build -t attente:1.0 .</code> : le point final compte, il dit « avec les fichiers d\'ici ». Si la page notes apparaît dans l\'image, c\'est que tu as copié tout le dossier au lieu de <code>site/</code>.', 'Changer le fichier ne change pas l\'image, et construire une image ne change pas le conteneur qui tourne. Il faut arrêter, supprimer, puis relancer avec la nouvelle version.', `Dockerfile : <code>FROM nginx:1.30-alpine</code> puis <code>COPY site/ /usr/share/nginx/html/</code>. Lancer : <code>docker run -d --name attente -p 8081:80 attente:1.0</code> (<code>-d</code> en arrière-plan, <code>-p</code> port de la machine, puis port du conteneur). Remplacer : <code>docker stop attente</code>, <code>docker rm attente</code>, puis run avec 1.1. Publier : <code>docker login ${REG}</code>, <code>docker tag attente:1.1 ${REG}/stages/attente:1.1</code>, puis <code>docker push</code> avec ce même nom.`],
  solution: { 'srv-docker': S6 }, solve: L => { run(L)('srv-docker')(S6); } },
// ======================================================================= 7
{ id: 'btscloud-7', n: 7, t0: day(4, 20), title: 'Deux conteneurs, un seul fichier', level: 'Avancé', mins: 35, tag: 'Compose',
  routers: { 'srv-docker': {} }, consoles: [], firstWindow: 't:srv-docker',
  prep: (L, H) => { H.put(L.hosts['srv-docker'], H0 + '/stages/compose.yaml', X.COMPOSE_DEBUT); L.docker['srv-docker'].auth[REG] = { user: 'alternant' }; },
  brief: `<p>Ondalis a livré l'application des inscriptions dans le registre. Elle a besoin d'une base <b>MariaDB</b>. Quentin a commencé <code>~/stages/compose.yaml</code> sur <b>srv-docker</b>, puis il est parti en réunion. Termine-le.</p>
  <ul><li><b>web</b> : l'image <code>${REG}/stages/inscriptions</code>, version lue dans <code>.env</code>, port 80. Variables : <code>BDD_HOTE</code>, <code>BDD_NOM</code>, <code>BDD_UTILISATEUR</code>, <code>BDD_MOT_DE_PASSE</code> ;</li><li><b>base</b> : <code>mariadb:11.8</code>. Variables : <code>MARIADB_DATABASE</code>, <code>MARIADB_USER</code>, <code>MARIADB_PASSWORD</code>, et <code>MARIADB_RANDOM_ROOT_PASSWORD: "yes"</code> ;</li><li>les données de la base dans un <b>volume nommé</b>, monté sur <code>/var/lib/mysql</code> ;</li><li>le mot de passe dans <code>.env</code>, jamais dans compose.yaml ;</li><li>les deux services reviennent après un redémarrage : <code>restart: unless-stopped</code>.</li></ul>
  <p>Démarre en <b>1.0</b> et inscris un enfant. Arrête tout avec <code>docker compose down</code>, passe en <b>1.1</b>, relance : l'inscription doit être encore là.</p><p>Inscrire quelqu'un au terminal : <code>curl -d "prenom=Lina&amp;stage=danse" http://localhost</code></p>`,
  objectives: [
    { t: 'compose.yaml est valide et décrit web et base (mariadb:11.8)', c: L => { const m = X.composeLoad(L, 'srv-docker', H0 + '/stages'); return !m.err && !!m.svcs.web && !!m.svcs.base && m.svcs.base.image === 'mariadb:11.8'; } },
    { t: 'Le mot de passe est dans .env, pas dans compose.yaml', c: L => { const e = X.parseEnvFile(A.file(L, 'srv-docker', H0 + '/stages/.env') || ''), y = A.file(L, 'srv-docker', H0 + '/stages/compose.yaml') || '', m = X.composeLoad(L, 'srv-docker', H0 + '/stages'), pw = !m.err && m.svcs.base && m.svcs.base.env.MARIADB_PASSWORD; return !!pw && !y.includes(pw) && Object.values(e).includes(pw); } },
    { t: 'La base garde ses données dans un volume nommé', c: L => { const c = A.svcOf(L, 'srv-docker', 'base'); return !!c && c.mounts.some(m => m.type === 'volume' && !m.anon && m.dst === '/var/lib/mysql'); } },
    { t: 'Les deux services tournent et reviendront après un redémarrage', c: L => ['web', 'base'].every(s => { const c = A.svcOf(L, 'srv-docker', s); return !!c && c.state === 'running' && /^(unless-stopped|always)$/.test(c.restart); }) },
    { t: 'Une inscription a survécu à docker compose down', c: L => A.after(L, 'compose-down', e => !e.v, e => e.t === 'inscription') && rows(L, 'srv-docker').length > 0 },
    { t: 'Le site répond en version 1.1', c: L => { const c = A.svcOf(L, 'srv-docker', 'web'); return !!c && /:1\.1$/.test(c.image) && c.state === 'running' && !X.dbCheck(L, 'srv-docker', A.D(L, 'srv-docker'), c).err && A.after(L, 'http', e => e.port === 80 && e.code === 200, e => e.t === 'compose-down'); } },
  ],
  hints: ['Ouvre le fichier avec <code>nano compose.yaml</code>. Deux services au même niveau, puis <code>volumes:</code> tout à gauche. En YAML, on décale avec des espaces, jamais avec Tab.', 'Pour l\'application, l\'adresse de la base est simplement le nom de son service : <code>BDD_HOTE: base</code>. Le nom, le compte et le mot de passe doivent être identiques des deux côtés.', 'Vérifie avant de lancer : <code>docker compose config</code> affiche le fichier avec les valeurs de .env, ou l\'erreur et sa place. Après, <code>docker compose logs web</code> dit pourquoi la page est en erreur. Si tu changes le mot de passe après le premier démarrage, la base garde l\'ancien : <code>docker compose down -v</code> la remet à zéro, avec ses données.', '<code>.env</code> : <code>VERSION=1.0</code> puis <code>BDD_MOT_DE_PASSE=…</code>. Dans compose.yaml : <code>image: …/inscriptions:${VERSION}</code>, <code>MARIADB_PASSWORD: ${BDD_MOT_DE_PASSE}</code>, et pour la base <code>volumes:</code> puis <code>- donnees:/var/lib/mysql</code>. Tout en bas : <code>volumes:</code> puis <code>donnees:</code>. <code>docker compose up -d</code> lance, <code>docker compose down</code> arrête et range. Pour changer de version : modifie .env, puis relance up -d.'],
  solution: { 'srv-docker': S7 }, solve: L => { run(L)('srv-docker')(S7); } },
// ======================================================================= 8
{ id: 'btscloud-8', n: 8, t0: day(5, 3), title: 'Le grand déploiement', level: 'Avancé', mins: 50, tag: 'Synthèse',
  routers: { poste: {} }, consoles: ['portail', 'visiteur'], firstWindow: 't:poste', login: true,
  prep: (L, H) => { H.seedNet(L); const p = L.hosts.poste; H.put(p, H0 + '/deploiement/compose.yaml', X.COMPOSE_BON); H.put(p, H0 + '/deploiement/env.exemple', 'VERSION=1.1\nBDD_MOT_DE_PASSE=a-changer\n'); },
  brief: `<p><b>Expression de besoins, signée Karim, DSI</b></p><p>« Le site des inscriptions doit être en ligne ce soir, sur une machine louée en France. Seul le site est public. Ondalis propose aussi une version 1.2 : essaie-la, et si elle ne va pas, reviens en arrière sans perdre une inscription. La machine doit avoir sa grande taille pour l'ouverture du 15 mai. Laisse-moi un compte rendu. »</p>
  <p><b>Ce qui existe déjà</b> : le groupe rg-stages, son réseau et son filtre nsg-web. Sur ton poste, le dossier <code>~/deploiement</code> contient <code>compose.yaml</code> et <code>env.exemple</code>.</p>
  <p><b>Ta procédure</b></p><ol class="must"><li>Louer <b>vm-stages</b> comme en mission 5 : Standard_B2ls_v2, snet-web, ta clé, étiquettes projet et proprietaire.</li><li>Y installer <b>docker.io</b> et <b>docker-compose-v2</b>, et ajouter ton compte au groupe docker.</li><li>Copier le dossier avec <code>scp -r</code>. Créer <code>.env</code> à partir de l'exemple, avec un vrai mot de passe.</li><li>Se connecter au registre (<code>alternant</code>, <code>${PW}</code>), lancer la <b>1.1</b>, inscrire un enfant.</li><li>Essayer la <b>1.2</b>, tester, lire les journaux, revenir à la <b>1.1</b>.</li><li>Passer la machine en <b>Standard_D4s_v5</b>. Vérifier que le site est revenu tout seul.</li><li>Écrire <code>~/deploiement/COMPTE-RENDU.md</code> sur ton poste : la version en service, ce qui s'est passé avec la 1.2, la suite à donner.</li></ol>`,
  objectives: [
    { t: 'vm-stages est louée en France, dans snet-web, avec ses étiquettes', c: L => { const v = A.vm(L, 'vm-stages'), n = v && X.nicOf(L, v); return !!v && v.region === 'francecentral' && !!n && n.p.subnet === 'snet-web' && A.tagged(v, ['projet', 'proprietaire']); } },
    { t: 'Le site et sa base y tournent en conteneurs, et la base est saine', c: L => { const k = 'vm:vm-stages'; return ['web', 'base'].every(s => (A.svcOf(L, k, s) || {}).state === 'running') && healthy(L, k, A.svcOf(L, k, 'base')); } },
    { t: 'Le mot de passe de l\'exemple a été changé', c: L => { const c = A.svcOf(L, 'vm:vm-stages', 'base'); return !!c && c.env.some(e => /^MARIADB_PASSWORD=.{8,}/.test(e) && !/a-changer/.test(e)); } },
    { t: 'Le site s\'ouvre depuis l\'extérieur ; SSH et la base restent fermés au public', c: L => web200(L, 'vm-stages') && A.open(L, 'vm-stages', X.PHONE, 80) && ![22, 3306].some(p => A.open(L, 'vm-stages', X.PHONE, p)) },
    { t: 'La 1.2 a été essayée et testée, puis la 1.1 remise en service', c: L => { const c = A.svcOf(L, 'vm:vm-stages', 'web'), m = e => e.t === 'run' && /inscriptions:1\.2$/.test(e.image) && e.host === 'vm:vm-stages'; return !!c && /:1\.1$/.test(c.image) && A.after(L, 'http', e => e.code === 500, m) && A.after(L, 'run', e => /inscriptions:1\.1$/.test(e.image), m); } },
    { t: 'L\'inscription faite avant l\'essai est toujours là', c: L => { const i = L.ev.findIndex(e => e.t === 'inscription' && e.host === 'vm:vm-stages'), j = L.ev.findIndex(e => e.t === 'run' && /:1\.2$/.test(e.image)); return i >= 0 && j > i && rows(L, 'vm:vm-stages').some(r => r.p === L.ev[i].prenom); } },
    { t: 'La machine a sa grande taille, et le site répond après le redémarrage', c: L => { const v = A.vm(L, 'vm-stages'); return !!v && v.p.size === 'Standard_D4s_v5' && v.p.power === 'running' && A.after(L, 'http', e => e.code === 200 && e.key === 'vm:vm-stages', e => e.t === 'resize'); } },
    { t: 'Le compte rendu cite la version en service, l\'échec de la 1.2 et la suite', c: L => { const t = A.file(L, 'poste', H0 + '/deploiement/COMPTE-RENDU.md') || ''; return t.trim().length >= 120 && /1\.1/.test(t) && /1\.2/.test(t); } },
  ],
  hints: ['Avance dans l\'ordre, et teste après chaque étape. Si la page ne répond pas, demande-toi à quel étage : le filtre, la machine, Docker, le conteneur, la base ?', 'Après <code>usermod</code>, le groupe docker ne compte qu\'à la prochaine connexion : <code>exit</code>, puis <code>ssh</code>. <code>scp</code> se lance depuis ton poste, pas depuis la machine louée.', 'Changer de version : modifie <code>VERSION</code> dans .env, puis <code>docker compose up -d</code>. Seul le conteneur web est remplacé ; la base et son volume ne bougent pas. Le retour en arrière est le même geste, à l\'envers.', `Essentiel : <code>scp -r ~/deploiement alternant@ADRESSE:</code> copie le dossier. Sur la machine : <code>cp env.exemple .env</code>, <code>nano .env</code>, <code>docker login ${REG}</code>, <code>docker compose up -d</code>. Test : <code>curl -d "prenom=Noa&amp;stage=escalade" http://localhost</code>. Version suivante : <code>sed -i "s/1.1/1.2/" .env</code>, <code>docker compose up -d</code>, <code>curl http://localhost</code>, <code>docker compose logs web</code>. Depuis ton poste : <code>az vm resize -g rg-stages -n vm-stages --size Standard_D4s_v5</code>, puis <code>curl http://ADRESSE</code> et <code>nano ~/deploiement/COMPTE-RENDU.md</code>.`],
  solution: { poste: S8 }, solve: L => { run(L)('poste')(S8); } },
];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
