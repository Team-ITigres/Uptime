/* Uptime · Conteneurs et Kubernetes — les 8 missions (G.LABS).
   Toutes se font au terminal : build01 (Docker Engine 29, Podman 5, Trivy) puis bastion (kubectl v1.35, Helm 4).
   Chaque objectif lit l'état réel du simulateur (sim.js) : conteneurs, images, registre, objets Kubernetes,
   accès HTTP de bout en bout. Les rares objectifs d'observation s'appuient sur le journal L.ev. */
(function (G) {
'use strict';
const CT = G.CTR;
const B = 'build01', K8 = 'bastion';
const REPO = 'registry.aurora.local/aurora/billetterie';
const heredoc = (file, body) => `cat > ${file} <<'EOF'\n${body.replace(/\n$/, '')}\nEOF`;

// ---------------------------------------------------------------------------------- aides de vérification
const ctr = (L, n) => L.docker.build01.containers.find(c => c.name === n) || null;
const img = (L, ref) => CT.findImage(L.docker.build01, ref);
const dockerfile = L => CT.parseDockerfile(CT.fs.read(L, B, '/srv/billetterie/Dockerfile') || '').ins || [];
const env = (L, c) => CT.envOf(L.docker.build01.images.find(i => i.id === c.imageId), c);
const healthy = (L, c) => { const h = CT.health(L, B, L.docker.build01, c, true); return !!h && h.status === 'healthy'; };
const evx = (L, t, f) => (L.ev || []).some(e => e.t === t && (!f || f(e)));
const dep = (L, ns, n) => CT.k.get(L, 'Deployment', ns, n);
const dst = (L, ns, n) => { const d = dep(L, ns, n); return d ? CT.deployStatus(L, d) : null; };
const c0 = d => d && d.spec.template.spec.containers[0];
const sa = (ns, name) => ({ sa: { ns, name } });

// ---------------------------------------------------------------------------------- solutions (commandes réelles, une par ligne)
const SOL_1 = [
  'docker ps -a',
  'docker rm -f apercu-2025',
  'docker rm essai-nginx essai-node',
  'docker pull nginx:1.30-alpine',
  'docker run -d --name boutique-preview --restart unless-stopped -p 8080:80 -v /srv/boutique/site:/usr/share/nginx/html:ro nginx:1.30-alpine',
  'docker ps',
  'curl -s http://localhost:8080/',
  'docker logs --tail 5 boutique-preview',
  "docker inspect --format '{{.HostConfig.RestartPolicy.Name}} {{json .Mounts}}' boutique-preview",
].join('\n');

const IGNORE_2 = `node_modules
.git
.env
.env.*
secrets
Dockerfile
*.md
`;
const DOCKERFILE_2 = `FROM node:24-bookworm
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
USER node
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 CMD ["curl", "-fsS", "http://127.0.0.1:3000/healthz"]
CMD ["node", "dist/server.js"]
`;
const SOL_2 = [
  'cd /srv/billetterie',
  'ls -la',
  'cat Dockerfile',
  heredoc('.dockerignore', IGNORE_2),
  heredoc('Dockerfile', DOCKERFILE_2),
  `docker build -t ${REPO}:1.4.0 .`,
  `docker run -d --name billetterie -p 3000:3000 --env-file /etc/aurora/billetterie.env ${REPO}:1.4.0`,
  'sleep 20',
  'docker ps',
  'curl -s http://localhost:3000/readyz',
  "docker inspect --format '{{.Config.User}} {{json .State.Health.Status}}' billetterie",
].join('\n');

const DOCKERFILE_3 = `# syntax=docker/dockerfile:1
# --- étape 1 : compilation TypeScript avec les dépendances de développement
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# --- étape 2 : image d'exécution, dépendances de production uniquement
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s CMD ["wget", "-qO-", "http://127.0.0.1:3000/healthz"]
CMD ["node", "dist/server.js"]
`;
const SOL_3 = [
  'cd /srv/billetterie',
  `docker images ${REPO}`,
  `trivy image --severity HIGH,CRITICAL ${REPO}:1.4.0`,
  heredoc('Dockerfile', DOCKERFILE_3),
  `docker build -t ${REPO}:1.5.0 .`,
  `docker images ${REPO}`,
  `docker history ${REPO}:1.5.0`,
  `trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 ${REPO}:1.5.0`,
  "cat ~/.harbor-robot | docker login registry.aurora.local -u 'robot$aurora+ci' --password-stdin",
  `docker push ${REPO}:1.5.0`,
].join('\n');

const COMPOSE_4 = `name: billetterie
services:
  api:
    image: ${REPO}:1.5.0
    env_file: .env.recette
    environment:
      DB_HOST: db
    ports:
      - "127.0.0.1:3000:3000"
    depends_on:
      db:
        condition: service_healthy
    networks: [front, back]
    restart: unless-stopped
  db:
    image: postgres:17-alpine
    environment:
      POSTGRES_DB: billetterie
      POSTGRES_USER: billetterie
      POSTGRES_PASSWORD_FILE: /run/secrets/db_password
    secrets:
      - db_password
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U billetterie -d billetterie"]
      interval: 5s
      timeout: 3s
      retries: 5
    networks: [back]
    restart: unless-stopped
networks:
  front:
  back:
    internal: true
volumes:
  pgdata:
secrets:
  db_password:
    file: ./secrets/db_password.txt
`;
const SOL_4 = [
  'cd /srv/billetterie',
  'ls -la',
  'cat .env.recette',
  heredoc('compose.yaml', COMPOSE_4),
  'docker compose config --services',
  'docker compose up -d',
  'docker compose ps',
  'curl -s http://127.0.0.1:3000/readyz',
  'docker compose logs --tail 3 db',
  'docker compose exec api getent hosts db',
  'docker network ls',
  'docker volume ls',
].join('\n');

const SOL_5 = [
  'kubectl get nodes -o wide',
  'kubectl create namespace billetterie',
  'kubectl config set-context --current --namespace=billetterie',
  'kubectl create configmap api-config --from-literal=DB_HOST=pg01.aurora.local --from-literal=DB_NAME=billetterie --from-literal=DB_USER=billetterie --from-literal=LOG_LEVEL=info --from-literal=NODE_ENV=production',
  "kubectl create secret generic api-db --from-literal=DB_PASSWORD='Bt7!rQz-92kL'",
  'mkdir -p ~/k8s',
  heredoc('k8s/api-deploy.yaml', CT.M.deploy('1.5.0')),
  'kubectl apply -f k8s/api-deploy.yaml',
  'kubectl rollout status deployment/api',
  'kubectl get pods -o wide',
  'kubectl expose deployment api --port=80 --target-port=http',
  'kubectl get svc,endpoints',
  'kubectl run curl-test --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -s http://api/readyz',
].join('\n');

const SOL_6 = [
  'kubectl config set-context --current --namespace=billetterie',
  'kubectl create secret tls billetterie-tls --cert=pki/billetterie.crt --key=pki/billetterie.key',
  heredoc('k8s/ingress.yaml', CT.M.ingress),
  'kubectl apply -f k8s/ingress.yaml',
  'curl -s https://billetterie.aurora-sport.fr/healthz',
  'kubectl patch deployment api --type merge -p \'{"spec":{"strategy":{"rollingUpdate":{"maxSurge":1,"maxUnavailable":0}}}}\'',
  'kubectl set image deployment/api api=registry.aurora.local/aurora/billetterie:1.6.0',
  'kubectl annotate deployment api kubernetes.io/change-cause="billetterie 1.6.0 (paiement v2)"',
  'kubectl rollout status deployment/api --timeout=90s',
  'kubectl get pods',
  'kubectl logs deploy/api',
  'kubectl rollout undo deployment/api',
  'kubectl rollout status deployment/api',
  'kubectl patch configmap api-config --type merge -p \'{"data":{"PAYMENT_URL":"https://paiement.aurora-sport.fr/api/v2"}}\'',
  'kubectl set image deployment/api api=registry.aurora.local/aurora/billetterie:1.6.0',
  'kubectl rollout status deployment/api',
  'kubectl rollout history deployment/api',
  'curl -s https://billetterie.aurora-sport.fr/healthz',
].join('\n');

const SOL_7 = [
  'kubectl config set-context --current --namespace=billetterie',
  'kubectl create serviceaccount ci-deployer',
  'kubectl create role ci-deployer --verb=get,list,watch,patch,update --resource=deployments,replicasets,pods',
  'kubectl create rolebinding ci-deployer --role=ci-deployer --serviceaccount=billetterie:ci-deployer',
  'kubectl auth can-i patch deployments --as=system:serviceaccount:billetterie:ci-deployer',
  'kubectl auth can-i get secrets --as=system:serviceaccount:billetterie:ci-deployer',
  'kubectl auth can-i patch deployments -n boutique --as=system:serviceaccount:billetterie:ci-deployer',
  'kubectl label namespace billetterie pod-security.kubernetes.io/enforce=restricted',
  'kubectl patch deployment api -p \'{"spec":{"template":{"spec":{"securityContext":{"runAsNonRoot":true,"runAsUser":1000,"seccompProfile":{"type":"RuntimeDefault"}},"containers":[{"name":"api","securityContext":{"allowPrivilegeEscalation":false,"readOnlyRootFilesystem":true,"capabilities":{"drop":["ALL"]}}}]}}}}\'',
  'kubectl rollout status deployment/api',
  heredoc('k8s/netpol.yaml', CT.M.netpol),
  'kubectl apply -f k8s/netpol.yaml',
  'kubectl get networkpolicy',
  'curl -s https://billetterie.aurora-sport.fr/readyz',
  'kubectl run sonde -n boutique --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -s -m 3 http://api.billetterie/healthz',
].join('\n');

const SOL_8 = [
  'kubectl get nodes',
  'kubectl get pods -n billetterie -o wide',
  'kubectl describe pod -n billetterie -l app=api',
  'kubectl top pods -n billetterie',
  'kubectl set resources deployment api -n billetterie -c api --requests=cpu=250m,memory=384Mi --limits=memory=512Mi',
  'kubectl rollout status deployment/api -n billetterie',
  'kubectl create pdb api -n billetterie --selector=app=api --min-available=2',
  'kubectl describe node k8s-w02',
  'kubectl drain k8s-w02 --ignore-daemonsets --delete-emptydir-data',
  'kubectl autoscale deployment api -n billetterie --cpu-percent=70 --min=3 --max=10',
  'kubectl get hpa -n billetterie',
  'helm list -A',
  'helm get values traefik -n traefik',
  'helm repo add traefik https://traefik.github.io/charts',
  'helm repo update',
  'helm upgrade traefik traefik/traefik -n traefik --version 37.4.0 --reuse-values --set deployment.replicas=3',
  'helm history traefik -n traefik',
  'kubectl get pods -n traefik -o wide',
  'curl -s https://billetterie.aurora-sport.fr/readyz',
].join('\n');

// ---------------------------------------------------------------------------------- missions
G.LABS = [
  {
    id: 'containers-1', n: 1, title: 'Premier conteneur, premières preuves', level: 'Fondation', mins: 15,
    routers: { [B]: {} }, firstWindow: 't:' + B,
    brief: `<p>Mercredi 16 décembre, 9 h 10. Thomas (commercial) veut montrer ce matin la nouvelle page « maillots 2027 » à un partenaire. Les fichiers statiques sont prêts dans <code>/srv/boutique/site</code> sur <code>build01</code>. Karim te demande une prévisualisation <b>propre</b>, pas un bricolage.</p>
      <ul>
        <li>Fais l'inventaire de ce qui tourne déjà : des essais de l'an dernier traînent, et l'un d'eux occupe peut-être le port dont tu as besoin.</li>
        <li>Lance un conteneur nommé <code>boutique-preview</code> à partir d'une image <b>épinglée</b> <code>nginx:1.30-alpine</code>, publié sur le port <b>8080</b> de l'hôte.</li>
        <li>Le site est monté depuis l'hôte, <b>en lecture seule</b>, sur <code>/usr/share/nginx/html</code>.</li>
        <li>Il doit redémarrer après un reboot de <code>build01</code>, sauf si quelqu'un l'a arrêté volontairement.</li>
        <li>Prouve que ça marche : une requête HTTP qui renvoie la page, et un coup d'œil aux journaux.</li>
      </ul>`,
    objectives: [
      { t: 'Conteneurs hérités supprimés : apercu-2025 (qui squattait le port 8080), essai-nginx et essai-node', c: L => !ctr(L, 'apercu-2025') && !ctr(L, 'essai-nginx') && !ctr(L, 'essai-node') },
      { t: 'boutique-preview tourne à partir de nginx:1.30-alpine', c: L => { const c = ctr(L, 'boutique-preview'); return !!c && c.state === 'running' && CT.normRef(c.image).key === 'nginx:1.30-alpine'; } },
      { t: 'Port 8080 de l\'hôte publié vers le port 80 du conteneur', c: L => { const c = ctr(L, 'boutique-preview'); return !!c && c.state === 'running' && c.ports.some(p => p.host === 8080 && p.cont === 80); } },
      { t: '/srv/boutique/site monté en lecture seule sur /usr/share/nginx/html', c: L => { const c = ctr(L, 'boutique-preview'); return !!c && c.mounts.some(m => m.type === 'bind' && m.src === '/srv/boutique/site' && m.dst === '/usr/share/nginx/html' && m.ro); } },
      { t: 'Politique de redémarrage unless-stopped', c: L => { const c = ctr(L, 'boutique-preview'); return !!c && c.restart === 'unless-stopped'; } },
      { t: 'Une requête HTTP sur localhost:8080 renvoie la page de la boutique (200)', c: L => evx(L, 'curl', e => /:8080\/?$/.test(e.url) && e.code === 200 && /Boutique Aurora/.test(e.body)) && !!ctr(L, 'boutique-preview') },
      { t: 'Journaux du conteneur consultés avec docker logs', c: L => evx(L, 'logs', e => e.name === 'boutique-preview') },
    ],
    hints: [
      'Commence par <code>docker ps -a</code> : regarde la colonne <b>PORTS</b> de ce qui tourne encore. Un conteneur arrêté ne bloque aucun port, mais un conteneur <code>Up</code> si.',
      'Un conteneur qui tourne se supprime avec <code>docker rm -f &lt;nom&gt;</code> ; les conteneurs arrêtés avec <code>docker rm</code>. Le nom <code>boutique-preview</code> doit être libre avant ton <code>docker run</code>.',
      'Les options utiles de <code>docker run</code> : <code>-d</code>, <code>--name</code>, <code>-p hôte:conteneur</code>, <code>-v source:destination:ro</code>, <code>--restart unless-stopped</code>. L\'image vient en dernier.',
      'Vérifie avec <code>curl -s http://localhost:8080/</code> puis <code>docker logs --tail 5 boutique-preview</code> ; <code>docker inspect --format \'{{.HostConfig.RestartPolicy.Name}}\'</code> confirme la politique.',
    ],
    solution: { [B]: SOL_1 },
  },
  {
    id: 'containers-2', n: 2, title: 'Le Dockerfile de la billetterie', level: 'Fondation', mins: 25,
    routers: { [B]: {} }, firstWindow: 't:' + B,
    brief: `<p>Sofiane a livré la billetterie avec un <code>Dockerfile</code> écrit à la va-vite (dans <code>/srv/billetterie</code>). Il « marche sur son poste ». Avant qu'il parte en recette, tu dois en faire une image <b>sûre et reproductible</b> : <code>registry.aurora.local/aurora/billetterie:1.4.0</code>.</p>
      <ul>
        <li>Le contexte de build ne doit plus embarquer <code>node_modules</code>, <code>.git</code> ni les fichiers <code>.env</code> (un secret de dev y traîne).</li>
        <li>Les dépendances s'installent avec <code>npm ci</code> <b>avant</b> la copie du code, pour profiter du cache des couches.</li>
        <li>Aucun mot de passe dans l'image : il est fourni à l'exécution depuis <code>/etc/aurora/billetterie.env</code>.</li>
        <li>L'application tourne sous un utilisateur non privilégié et expose un <code>HEALTHCHECK</code> sur <code>/healthz</code> (port 3000).</li>
        <li>Lance le conteneur <code>billetterie</code> (port 3000) et prouve qu'il devient <i>healthy</i> et prêt (<code>/readyz</code>).</li>
      </ul>`,
    objectives: [
      { t: '.dockerignore exclut node_modules, .git et .env', c: L => { const p = (CT.fs.read(L, B, '/srv/billetterie/.dockerignore') || '').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')); return ['node_modules', '.git', '.env'].every(n => CT.ignored(p, n)); } },
      { t: 'Dockerfile : package.json + package-lock.json copiés et npm ci exécuté avant COPY du reste du code', c: L => { const I = dockerfile(L); const iCi = I.findIndex(i => i.kw === 'RUN' && /npm ci/.test(i.args)), iPkg = I.findIndex(i => i.kw === 'COPY' && /package/.test(i.args) && !/^\.\s/.test(i.args)), iAll = I.findIndex(i => i.kw === 'COPY' && /^\.\s+\.?\/?/.test(i.args)); return iPkg >= 0 && iCi > iPkg && iAll > iCi; } },
      { t: 'Image billetterie:1.4.0 reconstruite sans secret (ni ENV DB_PASSWORD, ni fichier .env)', c: L => { const i = img(L, REPO + ':1.4.0'); return !!i && i.built && !i.config.Env.some(e => /^DB_PASSWORD=/.test(e)) && !i.content.files.includes('.env') && i.content.nm !== 'host'; } },
      { t: 'L\'image s\'exécute sous un utilisateur non root', c: L => { const i = img(L, REPO + ':1.4.0'); return !!i && CT.uidOf(i.config.User) !== 0; } },
      { t: 'HEALTHCHECK de l\'image sur /healthz', c: L => { const i = img(L, REPO + ':1.4.0'); return !!i && !!i.config.Healthcheck && /\/healthz/.test(i.config.Healthcheck.test.join(' ')); } },
      { t: 'Conteneur billetterie healthy sur le port 3000, mot de passe fourni à l\'exécution, /readyz à 200', c: L => { const c = ctr(L, 'billetterie'); if (!c || c.state !== 'running' || !c.ports.some(p => p.host === 3000 && p.cont === 3000)) return false; const i = img(L, REPO + ':1.4.0'); return !!i && c.imageId === i.id && !!env(L, c).DB_PASSWORD && healthy(L, c) && CT.httpIn(L, B, L.docker.build01, c, null, 3000, '/readyz').code === 200; } },
    ],
    hints: [
      'Lis l\'existant : <code>cat Dockerfile</code>, <code>ls -la</code>. Le premier <code>docker build</code> affiche deux avertissements BuildKit (<code>SecretsUsedInArgOrEnv</code>, <code>JSONArgsRecommended</code>) et un contexte de plusieurs centaines de Mo : c\'est ton diagnostic.',
      'Pas d\'éditeur ici : écris les fichiers avec un heredoc, par exemple <code>cat &gt; .dockerignore &lt;&lt;\'EOF\'</code>, une entrée par ligne, puis <code>EOF</code>.',
      'Ordre gagnant : <code>FROM</code>, <code>WORKDIR /app</code>, <code>COPY package.json package-lock.json ./</code>, <code>RUN npm ci</code>, <code>COPY . .</code>, <code>RUN npm run build</code>, puis <code>USER node</code>, <code>HEALTHCHECK … CMD ["curl", "-fsS", "http://127.0.0.1:3000/healthz"]</code> et <code>CMD ["node", "dist/server.js"]</code>.',
      'Exécution : <code>docker run -d --name billetterie -p 3000:3000 --env-file /etc/aurora/billetterie.env registry.aurora.local/aurora/billetterie:1.4.0</code>, puis attends l\'intervalle (<code>sleep 20</code>) et relis <code>docker ps</code>.',
    ],
    solution: { [B]: SOL_2 },
  },
  {
    id: 'containers-3', n: 3, title: 'Régime sec : multi-étapes, scan et registre', level: 'Intermédiaire', mins: 30,
    routers: { [B]: {} }, firstWindow: 't:' + B,
    brief: `<p>L'image 1.4.0 est saine mais pèse <b>1,4 Go</b> : elle transporte TypeScript, les outils de compilation et une base Debian complète. Le RSSI demande aussi un scan avant toute publication. La version <b>1.5.0</b> (déjà dans <code>package.json</code>) doit partir dans Harbor aujourd'hui.</p>
      <ul>
        <li>Scanne d'abord la 1.4.0 avec <code>trivy</code> pour mesurer le point de départ.</li>
        <li>Réécris le <code>Dockerfile</code> en <b>deux étapes</b> sur <code>node:24-alpine</code> : on compile dans la première, on n'emporte que <code>dist</code> et les dépendances de production dans la seconde.</li>
        <li>L'image finale doit peser moins de 250 Mo, tourner sans root, garder un <code>HEALTHCHECK</code> qui fonctionne sur Alpine.</li>
        <li>Le scan HIGH/CRITICAL corrigeables de la 1.5.0 doit être vierge.</li>
        <li>Connecte-toi au registre avec le compte robot (<code>robot$aurora+ci</code>, jeton dans <code>~/.harbor-robot</code>) <b>sans</b> mettre le jeton sur la ligne de commande, puis pousse la 1.5.0.</li>
      </ul>`,
    objectives: [
      { t: 'Dockerfile multi-étapes : une étape de build nommée et une étape finale distincte', c: L => { const F = dockerfile(L).filter(i => i.kw === 'FROM'); return F.length >= 2 && / AS \S+/i.test(F[0].args) && dockerfile(L).some(i => i.kw === 'COPY' && /--from=/.test(i.args)); } },
      { t: 'Image billetterie:1.5.0 construite et inférieure à 250 Mo', c: L => { const i = img(L, REPO + ':1.5.0'); return !!i && i.built && i.size < 250; } },
      { t: 'Image finale sans dépendances de développement ni sources TypeScript (dist + dépendances de prod)', c: L => { const i = img(L, REPO + ':1.5.0'); return !!i && i.content.nm === 'prod' && i.content.dist && !i.content.files.includes('src'); } },
      { t: 'Image non root dont le HEALTHCHECK utilise un outil présent dans l\'image', c: L => { const i = img(L, REPO + ':1.5.0'); if (!i || CT.uidOf(i.config.User) === 0 || !i.config.Healthcheck) return false; const t = i.config.Healthcheck.test; const tool = (t[0] === 'CMD-SHELL' ? t[1] : t[1] || '').trim().split(/\s+/)[0].replace(/^.*\//, ''); return i.content.tools.includes(tool) || tool === 'node'; } },
      { t: 'Scan Trivy HIGH,CRITICAL de la 1.5.0 : zéro vulnérabilité', c: L => { const i = img(L, REPO + ':1.5.0'); return !!i && evx(L, 'trivy', e => e.id === i.id && e.filtered && e.crit === 0 && e.high === 0); } },
      { t: 'Connexion au registre par --password-stdin et 1.5.0 poussée (le digest Harbor correspond à l\'image locale)', c: L => { const i = img(L, REPO + ':1.5.0'); const r = (L.registry[REPO] || {})['1.5.0']; const a = L.docker.build01.auth['registry.aurora.local']; return !!i && !!r && !!r.img && r.img.id === i.id && !!a && a.stdin; } },
    ],
    hints: [
      '<code>trivy image --severity HIGH,CRITICAL registry.aurora.local/aurora/billetterie:1.4.0</code> : regarde d\'où viennent les failles (paquets Debian ou dépendances npm de développement).',
      'Première étape : <code>FROM node:24-alpine AS build</code>, <code>npm ci</code> complet, copie de <code>tsconfig.json</code> et <code>src</code>, <code>npm run build</code>. Seconde étape : <code>FROM node:24-alpine</code>, <code>npm ci --omit=dev</code>, puis <code>COPY --from=build /app/dist ./dist</code>.',
      'Alpine n\'a pas <code>curl</code> mais BusyBox fournit <code>wget</code> : <code>HEALTHCHECK … CMD ["wget", "-qO-", "http://127.0.0.1:3000/healthz"]</code>. Garde <code>USER node</code>.',
      'Connexion : <code>cat ~/.harbor-robot | docker login registry.aurora.local -u \'robot$aurora+ci\' --password-stdin</code> (guillemets simples : sinon le shell remplace <code>$aurora</code> par une chaîne vide), puis <code>docker push</code>.',
    ],
    solution: { [B]: SOL_3 },
  },
  {
    id: 'containers-4', n: 4, title: 'Compose : la pile de recette', level: 'Intermédiaire', mins: 25,
    routers: { [B]: {} }, firstWindow: 't:' + B,
    brief: `<p>Léa (Service Desk) doit faire jouer la recette fonctionnelle de la 1.5.0 vendredi. Elle a besoin d'une pile complète et jetable sur <code>build01</code> : l'API et sa propre base PostgreSQL 17, lancées d'une seule commande. Tout se décrit dans <code>/srv/billetterie/compose.yaml</code>.</p>
      <ul>
        <li>Service <code>api</code> : l'image <code>billetterie:1.5.0</code> du registre, variables de <code>.env.recette</code>, <code>DB_HOST=db</code>, publiée <b>uniquement</b> sur <code>127.0.0.1:3000</code>.</li>
        <li>Service <code>db</code> : <code>postgres:17-alpine</code>, données dans un <b>volume nommé</b>, mot de passe fourni par un <b>secret Compose</b> (<code>secrets/db_password.txt</code>), jamais écrit dans le fichier.</li>
        <li>La base n'est joignable que par l'API : réseau <code>back</code> interne, aucun port publié.</li>
        <li>L'API ne démarre qu'une fois la base réellement prête (sonde <code>pg_isready</code>).</li>
      </ul>`,
    objectives: [
      { t: 'Projet Compose billetterie : services api et db en cours d\'exécution', c: L => { const cs = L.docker.build01.containers.filter(c => c.compose && c.compose.project === 'billetterie' && c.state === 'running'); return ['api', 'db'].every(s => cs.some(c => c.compose.service === s)); } },
      { t: 'db : aucun port publié et uniquement sur des réseaux internes', c: L => { const D = L.docker.build01, c = D.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'db'); if (!c || c.ports.length) return false; const ns = Object.keys(c.nets || {}); return ns.length > 0 && ns.every(n => (D.networks.find(x => x.name === n) || {}).internal); } },
      { t: 'Données PostgreSQL dans le volume nommé billetterie_pgdata', c: L => { const c = L.docker.build01.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'db'); return !!c && c.mounts.some(m => m.type === 'volume' && m.src === 'billetterie_pgdata' && m.dst === '/var/lib/postgresql/data'); } },
      { t: 'Mot de passe de la base fourni par un secret Compose (POSTGRES_PASSWORD_FILE), absent de compose.yaml', c: L => { const c = L.docker.build01.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'db'); if (!c) return false; const e = env(L, c); const y = CT.fs.read(L, B, '/srv/billetterie/compose.yaml') || ''; return /^\/run\/secrets\//.test(e.POSTGRES_PASSWORD_FILE || '') && !e.POSTGRES_PASSWORD && !y.includes(CT.DB.rpwd) && c.mounts.some(m => m.type === 'secret'); } },
      { t: 'api attend une base healthy (depends_on: condition service_healthy) et est elle-même healthy', c: L => { const M = CT.composeLoad(L, B, '/srv/billetterie'); if (M.err || !M.svcs.api || !M.svcs.db) return false; const D = L.docker.build01; const a = D.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'api'), d = D.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'db'); return (M.svcs.api.deps.db || {}).condition === 'service_healthy' && !!M.svcs.db.hc && !!a && !!d && healthy(L, a) && healthy(L, d); } },
      { t: 'API publiée seulement sur 127.0.0.1:3000 et /readyz répond 200 (la base est réellement jointe)', c: L => { const a = L.docker.build01.containers.find(x => x.compose && x.compose.project === 'billetterie' && x.compose.service === 'api'); return !!a && a.ports.length > 0 && a.ports.every(p => p.ip === '127.0.0.1') && CT.hostHttp(L, B, 'http://127.0.0.1:3000/readyz').code === 200; } },
    ],
    hints: [
      'Repère les fichiers fournis : <code>ls -la</code>, <code>cat .env.recette</code> (il ne contient pas <code>DB_HOST</code>), <code>secrets/db_password.txt</code>.',
      'Squelette : <code>name: billetterie</code>, <code>services:</code> (<code>api</code>, <code>db</code>), puis <code>networks:</code> (<code>front</code>, <code>back</code> avec <code>internal: true</code>), <code>volumes:</code> (<code>pgdata:</code>) et <code>secrets:</code> (<code>db_password: file: ./secrets/db_password.txt</code>).',
      'Pour <code>db</code> : <code>POSTGRES_PASSWORD_FILE: /run/secrets/db_password</code>, <code>secrets: [db_password]</code>, <code>healthcheck: test: ["CMD-SHELL", "pg_isready -U billetterie -d billetterie"]</code>. Pour <code>api</code> : <code>depends_on: db: condition: service_healthy</code>, <code>ports: ["127.0.0.1:3000:3000"]</code>.',
      'Valide avant de lancer : <code>docker compose config</code>, puis <code>docker compose up -d</code>, <code>docker compose ps</code> et <code>curl -s http://127.0.0.1:3000/readyz</code>.',
    ],
    solution: { [B]: SOL_4 },
  },
  {
    id: 'containers-5', n: 5, title: 'Premier déploiement sur aurora-prod', level: 'Intermédiaire', mins: 30,
    routers: { [K8]: {} }, firstWindow: 't:' + K8,
    brief: `<p>La recette est validée. Karim donne le feu vert : la billetterie 1.5.0 rejoint le cluster <b>aurora-prod</b> (Kubernetes v1.35, 3 nœuds de contrôle, 3 workers). Tu travailles depuis le <code>bastion</code>, en déclaratif.</p>
      <ul>
        <li>Un namespace dédié <code>billetterie</code>.</li>
        <li>La configuration non sensible dans une ConfigMap <code>api-config</code> (<code>DB_HOST=pg01.aurora.local</code>, <code>DB_NAME</code>, <code>DB_USER</code>, <code>LOG_LEVEL</code>, <code>NODE_ENV</code>), le mot de passe de production (voir <code>~/NOTES.md</code>) dans un Secret <code>api-db</code>.</li>
        <li>Un Deployment <code>api</code> de 3 réplicas sur l'image 1.5.0, avec sondes de disponibilité (<code>/readyz</code>) et de vivacité (<code>/healthz</code>), requêtes CPU/mémoire et limite mémoire.</li>
        <li>Un Service <code>api</code> (port 80 vers le port nommé <code>http</code>) qui répartit sur les 3 pods prêts.</li>
      </ul>`,
    objectives: [
      { t: 'Namespace billetterie créé', c: L => !!CT.k.get(L, 'Namespace', null, 'billetterie') },
      { t: 'ConfigMap api-config avec DB_HOST=pg01.aurora.local, DB_NAME, DB_USER et LOG_LEVEL', c: L => { const c = CT.k.get(L, 'ConfigMap', 'billetterie', 'api-config'); return !!c && c.data.DB_HOST === 'pg01.aurora.local' && !!c.data.DB_NAME && !!c.data.DB_USER && !!c.data.LOG_LEVEL; } },
      { t: 'Secret api-db contenant le bon DB_PASSWORD (et non dans la ConfigMap)', c: L => { const s = CT.k.get(L, 'Secret', 'billetterie', 'api-db'), c = CT.k.get(L, 'ConfigMap', 'billetterie', 'api-config'); return !!s && CT.util.b64d(s.data.DB_PASSWORD || '') === CT.DB.pwd && !(c && c.data && c.data.DB_PASSWORD); } },
      { t: 'Deployment api : 3/3 réplicas prêts sur billetterie:1.5.0', c: L => { const d = dep(L, 'billetterie', 'api'), s = dst(L, 'billetterie', 'api'); return !!d && d.spec.replicas === 3 && /billetterie:1\.5\.0$/.test(c0(d).image) && s.complete && s.ready === 3; } },
      { t: 'Sondes readiness /readyz et liveness /healthz, requests CPU/mémoire et limite mémoire', c: L => { const c = c0(dep(L, 'billetterie', 'api')); if (!c) return false; const r = c.resources || {}; return CT.util.dget(c, 'readinessProbe.httpGet.path') === '/readyz' && CT.util.dget(c, 'livenessProbe.httpGet.path') === '/healthz' && !!(r.requests && r.requests.cpu && r.requests.memory) && !!(r.limits && r.limits.memory); } },
      { t: 'Service api : port 80 vers 3000, 3 endpoints prêts', c: L => { const s = CT.k.get(L, 'Service', 'billetterie', 'api'); if (!s) return false; const e = CT.endpointsOf(L, s).filter(x => x.svcPort === 80 && x.port === 3000); return e.length === 3; } },
    ],
    hints: [
      'Repère le terrain : <code>kubectl get nodes -o wide</code>, <code>kubectl get ns</code>, <code>cat ~/NOTES.md</code>. Puis <code>kubectl create namespace billetterie</code> et <code>kubectl config set-context --current --namespace=billetterie</code> pour ne plus répéter <code>-n</code>.',
      'Configuration : <code>kubectl create configmap api-config --from-literal=DB_HOST=pg01.aurora.local …</code> ; secret : <code>kubectl create secret generic api-db --from-literal=DB_PASSWORD=\'…\'</code> (guillemets simples à cause du <code>!</code>).',
      'Écris le manifeste dans <code>k8s/api-deploy.yaml</code> (heredoc) : <code>apiVersion: apps/v1</code>, <code>selector.matchLabels</code> identique aux <code>labels</code> du gabarit, <code>envFrom.configMapRef</code>, <code>env[].valueFrom.secretKeyRef</code>, <code>readinessProbe.httpGet</code>, <code>livenessProbe.httpGet</code>, <code>resources</code>. Puis <code>kubectl apply -f</code>.',
      '<code>kubectl rollout status deployment/api</code>, puis <code>kubectl expose deployment api --port=80 --target-port=http</code> et <code>kubectl get endpoints api</code>. Test interne : <code>kubectl run curl-test --rm -i --restart=Never --image=curlimages/curl:8.17.0 -- curl -s http://api/readyz</code>.',
    ],
    solution: { [K8]: SOL_5 },
  },
  {
    id: 'containers-6', n: 6, title: 'Mise en production sans coupure', level: 'Avancé', mins: 35,
    routers: { [K8]: {} }, firstWindow: 't:' + K8,
    brief: `<p>L'API tourne dans le cluster mais personne ne peut l'atteindre depuis Internet. Et la version <b>1.6.0</b> (nouveau prestataire de paiement) doit partir avant les ventes du match de samedi. Règle de Karim : <b>aucune minute d'indisponibilité</b> pendant la bascule.</p>
      <ul>
        <li>Publie <code>https://billetterie.aurora-sport.fr</code> via l'Ingress Traefik, avec le certificat de la PKI Aurora (<code>~/pki/billetterie.crt</code> et <code>.key</code>).</li>
        <li>Règle la stratégie de mise à jour pour ne jamais descendre sous 3 pods prêts.</li>
        <li>Déploie la 1.6.0 et annote la raison du changement. Si quelque chose casse : diagnostique, <b>reviens en arrière</b>, corrige, recommence.</li>
        <li>L'adresse du prestataire (<code>https://paiement.aurora-sport.fr/api/v2</code>) est une configuration : elle a sa place dans <code>api-config</code>.</li>
      </ul>`,
    objectives: [
      { t: 'Secret billetterie-tls de type kubernetes.io/tls', c: L => { const s = CT.k.get(L, 'Secret', 'billetterie', 'billetterie-tls'); return !!s && s.type === 'kubernetes.io/tls'; } },
      { t: 'Ingress billetterie : classe traefik, hôte billetterie.aurora-sport.fr, TLS billetterie-tls, service api:80', c: L => { const i = CT.k.get(L, 'Ingress', 'billetterie', 'billetterie'); if (!i) return false; const r = (i.spec.rules || []).find(x => x.host === 'billetterie.aurora-sport.fr'); const p = r && CT.util.dget(r, 'http.paths.0'); return i.spec.ingressClassName === 'traefik' && !!p && p.backend.service.name === 'api' && (p.backend.service.port.number === 80 || p.backend.service.port.name === 'http') && (i.spec.tls || []).some(t => t.secretName === 'billetterie-tls' && (t.hosts || []).includes('billetterie.aurora-sport.fr')); } },
      { t: 'Stratégie RollingUpdate maxUnavailable 0 et maxSurge 1', c: L => { const d = dep(L, 'billetterie', 'api'); const r = d && CT.util.dget(d, 'spec.strategy.rollingUpdate'); return !!r && String(r.maxUnavailable) === '0' && String(r.maxSurge) === '1'; } },
      { t: 'PAYMENT_URL fournie par la ConfigMap api-config (pas écrite en dur dans le Deployment)', c: L => { const c = CT.k.get(L, 'ConfigMap', 'billetterie', 'api-config'), d = dep(L, 'billetterie', 'api'); return !!c && c.data.PAYMENT_URL === CT.PAY && !!d && !(c0(d).env || []).some(e => e.name === 'PAYMENT_URL'); } },
      { t: 'api déployée en 1.6.0 : déploiement terminé, 3/3 pods prêts', c: L => { const d = dep(L, 'billetterie', 'api'), s = dst(L, 'billetterie', 'api'); return !!d && /billetterie:1\.6\.0$/.test(c0(d).image) && s.complete && s.ready >= 3; } },
      { t: 'Un retour arrière (rollout undo) a bien eu lieu pendant l\'incident', c: L => { const d = dep(L, 'billetterie', 'api'); return !!d && CT.rsOf(L, d).some(r => r.revHist.length > 0); } },
      { t: 'https://billetterie.aurora-sport.fr/healthz répond 200 en version 1.6.0, certificat valide', c: L => { const r = CT.publicOk(L, '/healthz'); return !!r && /1\.6\.0/.test(r.body); } },
    ],
    hints: [
      '<code>kubectl create secret tls billetterie-tls --cert=pki/billetterie.crt --key=pki/billetterie.key</code>, puis un Ingress (<code>networking.k8s.io/v1</code>) avec <code>ingressClassName: traefik</code>, <code>tls</code>, et une règle <code>path: /</code> <code>pathType: Prefix</code> vers <code>api</code> port 80. Teste avec <code>curl -s https://billetterie.aurora-sport.fr/healthz</code>.',
      'Stratégie : <code>kubectl patch deployment api --type merge -p \'{"spec":{"strategy":{"rollingUpdate":{"maxSurge":1,"maxUnavailable":0}}}}\'</code>. Puis <code>kubectl set image deployment/api api=…:1.6.0</code> et <code>kubectl annotate deployment api kubernetes.io/change-cause="…"</code>.',
      'Si <code>kubectl rollout status --timeout=90s</code> n\'aboutit pas : <code>kubectl get pods</code>, <code>kubectl logs deploy/api</code>. Remets la production d\'aplomb avec <code>kubectl rollout undo deployment/api</code> avant de chercher la cause.',
      'La 1.6.0 exige <code>PAYMENT_URL</code> : <code>kubectl patch configmap api-config --type merge -p \'{"data":{"PAYMENT_URL":"https://paiement.aurora-sport.fr/api/v2"}}\'</code>, puis relance le <code>set image</code> et vérifie <code>kubectl rollout history deployment/api</code>.',
    ],
    solution: { [K8]: SOL_6 },
  },
  {
    id: 'containers-7', n: 7, title: 'Moindre privilège : RBAC, PodSecurity, NetworkPolicy', level: 'Avancé', mins: 35,
    routers: { [K8]: {} }, firstWindow: 't:' + K8,
    brief: `<p>Audit de l'ANSSI dans trois semaines, et Ondalis (le prestataire) branche sa chaîne CI sur le cluster lundi. Aujourd'hui, n'importe quel pod du cluster peut parler à la billetterie, et la billetterie peut joindre n'importe quoi. Tu fermes tout, puis tu rouvres le strict nécessaire.</p>
      <ul>
        <li>Un compte de service <code>ci-deployer</code> qui peut <b>lire et mettre à jour les Deployments</b> de <code>billetterie</code>, rien d'autre : ni les secrets, ni les autres namespaces.</li>
        <li>Le namespace applique le profil <b>restricted</b> des Pod Security Standards ; les pods de l'API doivent le respecter.</li>
        <li>Réseau : tout interdit par défaut (entrées et sorties), puis seulement Traefik vers l'API sur son port, et l'API vers le DNS du cluster et la base <code>10.20.0.70:5432</code>.</li>
        <li>La billetterie publique doit rester disponible pendant et après l'opération.</li>
      </ul>`,
    objectives: [
      { t: 'ServiceAccount ci-deployer créé dans billetterie', c: L => !!CT.k.get(L, 'ServiceAccount', 'billetterie', 'ci-deployer') },
      { t: 'ci-deployer peut lire et patcher les Deployments de billetterie', c: L => ['get', 'patch'].every(v => CT.canI(L, sa('billetterie', 'ci-deployer'), v, 'deployments', 'billetterie')) },
      { t: 'ci-deployer ne lit pas les secrets et n\'agit pas hors de billetterie (pas de ClusterRoleBinding)', c: L => !!CT.k.get(L, 'ServiceAccount', 'billetterie', 'ci-deployer') && !CT.canI(L, sa('billetterie', 'ci-deployer'), 'get', 'secrets', 'billetterie') && !CT.canI(L, sa('billetterie', 'ci-deployer'), 'patch', 'deployments', 'boutique') && !CT.k.list(L, 'ClusterRoleBinding').some(b => (b.subjects || []).some(s => s.kind === 'ServiceAccount' && s.name === 'ci-deployer')) },
      { t: 'Namespace billetterie étiqueté pod-security.kubernetes.io/enforce=restricted', c: L => CT.nsLabels(L, 'billetterie')['pod-security.kubernetes.io/enforce'] === 'restricted' },
      { t: 'Pods de l\'API conformes au profil restricted, 3/3 prêts', c: L => { const d = dep(L, 'billetterie', 'api'), s = dst(L, 'billetterie', 'api'); return !!d && CT.psaViolations(d.spec.template.spec, 'restricted').length === 0 && s.complete && s.ready >= 3; } },
      { t: 'NetworkPolicy de refus par défaut (tous les pods, Ingress et Egress)', c: L => CT.k.list(L, 'NetworkPolicy', 'billetterie').some(n => !Object.keys(CT.util.dget(n, 'spec.podSelector.matchLabels') || {}).length && !(CT.util.dget(n, 'spec.podSelector.matchExpressions') || []).length && ['Ingress', 'Egress'].every(t => (n.spec.policyTypes || []).includes(t)) && !(n.spec.ingress || []).length && !(n.spec.egress || []).length) },
      { t: 'La billetterie publique répond (/readyz à 200) et un pod du namespace boutique ne peut plus joindre l\'API', c: L => !!CT.publicOk(L, '/readyz') && !!CT.k.list(L, 'NetworkPolicy', 'billetterie').length && !!CT.svcHttp(L, { ns: 'boutique', labels: { app: 'boutique-web' } }, 'api.billetterie', 80, '/healthz').curlErr },
    ],
    hints: [
      'RBAC impératif : <code>kubectl create serviceaccount ci-deployer</code>, <code>kubectl create role ci-deployer --verb=get,list,watch,patch,update --resource=deployments,replicasets,pods</code>, <code>kubectl create rolebinding ci-deployer --role=ci-deployer --serviceaccount=billetterie:ci-deployer</code>. Contrôle avec <code>kubectl auth can-i … --as=system:serviceaccount:billetterie:ci-deployer</code>.',
      '<code>kubectl label namespace billetterie pod-security.kubernetes.io/enforce=restricted</code> : lis les avertissements, ils listent exactement ce qui manque aux pods actuels.',
      'L\'image tourne sous <code>USER node</code> (nom, pas UID) : avec <code>runAsNonRoot</code>, le kubelet exige un UID numérique. Patch stratégique : <code>securityContext</code> de pod (<code>runAsNonRoot</code>, <code>runAsUser: 1000</code>, <code>seccompProfile.type: RuntimeDefault</code>) et de conteneur (<code>allowPrivilegeEscalation: false</code>, <code>capabilities.drop: ["ALL"]</code>).',
      'Trois NetworkPolicy : <code>default-deny</code> (<code>podSelector: {}</code>, <code>policyTypes: [Ingress, Egress]</code>), une entrée depuis le namespace <code>traefik</code> sur le port <b>3000</b> du pod (pas 80 : c\'est le port du Service), une sortie vers <code>kube-dns</code> (UDP/TCP 53) et <code>10.20.0.70/32</code> port 5432.',
    ],
    solution: { [K8]: SOL_7 },
  },
  {
    id: 'containers-8', n: 8, title: 'Boss : le samedi du match', level: 'Avancé', mins: 40,
    routers: { [K8]: {} }, firstWindow: 't:' + K8,
    brief: `<p><b>Samedi 19 décembre, 19 h 40.</b> Coup d'envoi à 21 h, 1 840 paniers ouverts. Hugo (Service Desk) t'appelle : « la billetterie rame et sort des erreurs 404 par moments ». Sur ton écran, tout clignote.</p>
      <ul>
        <li>Trouve pourquoi les pods de l'API redémarrent en boucle, et corrige durablement (sans revenir à une version antérieure).</li>
        <li>Le worker <code>k8s-w02</code> signale une pression disque : sors-le du service proprement, sans jamais passer sous 2 pods d'API disponibles.</li>
        <li>La charge va encore tripler : l'API doit s'adapter seule entre 3 et au moins 8 réplicas, sur l'utilisation CPU.</li>
        <li>Traefik, l'unique porte d'entrée, tourne sur un seul pod : passe-le à 3 réplicas <b>par Helm</b>, sans perdre la configuration de production de la release.</li>
        <li>À 20 h 30, <code>https://billetterie.aurora-sport.fr/readyz</code> doit répondre.</li>
      </ul>`,
    objectives: [
      { t: 'Diagnostic posé : OOMKilled identifié (kubectl describe ou logs --previous d\'un pod de l\'API)', c: L => evx(L, 'describe', e => e.kind === 'Pod' && e.ns === 'billetterie' && e.reason === 'OOMKilled') || evx(L, 'klogs', e => e.prev && e.reason === 'OOMKilled') },
      { t: 'API corrigée : limite mémoire ≥ 512Mi, requête mémoire ≥ 384Mi, tous les pods prêts sans OOMKilled', c: L => { const d = dep(L, 'billetterie', 'api'), s = dst(L, 'billetterie', 'api'); if (!d) return false; const r = c0(d).resources || {}; return CT.util.memMi(CT.util.dget(r, 'limits.memory')) >= 512 && CT.util.memMi(CT.util.dget(r, 'requests.memory')) >= 384 && /1\.6\.0$/.test(c0(d).image) && s.complete && s.pods.every(x => x.v.ready && !x.v.last); } },
      { t: 'k8s-w02 cordonné et vidé : plus aucun pod applicatif dessus', c: L => { const n = L.k8s.nodes.find(x => x.name === 'k8s-w02'); return n.unschedulable && !CT.k.list(L, 'Pod').some(p => p.spec.nodeName === 'k8s-w02' && !p.static && p.owner !== 'DaemonSet'); } },
      { t: 'PodDisruptionBudget sur app=api garantissant au moins 2 pods disponibles', c: L => CT.k.list(L, 'PodDisruptionBudget', 'billetterie').some(p => CT.selMatch(p.spec.selector, { app: 'api' }) && CT.intOrPct(p.spec.minAvailable, 3, true) >= 2) },
      { t: 'HorizontalPodAutoscaler api : min 3, max ≥ 8, cible CPU ≤ 80 %', c: L => CT.k.list(L, 'HorizontalPodAutoscaler', 'billetterie').some(h => h.spec.scaleTargetRef.name === 'api' && (h.spec.minReplicas || 1) >= 3 && h.spec.maxReplicas >= 8 && (h.spec.metrics || []).some(m => CT.util.dget(m, 'resource.name') === 'cpu' && CT.util.dget(m, 'resource.target.averageUtilization') <= 80)) },
      { t: 'Release Helm traefik mise à jour : 3 réplicas prêts, valeurs de production conservées (IP MetalLB, redirection HTTPS)', c: L => { const r = L.helm.rel['traefik/traefik']; const s = dst(L, 'traefik', 'traefik'); return !!r && r.rev >= 2 && CT.util.dget(r.values, 'deployment.replicas') === 3 && (CT.util.dget(r.values, 'service.annotations') || {})['metallb.io/loadBalancerIPs'] === '10.20.40.50' && CT.util.dget(r.values, 'ports.web.redirections.entryPoint.to') === 'websecure' && !!s && s.ready >= 3; } },
      { t: 'https://billetterie.aurora-sport.fr/readyz répond 200', c: L => !!CT.publicOk(L, '/readyz') },
    ],
    hints: [
      'Lis avant d\'agir : <code>kubectl get nodes</code>, <code>kubectl get pods -n billetterie -o wide</code>, <code>kubectl describe pod -n billetterie -l app=api</code> (regarde <b>Last State</b>) et <code>kubectl top pods -n billetterie</code>.',
      'Le jour de match, l\'API consomme plus de mémoire que sa limite : <code>kubectl set resources deployment api -n billetterie -c api --requests=cpu=250m,memory=384Mi --limits=memory=512Mi</code>, puis <code>kubectl rollout status</code>.',
      'Ordre sûr : d\'abord des pods sains, puis <code>kubectl create pdb api -n billetterie --selector=app=api --min-available=2</code>, puis <code>kubectl drain k8s-w02 --ignore-daemonsets --delete-emptydir-data</code> (un drain avec PDB sur des pods en échec reste bloqué). Ensuite <code>kubectl autoscale deployment api -n billetterie --cpu-percent=70 --min=3 --max=10</code>.',
      'Helm : <code>helm get values traefik -n traefik</code> montre ce qu\'il ne faut pas perdre. <code>helm repo add traefik https://traefik.github.io/charts</code>, <code>helm repo update</code>, puis <code>helm upgrade traefik traefik/traefik -n traefik --version 37.4.0 --reuse-values --set deployment.replicas=3</code>.',
    ],
    solution: { [K8]: SOL_8 },
  },
];
CT.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
