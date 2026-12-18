(function (G) {
'use strict';
const W=G.GAMES,K=G.GAMEKIT,H=K.esc;
const node=(el,selector)=>el.querySelector(selector);
const feedback=(el,ok,message)=>{const area=node(el,'.sup-game-feedback');area.textContent=message;area.dataset.outcome=ok?'ok':'retry';};
const button=(text,action,value)=>'<button type="button" class="sup-game-btn" data-action="'+action+'" data-value="'+H(value)+'">'+H(text)+'</button>';
const shell=(el,title,description,content)=>{
  el.innerHTML='<section class="sup-game"><header><h3>'+H(title)+'</h3><p>'+H(description)+'</p></header>'+content+
    '<p class="sup-game-feedback" role="status" aria-live="polite"></p></section>';
  return node(el,'.sup-game');
};
const miniTable=(headers,rows)=>'<div class="sup-game-scroll" tabindex="0" role="region" aria-label="Relevés du jeu"><table class="sup-game-table"><thead><tr>'+
  headers.map(h=>'<th scope="col">'+H(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+H(v)+'</th>':'<td>'+H(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';

const thresholdCases=[
  {name:'Billetterie',unit:'ms',values:[190,710,240,760,800,860,270],expected:['OK','SOFT WARNING','OK','SOFT CRITICAL','SOFT CRITICAL','HARD CRITICAL','OK'],w:350,c:750,k:3,
    brief:'Trois tentatives sont nécessaires. La récupération OK est immédiate. La valeur de 710 ms reste Warning.'},
  {name:'File de paiement',unit:'messages',values:[22,74,83,95,142,24],w:55,c:120,k:2,
    expected:['OK','SOFT WARNING','HARD WARNING','HARD WARNING','SOFT CRITICAL','OK'],
    brief:'Deux tentatives sont nécessaires. Une mesure critique isolée laisse subsister le dernier état confirmé.'},
  {name:'Perte au stade',unit:'%',values:[0,5,7,0,2,2,5,5,0],w:2,c:5,k:2,
    expected:['OK','SOFT CRITICAL','HARD CRITICAL','OK','SOFT WARNING','HARD WARNING','SOFT CRITICAL','HARD CRITICAL','OK'],
    brief:'Les limites sont inclusives. Deux tentatives identiques sont nécessaires pour confirmer un défaut.'}
];
W.supAttempts=(el,opts={},solve=()=>{})=>{
  const cases=opts.cases||thresholdCases;
  const states=['OK','SOFT WARNING','HARD WARNING','SOFT CRITICAL','HARD CRITICAL'];
  const root=shell(el,'États au fil des contrôles','Saisis le verdict de chaque mesure à son arrivée. Les mesures précédentes restent visibles.',
    '<div class="sup-game-content"></div>');
  const content=node(root,'.sup-game-content');
  let scenario=0,index=0,ended=false,confirmed='OK';
  function draw(){
    const c=cases[scenario];
    const output=c.expected;
    content.innerHTML='<div class="sup-game-context"><strong>'+H(c.name)+'</strong><span>Warning '+c.w+' '+H(c.unit)+'</span><span>Critical '+c.c+' '+H(c.unit)+'</span><span>'+c.k+' tentatives</span></div>'+
      miniTable(['Contrôle','Mesure','Verdict'],c.values.slice(0,index+1).map((v,i)=>[i+1,v+' '+c.unit,i<index?output[i]:'À qualifier']))+
      '<p><strong>Dernier état confirmé :</strong> '+H(confirmed)+'</p><div class="sup-game-buttons">'+
      (index===c.values.length?button('Cas suivant','next',''):states.map(s=>button(s,'qualify',s)).join(''))+'</div>';
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-action]');
    if(!b||ended) return;
    if(b.dataset.action==='next'){
      scenario++;
      index=0;
      confirmed='OK';
      feedback(root,true,'Nouveau relevé.');
      draw();
      return;
    }
    const c=cases[scenario],expected=c.expected[index];
    if(b.dataset.value!==expected){
      feedback(root,false,'Compare la mesure aux limites, puis compte les tentatives consécutives du nouvel état. '+c.brief);
      return;
    }
    if(expected==='OK'||expected.startsWith('HARD'))confirmed=expected.replace('HARD ','');
    index++;
    feedback(root,true,expected+'. '+(expected.startsWith('SOFT')?'L’état confirmé demeure '+confirmed+'.':'Le poller retient maintenant '+confirmed+'.'));
    if(index===c.values.length&&scenario===cases.length-1){
      ended=true;
      draw();
      node(content,'[data-action=next]').remove();
      feedback(root,true,cases.length>1?'Les transitions sont exactes sur toutes les chronologies.':'Les transitions sont exactes sur cette chronologie.');
      solve();
    }else{
      draw();
      node(content,'button')?.focus();
    }
  });
  draw();
};

const traffic=[
  {name:'Transits IPFIX',index:1,speed:1000,seconds:20,first:3100000000,last:4600000000,
    aliases:[[1,'ethernet1/1','Transit Internet'],[2,'ethernet1/2','Serveurs'],[3,'ethernet1/3','Gestion']],
    expected:600,restart:false,reason:'La différence de 1,5 milliard d’octets sur 20 s donne 600 Mbit/s, soit 60 % du débit de référence.'},
  {name:'Stade avant ouverture',index:7,speed:1000,seconds:30,first:16400000000,last:17900000000,
    aliases:[[1,'Gi1/0/1','Bureaux'],[7,'Gi1/0/7','Transit stade'],[9,'Gi1/0/9','Bornes accès']],
    expected:400,restart:false,reason:'Un delta de 1,5 milliard d’octets sur 30 s vaut 400 Mbit/s. L’index 7 correspond au transit du stade.'},
  {name:'Reprise du commutateur',index:4,speed:10000,seconds:30,first:88500000000,last:12000000,
    aliases:[[4,'Gi1/0/4','Transit siège'],[5,'Gi1/0/5','Caméras'],[12,'Gi1/0/12','Administration']],
    expected:null,restart:true,reason:'Le temps de fonctionnement repart et le compteur baisse. Il faut une nouvelle paire après redémarrage.'}
];
W.supWireRate=(el,opts={},solve=()=>{})=>K.rounds(el,opts.rounds||traffic,(box,r,done)=>{
  box.innerHTML='<section class="sup-game"><h3>'+H(r.name)+'</h3><p>Choisis la ligne de transit, puis calcule le débit entrant à partir de ifHCInOctets.</p>'+
    miniTable(['ifIndex','Interface','Alias'],r.aliases)+
    miniTable(['Relevé','Compteur 64 bits','sysUpTime'],[['Premier',r.first,'2401000 ticks'],['Après '+r.seconds+' s',r.last,r.restart?'1000 ticks':(2401000+100*r.seconds)+' ticks']])+
    '<form class="sup-game-form"><label>Index <select name="idx">'+r.aliases.map(([i])=>'<option>'+i+'</option>').join('')+'</select></label>'+
    '<label>Débit en Mbit/s <input name="rate" type="number" step="any" min="0"></label>'+
    '<label class="sup-game-check"><input name="skip" type="checkbox"> Paire invalide</label><button class="sup-game-btn" type="submit">Valider</button></form></section>';
  const form=node(box,'form');
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(form.dataset.lock)return;
    const idx=+form.elements.idx.value,rate=form.elements.rate.value,skip=form.elements.skip.checked;
    const ok=idx===r.index&&(r.restart?skip:!skip&&rate!==''&&Math.abs(Number(rate)-r.expected)<0.01);
    form.dataset.lock='1';
    for(const field of form.elements) field.disabled=true;
    done(ok,'Index attendu : '+r.index+'. '+r.reason+' Le lien est référencé à '+r.speed+' Mbit/s.');
  });
},solve,'L’alias rattache l’index à un rôle. Les compteurs et leur continuité donnent le débit.');

const flowCases=[
  {title:'Saturation sur fw01',target:'fw01',where:'Sortie Internet',goal:'Découvrir quelle source domine par volume.',goalKey:'source',lead:'10.20.0.50',
    rows:[['fw01','sortie','10.20.0.50','198.51.100.40',240],['fw01','sortie','172.16.10.10','198.51.100.75',18],['fw01','entrée','198.51.100.75','172.16.10.10',28],['sw-core01','sortie','10.20.0.50','198.51.100.40',239]],
    reason:'Le transit est mesuré sur fw01. Le même transfert vu par sw-core01 ne doit pas être ajouté. La sauvegarde en tête pèse 240 Mo.'},
  {title:'Réponse du prestataire',target:'fw01',where:'Entrée Internet',goal:'Classer les destinations locales des réponses.',goalKey:'destination',lead:'172.16.10.10',
    rows:[['fw01','entrée','198.51.100.75','172.16.10.10',54],['fw01','entrée','198.51.100.75','10.40.10.21',21],['fw01','sortie','10.20.0.50','198.51.100.40',88],['sw-stade01','entrée','198.51.100.75','172.16.10.10',53]],
    reason:'L’analyse d’entrée sur fw01 attribue 54 Mo à la destination interne web01. Une source externe commune ne départage pas les services internes.'}
];
W.supFlowLens=(el,opts={},solve=()=>{})=>{
  const cases=opts.rounds||flowCases;
  const root=shell(el,'Filtrer avant de conclure','Choisis un exportateur, le sens et l’agrégation correspondant à la question. Identifie le premier groupe du résultat.',
    '<div class="sup-game-content"></div>');
  const content=node(root,'.sup-game-content');
  let round=0;
  let finished=false;
  function draw(){
    const r=cases[round];
    content.innerHTML='<h4>'+H(r.title)+'</h4><p>'+H(r.where)+' · '+H(r.goal)+'</p>'+
      miniTable(['Export','Sens','Source','Destination','Mo'],r.rows)+
      '<form class="sup-game-form"><label>Exportateur <select name="exporter"><option>Tous</option>'+
      [...new Set(r.rows.map(x=>x[0]))].map(x=>'<option>'+H(x)+'</option>').join('')+'</select></label>'+
      '<label>Sens <select name="direction"><option value="">Tous</option><option>entrée</option><option>sortie</option></select></label>'+
      '<label>Regroupement <select name="group"><option>source</option><option>destination</option></select></label>'+
      '<button class="sup-game-btn" type="submit">Calculer</button></form><div class="sup-game-result"></div>';
    const form=node(content,'form'), result=node(content,'.sup-game-result');
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(finished)return;
      const {exporter,direction,group}=form.elements;
      const totals=new Map();
      for(const row of r.rows){
        if(exporter.value!=='Tous'&&row[0]!==exporter.value||direction.value&&row[1]!==direction.value)continue;
        const key=row[group.value==='source'?2:3];
        totals.set(key,(totals.get(key)||0)+row[4]);
      }
      const top=[...totals].sort((a,b)=>b[1]-a[1]);
      const correct=exporter.value===r.target&&direction.value===(r.where.startsWith('Sortie')?'sortie':'entrée')&&group.value===r.goalKey;
      result.innerHTML='<h4>Groupes observés</h4><div class="sup-game-buttons">'+top.map(([name,vol])=>button(name+' · '+vol+' Mo','lead',name)).join('')+'</div>';
      result.onclick=event=>{
        const pick=event.target.closest('[data-action=lead]');
        if(!pick||finished)return;
        if(!correct||pick.dataset.value!==r.lead){
          feedback(root,false,'Vérifie le périmètre et le sens avant de lire la première ligne. Un autre point d’observation peut compter le même trafic.');
          return;
        }
        feedback(root,true,r.reason);
        if(round===cases.length-1){finished=true;solve();return;}
        result.innerHTML='<p>'+H(r.reason)+'</p>'+button('Cas suivant','next','');
        node(result,'button').onclick=()=>{round++;draw();};
      };
      if(!top.length) feedback(root,false,'Aucun groupe sur ce trajet. Vérifie le sens et l’exportateur.');
    });
  }
  draw();
};

