(function (G) {
  'use strict';

  const LABS = [
    {
      id: 'vuln-1',
      n: 1,
      title: 'Inventaire CMDB et couverture authentifiée',
      level: 'Fondation',
      mins: 15,
      routers: { 'web01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>Karim te demande un état fiable du parc Aurora avant le comité sécurité de lundi. Aujourd’hui, plusieurs actifs échappent aux contrôles authentifiés : <code>borne07</code> est remontée uniquement par agent sans responsable ni criticité adaptée à la billetterie, et les identifiants d’analyse sont refusés sur <code>borne07</code> et <code>mon01</code>.</p>
<p>Ton objectif : corriger l’inventaire de <code>borne07</code> dans Tenable Vulnerability Management, rétablir les identifiants d’analyse, lancer les analyses authentifiées nécessaires et porter la couverture globale à au moins <b>50 %</b>.</p>
<ul>
<li>Affecte <b>Hugo</b> comme responsable de <code>borne07</code>, passe sa source à <code>CMDB</code> et sa criticité à <code>4</code> (Billetterie).</li>
<li>Autorise les identifiants d’analyse sur <code>borne07</code> et <code>mon01</code>.</li>
<li>Exécute une analyse authentifiée réussie sur <code>borne07</code>, <code>mon01</code> et <code>web01</code>.</li>
<li>Atteins au moins <b>50 %</b> de couverture authentifiée sur le parc.</li>
</ul>`,
      objectives: [
        {
          t: 'borne07 : responsable Hugo, source CMDB et criticité 4/4',
          c: (L, V) => {
            const a = V.asset(L, 'borne07');
            return a.owner === 'Hugo' && a.source === 'CMDB' && a.criticality === 4;
          }
        },
        {
          t: 'Identifiants d’analyse autorisés sur borne07 et mon01',
          c: (L, V) => V.asset(L, 'borne07').credential && V.asset(L, 'mon01').credential
        },
        {
          t: 'Preuve authentifiée fraîche sur borne07 et mon01',
          c: (L, V) => V.evidence(L, V.finding(L, V.asset(L, 'borne07'))) && V.evidence(L, V.finding(L, V.asset(L, 'mon01')))
        },
        {
          t: 'Preuve authentifiée fraîche sur web01',
          c: (L, V) => V.evidence(L, V.finding(L, V.asset(L, 'web01')))
        },
        {
          t: 'Couverture authentifiée du parc ≥ 50 %',
          c: (L, V) => V.metrics(L).coverage >= 50
        }
      ],
      hints: [
        'Dans Tenable VM, ouvre <b>Explorer › Actifs</b> et clique sur <code>borne07</code> pour afficher sa fiche.',
        'Dans le panneau <b>Propriétés et gouvernance</b> de <code>borne07</code>, choisis <b>Hugo</b>, source <b>CMDB</b>, criticité <b>4 — Critique</b>, coche <b>Identifiants d’analyse autorisés</b>, puis <b>Enregistrer</b>.',
        'Ouvre ensuite la fiche <code>mon01</code> : clique sur <b>Autoriser les identifiants</b> puis sur <b>Analyse authentifiée</b>. Fais de même pour <code>borne07</code> et <code>web01</code>.',
        'Au terminal, l’outil interne lance les mêmes analyses : <code>vigie-cli scan --auth web01</code>, <code>vigie-cli scan --auth mon01</code> et <code>vigie-cli scan --auth borne07</code>.'
      ],
      solutionSteps: [
        'Tenable VM → Explorer › Actifs → borne07 : Responsable = Hugo, Source d’inventaire = CMDB, Criticité = 4 — Critique, cocher « Identifiants d’analyse autorisés », puis « Enregistrer ».',
        'Sur la fiche borne07 : cliquer sur « Analyse authentifiée ».',
        'Explorer › Actifs → mon01 : cliquer sur « Autoriser les identifiants » puis « Analyse authentifiée ».',
        'Explorer › Actifs → web01 : cliquer sur « Analyse authentifiée » (ou vigie-cli scan --auth web01 au terminal).'
      ],
      solve: (L, V) => {
        V.edit(L, 'borne07', { owner: 'Hugo', criticality: 4, credential: true });
        V.edit(L, 'mon01', { credential: true });
        V.scan(L, 'borne07', 'Authentifié');
        V.scan(L, 'mon01', 'Authentifié');
        V.scan(L, 'web01', 'Authentifié');
      }
    },
    {
      id: 'vuln-2',
      n: 2,
      title: 'Scans authentifiés, rétroportage et faux positifs',
      level: 'Fondation',
      mins: 20,
      routers: { 'mon01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>L’analyse réseau sans identifiants de la nuit a levé une alerte sur <code>mon01</code> (dossier <code>R102</code>) concernant <code>aurora-agent</code>. Sofiane affirme que le paquet a déjà été corrigé par rétroportage Debian/Ubuntu (<code>1.8-5</code>), même si la bannière réseau affiche toujours <code>1.8</code>.</p>
<p>Prouve la réalité par une analyse authentifiée, classe le faux positif avec une justification rigoureuse, puis planifie un audit authentifié récurrent dans Tenable VM.</p>
<ul>
<li>Exécute une analyse sans identifiants sur <code>mon01</code> pour constater la limite de la bannière.</li>
<li>Autorise les identifiants sur <code>mon01</code> et lance une analyse authentifiée confirmant la révision <code>1.8-5</code>.</li>
<li>Classe le dossier <code>R102</code> en <b>Faux positif</b> en justifiant le rétroportage.</li>
<li>Crée une analyse planifiée (modèle « Audit des correctifs authentifié », fréquence ≥ 24 h) ciblant <code>web01</code> et <code>mon01</code>.</li>
</ul>`,
      objectives: [
        {
          t: 'Analyse sans identifiants exécutée sur mon01 pour comparaison',
          c: (L) => L.runs.some(r => r.host === 'mon01' && r.method === 'Externe')
        },
        {
          t: 'Analyse authentifiée réussie sur mon01 (preuve fraîche)',
          c: (L, V) => V.evidence(L, V.finding(L, V.asset(L, 'mon01')))
        },
        {
          t: 'Dossier R102 classé en Faux positif avec preuve de rétroportage',
          c: (L, V) => V.status(L, V.get(L, 'R102')) === 'Faux positif'
        },
        {
          t: 'Audit authentifié planifié (fréquence ≥ 24 h) ciblant web01 et mon01',
          c: (L) => L.plans.some(p => p.active && p.method === 'Authentifié' && p.period >= 24 && p.hosts.includes('web01') && p.hosts.includes('mon01'))
        }
      ],
      hints: [
        'Depuis le terminal <code>mon01</code>, lance <code>dpkg -l</code> pour vérifier que la version installée et active de <code>aurora-agent</code> est bien <code>1.8-5</code>.',
        'Dans Tenable VM → Explorer › Actifs → <code>mon01</code>, lance d’abord une <b>Analyse sans identifiants</b>, puis clique sur <b>Autoriser les identifiants</b> et <b>Analyse authentifiée</b>. Compare la <b>Sortie du plugin</b> avant et après.',
        'Ouvre le résultat <code>R102</code> (Explorer › Résultats) et remplis le panneau <b>Faux positif</b> en citant la révision rétroportée <code>1.8-5</code>.',
        'Va dans <b>Analyses › Créer une analyse</b> : modèle <b>Audit des correctifs authentifié</b>, coche <code>web01</code> et <code>mon01</code>, fréquence <b>24</b> h, puis <b>Enregistrer</b>.'
      ],
      solutionSteps: [
        'Fiche mon01 : « Analyse sans identifiants » (ou vigie-cli scan --ext mon01).',
        'Fiche mon01 : « Autoriser les identifiants » puis « Analyse authentifiée ».',
        'Explorer › Résultats → R102 : panneau « Faux positif », motif du rétroportage aurora-agent 1.8-5, puis « Classer faux positif ».',
        'Analyses › Créer une analyse : modèle « Audit des correctifs authentifié », cibles web01 et mon01, fréquence 24 h, « Enregistrer ».'
      ],
      solve: (L, V) => {
        V.scan(L, 'mon01', 'Externe');
        V.edit(L, 'mon01', { credential: true });
        V.scan(L, 'mon01', 'Authentifié');
        V.dismiss(L, 'R102', 'Rétroportage confirmé par scan authentifié : paquet aurora-agent 1.8-5 actif en mémoire.');
        V.plan(L, 'Collecte quotidienne critique', ['web01', 'mon01'], 'Authentifié', 12, 24);
      }
    },
    {
      id: 'vuln-3',
      n: 3,
      title: 'Priorisation par le risque, tickets et SLA',
      level: 'Intermédiaire',
      mins: 20,
      routers: { 'web01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>Plusieurs vulnérabilités coexistent sur le parc Aurora : <code>web01</code> (<code>R101</code>, exposé sur Internet, CISA KEV, EPSS 72 %), <code>gw-boutique</code> (<code>R107</code>, exposé sur Internet, criticité 4) et <code>archive01</code> (<code>R103</code>, isolé, criticité 1).</p>
<p>Organise le triage : qualifie les preuves, affecte les tickets aux bonnes équipes, ajuste la priorité de <code>archive01</code> si nécessaire, et configure une alerte de veille pour la billetterie.</p>
<ul>
<li>Obtiens une preuve authentifiée fraîche (analyse authentifiée) sur <code>web01</code> (<code>R101</code>) et <code>gw-boutique</code> (<code>R107</code>).</li>
<li>Affecte un ticket de remédiation à <b>Quentin</b> sur <code>R101</code> et à <b>Ondalis</b> sur <code>R107</code>.</li>
<li>Affecte un ticket à <b>Ondalis</b> sur <code>R103</code> (<code>archive01</code>) et confirme/arbitre sa priorité à <code>P4</code> avec une justification métier (serveur isolé, criticité 1).</li>
<li>Crée un abonnement de veille sur le service <b>Billetterie</b> à partir de la priorité <b>P2</b> pour <b>Quentin</b>.</li>
</ul>`,
      objectives: [
        {
          t: 'Preuve authentifiée fraîche sur web01 (R101) et gw-boutique (R107)',
          c: (L, V) => V.evidence(L, V.get(L, 'R101')) && V.evidence(L, V.get(L, 'R107'))
        },
        {
          t: 'Ticket affecté à Quentin sur R101 (web01)',
          c: (L, V) => V.get(L, 'R101').ticket?.owner === 'Quentin'
        },
        {
          t: 'Ticket affecté à Ondalis sur R107 (gw-boutique)',
          c: (L, V) => V.get(L, 'R107').ticket?.owner === 'Ondalis'
        },
        {
          t: 'R103 (archive01) : ticket affecté à Ondalis et priorité arbitrée à P4',
          c: (L, V) => V.get(L, 'R103').ticket?.owner === 'Ondalis' && V.priority(L, V.get(L, 'R103')) === 'P4' && !!V.get(L, 'R103').rating
        },
        {
          t: 'Abonnement de veille créé pour Billetterie (seuil P2, Quentin)',
          c: (L) => L.subscriptions.some(s => s.service === 'Billetterie' && s.priority === 'P2' && s.owner === 'Quentin')
        }
      ],
      hints: [
        'Commence par une <b>Analyse authentifiée</b> sur <code>web01</code> et <code>gw-boutique</code> (fiche de l’actif ou <code>vigie-cli scan --auth</code>). Compare leur VPR et leur présence au catalogue KEV.',
        'Ouvre <code>R101</code> puis <code>R107</code> (Explorer › Résultats) et remplis le panneau <b>Ticket de remédiation</b> avec une consigne claire (fenêtre de maintenance et test attendu).',
        'Sur <code>R103</code>, crée le ticket pour Ondalis puis utilise le panneau <b>Arbitrage de priorité</b> pour retenir <b>P4</b> avec une justification.',
        'Dans <b>Paramètres › Abonnements d’alerte</b>, ajoute un abonnement : service <b>Billetterie</b>, à partir de <b>P2</b>, destinataire <b>Quentin</b>.'
      ],
      solutionSteps: [
        'Lancer une analyse authentifiée sur web01 et gw-boutique.',
        'Explorer › Résultats → R101 : panneau « Ticket de remédiation », responsable Quentin, « Affecter le ticket ».',
        'Explorer › Résultats → R107 : ticket affecté à Ondalis.',
        'Explorer › Résultats → R103 : ticket à Ondalis, puis « Arbitrage de priorité » à P4 (serveur isolé, criticité 1).',
        'Paramètres › Abonnements d’alerte : Billetterie, à partir de P2, destinataire Quentin, « Ajouter l’abonnement ».'
      ],
      solve: (L, V) => {
        V.scan(L, 'web01', 'Authentifié');
        V.scan(L, 'gw-boutique', 'Authentifié');
        V.ticket(L, 'R101', 'Quentin', 'Urgence P1 KEV sur le portail de billetterie exposé Internet.');
        V.ticket(L, 'R107', 'Ondalis', 'Mise à jour firmware passerelle boutique avec bascule HA.');
        V.ticket(L, 'R103', 'Ondalis', 'Traitement planifié dans le cycle trimestriel archives.');
        V.rate(L, 'R103', 'P4', 'Serveur isolé sans exposition Internet et criticité métier 1/4.');
        V.watch(L, 'Billetterie', 'P2', 'Quentin');
      }
    },
    {
      id: 'vuln-4',
      n: 4,
      title: 'Remédiation Linux, activation et unattended-upgrades',
      level: 'Intermédiaire',
      mins: 25,
      routers: { 'web01': {}, 'bastion': {} },
      consoles: ['vigie'],
      firstWindow: 't:web01',
      brief: `<p>Deux serveurs Linux critiques sont vulnérables : <code>web01</code> (<code>R101</code>, portail de billetterie — rechargement de service requis) et <code>bastion</code> (<code>R112</code>, composant cœur système — redémarrage complet requis).</p>
<p>Applique les correctifs depuis les terminaux Linux, active les nouvelles révisions en mémoire, active <code>unattended-upgrades</code> sur <code>web01</code>, puis valide la recette métier, le scan authentifié et la clôture des deux dossiers.</p>
<ul>
<li>Sur <code>web01</code> : mettre à jour l’index APT, installer <code>aurora-web</code>, relancer le service, activer <code>unattended-upgrades</code> (<code>dpkg-reconfigure</code>), exécuter la recette, relancer une analyse authentifiée et clore <code>R101</code>.</li>
<li>Sur <code>bastion</code> : vérifier l’exposition avec OpenSCAP, mettre à jour l’index APT, installer <code>aurora-core</code>, redémarrer le serveur (<code>reboot</code>), exécuter la recette, relancer une analyse authentifiée et clore <code>R112</code>.</li>
</ul>`,
      objectives: [
        {
          t: 'web01 : aurora-web 3.4.1-2 actif en mémoire (sans redémarrage en attente)',
          c: (L, V) => {
            const a = V.asset(L, 'web01');
            return a.active === V.catalog.web.fixed && !a.pending;
          }
        },
        {
          t: 'web01 : mises à jour automatiques de sécurité (unattended-upgrades) activées',
          c: (L, V) => V.asset(L, 'web01').automatic === true
        },
        {
          t: 'Dossier R101 (web01) clos avec recette validée et preuve authentifiée fraîche',
          c: (L, V) => V.status(L, V.get(L, 'R101')) === 'Clos'
        },
        {
          t: 'bastion : aurora-core 5.2-8 actif après redémarrage complet',
          c: (L, V) => {
            const a = V.asset(L, 'bastion');
            return a.active === V.catalog.core.fixed && !a.pending;
          }
        },
        {
          t: 'Dossier R112 (bastion) clos avec recette validée et preuve authentifiée fraîche',
          c: (L, V) => V.status(L, V.get(L, 'R112')) === 'Clos'
        },
        {
          t: 'Tickets affectés sur R101 et R112 avec preuves authentifiées fraîches',
          c: (L, V) => !!V.get(L, 'R101').ticket && !!V.get(L, 'R112').ticket && V.evidence(L, V.get(L, 'R101')) && V.evidence(L, V.get(L, 'R112'))
        }
      ],
      hints: [
        'Sur le terminal <code>web01</code> : exécute <code>debsecan</code>, <code>apt-cache policy aurora-web</code>, <code>sudo apt-get update</code>, <code>sudo apt-get install aurora-web</code>, <code>sudo needrestart -r l</code> puis <code>sudo systemctl restart aurora-web</code>.',
        'Active les mises à jour automatiques sur <code>web01</code> avec <code>sudo dpkg-reconfigure -plow unattended-upgrades</code>, puis contrôle <code>cat /etc/apt/apt.conf.d/20auto-upgrades</code>.',
        'Sur <code>bastion</code>, après <code>sudo apt-get update</code> et <code>sudo apt-get install aurora-core</code>, vérifie <code>sudo needrestart -r l</code> puis redémarre : <code>sudo reboot</code>.',
        'Avant de clore un dossier (<code>vigie-cli close R101</code>), vérifie que le ticket est affecté, que la recette est passée (<code>vigie-cli test web01</code>) et qu’un scan authentifié a été relancé après l’activation (<code>vigie-cli scan --auth web01</code>).'
      ],
      solution: {
        'web01': 'nmap -sV -p 443 web01\ndebsecan\napt-cache policy aurora-web\nsudo apt-get update\nsudo apt-get install aurora-web\nsudo needrestart -r l\nsudo systemctl restart aurora-web\ndpkg -l aurora-web\nsudo dpkg-reconfigure -plow unattended-upgrades\ncat /etc/apt/apt.conf.d/20auto-upgrades\nvigie-cli ticket R101 Quentin Correctif KEV billetterie\nvigie-cli test web01\nvigie-cli scan --auth web01\nvigie-cli close R101',
        'bastion': 'uname -r\noscap oval eval --report rapport-oval.html com.ubuntu.noble.usn.oval.xml\napt-cache policy aurora-core\nsudo apt-get update\nsudo apt-get install aurora-core\nsudo needrestart -r l\nsudo reboot\nvigie-cli ticket R112 Quentin Correctif noyau bastion\nvigie-cli test bastion\nvigie-cli scan --auth bastion\nvigie-cli close R112'
      },
      solutionSteps: [
        'Sur web01 : apt-get update → apt-get install aurora-web → systemctl restart aurora-web → dpkg-reconfigure -plow unattended-upgrades.',
        'Affecter le ticket R101, exécuter la recette métier, lancer une analyse authentifiée puis clore R101.',
        'Sur bastion : apt-get update → apt-get install aurora-core → reboot.',
        'Affecter le ticket R112, exécuter la recette métier, lancer une analyse authentifiée puis clore R112.'
      ],
      solve: (L, V) => {
        V.update(L, 'web01');
        V.install(L, 'web01');
        V.activate(L, 'web01', 'service');
        V.edit(L, 'web01', { automatic: true, channel: 'unattended-upgrades' });
        V.ticket(L, 'R101', 'Quentin', 'Remédiation P1 KEV sur le portail web01.');
        V.test(L, 'web01');
        V.scan(L, 'web01', 'Authentifié');
        V.close(L, 'R101');
        V.update(L, 'bastion');
        V.install(L, 'bastion');
        V.activate(L, 'bastion', 'boot');
        V.ticket(L, 'R112', 'Quentin', 'Remédiation noyau sur bastion.');
        V.test(L, 'bastion');
        V.scan(L, 'bastion', 'Authentifié');
        V.close(L, 'R112');
      }
    },
    {
      id: 'vuln-5',
      n: 5,
      title: 'Anneaux de déploiement Windows (Pilote → Limité → Général)',
      level: 'Intermédiaire',
      mins: 25,
      routers: { 'adm-ql01': {}, 'caisse01': {}, 'vente01': {}, 'SRV-NPS01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>Une mise à jour cumulative Windows doit être déployée sur le parc (Intune / Autopatch / WSUS). Chez Aurora, on ne déploie jamais tout le parc d’un coup : on valide l’anneau <b>Pilote</b> (<code>adm-ql01</code>), on observe <b>2 heures</b>, puis on passe à <b>Limité</b> (<code>caisse01</code>), on observe <b>2 heures</b>, et enfin on déploie l’anneau <b>Général</b>.</p>
<p>Attention : <code>borne07</code> fait partie de l’anneau Général mais n’a pas encore de responsable dans l’inventaire, ce qui bloquera la dernière vague si tu ne le corriges pas.</p>
<ul>
<li>Déploie, redémarre, recette et rescanne l’anneau <b>Pilote</b> (<code>adm-ql01</code>), puis laisse passer 2 heures d’observation.</li>
<li>Déploie, redémarre, recette et rescanne l’anneau <b>Limité</b> (<code>caisse01</code>), puis laisse passer 2 heures d’observation.</li>
<li>Affecte un responsable à <code>borne07</code> et déploie l’anneau <b>Général</b> (<code>vente01</code>, <code>borne07</code>, <code>SRV-NPS01</code>).</li>
<li>Active la mise à jour (redémarrage) sur <code>vente01</code> et <code>SRV-NPS01</code>.</li>
</ul>`,
      objectives: [
        {
          t: 'Anneau Pilote (adm-ql01) : corrigé, actif, recetté et preuve fraîche',
          c: (L, V) => V.repaired(L, V.finding(L, V.asset(L, 'adm-ql01')))
        },
        {
          t: 'Anneau Limité (caisse01) : corrigé, actif, recetté et preuve fraîche',
          c: (L, V) => V.repaired(L, V.finding(L, V.asset(L, 'caisse01')))
        },
        {
          t: 'Déploiement de l’anneau Général déclenché (vente01 et SRV-NPS01 installés)',
          c: (L, V) => V.asset(L, 'vente01').installed === V.catalog.win.fixed && V.asset(L, 'SRV-NPS01').installed === V.catalog.win.fixed
        },
        {
          t: 'vente01 et SRV-NPS01 redémarrés avec le build corrigé actif',
          c: (L, V) => V.asset(L, 'vente01').active === V.catalog.win.fixed && !V.asset(L, 'vente01').pending && V.asset(L, 'SRV-NPS01').active === V.catalog.win.fixed && !V.asset(L, 'SRV-NPS01').pending
        },
        {
          t: 'borne07 : responsable affecté (Hugo) débloquant l’anneau Général',
          c: (L, V) => V.asset(L, 'borne07').owner === 'Hugo'
        }
      ],
      hints: [
        'Ouvre <b>Remédiation › Anneaux Windows</b> dans Tenable VM ou tape <code>vigie-cli deploy Pilote</code>, puis sur <code>adm-ql01</code> : <code>Get-HotFix</code>, <code>Install-WindowsUpdate -AcceptAll</code>, <code>Test-PendingReboot</code>, <code>Restart-Computer</code>, <code>vigie-cli test adm-ql01</code> et <code>vigie-cli scan --auth adm-ql01</code>.',
        'Une fois <code>adm-ql01</code> réparé, clique sur <b>+2 h</b> dans la barre du haut (ou <code>vigie-cli advance 2</code>) pour couvrir la fenêtre d’observation de deux heures.',
        'Répète l’opération pour l’anneau <b>Limité</b> (<code>caisse01</code>) : déployer → redémarrer → recette → analyse authentifiée → +2 h.',
        'Avant de déployer <b>Général</b>, affecte Hugo à <code>borne07</code> (<code>vigie-cli asset borne07 --owner Hugo --criticality 4 --credential true</code>), déploie Général et redémarre <code>vente01</code> et <code>SRV-NPS01</code>.'
      ],
      solution: {
        'adm-ql01': 'Get-HotFix\nGet-WindowsUpdate\nvigie-cli rings\nvigie-cli deploy Pilote\nInstall-WindowsUpdate -KBArticleID KB9900042 -AcceptAll\nTest-PendingReboot\nRestart-Computer\nGet-HotFix -Id KB9900042\nvigie-cli test adm-ql01\nvigie-cli scan --auth adm-ql01\nvigie-cli advance 2',
        'caisse01': 'Get-HotFix\nwinget list\nvigie-cli deploy Limité\nInstall-WindowsUpdate -AcceptAll\nTest-PendingReboot\nRestart-Computer\nvigie-cli test caisse01\nvigie-cli scan --auth caisse01\nvigie-cli advance 2',
        'vente01': 'vigie-cli asset borne07 --owner Hugo --criticality 4 --credential true\nvigie-cli rings\nvigie-cli deploy Général\nTest-PendingReboot\nRestart-Computer\nGet-HotFix',
        'SRV-NPS01': 'Test-PendingReboot\nRestart-Computer\nGet-HotFix'
      },
      solutionSteps: [
        'Remédiation › Anneaux Windows → « Déployer Pilote » ; fiche adm-ql01 : « Redémarrer l’actif », « Exécuter la recette », « Analyse authentifiée » ; puis « +2 h ».',
        'Anneaux Windows → « Déployer Limité » ; fiche caisse01 : redémarrer, recette, analyse authentifiée ; puis « +2 h ».',
        'Explorer › Actifs → borne07 : responsable Hugo, « Enregistrer ».',
        'Anneaux Windows → « Déployer Général » ; redémarrer vente01 et SRV-NPS01.'
      ],
      solve: (L, V) => {
        V.deploy(L, 'Pilote');
        V.activate(L, 'adm-ql01', 'boot');
        V.test(L, 'adm-ql01');
        V.scan(L, 'adm-ql01', 'Authentifié');
        V.advance(L, 2);
        V.deploy(L, 'Limité');
        V.activate(L, 'caisse01', 'boot');
        V.test(L, 'caisse01');
        V.scan(L, 'caisse01', 'Authentifié');
        V.advance(L, 2);
        V.edit(L, 'borne07', { owner: 'Hugo', criticality: 4, credential: true });
        V.deploy(L, 'Général');
        V.activate(L, 'vente01', 'boot');
        V.activate(L, 'SRV-NPS01', 'boot');
      }
    },
    {
      id: 'vuln-6',
      n: 6,
      title: 'Mise à jour firmware réseau sans coupure',
      level: 'Avancé',
      mins: 25,
      routers: { 'gw-boutique': {} },
      consoles: ['vigie'],
      firstWindow: 't:gw-boutique',
      brief: `<p>La passerelle réseau <code>gw-boutique</code> (<code>R107</code>) est exposée sur Internet et doit recevoir un correctif firmware critique. Un flashage réseau ne s’improvise jamais : sans bascule haute disponibilité, sauvegarde de configuration et vérification d’empreinte SHA-256, une corruption d’image couperait toute la boutique.</p>
<ul>
<li>Prépare les 3 prérequis sur <code>gw-boutique</code> : bascule secours HA, sauvegarde de configuration et vérification d’empreinte SHA-256.</li>
<li>Installe le firmware validé et redémarre l’équipement.</li>
<li>Valide la recette réseau (<code>ping host</code> puis <code>vigie-cli test gw-boutique</code>) et lance une analyse authentifiée.</li>
<li>Affecte le ticket <code>R107</code> à <b>Ondalis</b> et clos le dossier.</li>
</ul>`,
      objectives: [
        {
          t: 'Prérequis réseau complétés sur gw-boutique (HA secours, sauvegarde, empreinte SHA-256)',
          c: (L, V) => {
            const a = V.asset(L, 'gw-boutique');
            return a.standby && a.backup && a.integrity;
          }
        },
        {
          t: 'Firmware corrigé actif sur gw-boutique après redémarrage',
          c: (L, V) => {
            const a = V.asset(L, 'gw-boutique');
            return a.active === V.catalog.edge.fixed && !a.pending;
          }
        },
        {
          t: 'Recette réseau validée et preuve authentifiée fraîche sur gw-boutique',
          c: (L, V) => V.repaired(L, V.get(L, 'R107'))
        },
        {
          t: 'Ticket affecté à Ondalis et dossier R107 clos',
          c: (L, V) => V.get(L, 'R107').ticket?.owner === 'Ondalis' && V.status(L, V.get(L, 'R107')) === 'Clos'
        },
        {
          t: 'Bascule HA vérifiée et preuve authentifiée consolidée sur gw-boutique',
          c: (L, V) => V.asset(L, 'gw-boutique').standby && V.evidence(L, V.get(L, 'R107'))
        }
      ],
      hints: [
        'Dans le terminal <code>gw-boutique</code>, tape <code>show system info</code> et <code>show high-availability state</code> pour voir les 3 prérequis manquants.',
        'Exécute dans l’ordre : <code>request high-availability state suspend</code>, <code>save config to backup-gw-boutique.xml</code> et <code>request system software download version 7.1.5</code> (la signature et l’empreinte SHA-256 de l’image sont vérifiées au téléchargement).',
        'Lance ensuite <code>request system software install version 7.1.5</code> puis <code>request restart system</code>.',
        'Termine par <code>ping host 10.15.0.1</code>, <code>vigie-cli test gw-boutique</code>, <code>vigie-cli scan --auth gw-boutique</code>, <code>vigie-cli ticket R107 Ondalis Firmware boutique</code> et <code>vigie-cli close R107</code>.'
      ],
      solution: {
        'gw-boutique': 'show system info\nshow high-availability state\nrequest high-availability state suspend\nsave config to backup-gw-boutique.xml\nrequest system software check\nrequest system software download version 7.1.5\nshow jobs all\nrequest system software install version 7.1.5\nrequest restart system\nshow system info\nping host 10.15.0.1\nvigie-cli test gw-boutique\nvigie-cli scan --auth gw-boutique\nvigie-cli ticket R107 Ondalis Mise a jour firmware HA\nvigie-cli close R107'
      },
      solutionSteps: [
        'Sur gw-boutique : suspendre le membre HA local, sauvegarder la configuration, télécharger l’image 7.1.5 (signature et SHA-256 vérifiées).',
        'Installer la version 7.1.5 et redémarrer (request restart system).',
        'Exécuter la recette réseau (ping host, vigie-cli test gw-boutique) et une analyse authentifiée.',
        'Affecter le ticket R107 à Ondalis puis clore le dossier R107.'
      ],
      solve: (L, V) => {
        V.prepare(L, 'gw-boutique', 'standby');
        V.prepare(L, 'gw-boutique', 'backup');
        V.prepare(L, 'gw-boutique', 'integrity');
        V.install(L, 'gw-boutique');
        V.activate(L, 'gw-boutique', 'boot');
        V.test(L, 'gw-boutique');
        V.scan(L, 'gw-boutique', 'Authentifié');
        V.ticket(L, 'R107', 'Ondalis', 'Mise à jour firmware gw-boutique sous bascule HA.');
        V.close(L, 'R107');
      }
    },
    {
      id: 'vuln-7',
      n: 7,
      title: 'Zero-day, confinement et dérogations encadrées',
      level: 'Avancé',
      mins: 25,
      routers: { 'sync01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>Un avis CERT-FR d’urgence tombe sur le connecteur <code>sync01</code> (<code>R108</code>), exposé sur Internet : aucun correctif éditeur n’est encore publié (zero-day). En parallèle, <code>archive01</code> (<code>R103</code>) ne peut pas être redémarré avant la clôture comptable et nécessite une dérogation encadrée.</p>
<ul>
<li>Sur <code>R108</code> (<code>sync01</code>) : saisis l’astreinte (déclaration d’incident), applique une mesure compensatoire et vérifie son efficacité.</li>
<li>Sur <code>R103</code> (<code>archive01</code>) : applique et vérifie une mesure compensatoire, demande une acceptation du risque avec échéance et fais-la approuver par Karim.</li>
<li>Simule ensuite la publication du correctif éditeur (vue <b>Urgences</b> ou <code>vigie-cli release</code>), corrige <code>sync01</code>, active, recette, relance une analyse authentifiée et clos <code>R108</code>.</li>
</ul>`,
      objectives: [
        {
          t: 'Incident d’astreinte déclaré sur le zero-day R108 (sync01)',
          c: (L, V) => !!V.get(L, 'R108').incident
        },
        {
          t: 'Mesure compensatoire appliquée et vérifiée sur R108 (sync01)',
          c: (L, V) => (!!V.get(L, 'R108').control && V.get(L, 'R108').control.verified) || L.ev.some(e => e.host === 'sync01' && /mesure|confin/i.test(e.action + ' ' + e.detail))
        },
        {
          t: 'R103 (archive01) : acceptation du risque approuvée, avec mesure compensatoire vérifiée',
          c: (L, V) => V.status(L, V.get(L, 'R103')) === 'Dérogation'
        },
        {
          t: 'Correctif éditeur zero-day publié et installé sur sync01',
          c: (L, V) => L.release && V.asset(L, 'sync01').active === V.catalog.zero.fixed && !V.asset(L, 'sync01').pending
        },
        {
          t: 'Dossier R108 (sync01) clos avec recette et preuve authentifiée fraîche',
          c: (L, V) => V.status(L, V.get(L, 'R108')) === 'Clos'
        }
      ],
      hints: [
        'Ouvre <b>Remédiation › Urgences</b> puis le résultat <code>R108</code> : remplis d’abord le panneau <b>Cellule de crise zero-day</b> pour saisir l’astreinte.',
        'Sur <code>R108</code>, applique une mesure compensatoire (ex. Restriction des accès, 72 h) puis clique sur <b>Vérifier l’efficacité</b>.',
        'Sur <code>R103</code> (<code>archive01</code>), applique et vérifie une mesure compensatoire (ex. Isolement du segment), puis remplis le panneau <b>Acceptation du risque</b> (<b>Demander l’acceptation</b>) et clique sur <b>Approuver (Karim)</b>.',
        'Reviens dans <b>Urgences</b>, clique sur <b>Simuler la publication du correctif</b>, puis sur le terminal <code>sync01</code> : <code>sudo apt-get update && sudo apt-get install aurora-sync && sudo systemctl restart aurora-sync</code>, affecte le ticket, lance la recette, le scan authentifié et clos <code>R108</code>.'
      ],
      solution: {
        'sync01': 'vigie-cli status sync01\nvigie-cli incident R108 Zero-day expose Internet sur sync01\nvigie-cli control R108 Fonction desactivee 72\nvigie-cli verify R108\nvigie-cli ticket R103 Ondalis Gel comptable archives sous isolement VLAN\nvigie-cli control R103 Isolement du segment 168\nvigie-cli verify R103\nvigie-cli exception R103 168 Gel des redemarrages archives jusqua cloture\nvigie-cli approve R103\nvigie-cli release\nsudo apt-get update\nsudo apt-get install aurora-sync\nsudo systemctl restart aurora-sync\nvigie-cli ticket R108 Sofiane Application du correctif zero-day sur sync01\nvigie-cli test sync01\nvigie-cli scan --auth sync01\nvigie-cli close R108'
      },
      solutionSteps: [
        'Sur R108 (sync01) : déclarer l’incident d’astreinte, appliquer une mesure compensatoire et la vérifier.',
        'Sur R103 (archive01) : appliquer et vérifier une mesure compensatoire, « Demander l’acceptation » puis « Approuver (Karim) ».',
        'Remédiation › Urgences : « Simuler la publication du correctif ».',
        'Sur sync01 : apt-get update, installer le correctif, relancer le service, affecter le ticket R108, exécuter la recette, lancer un scan authentifié et clore R108.'
      ],
      solve: (L, V) => {
        V.incident(L, 'R108', 'Zero-day exposé Internet sur sync01, confinement immédiat activé.');
        V.control(L, 'R108', 'Fonction désactivée', 72);
        V.verify(L, 'R108');
        V.ticket(L, 'R103', 'Ondalis', 'Gel comptable archives sous isolement VLAN.');
        V.control(L, 'R103', 'Isolement du segment', 168);
        V.verify(L, 'R103');
        V.exception(L, 'R103', 168, 'Gel des redémarrages archives jusqu’à la fin de la clôture comptable.');
        V.approve(L, 'R103');
        V.release(L);
        V.update(L, 'sync01');
        V.install(L, 'sync01');
        V.activate(L, 'sync01', 'service');
        V.ticket(L, 'R108', 'Sofiane', 'Application du correctif éditeur zero-day sur sync01.');
        V.test(L, 'sync01');
        V.scan(L, 'sync01', 'Authentifié');
        V.close(L, 'R108');
      }
    },
    {
      id: 'vuln-8',
      n: 8,
      title: 'Boss — Audit annuel Aurora : preuve, MTTR et revue 4 yeux',
      level: 'Avancé',
      mins: 40,
      routers: { 'web01': {}, 'gw-boutique': {}, 'sync01': {} },
      consoles: ['vigie'],
      firstWindow: 'c:vigie',
      brief: `<p>C’est le jour de l’audit annuel de sécurité d’Aurora Sport. Karim attend un dossier irréprochable démontrant ta maîtrise de toute la chaîne : inventaire, couverture, traitement des faux positifs, remédiation des urgences P1, rapport figé avant/après et revue indépendante à quatre yeux.</p>
<ul>
<li>Fige un <b>premier rapport initial</b> sur le périmètre <code>Parc</code> avant tes corrections pour établir la ligne de base.</li>
<li>Corrige l’inventaire de <code>borne07</code> (Hugo, CMDB, criticité 4, connecteur autorisé) et classe le faux positif <code>R102</code> (<code>mon01</code>).</li>
<li>Remédie et clos les deux urgences Internet majeures : <code>R101</code> (<code>web01</code>) et <code>R107</code> (<code>gw-boutique</code>).</li>
<li>Fige un <b>second rapport final</b> sur le périmètre <code>Parc</code> démontrant l’amélioration de la couverture et du MTTR.</li>
<li>Fais signer une <b>revue indépendante (4 yeux)</b> par <b>Karim</b> sur le dossier clos <code>R101</code>.</li>
</ul>`,
      objectives: [
        {
          t: 'Rapport initial figé avant remédiation (au moins 2 rapports sur Parc au total)',
          c: (L) => L.reports.filter(r => r.scope === 'Parc').length >= 2
        },
        {
          t: 'Inventaire borne07 conforme et faux positif R102 (mon01) justifié',
          c: (L, V) => {
            const b = V.asset(L, 'borne07');
            return b.owner === 'Hugo' && b.source === 'CMDB' && b.criticality === 4 && V.status(L, V.get(L, 'R102')) === 'Faux positif';
          }
        },
        {
          t: 'Urgence P1 R101 (web01) corrigée, recettée, rescannée et close',
          c: (L, V) => V.status(L, V.get(L, 'R101')) === 'Clos'
        },
        {
          t: 'Urgence P1 R107 (gw-boutique) corrigée sous bascule HA et close',
          c: (L, V) => V.status(L, V.get(L, 'R107')) === 'Clos'
        },
        {
          t: 'MTTR mesuré et couverture authentifiée ≥ 50 % sur le dernier rapport',
          c: (L, V) => {
            const m = V.metrics(L);
            return m.fixed >= 2 && m.coverage >= 50;
          }
        },
        {
          t: 'Revue indépendante (4 yeux) signée par Karim sur le dossier R101',
          c: (L) => L.decisions.some(d => d.record.id === 'R101' && d.owner === 'Karim')
        }
      ],
      hints: [
        'Commence par <b>Rapports</b> : fige un premier bilan sur le périmètre <code>Parc</code> (ex. « État initial audit »).',
        'Règle l’inventaire et le faux positif : fiche <code>borne07</code> (Hugo, CMDB, criticité 4, identifiants + analyse authentifiée) et <code>mon01</code> (identifiants + analyse + faux positif sur <code>R102</code>).',
        'Corrige <code>web01</code> (<code>apt-get update</code>, <code>install</code>, <code>systemctl restart</code>, ticket Quentin, recette, analyse authentifiée, clôture <code>R101</code>) et <code>gw-boutique</code> (suspension HA, sauvegarde, téléchargement vérifié, installation, redémarrage, recette, analyse, ticket Ondalis, clôture <code>R107</code>).',
        'Fige un second rapport <code>Parc</code> pour comparer avant/après, puis va dans <b>Rapports › Revues 4 yeux</b> → <code>R101</code> pour faire signer la revue indépendante par <b>Karim</b>.'
      ],
      solution: {
        'web01': 'vigie-cli metrics\nvigie-cli report Bilan initial audit annuel\nvigie-cli asset borne07 --owner Hugo --criticality 4 --credential true\nvigie-cli scan --auth borne07\nvigie-cli asset mon01 --credential true\nvigie-cli scan --auth mon01\nvigie-cli dismiss R102 Retroportage aurora-agent 1.8-5 verifie par scan authentifie\nsudo apt-get update\nsudo apt-get install aurora-web\nsudo systemctl restart aurora-web\nvigie-cli ticket R101 Quentin Remediation P1 KEV audit annuel\nvigie-cli test web01\nvigie-cli scan --auth web01\nvigie-cli close R101',
        'gw-boutique': 'show system info\nrequest high-availability state suspend\nsave config to backup-gw-boutique-audit.xml\nrequest system software download version 7.1.5\nrequest system software install version 7.1.5\nrequest restart system\nvigie-cli ticket R107 Ondalis Mise a jour firmware HA audit annuel\nping host 10.15.0.1\nvigie-cli test gw-boutique\nvigie-cli scan --auth gw-boutique\nvigie-cli close R107\nvigie-cli report Bilan final audit annuel\nvigie-cli signoff R101 Karim Chaine de preuve complete verifiee en revue independante\nvigie-cli metrics'
      },
      solutionSteps: [
        'Figer un premier rapport initial sur le périmètre Parc.',
        'Corriger borne07 (Hugo, CMDB, criticité 4, identifiants + analyse authentifiée) et classer R102 (mon01) en faux positif après analyse authentifiée.',
        'Corriger, tester, rescanner et clore R101 (web01) avec ticket Quentin.',
        'Suspendre le membre HA, sauvegarder, télécharger l’image vérifiée, installer, redémarrer, tester, relancer l’analyse et clore R107 (gw-boutique) avec ticket Ondalis.',
        'Figer un second rapport final sur Parc.',
        'Rapports › Revues 4 yeux → R101 : « Examiner le dossier », relecteur Karim, « Signer la revue ».'
      ],
      solve: (L, V) => {
        V.report(L, 'Bilan initial audit annuel', 'Parc');
        V.edit(L, 'borne07', { owner: 'Hugo', criticality: 4, credential: true });
        V.scan(L, 'borne07', 'Authentifié');
        V.edit(L, 'mon01', { credential: true });
        V.scan(L, 'mon01', 'Authentifié');
        V.dismiss(L, 'R102', 'Rétroportage aurora-agent 1.8-5 vérifié par scan authentifié.');
        V.update(L, 'web01');
        V.install(L, 'web01');
        V.activate(L, 'web01', 'service');
        V.ticket(L, 'R101', 'Quentin', 'Remédiation P1 KEV audit annuel.');
        V.test(L, 'web01');
        V.scan(L, 'web01', 'Authentifié');
        V.close(L, 'R101');
        V.prepare(L, 'gw-boutique', 'standby');
        V.prepare(L, 'gw-boutique', 'backup');
        V.prepare(L, 'gw-boutique', 'integrity');
        V.install(L, 'gw-boutique');
        V.activate(L, 'gw-boutique', 'boot');
        V.ticket(L, 'R107', 'Ondalis', 'Mise à jour firmware HA audit annuel.');
        V.test(L, 'gw-boutique');
        V.scan(L, 'gw-boutique', 'Authentifié');
        V.close(L, 'R107');
        V.report(L, 'Bilan final audit annuel', 'Parc');
        V.signoff(L, 'R101', 'Karim', 'Chaîne de preuve complète vérifiée en revue indépendante.');
      }
    }
  ];

  G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);
