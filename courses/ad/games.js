(function (G) {
'use strict';
const {esc,shuffle}=G.GAMEKIT;
function board(el,solve,title,body){
 el.innerHTML='<section class="ad-root ad-game"><h3>'+esc(title)+'</h3>'+body+'<output aria-live="polite">À toi de jouer.</output><button type="button" class="ad-active">Vérifier</button></section>';
 const root=el.firstElementChild,out=root.querySelector('output'),check=root.querySelector('.ad-active');
 let done=false;
 function report(ok,message){
  if(done)return;
  out.className=ok?'ad-ok':'ad-warn';out.textContent=message;
  if(ok){
   done=true;
   root.querySelectorAll('input,button,select').forEach(x=>x.disabled=true);
   solve();
  }
 }
 return {root,report,check};
}
function checks(list){
 return list.map(([label],i)=>'<label><input type="checkbox" value="'+i+'">'+esc(label)+'</label>').join('');
}
function selected(root){return [...root.querySelectorAll('input:checked')].map(x=>Number(x.value))}
function choice(label,opts){
 return '<label class="ad-line"><b>'+esc(label)+'</b><select><option value="">Choisir…</option>'+opts.map(x=>'<option>'+esc(x)+'</option>').join('')+'</select></label>';
}
// Une coupure commune doit être trouvée sans supprimer la capacité métier.
G.GAMES.adCut=(el,opts={},solve=()=>{})=>{
 const edges=shuffle([
 ['Léa appartient à Accueil','Léa','Accueil'],
 ['Hugo appartient à Accueil','Hugo','Accueil'],
 ['Accueil appartient à Assistance','Accueil','Assistance'],
 ['Assistance reçoit le rôle Dépannage','Assistance','Dépannage'],
 ['Assistance appartient à Direction-AD','Assistance','Direction-AD'],
 ['Accueil peut régler les postes du comptoir','Accueil','Postes'],
 ['Quentin appartient à Direction-AD','Quentin','Direction-AD'],
 ['Direction-AD reçoit le rôle Domaine','Direction-AD','Domaine']
 ]);
 const {root,check,report}=board(el,solve,'Couper une seule relation',
 '<p>Léa et Hugo doivent garder Dépannage et Postes. Quentin doit garder Domaine. Retire exactement une relation pour que seuls les droits de domaine superflus disparaissent.</p><fieldset><legend>Relations à retirer</legend>'+checks(edges)+'</fieldset><div class="ad-preview"></div>');
 function calculate(){
  const cut=selected(root),active=edges.filter((_,i)=>!cut.includes(i));
  function rights(user){
   const reach=new Set([user]);
   let changed=true;
   while(changed){
    changed=false;
    for(const [,u,v] of active)if(reach.has(u)&&!reach.has(v)){reach.add(v);changed=true}
   }
   return ['Dépannage','Postes','Domaine'].filter(x=>reach.has(x));
  }
  const people=['Léa','Hugo','Quentin'],rows=people.map(rights);
  root.querySelector('.ad-preview').innerHTML=rows.map((r,i)=>'<p><b>'+people[i]+'</b> · '+(r.join(' / ')||'Aucun rôle')+'</p>').join('');
  return {cut,rows};
 }
 root.onchange=calculate;calculate();
 check.onclick=()=>{
  const {cut,rows}=calculate();
  if(cut.length!==1)return report(false,'Le comité autorise une seule suppression. Cherche le lien que les deux techniciens ont en commun.');
  if(!rows[2].includes('Domaine'))return report(false,'Cette coupure prive Quentin de son rôle. La relation finale est également utilisée par un administrateur légitime.');
  if(rows.slice(0,2).some(r=>!r.includes('Dépannage')||!r.includes('Postes')))return report(false,'Un technicien a perdu une capacité utile. Il faut préserver les liens qui distribuent les rôles métier.');
  if(rows.slice(0,2).some(r=>r.includes('Domaine')))return report(false,'Au moins un technicien reçoit encore Domaine. Vérifie le passage par Assistance.');
  report(true,'Assistance sort de Direction-AD. Les deux techniciens gardent leurs permissions locales et Quentin conserve la gestion du domaine.');
 };
};
G.GAMES.adTier=(el,opts={},solve=()=>{})=>{
 const rows=shuffle([
 ['SRV-AD01 · contrôleur de domaine',0,'Le contrôleur porte la base d’identités et le service Kerberos.'],
 ['Console qui déploie les correctifs sur les contrôleurs',0,'Pouvoir déployer sur un contrôleur donne une influence sur le plan de contrôle.'],
 ['PAW de l’équipe identité',0,'Le poste doit avoir le même niveau de confiance que les comptes qui y ouvrent session.'],
 ['Hyperviseur des seuls serveurs de vente',1,'Le périmètre annoncé se limite aux services métier, sans machine du plan de contrôle.'],
 ['Portail interne de billetterie',1,'Le portail est une charge applicative et ne gère aucun composant d’identité.'],
 ['Console limitée aux portables commerciaux',2,'La gestion de ces terminaux reste cantonnée au niveau des utilisateurs.'],
 ['PC-LEA · poste du Service Desk',2,'Le rôle de support de Léa ne transforme pas son poste de travail courant en poste de confiance.']
 ]);
 const levels=['T0 · Identité','T1 · Serveurs','T2 · Postes'];
 const {root,check,report}=board(el,solve,'Frontières de confiance',
 '<p>Affecte chaque actif au niveau le plus sensible qu’il contrôle. Les dépendances utiles sont indiquées dans chaque fiche.</p>'+rows.map(([x])=>choice(x,levels)).join('')+'<progress max="'+rows.length+'" value="0" aria-label="Actifs correctement isolés"></progress>');
 check.onclick=()=>{
  const selects=[...root.querySelectorAll('select')];
  const errors=rows.filter(([,idx],i)=>selects[i].value!==levels[idx]);
  root.querySelector('progress').value=rows.length-errors.length;
  if(errors.length){
   const [label,,why]=errors[0];
   return report(false,(rows.length-errors.length)+' sur '+rows.length+' · '+label+' — '+why);
  }
  report(true,'Les outils qui pilotent les contrôleurs et leur poste d’administration restent dans le périmètre T0. Les consoles spécialisées restent limitées aux actifs de leur propre niveau.');
 };
};
// Calcul de stratégie résultante pour un paramètre ordinateur unique.
G.GAMES.adScope=(el,opts={},solve=()=>{})=>{
 const machines=[
 ['PC-TEST','Pilote',true],['PC-STOCK','Pilote',false],
 ['CAISSE-01','Boutique',true],['PC-LEA','Support',false]
 ];
 const links=['Domaine','Pilote','Boutique','Support'],filters=['Tous les ordinateurs','Groupe Recette'];
 const {root,check,report}=board(el,solve,'Une stratégie pour PC-TEST',
 '<p>La GPO de base désactive le paramètre. Ajoute une GPO plus précise pour l’activer sur PC-TEST uniquement. Les OU sont sœurs, sans blocage ni lien imposé. Toutes les machines disposent du droit de lecture.</p>'+
 choice('Lien de la nouvelle GPO',links)+choice('Droit Appliquer',filters)+
 '<label><input type="checkbox">Activer le paramètre ordinateur</label><div class="ad-preview"></div>');
 function compute(){
  const [scope,group]=[...root.querySelectorAll('select')].map(x=>x.value);
  const on=root.querySelector('input').checked;
  const winners=machines.filter(([,ou,member])=>(scope==='Domaine'||scope===ou)&&(group===filters[0]||group===filters[1]&&member)&&on);
  root.querySelector('.ad-preview').innerHTML=machines.map(m=>'<p><b>'+m[0]+'</b> · OU '+m[1]+(m[2]?' · Recette':' · hors Recette')+' → '+(winners.includes(m)?'Activé':'Désactivé')+'</p>').join('');
  return {winners,on,scope,group};
 }
 root.onchange=compute;compute();
 check.onclick=()=>{
  const {winners,on,scope,group}=compute();
  if(!scope||!group||!on)return report(false,'Renseigne le lien, le filtre et la valeur. Un paramètre inactif ne remplace pas la valeur de base par la valeur attendue.');
  if(!winners.includes(machines[0]))return report(false,'Le pilote ne reçoit pas la stratégie. Un filtre de sécurité ne peut pas faire entrer une machine située hors du périmètre du lien.');
  if(winners.includes(machines[2]))return report(false,'CAISSE-01 fait partie du groupe Recette dans une autre OU. Le lien au domaine couvre aussi cette machine.');
  if(winners.includes(machines[1]))return report(false,'PC-STOCK est dans la même OU. Il manque la sélection par le groupe qui reçoit Appliquer.');
  report(true,'PC-TEST appartient à la fois à l’OU Pilote et au groupe Recette. La stratégie plus précise gagne pour cette machine seulement.');
 };
};
G.GAMES.adTimeline=(el,opts={},solve=()=>{})=>{
 const logs=shuffle([
 ['18:04:01 · AD02 · 4728 · lea · Vente · ajout de Hugo','start'],
 ['18:04:02 · AD02 · 5136 · lea · Vente · member ajouté Hugo','attr'],
 ['18:04:03 · AD01 · 5136 · lea · Vente · member ajouté Hugo','source'],
 ['18:04:04 · AD02 · 5136 · lea · Achat · member ajouté Hugo','object'],
 ['18:04:05 · AD02 · 4729 · lea · Vente · retrait de Hugo','remove'],
 ['18:04:06 · AD02 · 5136 · sofiane · Vente · member ajouté Hugo','actor'],
 ['18:24:01 · AD02 · 5136 · lea · Vente · member ajouté Hugo','time'],
 ['18:04:01 · AD02 · 4769 · lea · SRV-VENTE01','ticket']
 ]);
 const reasons={
 source:'Le contrôleur diffère. L’identité de la source est indispensable pour associer les écritures.',
 object:'Achat et Vente sont deux cibles différentes. Un auteur peut modifier plusieurs groupes en quelques secondes.',
 remove:'4729 décrit le retrait du membre du groupe global. Cette action mérite son propre dossier.',
 actor:'Le compte qui réalise l’opération diffère. La proximité temporelle ne suffit pas.',
 time:'Vingt minutes séparent les événements. La fenêtre de cette règle interne est de dix secondes.',
 ticket:'Une demande de ticket de service ne constitue pas un changement d’appartenance.'
 };
 const {root,check,report}=board(el,solve,'Le dossier de Léa',
 '<p>Le ticket autorise Léa à ajouter Hugo au groupe global Vente sur AD02 à 18 h 04. Associe la trace de gestion du groupe et la trace d’attribut correspondante dans les dix secondes.</p><fieldset><legend>Deux pièces à retenir</legend>'+checks(logs)+'</fieldset>');
 check.onclick=()=>{
  const codes=selected(root).map(i=>logs[i][1]);
  const wrong=codes.find(x=>reasons[x]);
  if(wrong)return report(false,reasons[wrong]);
  if(codes.length!==2)return report(false,'Rapproche deux sources logiques sur le même contrôleur. Cherche un ajout au groupe et une écriture du champ member.');
  report(true,'4728 et 5136 concordent sur le contrôleur, l’auteur, la cible, la valeur et le temps. En production, vérifie aussi les identifiants stables et conserve la trace du retrait ultérieur.');
 };
};
G.GAMES.adRotation=(el,opts={},solve=()=>{})=>{
 const actions=shuffle([
 ['Déléguer à SELF la sauvegarde sur le pilote','self'],
 ['Donner aux utilisateurs du domaine la lecture de tous les secrets','all'],
 ['Configurer la sauvegarde AD DS sur le pilote','policy'],
 ['Autoriser Ops-T2 à récupérer le secret','read'],
 ['Chiffrer pour Ops-T2','encrypt'],
 ['Donner à Support le contrôle total de l’OU','full']
 ]);
 const {root,check,report}=board(el,solve,'La recette de PC-TEST',
 '<p>Le schéma est prêt et le niveau fonctionnel est compatible. Construis le plus petit profil qui sauvegarde le secret chiffré et permet sa récupération par Ops-T2 uniquement.</p><fieldset><legend>Mesures cumulatives</legend>'+checks(actions)+'</fieldset><div class="ad-preview"></div>');
 function result(){
  const set=new Set(selected(root).map(i=>actions[i][1]));
  const saved=set.has('policy')&&set.has('self');
  const protectedCopy=saved&&set.has('encrypt');
  const available=saved&&set.has('read');
  const wide=set.has('all')||set.has('full');
  root.querySelector('.ad-preview').innerHTML='<p>Sauvegarde · '+(saved?'réussie':'absente')+'<br>Copie chiffrée · '+(protectedCopy?'oui':'non')+'<br>Récupération autorisée · '+(available?'oui':'non')+'<br>Droits excessifs · '+(wide?'oui':'non')+'</p>';
  return {saved,protectedCopy,available,wide};
 }
 root.onchange=result;result();
 check.onclick=()=>{
  const r=result();
  if(r.wide)return report(false,'Un droit global de lecture ou un contrôle total de l’OU dépasserait la mission. Le chiffrement ne justifie pas une ACL trop large.');
  if(!r.saved)return report(false,'Le poste a besoin à la fois de la stratégie de sauvegarde et du droit d’écrire sur son propre objet.');
  if(!r.protectedCopy)return report(false,'La copie reste protégée par les seules ACL. Sélectionne le principal qui pourra déchiffrer les prochaines sauvegardes.');
  if(!r.available)return report(false,'Le déchiffrement ne donne pas automatiquement accès à l’attribut. Il manque le droit de lecture.');
  report(true,'PC-TEST écrit son secret, Ops-T2 peut le lire et le déchiffrer. Après dépannage, vérifie la nouvelle rotation et la sauvegarde de la valeur suivante.');
 };
};
})(typeof window !== 'undefined' ? window : globalThis);