const budgetCases=[
  {title:'Billetterie sur 30 jours',total:100000,goal:99.9,bad:68,remaining:32,rate:0.68,
    reason:'Le budget admissible vaut 100 requêtes. Il en reste 32 et 68 % du budget est consommé.'},
  {title:'Relais Paris sur 7 jours',total:40000,goal:99.5,bad:225,remaining:-25,rate:1.125,
    reason:'Le budget vaut 200. Un reste négatif de 25 indique un dépassement. La consommation est de 112,5 %.'},
  {title:'Observation synthétique',total:10000,goal:99, bad:100,remaining:0,rate:1,
    reason:'Cent observations peuvent échouer. Le budget est exactement épuisé. La cible est encore atteinte à l’égalité.'}
];
W.supBudget=(el,opts={},solve=()=>{})=>K.rounds(el,opts.rounds||budgetCases,(box,r,done)=>{
  const fraction=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:4});
  box.innerHTML='<section class="sup-game"><h3>'+H(r.title)+'</h3><p>Calcule le budget restant et la part consommée.</p>'+
    '<dl class="sup-game-facts"><div><dt>Événements éligibles</dt><dd>'+fraction.format(r.total)+'</dd></div>'+
    '<div><dt>Objectif</dt><dd>'+fraction.format(r.goal)+' %</dd></div><div><dt>Événements mauvais</dt><dd>'+fraction.format(r.bad)+'</dd></div></dl>'+
    '<form class="sup-game-form"><label>Budget restant (événements)<input name="remaining" type="number" step="any" required></label>'+
    '<label>Consommation (%)<input name="rate" type="number" min="0" step="any" required></label>'+
    '<button class="sup-game-btn" type="submit">Vérifier</button></form></section>';
  const form=node(box,'form');
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(form.dataset.lock)return;
    const ok=Math.abs(+form.elements.remaining.value-r.remaining)<0.01&&Math.abs(+form.elements.rate.value-100*r.rate)<0.01;
    form.dataset.lock='1';
    for(const x of form.elements)x.disabled=true;
    done(ok,r.reason+' Le dénominateur est le nombre total d’événements éligibles dans la fenêtre.');
  });
},solve,'Une cible exprimée en pourcentage donne un budget en événements lorsque le dénominateur est connu.');
})(typeof window !== 'undefined' ? window : globalThis);
