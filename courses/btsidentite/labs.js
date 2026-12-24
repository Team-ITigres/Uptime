/* Uptime · Identité numérique et preuve électronique — les huit missions.
   1, 4, 5 et 6 se font entièrement au terminal ; 2, 3 et 7 dans les consoles ; 8 mêle les deux.
   Chaque objectif lit l'état du monde simulé (fichiers, zone DNS, contacts, coffre), jamais la frappe. */
(function (G) {
'use strict';
const X = G.IDN; const FS = X.fs, HOME = X.HOME, DOM = X.dns.DOM, PROMO = X.dns.PROMO, IPS = X.dns.IPS; const { CERTS, SITES } = X.certs;
const file = (L, p) => { const c = FS.read(L, HOME + '/' + p); return typeof c === 'string' ? c : ''; };
const under = (L, d) => Object.keys(L.fs).filter(p => p.startsWith(HOME + '/' + d + '/')).map(p => [p, L.fs[p].c]);
const seen = (L, k, f) => X.has(L, k, f);
const trace = n => ({ t: `Une trace en trois phrases est gardée dans ~/portfolio/mission${n}.txt`, c: L => X.trace.ok(L, n) });
const carnet = (n, a, b, c) => `echo "Fait : ${a}" > ~/portfolio/mission${n}.txt\necho "Pourquoi : ${b}" >> ~/portfolio/mission${n}.txt\necho "Verification : ${c}" >> ~/portfolio/mission${n}.txt`;
const writeTrace = (L, n, a, b, c) => FS.write(L, X.trace.file(n), `Fait : ${a}\nPourquoi : ${b}\nVérification : ${c}\n`);
const PORTFOLIO = n => `<p><b>Avant de partir</b>, garde une trace : trois phrases dans <code>~/portfolio/mission${n}.txt</code> (ce que tu as fait, pourquoi, comment tu l’as vérifié). L’onglet <b>Dossier</b>, page « Mon carnet », écrit ce fichier pour toi.</p>`;
const day = t => new Date(t).toISOString().slice(0, 10);

// liste d'empreintes valide : toutes les lignes correspondent aux fichiers du même dossier
const listOK = (L, path, min) => { const c = FS.read(L, path); if (typeof c !== 'string') return false; const rows = c.split('\n').map(l => /^([0-9a-f]{64}) [ *](.+)$/.exec(l)).filter(Boolean); return rows.length >= min && rows.every(([, sha, n]) => { const f = FS.read(L, FS.norm(n.startsWith('/') ? n : FS.dirOf(path) + '/' + n)); return f != null && FS.shaOf(f) === sha; }); };
const csv = (L, host, verdicts, na) => file(L, 'audit/certificats.csv').split('\n').some(l => { const [a, b, c] = l.split(';').map(s => (s || '').trim().toLowerCase()); return a === host && verdicts.includes(b) && c === na; });

const LABS = G.LABS = X.LABS = [
  // ------------------------------------------------------------------ 1
  {
    id: 'btsidentite-1', n: 1, title: 'La fiche d’identité du domaine', level: 'Fondation', mins: 20, routers: { labo: {} }, consoles: ['dossier'], firstWindow: 't:labo',
    brief: `<p>Léa pose deux questions simples : <b>quel nom nous appartient, et qui est derrière l’autre ?</b> Tu réponds depuis la machine d’entraînement <code>labo</code>. Rien ne peut casser : au pire, recommence la mission.</p>
<ol><li>Lis la fiche de <code>aurora-sport.fr</code> avec <code>whois</code>, puis garde-la dans <code>~/domaine/whois-aurora.txt</code>.</li>
<li>Demande au DNS l’adresse (A), les serveurs de courrier (MX) et les serveurs de noms (NS). Garde les trois réponses dans <code>~/domaine/dns.txt</code>.</li>
<li>Fais la fiche de <code>aurora-sport-promo.fr</code> dans <code>~/domaine/whois-promo.txt</code>.</li>
<li>Résume dans <code>~/domaine/fiche.txt</code> : une ligne pour le nom officiel (bureau d’enregistrement, date d’expiration), une ligne pour le suspect (bureau d’enregistrement, date de création). Écris les dates comme dans la fiche : <code>2027-01-09</code>.</li></ol>
<p>Rappel : <code>&gt;</code> écrit la réponse dans un fichier, <code>&gt;&gt;</code> ajoute à la fin.</p>${PORTFOLIO(1)}`,
    objectives: [
      { t: 'La fiche WHOIS de aurora-sport.fr est gardée dans ~/domaine/whois-aurora.txt', c: L => /^domain:\s+aurora-sport\.fr$/m.test(file(L, 'domaine/whois-aurora.txt')) && /^Expiry Date:/m.test(file(L, 'domaine/whois-aurora.txt')) },
      { t: '~/domaine/dns.txt contient l’adresse, les serveurs de courrier et les serveurs de noms', c: L => { const t = file(L, 'domaine/dns.txt'); return t.includes(IPS.web) && t.includes('mx01.' + DOM) && t.includes('ns1.domaria.example'); } },
      { t: 'La fiche WHOIS de aurora-sport-promo.fr est gardée dans ~/domaine/whois-promo.txt', c: L => /^domain:\s+aurora-sport-promo\.fr$/m.test(file(L, 'domaine/whois-promo.txt')) },
      { t: '~/domaine/fiche.txt : bureau d’enregistrement et date d’expiration du nom officiel', c: L => file(L, 'domaine/fiche.txt').split('\n').some(l => /domaria/i.test(l) && /2027-01-09/.test(l)) },
      { t: '~/domaine/fiche.txt : bureau d’enregistrement et date de création du nom suspect', c: L => file(L, 'domaine/fiche.txt').split('\n').some(l => /registrix/i.test(l) && /2026-12-11/.test(l)) },
      trace(1),
    ],
    hints: ['Commence par regarder sans rien enregistrer : <code>whois aurora-sport.fr</code>. Repère trois lignes : <code>registrar</code>, <code>Expiry Date</code> et <code>created</code>.',
      'Crée le dossier avec <code>mkdir -p domaine</code>. Puis relance la même commande en ajoutant <code>&gt; domaine/whois-aurora.txt</code> : rien ne s’affiche, tout est dans le fichier.',
      'Pour le DNS, <code>dig +short aurora-sport.fr MX</code> donne la réponse seule. Utilise <code>&gt;</code> pour la première question et <code>&gt;&gt;</code> pour les deux suivantes, sinon chaque réponse efface la précédente.',
      'La ligne du résumé : <code>echo "Officiel : DOMARIA, expire le 2027-01-09" &gt; domaine/fiche.txt</code>. <code>echo</code> répète le texte, <code>&gt;</code> le range dans le fichier. Même chose pour le suspect avec <code>&gt;&gt;</code>, REGISTRIX et 2026-12-11.'],
    solution: { labo: `whois aurora-sport.fr
mkdir -p domaine
whois aurora-sport.fr > domaine/whois-aurora.txt
cat domaine/whois-aurora.txt
grep registrar domaine/whois-aurora.txt
grep Expiry domaine/whois-aurora.txt
dig aurora-sport.fr
dig aurora-sport.fr MX
dig +short aurora-sport.fr A > domaine/dns.txt
dig +short aurora-sport.fr MX >> domaine/dns.txt
dig +short aurora-sport.fr NS >> domaine/dns.txt
cat domaine/dns.txt
whois aurora-sport-promo.fr
whois aurora-sport-promo.fr > domaine/whois-promo.txt
grep created domaine/whois-promo.txt
echo "Officiel : DOMARIA, expire le 2027-01-09" > domaine/fiche.txt
echo "Suspect : REGISTRIX, cree le 2026-12-11" >> domaine/fiche.txt
${carnet(1, 'fiches whois et reponses DNS des deux noms', 'savoir quel nom appartient a Aurora', 'les fichiers relus avec cat et grep')}` },
  },
  // ------------------------------------------------------------------ 2
  {
    id: 'btsidentite-2', n: 2, title: 'Mettre le nom à l’abri', level: 'Fondation', mins: 25, routers: {}, consoles: ['noms', 'dossier', 'nav'], firstWindow: 'c:noms',
    brief: `<p>Le nom d’Aurora expire dans moins d’un mois. Il est encore enregistré au nom de Bruno Vasseur, qui a quitté le club. Hugo te confie l’espace client <b>Domaria</b>. Karim accorde <b>40 € par an</b> pour des noms défensifs.</p>
<ol><li><b>Général</b> : renouvelle le nom et active le renouvellement automatique.</li><li><b>Verrou et transfert</b> : active le verrou.</li>
<li><b>Contacts</b> : le titulaire devient l’organisation <b>Aurora Sport</b>, avec une adresse de fonction (<code>domaines@aurora-sport.fr</code>) partout.</li>
<li><b>Connexion et sécurité</b> : active la double authentification.</li><li><b>Rechercher un nom</b> : loue au moins deux noms qui protègent vraiment la marque, sans dépasser le budget.</li>
<li>Onglet <b>Dossier</b>, page <b>Comptes et avis</b> : classe les trois comptes et choisis une réponse aux deux avis.</li></ol>${PORTFOLIO(2)}`,
    objectives: [
      { t: 'aurora-sport.fr est renouvelé, et le renouvellement automatique est actif', c: L => L.domains[0].auto && L.domains[0].exp > L.now + 200 * 864e5 },
      { t: 'Le verrou de transfert est actif', c: L => L.domains[0].lock },
      { t: 'Le titulaire est l’organisation Aurora Sport, avec des adresses de fonction', c: L => { const d = L.domains[0]; const f = m => /^(domaines?|informatique|dsi|noms|contact|admin)@aurora-sport\.fr$/.test(m); return d.holder.type === 'organisation' && /^aurora sport$/i.test(d.holder.name) && f(d.holder.mail) && f(d.admin); } },
      { t: 'La double authentification protège le compte Domaria', c: L => L.twofa },
      { t: 'Au moins deux noms défensifs utiles sont loués, dans le budget de 40 €', c: L => L.domains.filter(d => X.names.OFFERS.some(o => o.good && o.name === d.name)).length >= 2 && X.names.spent(L) <= X.names.BUDGET },
      { t: 'Les trois comptes sont classés et les deux avis ont reçu la bonne réponse', c: L => X.image.ok(L) },
      trace(2),
    ],
    hints: ['La page « Vue d’ensemble » de Domaria liste quatre points à corriger, chacun avec un lien vers la bonne page. Suis-les un par un.',
      'Dans « Contacts », change aussi le type : « Une organisation ». Une adresse au nom d’une personne s’éteint quand cette personne part : c’est exactement ce qui est arrivé avec Bruno.',
      'Pour les noms défensifs, demande-toi quelle erreur ferait un client : oublier le tiret, taper .com. Une expression générale comme « meilleur-club-de-sport.fr » ne protège rien.',
      'Le plus économique : <b>aurorasport.fr</b> (7,90 €) et <b>aurora-sport.com</b> (11,90 €). Pour les avis, choisis les réponses qui expliquent, proposent un geste utile et ne promettent rien que tu ne puisses tenir.'],
    solutionSteps: ['Domaria, <b>Général</b> : « Renouveler maintenant pour un an », puis « Activer le renouvellement automatique ».', '<b>Verrou et transfert</b> : « Activer le verrou ».', '<b>Contacts</b> : « Une organisation », Aurora Sport, <code>domaines@aurora-sport.fr</code> dans les deux adresses, puis « Enregistrer les contacts ».', '<b>Connexion et sécurité</b> : « Activer la double authentification », code 482 913.', '<b>Rechercher un nom</b> : « Louer » aurorasport.fr et aurora-sport.com (19,80 € en tout).', '<b>Dossier</b>, « Comptes et avis » : @AuroraSport officiel, @AuroraSport_Destock à signaler, @LesFansDAurora à laisser. Réponds à Mme Petit avec le conseil de prévenir sa banque, à M. Diallo avec l’explication de la panne.', '<b>Mon carnet</b> : trois phrases.'],
    solve: L => { X.pre.names(L); for (const a of X.image.ACCOUNTS) L.img.acc[a.id] = a.a; for (const r of X.image.REVIEWS) L.img.rev[r.id] = r.a; writeTrace(L, 2, 'nom renouvelé, verrouillé, titulaire et contacts corrigés', 'le nom pouvait expirer et dépendait d’une personne partie', 'la vue d’ensemble ne signale plus aucun point'); },
  },
  // ------------------------------------------------------------------ 3
  {
    id: 'btsidentite-3', n: 3, title: 'Dire qui a le droit d’écrire en notre nom', level: 'Intermédiaire', mins: 35, routers: {}, consoles: ['noms', 'mail', 'dossier'], firstWindow: 'c:noms',
    brief: `<p>97 faux courriels par jour partent avec l’adresse <code>contact@aurora-sport.fr</code>. La zone DNS d’Aurora ne dit pas qui a le droit d’envoyer. Tu publies <b>SPF</b>, <b>DKIM</b> et <b>DMARC</b>, dans l’ordre prudent : <b>observer, corriger, puis protéger</b>.</p>
<ul><li>Le message de <b>Quentin</b> (onglet Messagerie) donne les serveurs autorisés et la clé DKIM.</li><li>SPF : autorise ces serveurs, et eux seuls.</li><li>DKIM : enregistrement TXT, nom <code>aur2026._domainkey</code>.</li><li>DMARC : commence par <code>p=none</code>, avec les rapports envoyés à <code>dmarc@aurora-sport.fr</code>.</li><li>Laisse passer une journée (Messagerie, <b>Rapports DMARC</b>) et lis le rapport : Quentin a oublié un serveur.</li><li>Corrige, puis passe à <code>p=quarantine</code> et vérifie avec un nouveau rapport.</li></ul>${PORTFOLIO(3)}`,
    objectives: [
      { t: 'SPF : un seul enregistrement, qui autorise mx01, mx02 et l’infolettre d’Ondalis, mais pas le serveur du fraudeur', c: L => [IPS.relais, IPS.relais2, IPS.ondalis].every(ip => X.mail.spf(L, DOM, ip).r === 'pass') && !['pass', 'neutral', 'none', 'permerror'].includes(X.mail.spf(L, DOM, IPS.fraude).r) },
      { t: 'DKIM : la clé publique de notre serveur d’envoi est publiée sous aur2026._domainkey', c: L => X.mail.dkim(L, DOM, 'aur2026', X.keys.DKIM_PUB).r === 'pass' },
      { t: 'DMARC est publié, et ses rapports arrivent à dmarc@aurora-sport.fr', c: L => { const d = X.mail.dmarcRec(L, DOM); return d.ok && !d.bad && d.rua === 'mailto:dmarc@' + DOM; } },
      { t: 'Au moins un rapport a été reçu pendant la phase d’observation (p=none)', c: L => L.reports.some(r => r.p === 'none') },
      { t: 'Le serveur oublié par Quentin envoie maintenant des messages conformes', c: L => X.mail.auth(L, X.mail.FLOWS.find(f => f.id === 'boutique')).dmarc.r === 'pass' && X.mail.spf(L, DOM, IPS.fraude).r !== 'pass' },
      { t: 'Le dernier rapport le prouve : consigne quarantine, tous nos envois conformes, la fraude écartée', c: L => { const r = L.reports[L.reports.length - 1]; return !!r && r.p === 'quarantine' && r.rows.every(x => x.legit ? x.dmarc === 'pass' : x.disp === 'quarantine'); } },
      trace(3),
    ],
    hints: ['Tout part du message de Quentin. Dans Domaria, page « Zone DNS », l’<b>Assistant SPF</b> attend les deux adresses de mx01 et mx02, puis le domaine à inclure : <code>_spf.ondalis.example</code>.',
      'Pour DKIM, clique « Copier la valeur » dans le message de Quentin, puis « Ajouter un enregistrement » dans la zone : type TXT, nom <code>aur2026._domainkey</code>, « Coller le texte copié ».',
      'Dans le rapport, cherche une ligne <b>en échec</b> dont le serveur nous appartient : 203.0.113.81, la boutique. Relance l’Assistant SPF avec trois adresses au lieu de deux.',
      'L’enregistrement SPF final : <code>v=spf1 ip4:203.0.113.10 ip4:203.0.113.11 ip4:203.0.113.81 include:_spf.ondalis.example -all</code>. Chaque <code>ip4:</code> nomme un serveur, <code>include:</code> reprend la liste d’Ondalis, <code>-all</code> refuse le reste. Ensuite : DMARC en « quarantine », puis « Attendre le lendemain ».'],
    solutionSteps: ['Messagerie : ouvre le message de Quentin, « Copier la valeur ».', 'Domaria, <b>Zone DNS</b>, « Assistant SPF » : <code>203.0.113.10</code>, <code>203.0.113.11</code>, include <code>_spf.ondalis.example</code>, « Publier dans la zone ».', '« Ajouter un enregistrement » : TXT, <code>aur2026._domainkey</code>, « Coller le texte copié », « Ajouter ».', '« Assistant DMARC » : none, <code>dmarc@aurora-sport.fr</code>.', 'Messagerie, <b>Rapports DMARC</b> : « Attendre le lendemain ». La ligne 203.0.113.81 est en échec.', '« Assistant SPF » : ajoute <code>203.0.113.81</code> et choisis <code>-all</code>.', '« Assistant DMARC » : quarantine, même adresse. Attends un nouveau rapport et relis-le.', '<b>Mon carnet</b> : trois phrases.'],
    solve: L => { X.setTxt(L, '@', /^v=spf1/, 'v=spf1 ip4:203.0.113.10 ip4:203.0.113.11 include:_spf.ondalis.example ~all'); X.setTxt(L, 'aur2026._domainkey', /^v=DKIM1/, 'v=DKIM1; k=rsa; p=' + X.keys.DKIM_PUB); X.setTxt(L, '_dmarc', /^v=DMARC1/, `v=DMARC1; p=none; rua=mailto:dmarc@${DOM}`); X.mail.nextDay(L); X.pre.mail(L, 'quarantine'); X.mail.nextDay(L); writeTrace(L, 3, 'SPF, DKIM et DMARC publiés pour aurora-sport.fr', 'des fraudeurs envoyaient des messages avec notre adresse', 'le dernier rapport montre nos envois conformes et la fraude écartée'); },
  },
  // ------------------------------------------------------------------ 4
  {
    id: 'btsidentite-4', n: 4, title: 'Le fichier qui a changé en route', level: 'Fondation', mins: 25, routers: { labo: {} }, consoles: ['dossier'], firstWindow: 't:labo', setup: L => { X.pre.livraison(L); X.pre.preuves(L); },
    brief: `<p>Ondalis a livré trois fichiers pour les bornes de billetterie, dans <code>~/livraison</code>, avec une liste d’empreintes <code>SHA256SUMS</code>. Sofiane doit s’en servir cet après-midi.</p>
<ol><li>Vérifie la livraison avec la liste.</li><li>Un fichier ne correspond pas : mets-le à l’écart dans <code>~/quarantaine</code>, sans le détruire.</li><li>Récupère la copie de référence (l’adresse est dans <code>LISEZMOI.txt</code>), compare les deux versions, et range la bonne dans <code>~/livraison</code> sous le même nom. Toute la liste doit repasser à <code>OK</code>.</li>
<li>Dans <code>~/preuves</code>, crée ta propre liste <code>SHA256SUMS</code> pour les trois pièces de l’affaire, puis passe-la en lecture seule (droits <code>400</code>).</li></ol>${PORTFOLIO(4)}`,
    objectives: [
      { t: 'La livraison a été contrôlée avec la liste SHA256SUMS d’Ondalis', c: L => seen(L, 'sumc', e => e.p === HOME + '/livraison/SHA256SUMS') },
      { t: 'Le fichier modifié est conservé dans ~/quarantaine', c: L => under(L, 'quarantaine').some(([, c]) => typeof c === 'string' && c.includes(PROMO + '/bornes')) },
      { t: 'La version modifiée et la copie de référence ont été comparées', c: L => seen(L, 'diff', e => /(quarantaine|livraison|bornes|guide|ref)/.test(e.a + e.b)) },
      { t: 'Les trois fichiers de ~/livraison correspondent à la liste', c: L => listOK(L, HOME + '/livraison/SHA256SUMS', 3) },
      { t: '~/preuves/SHA256SUMS couvre les trois pièces et correspond à leur contenu', c: L => listOK(L, HOME + '/preuves/SHA256SUMS', 3) },
      { t: 'Cette liste est en lecture seule', c: L => { const f = L.fs[HOME + '/preuves/SHA256SUMS']; return !!f && !(f.m & 0o222); } },
      trace(4),
    ],
    hints: ['Place-toi dans le dossier : la liste contient des noms sans chemin. <code>cd ~/livraison</code>, puis <code>sha256sum -c SHA256SUMS</code>. L’option <code>-c</code> veut dire « check », contrôler.',
      'Un <code>FAILED</code> ne dit pas ce qui a changé, seulement que ce n’est plus le même fichier. Crée <code>~/quarantaine</code> et déplace-le avec <code>mv</code>.',
      '<code>curl -o guide-bornes.pdf https://depot.ondalis.example/aurora/guide-bornes.pdf</code> télécharge la référence (<code>-o</code> choisit le nom). Puis <code>diff ~/quarantaine/guide-bornes.pdf guide-bornes.pdf</code> montre la ligne changée.',
      'Dans <code>~/preuves</code> : <code>sha256sum *.eml *.txt &gt; SHA256SUMS</code>. L’étoile remplace n’importe quel nom. Vérifie avec <code>sha256sum -c SHA256SUMS</code>, puis <code>chmod 400 SHA256SUMS</code> : toi seul, en lecture.'],
    solution: { labo: `cd ~/livraison
ls -l
cat LISEZMOI.txt
sha256sum -c SHA256SUMS
mkdir ~/quarantaine
mv guide-bornes.pdf ~/quarantaine/
curl -o guide-bornes.pdf https://depot.ondalis.example/aurora/guide-bornes.pdf
diff ~/quarantaine/guide-bornes.pdf guide-bornes.pdf
sha256sum guide-bornes.pdf
sha256sum -c SHA256SUMS
cd ~/preuves
ls -l
sha256sum *.eml *.txt > SHA256SUMS
cat SHA256SUMS
sha256sum -c SHA256SUMS
chmod 400 SHA256SUMS
ls -l SHA256SUMS
${carnet(4, 'livraison controlee par empreintes, fichier modifie isole', 'le guide envoyait les bornes vers le faux site', 'sha256sum -c affiche OK sur chaque ligne')}` },
  },
  // ------------------------------------------------------------------ 5
  {
    id: 'btsidentite-5', n: 5, title: 'Quatre cadenas à contrôler', level: 'Intermédiaire', mins: 30, routers: { labo: {} }, consoles: ['nav', 'dossier'], firstWindow: 't:labo',
    brief: `<p>Des clients voient « Votre connexion n’est pas privée ». Karim veut l’état des certificats avant midi, dans un tableau que Quentin pourra traiter. Tu constates ; Quentin répare.</p>
<p>Contrôle <code>www.aurora-sport.fr</code>, <code>boutique.aurora-sport.fr</code>, <code>billetterie.aurora-sport.fr</code> et <code>wiki.aurora.local</code>. Ajoute le site signalé <code>aurora-sport-promo.fr</code>.</p>
<ul><li>Garde le certificat de <code>www</code> dans <code>~/audit/www.pem</code> (<code>.pem</code> : un certificat ou une clé, enregistré en texte).</li><li>Écris <code>~/audit/certificats.csv</code>, une ligne par site : <code>nom;verdict;expiration</code>.</li><li>Verdicts : <code>valide</code>, <code>expire</code>, <code>mauvais-nom</code>, <code>autosigne</code>. Date au format <code>2027-03-31</code>.</li><li>Dans <code>~/audit/conclusion.txt</code>, explique en une phrase pourquoi le certificat du site <code>promo</code> ne prouve pas son honnêteté.</li></ul>${PORTFOLIO(5)}`,
    objectives: [
      { t: 'Les cinq sites ont été contactés en HTTPS', c: L => ['www.' + DOM, 'boutique.' + DOM, 'billetterie.' + DOM, 'wiki.aurora.local', PROMO].every(host => seen(L, 'tls', e => e.host === host)) },
      { t: 'Le certificat de www.aurora-sport.fr est enregistré dans ~/audit/www.pem', c: L => X.certs.findCert(file(L, 'audit/www.pem')) === CERTS.www },
      { t: 'certificats.csv : www et boutique ont le bon verdict et la bonne date', c: L => csv(L, 'www.' + DOM, ['valide'], day(CERTS.www.na)) && csv(L, 'boutique.' + DOM, ['expire', 'expiré'], day(CERTS.boutique.na)) },
      { t: 'certificats.csv : billetterie et wiki ont le bon verdict et la bonne date', c: L => csv(L, 'billetterie.' + DOM, ['mauvais-nom'], day(CERTS.billets.na)) && csv(L, 'wiki.aurora.local', ['autosigne', 'autosigné'], day(CERTS.wiki.na)) },
      { t: 'certificats.csv : le site promo est décrit tel qu’il est', c: L => csv(L, PROMO, ['valide'], day(CERTS.promo.na)) },
      { t: '~/audit/conclusion.txt explique ce que ce certificat prouve, et ce qu’il ne prouve pas', c: L => { const t = file(L, 'audit/conclusion.txt'); return t.trim().length >= 40 && /(nom|domaine|adresse)/i.test(t) && /(pas|jamais|aucun|rien|ni )/i.test(t) && /(honn|identit|propri|organisation|qui |confiance|fraud)/i.test(t); } },
      trace(5),
    ],
    hints: ['<code>curl -I https://boutique.aurora-sport.fr</code> donne un premier verdict en une ligne. Le message d’erreur dit exactement quel contrôle a échoué : la date, le nom ou l’autorité.',
      'Pour les dates : <code>openssl s_client -connect boutique.aurora-sport.fr:443 &lt;/dev/null 2&gt;/dev/null | openssl x509 -noout -subject -dates</code>. La première commande récupère le certificat, la barre <code>|</code> le passe à la seconde, qui le lit.',
      'Pour la billetterie, la date est bonne et l’autorité aussi : regarde les noms couverts avec <code>-ext subjectAltName</code>. Pour garder un certificat, ajoute <code>-out audit/www.pem</code> à <code>openssl x509</code>.',
      'Une ligne du tableau : <code>echo "boutique.aurora-sport.fr;expire;2026-12-12" &gt;&gt; ~/audit/certificats.csv</code>. Les deux points-virgules séparent les trois colonnes. Pour la conclusion : un certificat prouve qu’on parle au bon <b>nom</b>, pas que son propriétaire est honnête.'],
    solution: { labo: `mkdir ~/audit
curl -I https://www.aurora-sport.fr
openssl s_client -connect www.aurora-sport.fr:443 </dev/null 2>/dev/null | openssl x509 -out audit/www.pem
openssl x509 -in audit/www.pem -noout -subject -issuer -dates
curl -I https://boutique.aurora-sport.fr
openssl s_client -connect boutique.aurora-sport.fr:443 </dev/null 2>/dev/null | openssl x509 -noout -dates
curl -I https://billetterie.aurora-sport.fr
openssl s_client -connect billetterie.aurora-sport.fr:443 </dev/null 2>/dev/null | openssl x509 -noout -dates -ext subjectAltName
curl -I https://wiki.aurora.local
openssl s_client -connect wiki.aurora.local:443 </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates
curl -I https://aurora-sport-promo.fr
openssl s_client -connect aurora-sport-promo.fr:443 </dev/null 2>/dev/null | openssl x509 -noout -subject -dates
echo "www.aurora-sport.fr;valide;2027-03-31" > audit/certificats.csv
echo "boutique.aurora-sport.fr;expire;2026-12-12" >> audit/certificats.csv
echo "billetterie.aurora-sport.fr;mauvais-nom;2027-01-30" >> audit/certificats.csv
echo "wiki.aurora.local;autosigne;2035-01-04" >> audit/certificats.csv
echo "aurora-sport-promo.fr;valide;2027-03-11" >> audit/certificats.csv
cat audit/certificats.csv
echo "Ce certificat prouve seulement le nom de domaine, pas l'honnetete ni l'identite de son proprietaire." > audit/conclusion.txt
${carnet(5, 'etat des certificats de cinq sites dans un tableau', 'des clients voyaient un avertissement du navigateur', 'curl et openssl donnent le meme resultat pour chaque site')}` },
  },
  // ------------------------------------------------------------------ 6
  {
    id: 'btsidentite-6', n: 6, title: 'Signer, vérifier, protéger', level: 'Intermédiaire', mins: 30, routers: { labo: {} }, consoles: ['dossier'], firstWindow: 't:labo', setup: L => X.pre.signature(L),
    brief: `<p>L’hébergeur du faux site veut une attestation d’Aurora. Tu la signes avec une paire de clés d’atelier, pour comprendre ce que fait un outil de signature. En même temps, deux attestations signées par Ondalis attendent dans <code>~/attestations</code> : l’une d’elles est douteuse.</p>
<ol><li>Crée une clé privée RSA de 3072 bits, <code>~/cles/aurora.key</code>, lisible par toi seul, et sa clé publique <code>~/cles/aurora.pub</code>.</li><li>Signe <code>~/attestation-aurora.txt</code>. La signature va dans <code>~/attestation-aurora.sig</code>. Contrôle-la avec la clé publique.</li>
<li>Vérifie les deux attestations d’Ondalis avec <code>ondalis-cachet.pub</code>. Note le résultat dans <code>~/attestations/controle.txt</code>, une ligne par fichier : <code>nom : valide</code> ou <code>nom : refusee</code>.</li>
<li>L’attestation part par un canal peu sûr : prépare une copie chiffrée <code>~/envoi/attestation-aurora.enc</code> (AES-256, avec <code>-pbkdf2</code>).</li></ol>${PORTFOLIO(6)}`,
    objectives: [
      { t: '~/cles/aurora.key est une clé privée RSA de 3072 bits ou plus, lisible par toi seul', c: L => { const f = L.fs[HOME + '/cles/aurora.key']; const k = f && X.keys.findKey(L, f.c); return !!k && k.priv && k.k.bits >= 3072 && !(f.m & 0o077); } },
      { t: '~/cles/aurora.pub est la clé publique qui va avec', c: L => { const a = X.keys.findKey(L, file(L, 'cles/aurora.key')), b = X.keys.findKey(L, file(L, 'cles/aurora.pub')); return !!a && !!b && a.priv && !b.priv && a.k.id === b.k.id; } },
      { t: '~/attestation-aurora.sig est une signature valable de l’attestation', c: L => { const k = X.keys.findKey(L, file(L, 'cles/aurora.key')); const c = FS.read(L, HOME + '/attestation-aurora.txt'); return !!k && c != null && X.keys.verifySig(k.k, FS.read(L, HOME + '/attestation-aurora.sig'), c); } },
      { t: 'Tu l’as contrôlée avec la clé publique (Verified OK)', c: L => { const k = X.keys.findKey(L, file(L, 'cles/aurora.pub')); return !!k && seen(L, 'verifier', e => e.ok && e.key === k.k.id); } },
      { t: 'controle.txt désigne la bonne attestation valide et la bonne attestation refusée', c: L => { const l = file(L, 'attestations/controle.txt').split('\n'); return l.some(x => /pare-feu/.test(x) && /valide|ok/i.test(x) && !/invalide/i.test(x)) && l.some(x => /bornes/.test(x) && /refus|invalide|modifi/i.test(x)) && seen(L, 'verifier', e => /bornes/.test(e.p) && !e.ok); } },
      { t: '~/envoi/attestation-aurora.enc contient l’attestation, chiffrée en AES-256 avec pbkdf2', c: L => { const c = FS.read(L, HOME + '/envoi/attestation-aurora.enc'); return !!c && c.bin === 'enc' && c.cipher === 'aes-256-cbc' && c.kdf && c.pt === FS.read(L, HOME + '/attestation-aurora.txt'); } },
      trace(6),
    ],
    hints: ['Quatre verbes, quatre commandes <code>openssl</code> : <code>genpkey</code> crée la clé, <code>pkey -pubout</code> en tire la clé publique, <code>dgst -sign</code> signe, <code>dgst -verify</code> contrôle. <code>man openssl</code> les rappelle.',
      'Crée d’abord les dossiers <code>cles</code> et <code>envoi</code>. Puis <code>openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out cles/aurora.key</code> et <code>openssl pkey -in cles/aurora.key -pubout -out cles/aurora.pub</code>.',
      'On signe avec la clé <b>privée</b> (<code>-sign cles/aurora.key</code>) et on vérifie avec la clé <b>publique</b> (<code>-verify cles/aurora.pub</code>). Pour Ondalis, la clé publique est <code>ondalis-cachet.pub</code>.',
      'La vérification complète : <code>openssl dgst -sha256 -verify attestations/ondalis-cachet.pub -signature attestations/bornes.sig attestations/bornes.txt</code>. D’abord la clé de celui qui a signé, puis sa signature, puis le document. Pour chiffrer : <code>openssl enc -aes-256-cbc -pbkdf2 -in attestation-aurora.txt -out envoi/attestation-aurora.enc</code>, puis deux fois le mot de passe.'],
    solution: { labo: `mkdir cles envoi
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out cles/aurora.key
chmod 600 cles/aurora.key
openssl pkey -in cles/aurora.key -pubout -out cles/aurora.pub
ls -l cles
cat attestation-aurora.txt
openssl dgst -sha256 -sign cles/aurora.key -out attestation-aurora.sig attestation-aurora.txt
openssl dgst -sha256 -verify cles/aurora.pub -signature attestation-aurora.sig attestation-aurora.txt
cd attestations
openssl dgst -sha256 -verify ondalis-cachet.pub -signature pare-feu.sig pare-feu.txt
openssl dgst -sha256 -verify ondalis-cachet.pub -signature bornes.sig bornes.txt
echo "pare-feu.txt : valide" > controle.txt
echo "bornes.txt : refusee" >> controle.txt
cd ~
openssl enc -aes-256-cbc -pbkdf2 -in attestation-aurora.txt -out envoi/attestation-aurora.enc
Stade-ouvert-19-decembre
Stade-ouvert-19-decembre
file envoi/attestation-aurora.enc
${carnet(6, 'attestation signee, deux attestations recues controlees', 'prouver l origine et l integrite de nos ecrits', 'Verified OK avec la cle publique, echec sur le fichier modifie')}` },
  },
  // ------------------------------------------------------------------ 7
  {
    id: 'btsidentite-7', n: 7, title: 'La bonne signature au bon endroit', level: 'Avancé', mins: 30, routers: {}, consoles: ['sign', 'dossier'], firstWindow: 'c:sign',
    brief: `<p>Claire Dumas, la directrice générale, veut que les trois documents du jour soient signés à distance avant ce soir. Trois autres documents, reçus « signés », attendent ton contrôle dans <b>Paraphe</b>.</p>
<ul><li>Applique la <b>politique de signature d’Aurora</b> : le bon niveau et les bons signataires pour chaque document.</li><li>Dans « Demandes », simule les signatures jusqu’au bout.</li><li>Analyse chaque document reçu : accepte-le ou renvoie-le, avec le motif exact.</li><li>Dépose dans le <b>coffre de preuves</b> le dossier de preuve du contrat d’infogérance (<code>~/signatures/contrat-ondalis-2027-preuve.txt</code>).</li></ul>${PORTFOLIO(7)}`,
    objectives: [
      { t: 'Le reçu de prêt est signé au niveau et par la personne prévus par la politique', c: L => X.sign.envRight(L, 'pret') },
      { t: 'Le contrat de travail de Nadia est signé au niveau et par les personnes prévus', c: L => X.sign.envRight(L, 'embauche') },
      { t: 'Le contrat d’infogérance est signé au niveau et par les personnes prévus', c: L => X.sign.envRight(L, 'infogerance') },
      { t: 'L’avenant d’Ondalis et le bon de commande ont reçu la bonne décision, avec le bon motif', c: L => ['avenant', 'bon'].every(i => L.recus[i] && L.recus[i].good) },
      { t: 'La convention du stade a reçu la bonne décision, avec le bon motif', c: L => !!L.recus.convention && L.recus.convention.good },
      { t: 'Le dossier de preuve du contrat d’infogérance est au coffre, intact, avec son origine', c: L => L.dos.pieces.some(p => /contrat-ondalis-2027-preuve\.txt$/.test(p.path) && X.dossier.pieceState(L, p) === 'ok') },
      trace(7),
    ],
    hints: ['Ouvre « Politique d’Aurora » dans Paraphe et garde deux questions en tête : quel est l’enjeu du document ? Qui a le droit d’engager Aurora ?',
      'Karim ne signe ni au-delà de 50 000 €, ni les contrats de travail. Un contrat a deux parties : pense à la personne d’en face.',
      'Pour les documents reçus, lis deux lignes du rapport : « Signature électronique » (y en a-t-il une ?) puis « Intégrité » (le document a-t-il changé depuis ?). Un certificat valide ne rattrape pas une intégrité rompue.',
      'Prêt : simple, Léa. Contrat de travail : avancée, Claire et Nadia. Infogérance : qualifiée, Claire et Paul. Avenant accepté ; bon de commande refusé (image) ; convention refusée (modifiée). Le dossier de preuve apparaît dans la liste du coffre une fois le contrat signé par les deux.'],
    solutionSteps: ['Paraphe, « Préparer » le reçu de prêt : Léa Martin, niveau simple, « Envoyer pour signature », puis « Simuler la signature suivante ».', 'Contrat de travail : Claire Dumas et Nadia Roche, niveau avancé. Simule les deux signatures.', 'Contrat d’infogérance : Claire Dumas et Paul Lenoir, niveau qualifié. Simule les deux signatures.', '« Vérifier un document » : avenant accepté (signature valide et document intact) ; bon de commande renvoyé (image de signature) ; convention renvoyée (modifiée après la signature).', 'Dossier, « Coffre de preuves » : fichier <code>~/signatures/contrat-ondalis-2027-preuve.txt</code>, origine « Paraphe, contrat signé ce jour », « Déposer dans le coffre ».', '« Mon carnet » : trois phrases.'],
    solve: L => { for (const d of X.sign.DOCS) { X.sign.envCreate(L, d.id, d.level, d.signers); d.signers.forEach(() => X.sign.envSign(L, d.id)); } for (const r of X.sign.RECUS) L.recus[r.id] = { d: r.kind === 'ok' ? 'accepte' : 'refuse', why: r.kind, good: true }; X.dossier.addPiece(L, HOME + '/signatures/contrat-ondalis-2027-preuve.txt', 'Paraphe, contrat signé ce jour par les deux parties'); writeTrace(L, 7, 'trois documents signés au bon niveau, trois autres contrôlés', 'le niveau dépend de l’enjeu et de la politique d’Aurora', 'les dossiers de preuve et les rapports de vérification'); },
  },
  // ------------------------------------------------------------------ 8
  {
    id: 'btsidentite-8', n: 8, title: 'L’affaire du faux site', level: 'Avancé', mins: 45, routers: { labo: {} }, consoles: ['nav', 'mail', 'noms', 'dossier'], firstWindow: 'c:dossier',
    setup: L => { X.pre.names(L); X.pre.mail(L, 'quarantine'); X.mail.nextDay(L); L.now = Date.UTC(2026, 11, 18, 8, 5); L.reports[0].t = L.now - 36e5; L.certFix['boutique.aurora-sport.fr'] = 'boutique2'; X.pre.preuves(L); for (const f of ['courriel-m2.eml', 'courriel-m3.eml']) FS.del(L, HOME + '/preuves/' + f); },
    brief: `<p>Le dossier est à toi. <code>aurora-sport-promo.fr</code> encaisse toujours des paiements, et le match est samedi. Karim veut un dossier qu’un enquêteur puisse reprendre sans te téléphoner. <b>Dans cet ordre : préserver, prouver, faire cesser, prévenir.</b></p>
<ol><li>Réunis dans <code>~/preuves</code> la page du faux site, la fiche WHOIS du nom et l’original d’un courriel frauduleux. La note d’appel de Hugo y est déjà.</li><li>Fige l’ensemble : liste <code>~/preuves/SHA256SUMS</code>, puis jeton d’horodatage de Certalis sur cette liste. Vérifie le jeton.</li><li>Dépose au moins quatre pièces dans le coffre, dont la liste.</li><li>Signale le site à ceux qui peuvent agir, avec des pièces.</li>
<li>Passe DMARC à <code>reject</code>, sans bloquer nos propres envois.</li><li>Publie le message aux clients.</li><li>Prépare la procédure pour récupérer le nom, et la note pour Karim.</li></ol>${PORTFOLIO(8)}`,
    objectives: [
      { t: '~/preuves contient la page du faux site, la fiche WHOIS du nom et un courriel frauduleux original', c: L => { const T = under(L, 'preuves').map(x => x[1]).filter(c => typeof c === 'string'); return T.some(c => /DESTOCKAGE OFFICIEL/.test(c) && /<html/.test(c)) && T.some(c => /^domain:\s+aurora-sport-promo\.fr/m.test(c)) && T.some(c => /^Authentication-Results:/m.test(c) && c.includes(IPS.fraude)); } },
      { t: '~/preuves/SHA256SUMS couvre au moins quatre pièces, sans aucun écart', c: L => listOK(L, HOME + '/preuves/SHA256SUMS', 4) },
      { t: 'Un jeton d’horodatage de Certalis couvre cette liste, et tu l’as vérifié', c: L => { const s = FS.read(L, HOME + '/preuves/SHA256SUMS'); return s != null && Object.values(L.fs).some(f => X.ts.check(f.c, s)) && seen(L, 'ts-verif', e => e.ok); } },
      { t: 'Le coffre garde au moins quatre pièces intactes, dont la liste d’empreintes', c: L => L.dos.pieces.length >= 4 && L.dos.pieces.every(p => X.dossier.pieceState(L, p) === 'ok') && L.dos.pieces.some(p => /SHA256SUMS$/.test(p.path)) },
      { t: 'Le bureau d’enregistrement, l’hébergeur et Phishing Initiative sont prévenus, pas le fraudeur', c: L => { const to = L.dos.sent.flatMap(s => s.to); return ['registrix', 'hebergo', 'phishing'].every(i => to.includes(i)) && !to.includes('fraudeur'); } },
      { t: 'DMARC refuse les imitations (p=reject), et tous nos envois restent conformes', c: L => { const d = X.mail.dmarcRec(L, DOM); return d.ok && d.p === 'reject' && !d.t && !!d.rua && X.mail.legitOK(L) && !X.mail.fraudPass(L); } },
      { t: 'Le message aux clients est publié et respecte les six critères', c: L => X.dossier.commOK(L) },
      { t: 'La procédure adaptée au .fr est prête, et Karim a reçu sa note', c: L => !!L.dos.proc && L.dos.proc.good && X.image.noteCheck(L.dos.note).every(x => x[1]) },
      trace(8),
    ],
    hints: ['Commence par ce qui peut disparaître. La page : bouton « Enregistrer la page » du Navigateur, ou <code>curl -o</code>. Le courriel : « Afficher l’original », puis « Télécharger l’original ». La fiche : <code>whois aurora-sport-promo.fr &gt; preuves/whois-promo.txt</code>.',
      'Fais la liste <b>en dernier</b>, quand toutes les pièces sont là : <code>cd ~/preuves</code> puis <code>sha256sum *.html *.eml *.txt &gt; SHA256SUMS</code>. Si tu ajoutes une pièce ensuite, il faut refaire la liste et le jeton.',
      'Le jeton se demande en trois temps : <code>openssl ts -query</code> prépare la demande, <code>curl</code> l’envoie, <code>openssl ts -verify</code> contrôle la réponse. Pour DMARC, l’Assistant de Domaria suffit : change la consigne, garde l’adresse des rapports.',
      `Les trois commandes : <code>openssl ts -query -data SHA256SUMS -sha256 -cert -out liste.tsq</code> (la demande ne contient que l’empreinte), <code>curl -s -H "Content-Type: application/timestamp-query" --data-binary @liste.tsq https://tsa.certalis.example/tsr -o liste.tsr</code> (l’envoi), <code>openssl ts -verify -data SHA256SUMS -in liste.tsr -CAfile ~/ca/certalis-tsa.pem</code> (le contrôle). Procédure : Syreli, avec les trois conditions de l’article L. 45-2.`],
    solutionSteps: ['Navigateur : ouvre aurora-sport-promo.fr, « Enregistrer la page ». Messagerie : message « Déstockage », « Afficher l’original », « Télécharger l’original ».', 'Terminal : <code>cd ~/preuves</code>, <code>whois aurora-sport-promo.fr &gt; whois-promo.txt</code>, puis <code>sha256sum *.html *.eml *.txt &gt; SHA256SUMS</code>.', '<code>openssl ts -query -data SHA256SUMS -sha256 -cert -out liste.tsq</code>', '<code>curl -s -H "Content-Type: application/timestamp-query" --data-binary @liste.tsq https://tsa.certalis.example/tsr -o liste.tsr</code>', '<code>openssl ts -verify -data SHA256SUMS -in liste.tsr -CAfile ~/ca/certalis-tsa.pem</code>', 'Dossier, « Coffre de preuves » : dépose la page, la fiche WHOIS, le courriel et SHA256SUMS, chacun avec son origine.', '« Signalements » : bureau d’enregistrement du nom frauduleux, hébergeur, Phishing Initiative ; les faits ; les pièces.', 'Domaria, « Assistant DMARC » : reject, <code>dmarc@aurora-sport.fr</code>.', '« Message aux clients » : par exemple « ' + X.dossier.MODEL_COMM + ' »', '« Récupérer le nom » : Syreli, avec les trois conditions (droits, intérêt légitime, mauvaise foi). « Note pour Karim » : situation, ce qui est fait, ce qu’il doit décider.', '« Mon carnet » : trois phrases.'],
    solve: L => {
      const S1 = X.dossier, P1 = HOME + '/preuves/'; FS.write(L, P1 + 'page-' + PROMO + '.html', X.fetch(L, PROMO, '/').c); FS.write(L, P1 + 'courriel-m2.eml', X.msgs.original(L, X.msgs.MSGS[1]));
      X.script(L, 'cd ~/preuves\nwhois aurora-sport-promo.fr > whois-promo.txt\nsha256sum *.html *.eml *.txt > SHA256SUMS\nopenssl ts -query -data SHA256SUMS -sha256 -cert -out liste.tsq\ncurl -s -H "Content-Type: application/timestamp-query" --data-binary @liste.tsq https://tsa.certalis.example/tsr -o liste.tsr\nopenssl ts -verify -data SHA256SUMS -in liste.tsr -CAfile ~/ca/certalis-tsa.pem');
      for (const [f, s] of [['page-' + PROMO + '.html', 'Page enregistrée depuis le site'], ['whois-promo.txt', 'Commande whois lancée depuis labo'], ['courriel-m2.eml', 'Original transféré par un client'], ['SHA256SUMS', 'Liste calculée sur labo']]) S1.addPiece(L, P1 + f, s);
      S1.sendReport(L, ['registrix', 'hebergo', 'phishing'], `Le site https://${PROMO}/ imite Aurora Sport depuis le 11 décembre 2026 et encaisse des paiements. Nous demandons sa fermeture.`, ['1', '2', '3', '4']);
      X.pre.mail(L, 'reject'); S1.publish(L, S1.MODEL_COMM); L.dos.proc = { p: 'syreli', args: ['droits', 'interet', 'foi'], ask: 'transmission', good: true }; L.dos.note = X.image.MODEL;
      writeTrace(L, 8, 'preuves figées et datées, site signalé, clients prévenus', 'un faux site encaissait des paiements au nom d’Aurora', 'jeton d’horodatage vérifié et coffre sans écart');
    },
  },
];
void SITES;
})(typeof window !== 'undefined' ? window : globalThis);
