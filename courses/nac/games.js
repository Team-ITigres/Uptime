(function (G) {
  'use strict';
  const N = G.NAC;
  const { esc } = G.GAMEKIT;
  const htmlButton = (label, action, value, attrs = '') =>
    '<button type="button" class="nc-button" data-nc-game="'+esc(action)+'" value="'+esc(value)+'" '+attrs+'>'+esc(label)+'</button>';
  const badge = (text, good) => '<span class="nc-badge nc-'+(good?'ok':'bad')+'">'+esc(text)+'</span>';
  function stage(el, title, draw, interact) {
    const root = el.ownerDocument.createElement('section');
    root.className = 'nc-root nc-game';
    root.setAttribute('aria-label', title);
    el.replaceChildren(root);
    let status = '', complete = false;
    function paint(source) {
      root.innerHTML = draw(complete)+'<p class="nc-game-feedback" role="status" aria-live="polite">'+esc(status)+'</p>';
      if(source){
        const same = Array.from(root.querySelectorAll('button[data-nc-game]'))
          .find(x => x.dataset.ncGame===source.dataset.ncGame && x.value===source.value && !x.disabled);
        (same || root.querySelector('.nc-game-feedback')).setAttribute('tabindex','0');
        (same || root.querySelector('.nc-game-feedback')).focus();
      }
    }
    root.addEventListener('click', event => {
      const button = event.target.closest('button[data-nc-game]');
      if(!button || !root.contains(button) || complete) return;
      interact(button.dataset.ncGame,button.value,(message,done=false)=>{
        status=message;
        complete=done;
        paint(button);
      });
    });
    paint();
  }

  G.GAMES.nacRelay = (el, opts = {}, solve = () => {}) => {
    const actors=['Poste','Commutateur','Serveur RADIUS'];
    const frames=[
      {label:'EAP-Request / Identity',src:1,dst:0,medium:'EAPOL',why:'Le commutateur demande au poste une identité pour lancer la méthode.'},
      {label:'EAP-Response / Identity',src:0,dst:1,medium:'EAPOL',why:'Le poste répond sur le lien local et ne contacte pas le serveur IP.'},
      {label:'Access-Request avec EAP-Message',src:1,dst:2,medium:'RADIUS',why:'Le NAS encapsule la réponse EAP. L’identité initiale ne constitue encore aucune preuve.'},
      {label:'Access-Challenge avec State',src:2,dst:1,medium:'RADIUS',why:'Le serveur demande la suite de l’échange via le NAS, qui conserve l’association de session.'},
      {label:'EAP-Request de la méthode TLS',src:1,dst:0,medium:'EAPOL',why:'Le commutateur transmet EAP au poste. Le dialogue TLS se poursuit entre la méthode cliente et la méthode serveur.'},
      {label:'EAP-Response de la méthode TLS',src:0,dst:1,medium:'EAPOL',why:'Le poste répond au relais local. Plusieurs échanges de ce type peuvent précéder le verdict.'},
      {label:'Access-Request de continuation',src:1,dst:2,medium:'RADIUS',why:'Le NAS retransmet le contenu EAP et renvoie le State fourni pour la transaction.'},
      {label:'Access-Accept avec VLAN 30',src:2,dst:1,medium:'RADIUS',why:'Le serveur envoie la décision au NAS, qui doit encore installer l’autorisation.'},
      {label:'EAP-Success',src:1,dst:0,medium:'EAPOL',why:'Dans cet échange simplifié, le NAS relaie le succès EAP au poste sur le lien local.'},
      {label:'Accounting-Request Start',src:1,dst:2,medium:'RADIUS',why:'Le NAS ouvre le suivi de la session dont il applique les droits.'}
    ];
    let i=0,from=null,to=null,medium=null;
    const marked=(label,action,key,active,done)=>htmlButton(label,action,key,
      'aria-pressed="'+(active===key)+'" '+(done?'disabled':''));
    stage(el,'Relais EAP et RADIUS',done=>{
      const frame=frames[i];
      return '<div class="nc-game-layout"><div><h3>Message '+Math.min(i+1,frames.length)+' / '+frames.length+'</h3>'+
        (frame?'<p class="nc-game-message">'+esc(frame.label)+'</p>'+
        '<div class="nc-game-picks"><fieldset><legend>Émetteur</legend>'+actors.map((a,k)=>marked(a,'from',k,from,done)).join('')+
        '</fieldset><fieldset><legend>Destinataire</legend>'+actors.map((a,k)=>marked(a,'to',k,to,done)).join('')+
        '</fieldset><fieldset><legend>Transport</legend>'+['EAPOL','RADIUS'].map(a=>marked(a,'medium',a,medium,done)).join('')+
        '</fieldset></div>'+htmlButton('Transmettre','validate','',from===null||to===null||!medium?'disabled':''):'')+
        '</div><ol class="nc-game-rail">'+frames.slice(0,i).map(f=>'<li><strong>'+esc(f.label)+'</strong><span>'+esc(actors[f.src]+' → '+actors[f.dst]+' · '+f.medium)+'</span></li>').join('')+'</ol></div>';
    },(action,value,paint)=>{
      if(action==='from')from=+value;
      if(action==='to')to=+value;
      if(action==='medium')medium=value;
      if(action!=='validate')return paint('Sélectionne les deux participants et le transport.');
      const frame=frames[i];
      if(frame.src!==from||frame.dst!==to||frame.medium!==medium)return paint(
        from===to?'Un message relie deux participants distincts.':
          'Vérifie le segment utilisé. EAPOL reste sur le lien du poste. RADIUS relie le NAS au service de décision.');
      i++;
      const done=i===frames.length;
      from=to=medium=null;
      paint(frame.why,done);
      if(done)solve();
    });
  };

  G.GAMES.nacCircuit = (el, opts = {}, solve = () => {}) => {
    const world=N.reference();
    const stations=[
      {name:'Identité',fix:'Rétablir la liaison forte',clue:'RADIUS refuse la console de vente malgré une feuille valide.',detail:'La liaison au bon objet est contrôlée après les usages et la possession de clé.'},
      {name:'Stratégie',fix:'Réactiver la stratégie Monétique',clue:'La première politique applicable manque après les vérifications de preuve.',detail:'Le groupe Boutique doit déboucher sur la stratégie Monétique.'},
      {name:'VLAN transporté',fix:'Rétablir le VLAN 60 sur le trunk',clue:'Les données restent sur le commutateur après l’accord.',detail:'Un VLAN local peut être autorisé sur la prise tout en manquant sur le trunk.'},
      {name:'Matrice des groupes',fix:'Autoriser Paiement pour le groupe 60',clue:'Le filtre et le réseau laissent passer la monétique, puis la matrice la bloque.',detail:'La matrice doit disposer d’une décision de destination pour le groupe porté.'},
      {name:'Contrôle négatif',fix:'Tester Admin depuis la caisse',clue:'Après le rétablissement du paiement, mesure l’isolement de la caisse.',detail:'Le droit métier et le refus attendu sont deux tests différents.'}
    ];
    world.devices[6].mapped=false;
    world.policies.find(p=>p.id===5).enabled=false;
    world.switch.trunk=world.switch.trunk.filter(k=>k!==60);
    world.tags[60]=[];
    let index=0;
    const patch=[
      () => {world.devices[6].mapped=true;},
      () => {world.policies.find(p=>p.id===5).enabled=true;},
      () => {world.switch.trunk.push(60);},
      () => {world.tags[60]=['Paiement'];},
      () => N.businessTest(world,world.devices[6],'Admin')
    ];
    const witness=()=>N.auth(world,world.devices[6],'Jeu');
    witness();
    stage(el,'Circuit monétique',done=>{
      const d=world.devices[6],session=world.sessions[6],flow=N.flow(world,d);
      return '<div class="nc-game-instrument"><div><small>Admission de POS-06</small><strong>'+esc(session.reply)+' · '+esc(session.reason)+'</strong></div>'+
        '<div><small>VLAN effectif</small><strong>'+esc(session.vlan||'—')+'</strong></div>'+
        '<div><small>Test Paiement</small><strong>'+esc(flow.ok?'Accessible':flow.blocker)+'</strong></div></div>'+
        '<ol class="nc-game-circuit">'+stations.map((s,k)=>'<li><strong>'+esc(s.name)+'</strong>'+
        badge(k<index?'Vérifié':k===index?'À examiner':'À vérifier',k<index)+
        (k===index?'<p>'+esc(s.clue)+'</p>':'')+htmlButton(s.fix,'repair',k,done||k<index?'disabled':'')+'</li>').join('')+'</ol>';
    },(_,value,paint)=>{
      const step=+value;
      if(step!==index)return paint('Traite la première rupture visible. Les couches suivantes se vérifient après renouvellement du témoin.');
      const result=patch[step]();
      if(step<4)witness();
      index++;
      const done=index===stations.length&&result?.success===false&&N.flow(world,world.devices[6]).ok;
      paint(stations[step].detail,done);
      if(done)solve();
    });
  };

  const workOrders=[
    {label:'PRN-BIL',port:3,owner:'Hugo',signals:'Prise journalisée 3, empreinte Imprimante, aucun supplicant utilisable.',duration:14,profile:'Imprimante',vlan:40,verdict:'imprimante',feedback:'Le registre recoupe l’étiquette, la prise et le propriétaire. Le filtre PRINT restreint les flux à la préparation et à l’impression.'},
    {label:'TEL-04',port:4,owner:'Sofiane',signals:'Prise journalisée 4, annonce Telephone, domaine voix, un poste de travail est raccordé derrière.',duration:14,profile:'Téléphone',vlan:50,verdict:'voix',feedback:'Le domaine voix est lié au port 4. Le poste aval garde sa propre identité en domaine données.'},
    {label:'PC-04',port:4,owner:'Léa',signals:'Poste géré, profil 802.1X machine, répond en EAPOL au démarrage.',duration:0,profile:'Poste',vlan:30,verdict:'tls',feedback:'L’identité du poste peut fournir une preuve forte. Son admission est indépendante de la dérogation du téléphone.'},
    {label:'Inconnu',port:7,owner:'Aucun',signals:'Aucune validation physique, aucune fiche. Une empreinte annoncée pourrait ressembler à un appareil de parc.',duration:0,profile:'Inconnu',vlan:0,verdict:'refus',feedback:'Un indice de profilage seul ne justifie pas une exception. La prise fermée refuse les services métier.'},
    {label:'POS-06',port:6,owner:'Boutique',signals:'Équipement administré, preuve machine disponible et profil monétique en place.',duration:0,profile:'Caisse',vlan:60,verdict:'tls',feedback:'La caisse peut utiliser EAP-TLS. Le rôle monétique garde le segment dédié et le test Admin négatif.'}
  ];
  G.GAMES.nacRegistry = (el, opts = {}, solve = () => {}) => {
    const buckets={imprimante:'Dérogation Impression',voix:'Dérogation Voix',tls:'Preuve EAP-TLS',refus:'Refuser et inventorier'};
    const checked=new Set();
    let selected=0,route=null,expiry=null;
    stage(el,'Registre et prises',done=>{
      const d=workOrders[selected];
      return '<div class="nc-game-layout"><div class="nc-game-roster">'+workOrders.map((x,i)=>
        htmlButton(x.label+(checked.has(i)?' · validé':''),'device',i,'aria-pressed="'+(selected===i)+'" '+(done?'disabled':''))).join('')+
        '</div><div class="nc-game-file"><h3>'+esc(d.label)+'</h3><dl><div><dt>Prise</dt><dd>'+d.port+'</dd></div><div><dt>Responsable</dt><dd>'+esc(d.owner)+'</dd></div></dl>'+
        '<p>'+esc(d.signals)+'</p><fieldset><legend>Traitement du dossier</legend>'+Object.entries(buckets).map(([k,label])=>
        htmlButton(label,'route',k,'aria-pressed="'+(route===k)+'" '+(done?'disabled':''))).join('')+'</fieldset>'+
        '<fieldset><legend>Durée de dérogation</legend>'+[[0,'Sans dérogation'],[14,'14 jours'],[90,'90 jours']].map(([n,label])=>
        htmlButton(label,'expiry',n,'aria-pressed="'+(expiry===n)+'" '+(done?'disabled':''))).join('')+'</fieldset>'+
        htmlButton('Valider le dossier','check','',done||checked.has(selected)||route===null||expiry===null?'disabled':'')+'</div></div>';
    },(action,value,paint)=>{
      if(action==='device'){
        selected=+value; route=null; expiry=null;
        return paint(checked.has(selected)?workOrders[selected].feedback:'Choisis le traitement et la durée approuvée de cette vague.');
      }
      if(action==='route'){route=value;return paint('Vérifie aussi l’échéance.');}
      if(action==='expiry'){expiry=+value;return paint('Vérifie aussi le type de preuve.');}
      const d=workOrders[selected];
      if(route!==d.verdict)return paint('Compare la preuve disponible avec les indices et la validation du propriétaire.');
      if(expiry!==d.duration)return paint('Cette vague autorise 14 jours pour le matériel recensé sans supplicant et aucune dérogation dans les autres cas.');
      checked.add(selected);
      const done=checked.size===workOrders.length;
      paint(d.feedback,done);
      if(done)solve();
    });
  };

  G.GAMES.nacWindow = (el, opts = {}, solve = () => {}) => {
    const wave=[
      {title:'Diagnostic du guichet',port:3,mode:'monitor',service:'Impression',test:'Tester Impression',risk:'La dérogation est confirmée. Mesure la session et le flux avant de modifier le port.'},
      {title:'Préparation de la caisse',port:6,mode:'low',service:'Paiement',test:'Tester Paiement',risk:'Le bail et le transport du VLAN 60 ont été vérifiés. Garde BOOT avant admission pendant la recette.'},
      {title:'Refus du port témoin',port:7,mode:'closed',service:'Admin',test:'Tester Admin',risk:'Le port inconnu doit produire un refus métier et conserver un journal lisible.'},
      {title:'Téléphone et poste aval',port:4,mode:'closed',service:'Voix',test:'Tester Voix et CRM',risk:'Les deux identités sont recensées. Vérifie le domaine voix et le domaine données sur la prise commune.'}
    ];
    const L=N.reference();
    let index=0,backup=false,requested=null,probed=false;
    const modes=[['monitor','Observation'],['low','Impact limité'],['closed','Fermé']];
    stage(el,'Fenêtre de mise en service',done=>{
      const item=wave[index];
      const result=item&&requested?N.stage(L,[item.port],requested).observations.filter(o=>L.devices[o.device].port===item.port):[];
      return '<div class="nc-game-instrument"><div><small>Point de retour</small><strong>'+esc(backup?'Enregistré':'À préparer')+'</strong></div>'+
        '<div><small>Vagues validées</small><strong>'+index+' / '+wave.length+'</strong></div></div>'+
        (item?'<h3>'+esc(item.title)+'</h3><p>'+esc(item.risk)+'</p>'+
        '<fieldset><legend>Mode de Gi1/0/'+item.port+'</legend>'+modes.map(([k,label])=>htmlButton(label,'mode',k,'aria-pressed="'+(requested===k)+'"')).join('')+'</fieldset>'+
        '<div class="nc-toolbar">'+htmlButton('Sauvegarder avant le changement','backup','',backup?'disabled':'')+
        htmlButton(item.test,'probe','',!requested?'disabled':'')+
        htmlButton('Valider la vague','apply','',!requested?'disabled':'')+'</div>'+
        (result.length?'<ul class="nc-game-rail">'+result.map(o=>'<li><strong>'+esc(L.devices[o.device].name)+'</strong><span>'+esc(o.after.reason+' · '+o.after.acl)+'</span></li>').join('')+'</ul>':''):'');
    },(action,value,paint)=>{
      const item=wave[index];
      if(action==='backup'){
        N.backup(L,'Avant vague');
        backup=true;
        return paint('Point de retour daté. Compare le lot projeté avant de l’appliquer.');
      }
      if(action==='mode'){
        requested=value;probed=false;
        return paint('Projection recalculée pour cette prise.');
      }
      if(action==='probe'){
        const report=N.stage(L,[item.port],requested).observations.filter(o=>L.devices[o.device].port===item.port);
        const tests=report.map(o=>{
          const d=L.devices[o.device],path=o.paths.find(p=>p.service===d.service);
          return {name:d.name,ok:path.renewed.ok};
        });
        probed=tests.every(x=>x.ok===(item.port!==7));
        return paint(tests.map(x=>x.name+' · '+(x.ok?'accessible':'bloqué')).join(' / '));
      }
      if(!backup)return paint('Enregistre une référence avant de valider la première vague.');
      if(requested!==item.mode)return paint(item.risk+' Le mode demandé dans cette fenêtre doit aussi couvrir le cas d’un renouvellement en échec.');
      if(!probed)return paint('Lance la sonde de la vague, puis valide les droits attendus.');
      L.ports[item.port].mode=requested;
      N.retry(L,item.port);
      index++;requested=null;probed=false;
      const done=index===wave.length;
      paint(done?'La séparation des flux et la continuité métier ont été vérifiées sur les quatre vagues.':'Vague enregistrée. Vérifie maintenant la prochaine prise.',done);
      if(done)solve();
    });
  };
})(typeof window !== 'undefined' ? window : globalThis);
