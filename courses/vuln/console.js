(function (G) {
'use strict';
const V=G.VMGT;
const {asset,get,catalog,date,status,evidence,priority,due,risk,metrics,open,finding,number,choice,requireState}=V;
const esc=value=>String(value??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'})[k]);
const icons={
board:'M3 3h7v8H3z M14 3h7v4h-7z M3 15h7v6H3z M14 11h7v10h-7z',
assets:'M3 4h18v12H3z M8 20h8 M12 16v4',
results:'M3 5h18M3 12h18M3 19h18M8 3v4M16 10v4M10 17v4',
scans:'M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M12 12l8-8',
tickets:'M4 3h16v18H4z M8 8h8M8 12h8M8 16h4',
exceptions:'M12 3l9 4v5q-1 6-9 10Q4 18 3 12V7z M12 8v5M12 16v1',
rings:'M12 2a10 10 0 1 0 .1 0M12 7a5 5 0 1 0 .1 0',
reports:'M4 20V9M10 20V4M16 20v-7M2 20h20',
clock:'M12 3a9 9 0 1 1-.1 0M12 7v5l4 2',
check:'M4 12l5 5L20 6',
alert:'M12 3L2 21h20zM12 9v5M12 17v1',
next:'M8 5l7 7-7 7',
back:'M16 5l-7 7 7 7',
close:'M5 5l14 14M19 5L5 19',
help:'M12 3a9 9 0 1 1-.1 0M9 9a3 3 0 1 1 4 3q-1 0-1 2M12 17v1',
search:'M10 3a7 7 0 1 0 .1 0M15 15l6 6',
plans:'M3 5h18v16H3zM7 3v5M17 3v5M3 11h18M7 15h4',
settings:'M4 6h6M14 6h6M4 12h11M19 12h1M4 18h2M10 18h10M10 4h4v4h-4zM15 10h4v4h-4zM6 16h4v4H6z',
refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
export:'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5',
menu:'M3 5h18M3 12h18M3 19h18',
plus:'M4 12h16M12 4v16',
log:'M3 4h18v16H3zM7 8l4 4-4 4M13 16h4'
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]||icons.next}"/></svg>`;
const routes={
board:['Synthèse','Pilotage','board'],queue:['À traiter','Pilotage','check'],analytics:['Indicateurs','Pilotage','reports'],forecast:['Projection','Pilotage','clock'],
assets:['Actifs','Diagnostic','assets'],results:['Résultats','Diagnostic','results'],scans:['Contrôles','Diagnostic','scans'],plans:['Planification','Diagnostic','plans'],feed:['Bulletins','Diagnostic','alert'],
tickets:['Tickets','Remédiation','tickets'],exceptions:['Dérogations','Remédiation','exceptions'],rings:['Anneaux','Remédiation','rings'],crisis:['Urgences','Remédiation','alert'],
audit:['Audit','Assurance','check'],reports:['Rapports','Assurance','reports'],reviews:['Revues','Assurance','tickets'],events:['Journal','Assurance','log'],settings:['Politique','Organisation','settings'],watch:['Abonnements','Organisation','clock'],cvss:['Simulateur CVSS','Organisation','reports'],cpe:['CPE & CERT-FR','Diagnostic','search'],committee:['Comité DSI','Assurance','reports'],patchbook:['Canaux & Correctifs','Remédiation','plans'],readiness:['Matrice parc','Diagnostic','assets'],playbooks:['Runbooks','Remédiation','check'],standards:['Référentiels','Organisation','help'],guide:['Guide','Organisation','help']
};
const parents={asset:'assets',result:'results',bulletin:'feed',report:'reports',rule:'audit',compare:'reports',review:'reviews',batch:'results',plan:'plans',dossier:'reviews'};
const base='vigie.aurora.local/';
const button=(label,action,value='',style='',symbol='',disabled=false)=>`<button type="button" class="vu-btn ${style?'vu-'+style:''}" data-action="${esc(action)}" data-value="${esc(value)}" ${disabled?'disabled':''}>${symbol?icon(symbol):''}${esc(label)}</button>`;
const link=(text,path)=>button(text,'go',path,'link');
const jump=(text,path,symbol='next')=>button(text,'go',path,'ghost',symbol);
const action=(text,command,id='',symbol='')=>button(text,command,id,'primary',symbol);
const tag=(text,tone='neutral')=>`<span class="vu-tag vu-${tone}">${esc(text)}</span>`;
const ptag=p=>tag(p,({P1:'red',P2:'amber',P3:'blue',P4:'neutral'})[p]);
const stateTag=s=>tag(s,['Clos','Faux positif','Réussi','Conforme'].includes(s)?'green':['En retard','Échec','Expirée'].includes(s)?'red':['À qualifier','À vérifier','Activation requise','Dérogation'].includes(s)?'amber':'blue');
const bool=(v,yes='Oui',no='Non')=>tag(v?yes:no,v?'green':'amber');
const mono=text=>`<code>${esc(text)}</code>`;
const small=text=>`<span class="vu-sub">${esc(text)}</span>`;
const cell=(title,sub)=>`<strong>${esc(title)}</strong>${small(sub)}`;
const stack=(...items)=>`<div class="vu-stack">${items.join('')}</div>`;
const row=(...items)=>`<div class="vu-row">${items.join('')}</div>`;
const split=(...items)=>`<div class="vu-split">${items.join('')}</div>`;
const grid=(...items)=>`<div class="vu-grid">${items.join('')}</div>`;
const panel=(title,body,extra='')=>`<section class="vu-panel"><header><h3>${esc(title)}</h3>${extra}</header><div class="vu-body">${body}</div></section>`;
const lead=(title,description,tools='')=>`<header class="vu-lead"><div><h2 tabindex="-1">${esc(title)}</h2><p>${esc(description)}</p></div>${tools}</header>`;
const info=(title,text,kind='blue')=>`<aside class="vu-callout vu-${kind}">${icon(kind==='green'?'check':kind==='blue'?'help':'alert')}<div><b>${esc(title)}</b><p>${esc(text)}</p></div></aside>`;
const empty=(title,body='')=>`<div class="vu-empty">${icon('search')}<b>${esc(title)}</b>${small(body)}</div>`;
const facts=pairs=>`<dl class="vu-facts">${pairs.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const stat=(label,value,detail,tone='neutral')=>`<div class="vu-stat vu-${tone}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${small(detail)}</div>`;
const stats=(...cards)=>`<div class="vu-stats">${cards.join('')}</div>`;
const field=(label,control,hint='')=>`<label class="vu-field"><span>${esc(label)}</span>${control}${hint?small(hint):''}</label>`;
const input=(name,label,value='',hint='',placeholder='')=>field(label,`<input type="text" name="${name}" maxlength="500" value="${esc(value)}" placeholder="${esc(placeholder)}">`,hint);
const numeric=(name,label,value,min=1,max=720,hint='')=>field(label,`<input type="number" name="${name}" min="${min}" max="${max}" required step="1" value="${esc(value)}">`,hint);
const area=(name,label,value='',hint='',min=8)=>field(label,`<textarea name="${name}" rows="3" required minlength="${min}" maxlength="500">${esc(value)}</textarea>`,hint);
const select=(name,label,options,value,all=false)=>field(label,`<select name="${name}">${all?'<option value="">Tous</option>':''}${options.map(option=>{const [key,title]=Array.isArray(option)?option:[option,option];return `<option value="${esc(key)}" ${String(key)===String(value)?'selected':''}>${esc(title)}</option>`}).join('')}</select>`);
const check=(name,label,value,checked=false)=>`<label class="vu-check"><input type="checkbox" name="${name}" value="${esc(value)}" ${checked?'checked':''}><span>${esc(label)}</span></label>`;
const form=(kind,id,content,label='Enregistrer',extra='')=>`<form class="vu-form" data-form="${esc(kind)}" data-id="${esc(id)}">${content}<div class="vu-formend"><button type="submit" class="vu-btn vu-primary">${esc(label)}</button>${extra}</div></form>`;
const percent=value=>value==null?'—':value+' %';
const hours=value=>value==null?'—':value+' h';
const time=value=>value==null?'Jamais':date(value);
const epss=c=>c.epss==null?'Inconnu':(c.epss*100).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %';
const optionsOf=(list,field)=>[...new Set(list.map(a=>a[field]))].filter(Boolean).sort();
function bar(value,total,tone='blue'){
const width=total?Math.min(100,Math.max(0,value/total*100)):0;
return `<div class="vu-track vu-${tone}" role="img" aria-label="${esc(value)} sur ${esc(total)}"><i style="width:${width}%"></i></div>`
}
function line(label,value,total,tone='blue'){
return `<div class="vu-line"><span>${esc(label)}</span>${bar(value,total,tone)}<b>${esc(value)} / ${esc(total)}</b></div>`
}
function donut(value,total,label){
const n=total?Math.round(value*100/total):0;
return `<div class="vu-donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="48" fill="none" pathLength="100"/><circle cx="60" cy="60" r="48" fill="none" pathLength="100" stroke-dasharray="${n} 100" transform="rotate(-90 60 60)"/></svg><div><b>${percent(n)}</b><span>${esc(label)}</span></div></div>`
}
function checklist(steps){
return `<ol class="vu-steps">${steps.map(s=>`<li class="${s.pass?'vu-done':'vu-wait'}">${icon(s.pass?'check':'clock')}<span>${esc(s.label)}</span>${small(s.pass?'Validé':'En attente')}</li>`).join('')}</ol>`
}
function table(ui,key,columns,rows,emptyText='Aucune ligne',tools=''){
const sort=ui.sort[key]||{};
const list=rows.slice();
if(columns[sort.index]){
const column=columns[sort.index],read=column[2]||column[1];
list.sort((a,b)=>{
const x=read(a),y=read(b);
return (typeof x==='number'&&typeof y==='number'?x-y:String(x??'').replace(/<[^>]*>/g,'').localeCompare(String(y??'').replace(/<[^>]*>/g,''),'fr',{numeric:true}))*sort.direction
})
}
const pageSize=ui.size?.[key]||15;
const pages=Math.max(1,Math.ceil(list.length/pageSize));
const page=Math.min(pages-1,ui.page?.[key]||0);
const head=columns.map(([label],index)=>`<th scope="col" aria-sort="${sort.index===index?(sort.direction===1?'ascending':'descending'):'none'}">${button(label+(sort.index===index?(sort.direction===1?' ↑':' ↓'):''),'sort',key+':'+index,'sort')}</th>`).join('');
const body=list.slice(page*pageSize,page*pageSize+pageSize).map(item=>`<tr>${columns.map(([,render])=>`<td>${render(item)}</td>`).join('')}</tr>`).join('');
return `<div class="vu-tablebox">${tools}<div class="vu-scroll" tabindex="0" role="region" aria-label="Tableau ${esc(key)}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${!list.length?empty(emptyText):''}<footer>${small(list.length+' ligne(s) · page '+(page+1)+' sur '+pages)}${list.length>10?row(button(pageSize===15?'50 lignes':'15 lignes','size',key,'ghost'),button('Précédente','page',key+':'+(page-1),'ghost','back',page===0),button('Suivante','page',key+':'+(page+1),'ghost','next',page>=pages-1)):''}</footer></div>`
}
function createView(L){
const ui=L.ui;
const host=id=>link(id,'asset/'+id);
const result=id=>link(id,'result/'+id);
const bulletin=key=>link(catalog[key].ref,'bulletin/'+key);
const deadline=f=>{
if(!open(L,f))return tag('Soldé','green');
const delta=due(L,f)-L.now;
return tag(delta<0?'Retard '+hours(-delta):hours(delta),delta<0?'red':delta<=24?'amber':'neutral')+small(date(due(L,f)))
};
const proof=f=>evidence(L,f)?tag('Fraîche','green')+small(time(f.evidence.at)):tag(f.evidence?'À renouveler':'Absente','amber');
const current=()=>V.filter(L,ui.filters);
const ownerField=(value,name='owner',label='Responsable')=>select(name,label,V.owners,value);
const tab=(...args)=>table(ui,...args);
function metricsCards(m){
return stats(stat('Couverture',percent(m.coverage),m.covered+' sur '+m.total+' actifs',m.covered===m.total?'green':'blue'),stat('Résultats ouverts',m.open,m.exceptions+' sous dérogation'),stat('Urgences',m.urgent,'Dossiers P1',m.urgent?'red':'green'),stat('Hors délai',m.late,'Échéance dépassée',m.late?'amber':'green'),stat('MTTR',hours(m.mttr),m.fixed+' correction(s) vérifiée(s)','blue'))
}
function timeline(events,limit=8){
if(!events.length)return empty('Aucune opération enregistrée','Les interventions de la console et du terminal apparaîtront ici.');
return `<ol class="vu-timeline">${events.slice(-limit).reverse().map(e=>`<li><div>${cell(e.action,e.host+' · '+e.source)}<time>${esc(time(e.at))}</time></div><p>${esc(e.detail)}</p></li>`).join('')}</ol>`
}
function board(){
const m=metrics(L),urgent=V.queue(L).slice(0,5),services=V.group(L,'service');
const notes=V.notices(L);
return stack(lead('État du parc','Aurora Sport · inventaire consolidé et dernières observations locales.',row(jump('Projeter','forecast','clock'),action('Figer un rapport','newReport','','reports'))),
metricsCards(m),
info('Exercice hors ligne','Chaque actif possède un composant suivi. Les références LAB, versions, scores et signaux d’exploitation sont fictifs. L’horloge avance à ta demande.'),
split(panel('Couverture authentifiée',`<div class="vu-coverage">${donut(m.covered,m.total,'du parc')}<div>${services.map(g=>line(g.key,g.metrics.covered,g.metrics.total,'green')).join('')}</div></div>`,jump('Actifs','assets')),
panel('Priorités ouvertes',stack(...V.priorities.map(p=>{
const list=L.findings.filter(f=>open(L,f)&&priority(L,f)===p);
return `<div class="vu-priority">${ptag(p)}${bar(list.length,m.open,{P1:'red',P2:'amber',P3:'blue',P4:'neutral'}[p])}${button(list.length+' dossier(s)','quick',p,'link')}${small(hours(L.policies[p]))}</div>`
}),small('La durée cible court depuis la première détection, y compris si le ticket est créé plus tard.')),jump('Politique','settings'))),
panel('Prochains gestes',queueTable(urgent,'first'),jump('Voir la file','queue')),
split(panel('Historique récent',timeline(L.ev,4),jump('Journal','events')),panel('Veille',stack(...Object.values(catalog).filter(c=>c.kev||c.key==='zero').map(c=>`<div class="vu-item">${bulletin(c.key)}${esc(c.name)}${tag(c.kev?'KEV simulé':'Éditeur','red')}</div>`),small(notes.length+' alerte(s) dans les abonnements locaux'),jump('Gérer la veille','watch')))))
}
function queueTable(list,key){
return tab(key,[['Niveau',x=>ptag(x.priority)],['Actif',x=>host(x.host)],['Dossier',x=>result(x.id)],['Responsable',x=>esc(x.owner)],['Solde',x=>tag(hours(x.remaining),x.remaining<0?'red':'neutral'),x=>x.remaining],['Étape proposée',x=>link(x.action,x.route)]],list,'Tous les dossiers sont soldés.')
}
function queue(){
const list=V.queue(L);
const byAction=Object.entries(list.reduce((acc,x)=>{acc[x.action]=(acc[x.action]||0)+1;return acc;},{})).sort((a,b)=>b[1]-a[1]);
return stack(
lead('File de remédiation','Priorité retenue puis temps restant. Le geste proposé dépend des preuves et de la disponibilité du correctif.',row(jump('Matrice parc','readiness'),jump('Tous les résultats','results'))),
stats(
stat('Dossiers en file',list.length,'Ouverts à traiter'),
stat('Urgences P1',list.filter(x=>x.priority==='P1').length,'SLA '+hours(L.policies.P1),list.some(x=>x.priority==='P1')?'red':'green'),
stat('Sous 24 h',list.filter(x=>x.remaining<=24&&x.remaining>=0).length,'Échéance imminente'),
stat('En retard',list.filter(x=>x.remaining<0).length,'SLA dépassé',list.some(x=>x.remaining<0)?'red':'green')
),
queueTable(list,'queue'),
split(
panel('Répartition par étape bloquante',stack(...byAction.map(([act,n])=>line(act,n,list.length,'blue')))),
panel('Répartition de la charge par équipe',grid(...[...new Set(list.map(x=>x.owner))].map(owner=>{const rows=list.filter(x=>x.owner===owner);return `<article class="vu-tile"><h4>${esc(owner)}</h4>${line('Dossiers',rows.length,list.length)}${line('Urgents',rows.filter(x=>x.priority==='P1').length,rows.length,'red')}</article>`})))
)
);
}
function filterForm(){
const f=ui.filters;
return panel('Recherche dans le parc',form('filters','',stack(grid(input('query','Recherche',f.query||'','','Hôte, paquet, ticket…'),select('priority','Priorité',V.priorities,f.priority,true),select('service','Service',V.services,f.service,true),select('state','État',['À qualifier','Confirmé','Activation requise','À vérifier','Contenu','Dérogation','Faux positif','Clos'],f.state,true)),
`<details ${Object.keys(f).length>4?'open':''}><summary>Critères avancés</summary>${grid(select('platform','Plateforme',V.platforms,f.platform,true),select('site','Site',optionsOf(L.assets,'site'),f.site,true),select('owner','Propriétaire',[...V.owners,'Non affecté'],f.owner,true),select('assigned','Ticket',['Aucun',...V.owners],f.assigned,true),select('ring','Anneau',V.rings,f.ring,true),select('channel','Canal',optionsOf(L.assets,'channel'),f.channel,true),select('exposure','Exposition',['Internet','Interne','Isolé'],f.exposure,true),select('time','Échéance',['En retard','Sous 24 h','Ouvert'],f.time,true),select('proof','Relevé',['Fraîche','Absente','Périmée'],f.proof,true),select('signal','Signal',['KEV','EPSS','Alerte éditeur'],f.signal,true))}</details>`),'Appliquer',row(button('Effacer','reset'),button('Enregistrer la vue','saveView'),button('Sélectionner les lignes filtrées','selectFiltered'))),
tag(current().length+' / '+L.assets.length,'blue'))+
(L.saved.length?row(...L.saved.map(v=>row(button(v.title,'loadView',v.id,'ghost','search'),button('Supprimer '+v.title,'forget',v.id,'mini','close')))):'')
}
const selection=f=>`<label class="vu-select"><input type="checkbox" aria-label="Sélectionner ${esc(f.id)}" data-pick="${f.id}" ${ui.selected.includes(f.id)?'checked':''}></label>`;
function batchTools(){
return row(tag(ui.selected.length+' sélection(s)','blue'),button('Actions groupées','batch','','primary','',!ui.selected.length),button('Vider la sélection','clearSelection'),ui.lastBatch?jump('Dernier lot','batch'):'')
}
function assets(){
return stack(lead('Actifs','Inventaire du périmètre d’exercice. Les filtres et la sélection sont communs aux résultats.',jump('Résultats','results')),filterForm(),batchTools(),tab('assets',[
['Choix',a=>selection(finding(L,a))],['Actif',a=>host(a.id)+small(a.serial)],['Service',a=>cell(a.service,a.site)],['Équipe',a=>esc(a.owner)||tag('Non affecté','red')],['Criticité',a=>tag(a.criticality+'/4',a.criticality===4?'amber':'neutral'),a=>a.criticality],['Exposition',a=>esc(a.exposure)],['Socle',a=>cell(a.platform,a.channel)],['Version active',a=>mono(a.active)],['Preuve',a=>proof(finding(L,a))],['Disponibilité',a=>bool(a.online,'En ligne','Hors ligne')]
],current().map(f=>asset(L,f.host)),'Aucun actif ne correspond à ces critères.'))
}
function results(){
return stack(lead('Résultats','Une ligne par couple actif et bulletin. Les preuves peuvent vieillir ou devenir caduques après intervention.',row(jump('Bulletins','feed'),jump('Matrice parc','readiness'))),info('Lecture des états Vigie','« À qualifier » indique l’absence de preuve authentifiée fraîche ; « Confirmé » valide la vulnérabilité ; « Activation requise » signale un correctif installé mais non chargé en mémoire ; « À vérifier » attend la recette métier et un nouveau scan authentifié avant clôture.','blue'),filterForm(),batchTools(),tab('results',[
['Choix',selection],['Référence',f=>result(f.id)+small(f.host)],['Bulletin',f=>bulletin(f.key)+small(catalog[f.key].name)],['Priorité',f=>ptag(priority(L,f))+small(risk(L,f).points+' points')],['État',f=>stateTag(status(L,f))],['CVSS-B',f=>esc(catalog[f.key].cvss??'—'),f=>catalog[f.key].cvss??-1],['EPSS',f=>esc(epss(catalog[f.key])),f=>catalog[f.key].epss??-1],['KEV',f=>catalog[f.key].kev?tag('Oui','red'):'—'],['Délai',deadline,f=>due(L,f)],['Ticket',f=>esc(f.ticket?.id||'—')],['Preuve',proof]
],current(),'Aucun résultat. Retire un filtre pour élargir le périmètre.'))
}


function assetDetail(id){
const a=asset(L,id),f=finding(L,a),c=catalog[a.component];
const auditRows=V.audit(L,[f]);
const patchActions=[];
if(!a.online)patchActions.push(action('Reconnecter l’actif','setOnline',a.id,'refresh'));
if(!a.credential)patchActions.push(action('Autoriser le connecteur','setCred',a.id,'check'));
patchActions.push(button('Scan externe','scanExt',a.id,'ghost','scans'));
patchActions.push(action('Scan authentifié','scanAuth',a.id,'scans'));
if(a.platform==='Linux')patchActions.push(button('Mettre à jour l’index APT','updateIdx',a.id,'ghost','refresh'));
if(a.platform==='Réseau'){
patchActions.push(button(a.standby?'Secours prêt':'Basculer secours','prepStandby',a.id,a.standby?'ghost':'','check',a.standby));
patchActions.push(button(a.backup?'Config sauvegardée':'Sauvegarder config','prepBackup',a.id,a.backup?'ghost':'','export',a.backup));
patchActions.push(button(a.integrity?'Empreinte vérifiée':'Vérifier empreinte','prepIntegrity',a.id,a.integrity?'ghost':'','check',a.integrity));
}
if(a.installed!==c.fixed&&V.available(L,a))patchActions.push(action('Installer '+c.fixed,'installPatch',a.id,'plus'));
if(a.pending)patchActions.push(action(c.reload==='boot'?'Redémarrer l’actif':'Relancer le service','activatePatch',a.id,'refresh'));
if(a.active===c.fixed&&!a.pending)patchActions.push(action('Exécuter la recette','runTest',a.id,'check'));
if(!a.healthy)patchActions.push(action('Rétablir la dépendance','reconcileAsset',a.id,'refresh'));
const editForm=form('editAsset',a.id,stack(
grid(ownerField(a.owner,'owner','Responsable'),select('criticality','Criticité',[['1','1 — Faible'],['2','2 — Modérée'],['3','3 — Élevée'],['4','4 — Critique']],String(a.criticality)),select('exposure','Exposition',['Internet','Interne','Isolé'],a.exposure),select('ring','Anneau',V.rings,a.ring)),
grid(select('channel','Canal de correctif',V.channels[a.platform],a.channel),select('source','Source d’inventaire',['CMDB','Agent'],a.source)),
row(check('online','Actif en ligne','1',a.online),check('credential','Connecteur lecture autorisé','1',a.credential),check('automatic','Mises à jour automatiques','1',a.automatic),check('hold','Suspension de déploiement','1',a.hold))
),'Enregistrer la fiche');
const rollbackForm=a.revision>0&&a.installed===c.fixed?panel('Restauration d’urgence',form('rollbackAsset',a.id,area('reason','Motif du retour arrière','','Explique la régression constatée lors de la recette ou en production.'),'Restaurer '+c.old)):''
return stack(
lead(a.id+' · '+a.service,a.site+' · '+a.ip+' · '+a.serial,row(jump('Retour actifs','assets','back'),jump('Voir le résultat '+f.id,'result/'+f.id))),
stats(stat('Plateforme',a.platform,a.channel),stat('Version active',a.active,'Installée : '+a.installed,a.active===c.fixed?'green':'amber'),stat('État du résultat',status(L,f),priority(L,f)+' · '+f.id,open(L,f)?'amber':'green'),stat('Preuve locale',V.evidence(L,f)?'Fraîche':'Absente/Périmée',time(a.authAt),V.evidence(L,f)?'green':'red')),
panel('Actions opérationnelles',stack(row(...patchActions),small('Les actions lancées ici mettent à jour le même état que le terminal Linux/Windows/Réseau.'))),
split(panel('Fiche d’inventaire et gouvernance',editForm),panel('Composant suivi : '+c.name,facts([
['Paquet / firmware',mono(c.pkg)],['Bulletin',bulletin(a.component)],['CWE',mono(c.cwe)],['CVSS v4 Base',esc(c.cvss??'En cours')],['EPSS',esc(epss(c))],['CISA KEV',bool(c.kev,'Exploité','Non listé')],['Activation requise',esc(c.reload==='boot'?'Redémarrage complet':'Rechargement du service')],['Santé applicative',bool(a.healthy,'Opérationnel','Dégradé')],['Recette validée',bool(V.tested(a),'Validée','À exécuter')]
]))),
panel('Contrôles d’audit sur cet actif',tab('assetAudit',[['Code',r=>link(r.code,'rule/'+r.code)],['Famille',r=>esc(r.family)],['Exigence',r=>esc(r.title)],['Statut',r=>bool(r.pass,'Conforme','Écart')],['Détail',r=>esc(r.detail)]],auditRows,'Aucune règle applicable.')),
cliRunbook(a,c),
rollbackForm,
panel('Historique de l’actif',timeline(L.ev.filter(e=>e.host===a.id),12))
);
}
function resultDetail(id){
const f=get(L,id),a=asset(L,f.host),c=catalog[f.key],r=risk(L,f),st=status(L,f);
const actions=[];
if(V.repaired(L,f)&&f.closed==null)actions.push(action('Clore le dossier','closeFinding',f.id,'check'));
actions.push(jump('Fiche actif '+a.id,'asset/'+a.id,'assets'));
actions.push(jump('Bulletin '+c.ref,'bulletin/'+f.key,'alert'));
actions.push(jump('Dossier de preuve','dossier/'+f.id,'tickets'));
const ticketForm=form('ticket',f.id,stack(ownerField(f.ticket?.owner||a.owner||'Quentin','owner','Responsable du ticket'),area('reason','Consigne d’intervention',f.ticket?.reason||'','Précise le périmètre, la fenêtre de maintenance et le test de validation.')),'Affecter le ticket');
const rateForm=form('rate',f.id,stack(select('priority','Priorité retenue',V.priorities,priority(L,f)),area('reason','Justification métier',f.rating?.reason||'','Explique pourquoi le contexte Aurora relève ou abaisse le score calculé.')),'Enregistrer la priorité');
const fpForm=form('dismiss',f.id,stack(info('Rétroportage / faux positif','Un faux positif n’est recevable qu’avec une preuve authentifiée fraîche confirmant la version corrigée active.','blue'),area('reason','Preuve du rétroportage ou faux positif',f.fp?.reason||'','Cite la révision de paquet signée ou le relevé authentifié.')),'Classer faux positif');
const controlForm=form('control',f.id,stack(select('type','Mesure compensatoire',V.controls,f.control?.type||V.controls[0]),numeric('duration','Durée de validité (heures)',f.control?.until?Math.max(1,f.control.until-L.now):72,1,720,'La mesure doit ensuite être vérifiée pour contenir le risque.')),'Appliquer la mesure',f.control&&!f.control.verified?action('Vérifier l’efficacité','verifyControl',f.id,'check'):'');
const excForm=form('exception',f.id,stack(numeric('duration','Durée de dérogation (heures)',f.exception?.until?Math.max(1,f.exception.until-L.now):168,1,720,'Une dérogation exige une mesure compensatoire vérifiée et une approbation.'),area('reason','Justification de la dérogation',f.exception?.reason||'','Indique la contrainte métier et la date de remédiation définitive.')),'Demander la dérogation',f.exception&&!f.exception.approved?action('Approuver (Karim)','approveException',f.id,'check'):'');
const incForm=f.key==='zero'?panel('Cellule de crise zero-day',f.incident?info('Astreinte saisie','Incident '+f.incident.id+' ouvert le '+time(f.incident.at)+' : '+f.incident.reason,'green'):form('incident',f.id,area('reason','Synthèse pour l’astreinte','','Décris l’exposition Internet, l’absence de correctif éditeur et la mesure de confinement.'),'Déclarer l’incident')):''
const commentForm=form('comment',f.id,area('body','Ajouter une note de suivi','','Consigne une observation, un échange métier ou un numéro de changement.',3),'Ajouter la note');
return stack(
lead(f.id+' · '+a.id+' ('+c.name+')',c.ref+' · Détecté le '+time(f.detected)+' · Signal : '+f.signal,row(...actions)),
stats(stat('État',st,f.closed!=null?'Clos le '+time(f.closed):'En cours',open(L,f)?'amber':'green'),stat('Priorité',priority(L,f),r.points+' points de risque',priority(L,f)==='P1'?'red':'blue'),stat('Échéance SLA',open(L,f)?hours(due(L,f)-L.now):'Soldé',date(due(L,f)),V.overdue(L,f)?'red':'green'),stat('Ticket',f.ticket?.id||'Aucun',f.ticket?f.ticket.owner:'Non affecté')),
incForm,
split(
panel('Calcul du risque et signaux',stack(facts([['CVSS v4 Base',esc(c.cvss??'N/A')],['EPSS',esc(epss(c))],['CISA KEV',bool(c.kev,'Oui','Non')],['CWE',mono(c.cwe)],['Exposition',esc(a.exposure)],['Criticité actif',esc(a.criticality+'/4')],['Priorité calculée',ptag(r.priority)],['Priorité retenue',ptag(priority(L,f))]]),tab('factors',[['Facteur',x=>esc(x.reason)],['Poids',x=>tag('+'+x.value,'blue'),x=>x.value]],r.factors,'Aucun facteur'))),
panel('Cycle de remédiation',checklist([
{label:'Responsable identifié ('+(a.owner||'aucun')+')',pass:!!a.owner},
{label:'Preuve authentifiée fraîche',pass:V.evidence(L,f)},
{label:'Ticket affecté ('+(f.ticket?.id||'aucun')+')',pass:!!f.ticket},
{label:'Version corrigée active ('+c.fixed+')',pass:a.active===c.fixed&&!a.pending},
{label:'Recette métier validée',pass:V.tested(a)},
{label:'Dossier clos ou faux positif justifié',pass:!open(L,f)}
]))
),
split(panel('Affectation (Ticket)',ticketForm),panel('Arbitrage de priorité',rateForm)),
split(panel('Mesure compensatoire',controlForm),panel('Dérogation temporaire',excForm)),
split(panel('Qualification faux positif',fpForm),panel('Journal de suivi ('+f.comments.length+')',stack(f.comments.length?`<ul class="vu-notes">${f.comments.map(n=>`<li><b>${esc(n.author)}</b> <time>${esc(time(n.at))}</time><p>${esc(n.body)}</p></li>`).join('')}</ul>`:empty('Aucune note'),commentForm)))
);
}
function scans(){
const quickForm=form('runScan','',grid(select('host','Actif cible',L.assets.map(a=>[a.id,a.id+' ('+a.service+')']),L.assets[0]?.id),select('method','Méthode de collecte',V.methods,'Authentifié')),'Lancer le contrôle');
const authRuns=L.runs.filter(r=>r.method==='Authentifié');
const okRuns=authRuns.filter(r=>r.success);
return stack(
lead('Contrôles et scans','Compare les scans externes (bannières réseau) et les contrôles authentifiés (lecture locale des paquets et registres).',jump('Planification','plans','plans')),
stats(stat('Contrôles exécutés',L.runs.length,'Depuis le début de session'),stat('Scans authentifiés',authRuns.length,okRuns.length+' réussi(s)',okRuns.length===authRuns.length?'green':'amber'),stat('Connecteurs refusés',L.assets.filter(a=>!a.credential).length,'Autorisation manquante',L.assets.some(a=>!a.credential)?'red':'green'),stat('Fenêtre de fraîcheur',hours(L.settings.fresh),'Politique active')),
panel('Lancer un contrôle ponctuel',quickForm),
panel('Comparatif des méthodes de collecte',grid(
panel('Scan externe (non authentifié)','<p>Interroge les ports réseau ouverts et lit les bannières applicatives. Utile pour voir la surface d’attaque vue depuis Internet, mais génère des faux positifs sur les correctifs rétroportés Linux et ne vérifie pas l’état interne des paquets.</p>'),
panel('Scan authentifié (connecteur local)','<p>Utilise un compte de lecture seule sur l’hôte (dpkg/rpm sous Linux, registre/WMI sous Windows, API constructeur sur réseau). Fournit une preuve fraîche et opposable indispensable à la couverture et à la clôture.</p>')
)),
panel('Historique des exécutions',tab('runs',[
['ID',r=>mono(r.id)],['Horodatage',r=>esc(time(r.at)),r=>r.at],['Actif',r=>host(r.host)],['Méthode',r=>tag(r.method,r.method==='Authentifié'?'blue':'neutral')],['Résultat',r=>bool(r.success,'Réussi','Échec')],['Version lue',r=>mono(r.version||'—')],['Détail',r=>esc(r.detail)]
],L.runs.slice().reverse(),'Aucun contrôle exécuté pour le moment.')),
info('Bonnes pratiques de collecte authentifiée','Privilégie toujours un compte dédié en lecture seule (SSH + dpkg-query sous Linux, WMI/registre en lecture sous Windows, API read-only sur les équipements réseau). Surveille les échecs de connexion : un connecteur refusé crée un angle mort qui fait baisser la couverture globale du parc.','blue')
);
}
function plans(){
const createForm=form('createPlan','',stack(
grid(input('title','Nom du plan','','Ex. Contrôle quotidien Billetterie','Contrôle authentifié quotidien'),select('method','Méthode',V.methods,'Authentifié'),numeric('delay','Premier passage dans (h)',12,1,720),numeric('period','Périodicité (h, 0 = unique)',24,0,720)),
`<fieldset class="vu-checks"><legend>Actifs inclus</legend>${L.assets.map(a=>check('hosts',a.id+' ('+a.service+')',a.id,a.service==='Billetterie')).join('')}</fieldset>`
),'Créer la planification');
const advForm=form('advanceSchedule','',grid(numeric('hours','Avancer l’horloge de (heures)',24,1,720,'Exécute automatiquement les plans actifs arrivant à échéance.')),'Exécuter la fenêtre');
return stack(
lead('Planification des contrôles','Automatise les scans authentifiés pour éviter le vieillissement des preuves au-delà de '+hours(L.settings.fresh)+'.',jump('Contrôles','scans','scans')),
split(panel('Nouvelle planification',createForm),panel('Simulation d’écoulement du temps',stack(info('Horloge actuelle : '+date(L.now),'Avancer le temps déclenche les contrôles planifiés, fait vieillir les preuves et rapproche les échéances SLA.','blue'),advForm))),
panel('Plans enregistrés',tab('plans',[
['Plan',p=>link(p.id+' · '+p.title,'plan/'+p.id)],['Méthode',p=>esc(p.method)],['Périmètre',p=>esc(p.hosts.length+' actif(s)')],['Prochain passage',p=>esc(time(p.next)),p=>p.next],['Période',p=>esc(p.period?hours(p.period):'Unique')],['État',p=>bool(p.active,'Actif','Suspendu')],['Action',p=>button(p.active?'Suspendre':'Reprendre','togglePlan',p.id,'ghost')]
],L.plans,'Aucune planification configurée.'))
);
}
function planDetail(id){
const p=L.plans.find(x=>x.id===id);
if(!p)return empty('Planification introuvable');
return stack(
lead(p.id+' · '+p.title,p.method+' · Prochain passage : '+time(p.next),row(jump('Retour plans','plans','back'),button(p.active?'Suspendre':'Reprendre','togglePlan',p.id,'primary'))),
panel('Actifs couverts',row(...p.hosts.map(h=>host(h)))),
panel('Exécutions déclenchées',tab('planHist',[['Date',h=>esc(time(h.at)),h=>h.at],['Contrôles',h=>esc(h.runs.join(', '))],['Succès',h=>esc(h.good+' / '+h.runs.length)]],p.history,'Aucune exécution encore déclenchée.'))
);
}
function feed(){
const items=Object.entries(catalog).map(([key,c])=>({key,...c,affected:L.findings.filter(f=>f.key===key&&open(L,f)).length}));
const kevItems=items.filter(i=>i.kev).length;
const zeroItems=items.filter(i=>i.key==='zero').length;
return stack(
lead('Bulletins et veille (CERT-FR / CVE / KEV)','Catalogue des vulnérabilités suivies sur le parc Aurora : score CVSS v4, probabilité EPSS et statut CISA KEV.',row(jump('Simulateur CVSS','cvss'),jump('CPE & CERT-FR','cpe'),jump('Abonnements','watch','clock'))),
info('Comment lire un bulletin de sécurité ?','Ne te fie jamais au seul score CVSS de base : un CVSS 9.8 sur un serveur isolé sans exploit connu est moins urgent qu’un CVSS 7.5 présent dans CISA KEV sur un portail exposé sur Internet. Croise toujours CVSS v4, EPSS, KEV et le contexte Aurora.','blue'),
stats(
stat('Bulletins suivis',items.length,'Composants critiques Aurora'),
stat('Catalogue CISA KEV',kevItems,'Exploitation active confirmée',kevItems?'red':'green'),
stat('Zero-day suivis',zeroItems,L.release?'Correctif publié':'Correctif en attente',L.release?'green':'amber'),
stat('Dossiers ouverts',items.reduce((a,i)=>a+i.affected,0),'Sur l’ensemble du parc')
),
tab('feed',[
['Bulletin',c=>bulletin(c.key)],['Composant',c=>cell(c.name,c.pkg)],['CWE',c=>mono(c.cwe)],['CVSS-B',c=>esc(c.cvss??'En cours'),c=>c.cvss??-1],['EPSS',c=>esc(epss(c)),c=>c.epss??-1],['KEV',c=>c.kev?tag('Exploité','red'):tag('Non','neutral')],['Correctif',c=>c.key==='zero'&&!L.release?tag('Indisponible','red'):mono(c.fixed)],['Actifs ouverts',c=>tag(String(c.affected),c.affected?'amber':'green'),c=>c.affected]
],items,'Aucun bulletin.')
);
}
function bulletinDetail(key){
const c=catalog[key];
if(!c)return empty('Bulletin introuvable');
const related=L.findings.filter(f=>f.key===key);
return stack(
lead(c.ref+' · '+c.name,c.pkg+' · '+c.platform+' · '+c.cwe,row(jump('Retour bulletins','feed','back'),key==='zero'&&!L.release?action('Publier le correctif éditeur','releaseZero','','refresh'):'')),
stats(stat('CVSS v4 Base',c.cvss??'En attente','Gravité intrinsèque'),stat('EPSS',epss(c),'Probabilité d’exploitation 30 j'),stat('CISA KEV',c.kev?'Oui':'Non',c.kev?'Exploitation active confirmée':'Pas d’exploitation confirmée',c.kev?'red':'neutral'),stat('Version cible',key==='zero'&&!L.release?'Aucune':c.fixed,'Vulnérable : '+c.old,key==='zero'&&!L.release?'red':'green')),
split(
panel('Analyse technique et avis',stack(`<p>${esc(c.advisory)}</p>`,`<h4>Impact métier</h4><p>${esc(c.impact)}</p>`,`<h4>Plan de repli</h4><p>${esc(c.fallback)}</p>`,`<h4>Recette attendue</h4><p>${esc(c.test)}</p>`)),
panel('Actifs concernés ('+related.length+')',tab('bulAssets',[['Résultat',f=>result(f.id)],['Actif',f=>host(f.host)],['Priorité',f=>ptag(priority(L,f))],['État',f=>stateTag(status(L,f))],['Version active',f=>mono(asset(L,f.host).active)]],related,'Aucun actif concerné.'))
)
);
}
function tickets(){
const withT=L.findings.filter(f=>!!f.ticket);
const withoutT=L.findings.filter(f=>open(L,f)&&!f.ticket);
return stack(
lead('Tickets de remédiation','Suivi des affectations par équipe. Le délai SLA court dès la première détection, jamais à l’ouverture du ticket.',jump('File prioritaire','queue')),
stats(stat('Tickets ouverts',withT.filter(f=>open(L,f)).length,'En cours de traitement'),stat('Dossiers sans ticket',withoutT.length,'À affecter',withoutT.length?'amber':'green'),stat('Hors délai',withT.filter(f=>V.overdue(L,f)).length,'SLA dépassé',withT.some(f=>V.overdue(L,f))?'red':'green'),stat('Clos',withT.filter(f=>!open(L,f)).length,'Vérifiés')),
panel('Dossiers ouverts sans ticket ('+withoutT.length+')',tab('noTicket',[['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['Priorité',f=>ptag(priority(L,f))],['Échéance',deadline,f=>due(L,f)],['Action',f=>link('Affecter','result/'+f.id)]],withoutT,'Tous les dossiers ouverts ont un ticket.')),
panel('Tickets actifs et clôturés',tab('tickets',[['Ticket',f=>mono(f.ticket.id)],['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['Responsable',f=>esc(f.ticket.owner)],['Priorité',f=>ptag(priority(L,f))],['État',f=>stateTag(status(L,f))],['Échéance',deadline,f=>due(L,f)]],withT,'Aucun ticket créé.'))
);
}
function exceptions(){
const list=L.findings.filter(f=>f.control||f.exception);
return stack(
lead('Dérogations et mesures compensatoires','Une dérogation ne supprime pas la vulnérabilité : elle encadre un délai supplémentaire sous condition d’une mesure compensatoire vérifiée et d’une approbation.',jump('Résultats','results')),
info('Règle de gouvernance Aurora','1) Appliquer une mesure compensatoire. 2) Vérifier son efficacité. 3) Soumettre la demande de dérogation bornée dans le temps. 4) Obtenir l’approbation de Karim (DSI). Une dérogation expirée ou sans mesure compensatoire vérifiée recasse immédiatement le statut du dossier et relance le compteur de retard SLA.','blue'),
tab('exceptions',[
['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['Mesure compensatoire',f=>f.control?esc(f.control.type)+' ('+time(f.control.until)+')':'Aucune'],['Vérifiée',f=>f.control?bool(f.control.verified,'Oui','À vérifier'):'—'],['Dérogation',f=>f.exception?esc(f.exception.reason.slice(0,48)):'Aucune'],['Approbation',f=>f.exception?bool(f.exception.approved,'Approuvée','En attente'):'—'],['Action',f=>f.control&&!f.control.verified?action('Vérifier','verifyControl',f.id,'check'):f.exception&&!f.exception.approved?action('Approuver','approveException',f.id,'check'):link('Ouvrir','result/'+f.id)]
],list,'Aucune mesure compensatoire ni dérogation enregistrée.')
);
}
function rings(){
return stack(
lead('Anneaux de déploiement Windows','Déploiement progressif via Intune / Autopatch / WSUS : Pilote → Limité → Général, avec 2 heures d’observation validée entre chaque vague.',row(button('Avancer +2 h','tick2','','ghost','clock'),jump('Canaux & Correctifs','patchbook'),jump('Actifs','assets'))),
info('Discipline des anneaux de déploiement','Ne déploie jamais un correctif Windows simultanément sur tout le parc. Valide d’abord l’anneau Pilote (ex. adm-ql01), exécute la recette métier et un scan authentifié, laisse passer 2 heures d’observation sans incident, puis passe à Limité (caisse01) et enfin Général (vente01, SRV-NPS01). En cas de régression, utilise la restauration d’urgence sur la fiche actif pour suspendre automatiquement la vague.','blue'),
grid(...V.rings.map(r=>{
const w=V.wave(L,r);
return panel('Anneau '+r,stack(
stats(stat('Postes',w.targets.length,'Dans cet anneau'),stat('À mettre à jour',w.pending.length,'Restants',w.pending.length?'amber':'green'),stat('Statut',w.ready?'Prêt':'Bloqué',w.blockers.length+' blocage(s)',w.ready?'green':'amber')),
w.blockers.length?`<ul class="vu-blockers">${w.blockers.map(b=>`<li>${esc(b)}</li>`).join('')}</ul>`:info('Anneau prêt','Toutes les conditions de passage sont réunies.','green'),
tab('ring_'+r,[['Poste',a=>host(a.id)],['Canal',a=>esc(a.channel)],['Version',a=>mono(a.active)],['Recette',a=>bool(V.tested(a),'OK','Non')],['Preuve',a=>proof(finding(L,a))]],w.targets,'Aucun poste.'),
row(action('Déployer '+r,'deployRing',r,'plus'))
))
}))
);
}
function crisis(){
const zeros=L.findings.filter(f=>f.key==='zero');
const p1s=L.findings.filter(f=>open(L,f)&&priority(L,f)==='P1');
const playbooks=[
['Phase 1 — Qualification (0 à 30 min)','Identifier les actifs exposés sur Internet portant le composant vulnérable, vérifier les journaux d’accès et ouvrir l’incident d’astreinte auprès de Karim (DSI).'],
['Phase 2 — Confinement (30 min à 2 h)','En l’absence de correctif éditeur, appliquer une mesure compensatoire immédiate (restriction d’accès, désactivation de la fonction exposée ou isolement du segment) puis vérifier son efficacité.'],
['Phase 3 — Veille active (en continu)','Suivre les avis CERT-FR (CERTFR-ALE) et le bulletin éditeur. Préparer la fenêtre de maintenance, la recette métier et le plan de repli avant même la sortie du correctif.'],
['Phase 4 — Remédiation et preuve','Dès publication du correctif : installer, activer, exécuter la recette métier, relancer un scan authentifié pour prouver la version active, clore le dossier et faire signer la revue indépendante.']
];
return stack(
lead('Cellule de crise et zero-day','Gestion des vulnérabilités sans correctif éditeur et des urgences P1 (SLA '+hours(L.policies.P1)+').',!L.release?action('Simuler sortie correctif éditeur','releaseZero','','refresh'):tag('Correctif éditeur publié','green')),
info('Conduite face à un zero-day','Sans correctif disponible : 1) Saisir l’astreinte. 2) Appliquer et vérifier une mesure compensatoire (isolement / restriction). 3) Surveiller le bulletin éditeur. 4) Corriger et tester dès publication.','amber'),
grid(...playbooks.map(([t,b])=>panel(t,`<p>${esc(b)}</p>`))),
panel('Dossiers zero-day',tab('zeros',[['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['Incident',f=>f.incident?tag(f.incident.id,'green'):tag('Non déclaré','red')],['Confinement',f=>V.protectedBy(L,f)?tag('Vérifié','green'):tag('Non contenu','red')],['Correctif',f=>L.release?tag('Disponible','green'):tag('Indisponible','amber')],['Action',f=>link('Traiter','result/'+f.id)]],zeros,'Aucun zero-day.')),
panel('Toutes les urgences P1 ouvertes ('+p1s.length+')',tab('p1s',[['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['État',f=>stateTag(status(L,f))],['Échéance',deadline,f=>due(L,f)],['Ticket',f=>esc(f.ticket?.id||'Aucun')]],p1s,'Aucune urgence P1 ouverte.'))
);
}
function audit(){
const rows=V.audit(L);
const passed=rows.filter(r=>r.pass).length;
const families=[...new Set(V.audits.map(x=>x.family))];
return stack(
lead('Audit de conformité','Vérification automatique des exigences d’inventaire, de collecte, de remédiation et d’assurance sur le parc Aurora.',jump('Rapports','reports')),
stats(stat('Contrôles conformes',passed+' / '+rows.length,percent(rows.length?Math.round(passed*100/rows.length):100),passed===rows.length?'green':'amber'),stat('Écarts critiques',rows.filter(r=>!r.pass&&r.severity==='Critique').length,'À traiter en priorité',rows.some(r=>!r.pass&&r.severity==='Critique')?'red':'green'),stat('Écarts majeurs',rows.filter(r=>!r.pass&&r.severity==='Majeur').length,'Conformité opérationnelle'),stat('Règles actives',V.audits.length,'Référentiel Aurora')),
panel('Conformité par domaine d’audit',grid(...families.map(fam=>{
const famRows=rows.filter(r=>r.family===fam);
const okN=famRows.filter(r=>r.pass).length;
return `<article class="vu-tile"><h4>${esc(fam)}</h4>${line('Conformes',okN,famRows.length,okN===famRows.length?'green':'amber')}</article>`;
}))),
tab('audit',[
['Règle',r=>link(r.code,'rule/'+r.code)],['Famille',r=>esc(r.family)],['Gravité',r=>tag(r.severity,r.severity==='Critique'?'red':'amber')],['Actif',r=>host(r.host)],['Statut',r=>bool(r.pass,'Conforme','Écart')],['Détail',r=>esc(r.detail)]
],rows,'Aucun contrôle.')
);
}
function ruleDetail(code){
const rule=V.audits.find(x=>x.code===code);
if(!rule)return empty('Règle introuvable');
const rows=V.audit(L).filter(r=>r.code===code);
return stack(
lead(rule.code+' · '+rule.title,rule.family+' · Gravité '+rule.severity,jump('Retour audit','audit','back')),
info('Pourquoi cette exigence compte',rule.reason,'blue'),
info('Action recommandée',rule.action,'amber'),
tab('ruleRows',[['Actif',r=>host(r.host)],['Statut',r=>bool(r.pass,'Conforme','Écart')],['Détail',r=>esc(r.detail)]],rows,'Aucun actif dans le périmètre.')
);
}
function reports(){
const m=metrics(L);
const createForm=form('createReport','',grid(input('title','Titre du bilan','','Ex. Comité sécurité semaine 47','Bilan hebdomadaire Aurora'),select('scope','Périmètre',['Parc',...V.services],'Parc')),'Figer le rapport');
const cmpForm=L.reports.length>=2?panel('Comparer deux bilans',form('compareReports','',grid(select('left','Rapport initial',L.reports.map(r=>[r.id,r.id+' · '+r.title]),L.reports[0].id),select('right','Rapport final',L.reports.map(r=>[r.id,r.id+' · '+r.title]),L.reports[L.reports.length-1].id)),'Comparer')):'';
return stack(
lead('Rapports et preuves figées','Fige l’état du parc (couverture, MTTR, retards, versions) pour le comité de direction ou un audit externe.',row(jump('Comité DSI','committee'),jump('Indicateurs','analytics'))),
info('Pourquoi figer un rapport ?','Un tableau de bord vivant évolue à chaque heure. Un rapport figé capture un instantané horodaté (couverture authentifiée, dossiers ouverts, MTTR, tickets, preuves) exportable en CSV sécurisé et comparable dans le temps pour démontrer la réduction du risque.','blue'),
metricsCards(m),
split(panel('Nouveau rapport figé',createForm),cmpForm||panel('Comparaison','Fige au moins deux rapports sur le même périmètre pour mesurer la progression.')),
panel('Rapports enregistrés',tab('reports',[
['ID',r=>link(r.id,'report/'+r.id)],['Titre',r=>esc(r.title)],['Périmètre',r=>esc(r.scope)],['Date',r=>esc(time(r.at)),r=>r.at],['Couverture',r=>esc(percent(r.metrics.coverage))],['Ouverts',r=>esc(r.metrics.open)],['MTTR',r=>esc(hours(r.metrics.mttr))]
],L.reports.slice().reverse(),'Aucun rapport figé.'))
);
}
function reportDetail(id){
const r=L.reports.find(x=>x.id===id);
if(!r)return empty('Rapport introuvable');
const csvText=V.csv(r.rows);
return stack(
lead(r.id+' · '+r.title,r.scope+' · Figé le '+time(r.at),jump('Retour rapports','reports','back')),
metricsCards(r.metrics),
panel('Détail des lignes figées',tab('repRows',[['Dossier',x=>mono(x.id)],['Actif',x=>host(x.host)],['État',x=>stateTag(x.status)],['Priorité',x=>ptag(x.priority)],['Version',x=>mono(x.version)],['Ticket',x=>esc(x.ticket||'—')],['Preuve',x=>esc(x.proof)]],r.rows,'Aucune ligne.')),
panel('Export CSV sécurisé (formules neutralisées)',`<pre class="vu-pre">${esc(csvText)}</pre>`)
);
}
function compareView(id1,id2){
let cmp;
try{cmp=V.compare(L,id1,id2)}catch(e){return stack(lead('Comparaison impossible',e.message,jump('Retour rapports','reports','back')),info('Erreur',e.message,'red'))}
return stack(
lead('Comparaison '+cmp.left.id+' → '+cmp.right.id,cmp.left.title+' vs '+cmp.right.title,jump('Retour rapports','reports','back')),
stats(stat('Couverture',percent(cmp.left.metrics.coverage)+' → '+percent(cmp.right.metrics.coverage),'Évolution'),stat('Ouverts',cmp.left.metrics.open+' → '+cmp.right.metrics.open,'Résultats'),stat('Retards',cmp.left.metrics.late+' → '+cmp.right.metrics.late,'SLA'),stat('MTTR',hours(cmp.left.metrics.mttr)+' → '+hours(cmp.right.metrics.mttr),'Temps moyen')),
tab('cmpRows',[['Dossier',x=>mono(x.id)],['Avant',x=>x.old?stateTag(x.old.status)+' '+ptag(x.old.priority):'—'],['Après',x=>x.current?stateTag(x.current.status)+' '+ptag(x.current.priority):'—'],['Changements',x=>x.changes.length?x.changes.map(c=>tag(c,'blue')).join(' '):tag('Inchangé','neutral')]],cmp.rows,'Aucune différence.')
);
}
function reviews(){
const closed=L.findings.filter(f=>status(L,f)==='Clos');
const reviewedIds=new Set(L.decisions.map(d=>d.record.id));
const pending=closed.filter(f=>!reviewedIds.has(f.id));
return stack(
lead('Revues indépendantes','Un dossier clos peut être signé par un second membre de l’équipe (principe des quatre yeux) pour sceller la chaîne de preuve.',jump('Rapports','reports')),
info('Exigences de la chaîne de preuve opposable','Pour être signé en revue indépendante, un dossier doit réunir : un responsable CMDB, un ticket affecté, la version corrigée active en mémoire (sans redémarrage en attente), une recette métier réussie, un scan authentifié frais réalisé après la correction, et une clôture formelle. Le relecteur doit être différent du responsable du ticket.','blue'),
stats(
stat('Dossiers clos',closed.length,'Éligibles à la revue'),
stat('En attente de signature',pending.length,'À relire par un pair',pending.length?'amber':'green'),
stat('Revues signées',L.decisions.length,'Chaîne de preuve scellée','green')
),
panel('Dossiers clos éligibles à la revue',tab('eligible',[['Dossier',f=>link(f.id,'dossier/'+f.id)],['Actif',f=>host(f.host)],['Responsable ticket',f=>esc(f.ticket?.owner||'—')],['Clos le',f=>esc(time(f.closed))],['Revue',f=>reviewedIds.has(f.id)?tag('Signée','green'):tag('En attente','amber')],['Action',f=>link('Examiner le dossier','dossier/'+f.id)]],closed,'Aucun dossier clos pour le moment.')),
panel('Revues signées ('+L.decisions.length+')',tab('decisions',[['ID',d=>link(d.id,'review/'+d.id)],['Dossier',d=>mono(d.record.id)],['Actif',d=>host(d.record.host)],['Relecteur',d=>esc(d.owner)],['Date',d=>esc(time(d.at))],['Commentaire',d=>esc(d.comment)]],L.decisions,'Aucune revue signée.'))
);
}
function dossierDetail(id){
const d=V.dossier(L,id);
const signForm=form('signoff',id,stack(ownerField('Karim','owner','Relecteur indépendant'),area('comment','Conclusion de la revue','','Confirme la cohérence entre le correctif, la recette et le scan authentifié.')),'Signer la revue');
return stack(
lead('Dossier de preuve · '+d.id,d.host+' · '+d.bulletin+' · État : '+d.state,row(jump('Retour revues','reviews','back'),jump('Fiche résultat','result/'+id))),
split(panel('Chaîne de preuve',checklist(d.steps)),panel('Signature indépendante',d.state==='Clos'&&!d.steps.some(s=>!s.pass)?signForm:info('Dossier incomplet','Toutes les étapes de la chaîne de preuve doivent être validées et le dossier clos avant signature.','amber')))
);
}
function reviewDetail(id){
const rev=L.decisions.find(x=>x.id===id);
if(!rev)return empty('Revue introuvable');
return stack(
lead(rev.id+' · Revue de '+rev.record.id,'Signée par '+rev.owner+' le '+time(rev.at),jump('Retour revues','reviews','back')),
info('Avis du relecteur',rev.comment,'green'),
panel('Chaîne de preuve figée',checklist(rev.record.steps))
);
}
function events(){
return stack(
lead('Journal d’audit','Trace horodatée commune à la console Vigie et aux terminaux Linux/Windows/Réseau.',jump('Synthèse','board')),
tab('events',[['#',e=>mono(e.seq),e=>e.seq],['Date',e=>esc(time(e.at)),e=>e.at],['Source',e=>tag(e.source,e.source==='Terminal'?'blue':'neutral')],['Actif',e=>e.host==='Aurora'?'Aurora':host(e.host)],['Action',e=>esc(e.action)],['Détail',e=>esc(e.detail)]],L.ev.slice().reverse(),'Aucun événement.')
);
}
function settings(){
const draft=ui.policyDraft||{fresh:L.settings.fresh,epss:L.settings.epss,...L.policies};
const cfgForm=form('settings','',stack(
grid(numeric('fresh','Fraîcheur maximale des preuves (h)',draft.fresh,1,720),numeric('epss','Seuil EPSS élevé (%)',draft.epss,1,100)),
grid(...V.priorities.map(p=>numeric(p,'SLA '+p+' (heures)',draft[p],1,8760)))
),'Appliquer la politique',button('Simuler l’impact','previewPolicy','','ghost','search'));
let prevHtml='';
if(ui.policyPreview){
prevHtml=panel('Simulation d’impact sur le parc',tab('polPrev',[
['Dossier',x=>result(x.id)],['Actif',x=>host(x.host)],['Priorité',x=>ptag(x.old)+' → '+ptag(x.next)],['Variation SLA',x=>tag((x.variation>=0?'+':'')+hours(x.variation),x.variation<0?'amber':'green'),x=>x.variation],['Preuve perdue',x=>x.lost?tag('Oui','red'):'—'],['En retard',x=>x.late?tag('Oui','red'):'—']
],ui.policyPreview,'Aucun changement.'));
}
return stack(
lead('Politique SLA et seuils','Définit les délais de remédiation par priorité, la durée de fraîcheur des scans authentifiés et le seuil EPSS.',jump('Synthèse','board')),
info('Bonnes pratiques de gouvernance SLA','Des délais trop courts sans capacité d’exploitation génèrent une fatigue d’alerte et des dérogations en série ; des délais trop longs laissent les failles KEV exposées. Utilise « Simuler l’impact » avant d’appliquer une nouvelle politique pour mesurer immédiatement les nouveaux retards et les preuves qui expireraient.','blue'),
panel('Paramètres actifs',cfgForm),
prevHtml,
panel('Grille de référence Aurora Sport',facts([
['P1 — Critique / Urgence','Délai cible '+hours(L.policies.P1)+' : exploitation active (KEV), zero-day ou exposition Internet sur actif critique.'],
['P2 — Élevée','Délai cible '+hours(L.policies.P2)+' : EPSS élevé ou actif interne sensible nécessitant une fenêtre de maintenance rapide.'],
['P3 — Modérée','Délai cible '+hours(L.policies.P3)+' : vulnérabilité confirmée sur actif interne standard, traitée dans le cycle mensuel.'],
['P4 — Faible','Délai cible '+hours(L.policies.P4)+' : actif isolé ou faible probabilité d’exploitation, traitée au prochain cycle trimestriel.'],
['Fraîcheur des preuves','Au-delà de '+hours(L.settings.fresh)+', un relevé authentifié est considéré périmé et n’entre plus dans la couverture.']
])),
panel('Historique des révisions ('+L.history.length+')',tab('polHist',[['Date',h=>esc(time(h.at))],['SLA P1–P4',h=>V.priorities.map(p=>p+' '+h.policies[p]+'h').join(' · ')],['Fraîcheur',h=>hours(h.settings.fresh)],['Retards avant/après',h=>h.before.late+' → '+h.after.late]],L.history,'Aucune modification enregistrée.'))
);
}
function watch(){
const addForm=form('watch','',grid(select('service','Service surveillé',V.services,V.services[0]),select('priority','À partir de la priorité',V.priorities,'P2'),ownerField('Quentin','owner','Destinataire')),'Ajouter l’abonnement');
const notes=V.notices(L);
return stack(
lead('Abonnements et alertes','Notifie automatiquement les responsables lorsqu’un résultat ouvert atteint un seuil de priorité sur leur périmètre.',jump('Bulletins','feed')),
split(panel('Nouvel abonnement',addForm),panel('Abonnements actifs ('+L.subscriptions.length+')',tab('subs',[['ID',s=>mono(s.id)],['Service',s=>esc(s.service)],['Seuil',s=>ptag(s.priority)],['Destinataire',s=>esc(s.owner)]],L.subscriptions,'Aucun abonnement.'))),
panel('Alertes générées ('+notes.length+')',tab('notes',[['Abonnement',n=>mono(n.subscription)],['Destinataire',n=>esc(n.owner)],['Service',n=>esc(n.service)],['Dossier',n=>result(n.finding)],['Priorité',n=>ptag(n.priority)],['Solde',n=>hours(n.remaining),n=>n.remaining]],notes,'Aucune alerte active.'))
);
}
function cliRunbook(a,c){
const cmds=a.platform==='Linux'?[
['Vérifier la version active','dpkg-query -W -f=\'${Package} ${Version}\\n\' '+c.pkg],
['Mettre à jour l’index','sudo apt-get update'],
['Installer la révision','sudo apt-get install -y '+c.pkg+'='+c.fixed],
['Activer la révision',c.reload==='boot'?'sudo reboot':'sudo systemctl restart '+c.pkg],
['Contrôle authentifié','vigie-cli scan --auth '+a.id]
]:a.platform==='Windows'?[
['Vérifier les correctifs','Get-HotFix | Select-Object HotFixID,InstalledOn'],
['Statut du canal ('+a.channel+')','vigie-cli status '+a.id],
['Installer la mise à jour','Install-WindowsUpdate -Package '+c.pkg+' -Version '+c.fixed],
['Redémarrer l’hôte','Restart-Computer -Force'],
['Contrôle authentifié','vigie-cli scan --auth '+a.id]
]:[
['Vérifier l’image active','show version'],
['Préparer la bascule secours','request high-availability state suspend'],
['Sauvegarder la config','save config to backup-'+a.id+'.xml'],
['Vérifier l’empreinte SHA-256','request system software check '+c.pkg+'-'+c.fixed],
['Installer et redémarrer','request system software install '+c.fixed+' && request system reboot']
];
return panel('Équivalent terminal ('+a.platform+')',`<div class="vu-runbook">${cmds.map(([lbl,cmd])=>`<div class="vu-cmdrow"><span>${esc(lbl)}</span><code>${esc(cmd)}</code></div>`).join('')}</div>`);
}
function riskMatrixSvg(){
const exps=['Isolé','Interne','Internet'];
const cells=[];
for(let rowIdx=0;rowIdx<3;rowIdx++){
for(let colIdx=0;colIdx<4;colIdx++){
const exp=exps[2-rowIdx],crit=colIdx+1;
const hits=L.findings.filter(f=>{const a=asset(L,f.host);return open(L,f)&&a.exposure===exp&&a.criticality===crit;});
const tone=rowIdx===0&&colIdx>=2?'#dc2626':rowIdx<=1&&colIdx>=2?'#d97706':rowIdx===0?'#ea580c':'#2563eb';
const x=92+colIdx*95,y=24+rowIdx*56;
cells.push(`<rect x="${x}" y="${y}" width="88" height="48" rx="6" fill="${tone}" fill-opacity="${hits.length?0.24:0.06}" stroke="${tone}" stroke-opacity="0.45"/>`);
cells.push(`<text x="${x+44}" y="${y+22}" text-anchor="middle" font-size="14" font-weight="700" fill="currentColor">${hits.length}</text>`);
cells.push(`<text x="${x+44}" y="${y+38}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">${hits.length>1?'dossiers':hits.length===1?'dossier':'aucun'}</text>`);
}
}
return `<svg class="vu-matrix" viewBox="0 0 490 212" role="img" aria-label="Matrice exposition par criticité">${exps.slice().reverse().map((e,i)=>`<text x="82" y="${52+i*56}" text-anchor="end" font-size="11" fill="currentColor">${esc(e)}</text>`).join('')}${[1,2,3,4].map((c,i)=>`<text x="${136+i*95}" y="198" text-anchor="middle" font-size="11" fill="currentColor">Crit. ${c}/4</text>`).join('')}${cells.join('')}</svg>`;
}
function analytics(){
const s=V.summary(L);
const openList=L.findings.filter(f=>open(L,f));
const kevCount=openList.filter(f=>catalog[f.key].kev).length;
const highEpss=openList.filter(f=>(catalog[f.key].epss||0)*100>=L.settings.epss).length;
return stack(
lead('Indicateurs et répartition','Analyse consolidée par service, plateforme, site, exposition et signaux d’exploitation.',jump('Rapports','reports')),
metricsCards(s.metrics),
split(
panel('Matrice Exposition × Criticité (dossiers ouverts)',riskMatrixSvg(),tag(openList.length+' ouverts','amber')),
panel('Signaux de menace actifs',stack(
line('Présents au catalogue CISA KEV',kevCount,openList.length,'red'),
line('EPSS ≥ '+L.settings.epss+' %',highEpss,openList.length,'amber'),
line('Exposés directement sur Internet',openList.filter(f=>asset(L,f.host).exposure==='Internet').length,openList.length,'red'),
line('Avec ticket affecté',openList.filter(f=>!!f.ticket).length,openList.length,'blue'),
line('Avec preuve authentifiée fraîche',openList.filter(f=>V.evidence(L,f)).length,openList.length,'green')
))
),
split(
panel('Par service',tab('grpServ',[['Service',g=>esc(g.key)],['Actifs',g=>esc(g.metrics.total)],['Couverture',g=>percent(g.metrics.coverage)],['Ouverts',g=>esc(g.metrics.open)],['Retards',g=>esc(g.metrics.late)]],V.group(L,'service'),'Aucune donnée.')),
panel('Par plateforme',tab('grpPlat',[['Plateforme',g=>esc(g.key)],['Actifs',g=>esc(g.metrics.total)],['Couverture',g=>percent(g.metrics.coverage)],['Ouverts',g=>esc(g.metrics.open)],['Retards',g=>esc(g.metrics.late)]],V.group(L,'platform'),'Aucune donnée.'))
),
split(
panel('Par site',tab('grpSite',[['Site',g=>esc(g.key)],['Actifs',g=>esc(g.metrics.total)],['Couverture',g=>percent(g.metrics.coverage)],['Ouverts',g=>esc(g.metrics.open)]],V.group(L,'site'),'Aucune donnée.')),
panel('Par responsable',tab('grpOwn',[['Équipe',g=>esc(g.key)],['Actifs',g=>esc(g.metrics.total)],['Ouverts',g=>esc(g.metrics.open)],['Urgences P1',g=>esc(g.metrics.urgent)]],V.group(L,'owner'),'Aucune donnée.'))
)
);
}
function forecast(){
const h=ui.forecastHours||48;
const proj=V.forecast(L,h);
const fForm=form('forecast','',grid(numeric('hours','Horizon de projection (heures)',h,1,720,'Simule les plans actifs, l’expiration des dérogations et les échéances SLA sans modifier l’état réel.')),'Recalculer la projection');
return stack(
lead('Projection à +'+h+' h','Simulation sans effet de bord de l’évolution du parc jusqu’au '+date(proj.at)+'.',jump('Planification','plans')),
panel('Paramètre d’horizon',fForm),
stats(stat('Couverture projetée',percent(proj.end.coverage),'Actuelle : '+percent(proj.start.coverage)),stat('Nouveaux retards',proj.delta.filter(d=>d.newLate).length,'Dossiers franchissant le SLA',proj.delta.some(d=>d.newLate)?'red':'green'),stat('Preuves expirant',proj.delta.filter(d=>d.stale).length,'Au-delà de '+hours(L.settings.fresh)),stat('Contrôles planifiés',proj.runs,'Exécutions simulées')),
tab('projRows',[['Dossier',d=>result(d.id)],['Actif',d=>host(d.host)],['Avant',d=>stateTag(d.before)],['Après',d=>stateTag(d.after)],['Nouveau retard',d=>d.newLate?tag('Oui','red'):'—'],['Preuve périmée',d=>d.stale?tag('Oui','amber'):'—']],proj.delta,'Aucune évolution.')
);
}
function batchView(){
const bForm=form('runBatch','',stack(
grid(select('operation','Action groupée',[['local','Scan authentifié'],['external','Scan externe'],['assign','Affecter un ticket'],['classify','Fixer la priorité'],['test','Exécuter la recette'],['activate','Activer la révision'],['close','Clore les dossiers'],['comment','Ajouter une note'],['hold','Suspendre le déploiement'],['resume','Lever la suspension']],'local'),ownerField('Quentin','owner','Responsable (si ticket)'),select('priority','Priorité (si classement)',V.priorities,'P2')),
area('reason','Motif / commentaire (si requis)','Traitement groupé validé en comité d’exploitation.','',3)
),'Exécuter sur '+ui.selected.length+' sélection(s)');
const last=ui.lastBatch;
return stack(
lead('Traitements groupés',ui.selected.length+' dossier(s) sélectionné(s).',row(jump('Retour résultats','results','back'),button('Vider la sélection','clearSelection'))),
ui.selected.length?panel('Appliquer une opération',bForm):info('Sélection vide','Coche des lignes dans Actifs ou Résultats pour lancer un traitement groupé.','blue'),
last?panel('Dernier lot ('+last.operation+' · '+last.passed+'/'+last.rows.length+' réussi(s))',tab('batchRes',[['Dossier',r=>result(r.id)],['Actif',r=>host(r.host)],['Avant',r=>stateTag(r.before)],['Après',r=>stateTag(r.after)],['Résultat',r=>bool(r.success,'OK','Échec')],['Détail',r=>esc(r.detail)]],last.rows,'Aucune ligne.')):''
);
}
function playbooksView(){
const books=[
{
title:'Runbook 1 — Remédiation Linux (APT & unattended-upgrades)',
target:'web01, mon01, archive01, sync01, srv-web01, bastion',
steps:[
'Vérifier la révision installée et active : dpkg -l <paquet> et systemctl status <paquet>.',
'Actualiser l’index local : sudo apt-get update (sans modifier les paquets).',
'Installer la révision de sécurité validée : sudo apt-get install <paquet>.',
'Charger la nouvelle révision en mémoire : sudo systemctl restart <paquet> (service) ou sudo reboot (noyau/bibliothèque cœur).',
'Activer les correctifs automatiques de sécurité : unattended-upgrades --enable.',
'Exécuter la recette métier, lancer vigie-cli scan --auth <host>, puis clore le dossier.'
]
},
{
title:'Runbook 2 — Anneaux Windows (Intune / Autopatch / WSUS)',
target:'adm-ql01 (Pilote), caisse01 (Limité), vente01 / borne07 / SRV-NPS01 (Général)',
steps:[
'Vérifier les prérequis d’inventaire : chaque poste de l’anneau doit être en ligne, sans suspension (hold) et rattaché à un responsable CMDB.',
'Déployer l’anneau Pilote (adm-ql01), redémarrer (Restart-Computer), exécuter la recette (Test-AuroraApp) et lancer un scan authentifié.',
'Respecter la fenêtre d’observation de 2 heures sans incident avant d’ouvrir l’anneau Limité (caisse01).',
'Valider l’anneau Limité (installation, redémarrage, recette, scan authentifié, 2 h d’observation).',
'Déployer l’anneau Général (vente01, borne07, SRV-NPS01) et vérifier l’activation sur chaque serveur critique.'
]
},
{
title:'Runbook 3 — Firmware réseau sans coupure (HA Active-Passive)',
target:'gw-boutique (Passerelle boutique exposée Internet)',
steps:[
'Vérifier l’état de la paire haute disponibilité : show high-availability et show version.',
'Basculer le trafic sur le nœud de secours : request high-availability state suspend.',
'Sauvegarder la configuration active hors de l’équipement : save config.',
'Vérifier l’empreinte cryptographique SHA-256 de l’image constructeur : request system software check.',
'Installer le firmware et redémarrer : request system software install puis request system reboot.',
'Exécuter la recette réseau (test connectivity), lancer un scan authentifié et clore le dossier.'
]
},
{
title:'Runbook 4 — Cellule de crise Zero-Day & Dérogations',
target:'sync01 (Zero-day exposé Internet) et archive01 (Gel métier temporaire)',
steps:[
'Identifier immédiatement les actifs exposés sur Internet et saisir l’astreinte (déclaration d’incident).',
'Appliquer une mesure compensatoire technique (désactivation de fonction, restriction d’accès ou isolement VLAN).',
'Vérifier concrètement l’efficacité de la mesure compensatoire (test de blocage effectif).',
'Si un délai supplémentaire est nécessaire, soumettre une dérogation bornée dans le temps à l’approbation de Karim (DSI).',
'Surveiller le bulletin CERT-FR/éditeur ; dès publication du correctif, installer, activer, recetter, rescanner et clore.'
]
}
];
return stack(
lead('Runbooks opérationnels Aurora Sport','Procédures pas à pas validées par l’équipe d’infrastructure pour chaque plateforme et situation de crise.',jump('Canaux & Correctifs','patchbook')),
grid(...books.map(b=>panel(b.title,stack(small('Périmètre : '+b.target),`<ol class="vu-steps">${b.steps.map((st,i)=>`<li class="vu-done"><b>${i+1}.</b><span>${esc(st)}</span></li>`).join('')}</ol>`))))
);
}
function standardsView(){
const refs=[
['CVE (Common Vulnerabilities and Exposures)','Identifiant international unique (ex. CVE-2026-1042) attribué par une CNA (CVE Numbering Authority) coordonnée par MITRE. Permet aux équipes systèmes, SOC, éditeurs et auditeurs de désigner sans ambiguïté la même faille de sécurité.'],
['CWE (Common Weakness Enumeration)','Taxonomie des familles de faiblesses logicielles et matérielles (ex. CWE-862 contrôle d’accès manquant, CWE-787 écriture hors limites, CWE-400 consommation incontrôlée de ressources). Utile pour corriger les causes racines sur le long terme.'],
['CPE 2.3 (Common Platform Enumeration)','Schéma de nommage structuré du NIST (cpe:2.3:part:vendor:product:version:...) reliant les composants détectés sur un actif aux bases de vulnérabilités. Les trois types principaux sont a (application), o (OS) et h (matériel/firmware).'],
['CVSS v4.0 (Common Vulnerability Scoring System)','Standard FIRST évaluant la gravité technique intrinsèque d’une vulnérabilité (0,0 à 10,0). Sépare l’impact sur le système vulnérable (VC/VI/VA) et sur les systèmes subséquents (SC/SI/SA) et introduit les prérequis d’attaque (AT).'],
['EPSS (Exploit Prediction Scoring System)','Modèle probabiliste quotidien (FIRST) estimant entre 0 % et 100 % la probabilité qu’une CVE soit exploitée en conditions réelles dans les 30 prochains jours. Complète CVSS en mesurant la vraisemblance d’attaque.'],
['CISA KEV (Known Exploited Vulnerabilities)','Catalogue public de vulnérabilités dont l’exploitation active dans la nature est confirmée. Toute faille KEV sur un actif exposé ou critique déclenche une priorité P1 immédiate.'],
['CERT-FR (AVI / ALE)','Bulletins officiels de l’ANSSI en France : les Avis (AVI) alimentent le flux normal de gestion des correctifs ; les Alertes (ALE) signalent une menace critique ou une exploitation active exigeant une réaction immédiate.'],
['SBOM & VEX (CycloneDX / SPDX)','Le SBOM inventorie les bibliothèques tierces embarquées dans une application ; le document VEX précise si une CVE présente dans une dépendance est réellement exploitable ou non dans le contexte du produit.'],
['ISO/IEC 27001:2022 (A.8.8) & NIS 2','Exigent une gestion continue, mesurée et documentée des vulnérabilités techniques : inventaire à jour, collecte authentifiée, priorisation par le risque, délais SLA, dérogations encadrées et preuves horodatées.'],
['Windows Autopatch, Intune & WSUS','Intune/Autopatch orchestrent les anneaux cloud (Pilote → Limité → Général) sur les postes clients avec pause automatique en cas de régression ; WSUS reste adapté aux serveurs sur site à approbation stricte.'],
['Linux APT, unattended-upgrades & needrestart','unattended-upgrades automatise les correctifs du dépôt -security ; needrestart identifie les services ou noyaux encore chargés en mémoire avec une ancienne révision après mise à jour.'],
['MTTR & Couverture authentifiée','La couverture mesure la part du parc disposant d’un scan authentifié frais (machines hors ligne incluses au dénominateur) ; le MTTR mesure le délai moyen entre détection et clôture vérifiée.']
];
return stack(
lead('Référentiels, normes et glossaire 2026','Synthèse opérationnelle des standards utilisés dans Vigie Aurora et en audit de sécurité.',jump('Guide opérateur','guide')),
grid(...refs.map(([t,b])=>panel(t,`<p>${esc(b)}</p>`)))
);
}
function guide(){
const chapters=[
['1. Inventaire CMDB, CPE et responsabilité','On ne protège pas ce qu’on ne connaît pas. Chaque actif Aurora doit être rattaché à un responsable métier, un site, une criticité (1 à 4), une exposition (Internet, Interne, Isolé) et une source fiable (CMDB). Un actif remonté uniquement par agent sans responsable reste un angle mort opérationnel.'],
['2. CVE, CWE, CVSS v4, EPSS et CISA KEV','Un identifiant CVE nomme une vulnérabilité précise ; CWE classe la famille de défaut (ex. CWE-862 contrôle d’accès manquant). CVSS v4 mesure la gravité technique intrinsèque, mais ne dit pas si les attaquants l’exploitent. EPSS estime la probabilité d’exploitation dans les 30 jours, et le catalogue CISA KEV confirme une exploitation active en conditions réelles.'],
['3. Scans externes vs scans authentifiés','Un scan externe n’observe que les ports ouverts et les bannières réseau. Il est aveugle aux correctifs rétroportés par Debian/Ubuntu et aux composants internes. Seul un scan authentifié (connecteur en lecture seule sur le gestionnaire de paquets ou le registre Windows) fournit une preuve fraîche et opposable.'],
['4. Rétroportage et qualification des faux positifs','Sous Linux, les mainteneurs rétroportent les correctifs de sécurité dans une révision de paquet (ex. 1.8-5) sans changer la version amont affichée par la bannière (1.8). Classer un dossier en faux positif exige une preuve authentifiée fraîche confirmant la révision corrigée active en mémoire.'],
['5. Priorisation par le risque et SLA','La priorité Aurora (P1 : 24 h, P2 : 7 j, P3 : 30 j, P4 : 90 j) croise exposition Internet, criticité métier, KEV et EPSS. Le compteur SLA démarre à la première détection, jamais à la création du ticket. Une réévaluation manuelle est possible mais doit être documentée.'],
['6. Correctifs Linux, Windows et firmware réseau','Sous Linux : apt-get update, installation de la révision, redémarrage du service ou du noyau, puis unattended-upgrades pour les mises à jour de sécurité. Sous Windows : déploiement par anneaux (Pilote → Limité → Général) via Intune, Autopatch ou WSUS avec 2 heures d’observation. Sur un équipement réseau : bascule secours, sauvegarde de configuration et vérification d’empreinte avant flashage.'],
['7. Dérogations et mesures compensatoires','Lorsqu’un correctif ne peut pas être déployé dans le délai SLA (contrainte métier, fenêtre de match, absence de correctif), on applique d’abord une mesure compensatoire (restriction d’accès, isolement, désactivation de fonction), on vérifie son efficacité, puis on soumet une dérogation bornée dans le temps à l’approbation de Karim (DSI).'],
['8. Gestion d’un zero-day et chaîne de preuve','Face à un zero-day sans correctif éditeur : déclarer l’incident à l’astreinte, contenir immédiatement par mesure compensatoire vérifiée, surveiller le bulletin CERT-FR/éditeur, puis corriger, recetter et rescanner dès publication. La clôture exige une chaîne de preuve complète, figée dans un rapport (couverture, MTTR) et signée en revue indépendante.']
];
return stack(
lead('Guide opérateur Vigie Aurora','Référentiel méthodologique complet de gestion des vulnérabilités et correctifs chez Aurora Sport.',jump('Synthèse','board')),
grid(...chapters.map(([title,body])=>panel(title,`<p>${esc(body)}</p>`))),
panel('Référentiel des indicateurs de pilotage (KPI)',facts([
['Couverture authentifiée','Pourcentage d’actifs disposant d’un scan authentifié réussi dans la fenêtre de fraîcheur ('+hours(L.settings.fresh)+'). Une couverture inférieure à 95 % masque des angles morts.'],
['MTTR (Mean Time To Remediate)','Temps moyen écoulé entre la première détection d’une vulnérabilité et sa clôture vérifiée (correctif actif + recette + scan authentifié).'],
['Taux de respect des SLA','Part des dossiers traités avant l’échéance définie par leur priorité (P1 : '+hours(L.policies.P1)+', P2 : '+hours(L.policies.P2)+', P3 : '+hours(L.policies.P3)+', P4 : '+hours(L.policies.P4)+').'],
['Dette de dérogation','Nombre de vulnérabilités maintenues ouvertes sous dérogation approuvée et mesure compensatoire vérifiée ; chaque dérogation expire automatiquement.'],
['Taux de faux positifs','Part des alertes externes invalidées par preuve authentifiée (souvent due aux rétroportages Linux). Un taux élevé signale un manque de scans authentifiés.'],
['Revue indépendante (4 yeux)','Validation finale par un second opérateur confirmant que la chaîne de preuve (ticket, correctif actif, recette, scan frais) est complète et opposable en audit.']
]))
);
}
function cvssView(){
const v=ui.cvss||{av:'N',ac:'L',at:'N',pr:'N',ui:'N',vc:'H',vi:'H',va:'L',sc:'N',si:'N',sa:'N',epss:45,kev:'1',exp:'Internet',crit:'4'};
const wAv={N:2.2,A:1.6,L:1.0,P:0.4}[v.av]||1;
const wAc={L:1.0,H:0.75}[v.ac]||1;
const wAt={N:1.0,P:0.8}[v.at]||1;
const wPr={N:1.0,L:0.82,H:0.65}[v.pr]||1;
const wUi={N:1.0,P:0.85,A:0.72}[v.ui]||1;
const imp=(({H:1.4,L:0.6,N:0}[v.vc]||0)+({H:1.4,L:0.6,N:0}[v.vi]||0)+({H:1.2,L:0.5,N:0}[v.va]||0)+({H:0.8,L:0.3,N:0}[v.sc]||0)+({H:0.8,L:0.3,N:0}[v.si]||0)+({H:0.6,L:0.2,N:0}[v.sa]||0));
const baseScore=Math.min(10,Math.max(0,Math.round((wAv*wAc*wAt*wPr*wUi*imp*1.35)*10)/10));
const sev=baseScore>=9?'Critique':baseScore>=7?'Élevée':baseScore>=4?'Moyenne':baseScore>0?'Faible':'Nulle';
const vector=`CVSS:4.0/AV:${v.av}/AC:${v.ac}/AT:${v.at}/PR:${v.pr}/UI:${v.ui}/VC:${v.vc}/VI:${v.vi}/VA:${v.va}/SC:${v.sc}/SI:${v.si}/SA:${v.sa}`;
let pts=Math.round(baseScore*4)+(v.kev==='1'?25:0)+(Number(v.epss)>=L.settings.epss?18:Number(v.epss)>=3?8:0)+({Internet:20,Interne:8,Isolé:0}[v.exp]||0)+Number(v.crit)*5;
const prio=pts>=75?'P1':pts>=52?'P2':pts>=32?'P3':'P4';
const calcForm=form('cvssCalc','',stack(
grid(
select('av','Vecteur d’attaque (AV)',[['N','Réseau (N)'],['A','Adjacent (A)'],['L','Local (L)'],['P','Physique (P)']],v.av),
select('ac','Complexité (AC)',[['L','Faible (L)'],['H','Élevée (H)']],v.ac),
select('at','Prérequis d’attaque (AT)',[['N','Aucun (N)'],['P','Présent (P)']],v.at),
select('pr','Privilèges requis (PR)',[['N','Aucun (N)'],['L','Faibles (L)'],['H','Élevés (H)']],v.pr),
select('ui','Interaction utilisateur (UI)',[['N','Aucune (N)'],['P','Passive (P)'],['A','Active (A)']],v.ui)
),
grid(
select('vc','Confidentialité système vulnérable (VC)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.vc),
select('vi','Intégrité système vulnérable (VI)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.vi),
select('va','Disponibilité système vulnérable (VA)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.va),
select('sc','Confidentialité système subséquent (SC)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.sc),
select('si','Intégrité système subséquent (SI)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.si),
select('sa','Disponibilité système subséquent (SA)',[['H','Élevée (H)'],['L','Faible (L)'],['N','Nulle (N)']],v.sa)
),
grid(
numeric('epss','Probabilité EPSS 30 j (%)',v.epss,0,100),
select('kev','Catalogue CISA KEV',[['1','Oui — exploitation active'],['0','Non listé']],v.kev),
select('exp','Exposition Aurora',[['Internet','Internet'],['Interne','Interne'],['Isolé','Isolé']],v.exp),
select('crit','Criticité métier',[['4','4 — Critique'],['3','3 — Élevée'],['2','2 — Modérée'],['1','1 — Faible']],v.crit)
)
),'Recalculer le score et la priorité');
return stack(
lead('Simulateur CVSS v4.0, EPSS et priorité Aurora','Compare la gravité technique intrinsèque (CVSS v4 Base) et la priorité opérationnelle réelle (EPSS + KEV + exposition + criticité).',jump('Bulletins','feed')),
stats(stat('CVSS v4 Base',baseScore.toFixed(1),sev,baseScore>=9?'red':baseScore>=7?'amber':'blue'),stat('Score de risque Aurora',pts+' pts','Contexte + menace'),stat('Priorité retenue',prio,'SLA '+hours(L.policies[prio]),prio==='P1'?'red':prio==='P2'?'amber':'blue'),stat('Vecteur',v.kev==='1'?'KEV actif':'Hors KEV','EPSS '+v.epss+' %')),
info('Chaîne vectorielle CVSS v4.0',vector,'blue'),
panel('Paramètres de simulation',calcForm)
);
}
function cpeView(){
const cpeOf=(a,c)=>{
const part=a.platform==='Réseau'?'h':a.platform==='Windows'?'o':'a';
const vendor=a.platform==='Windows'?'microsoft':a.platform==='Réseau'?'aurora_net':'aurora_sport';
const prod=c.pkg.replace(/[^a-z0-9_-]/gi,'_').toLowerCase();
return `cpe:2.3:${part}:${vendor}:${prod}:${a.active}:*:*:*:*:*:*:*`;
};
const rows=L.assets.map(a=>{
const f=finding(L,a),c=catalog[a.component];
return {a,f,c,cpe:cpeOf(a,c),certfr:'CERTFR-2026-AVI-'+String(410+L.assets.indexOf(a)*7).padStart(4,'0'),backport:a.platform==='Linux'&&a.active===c.fixed&&f.signal==='Bannière'};
});
return stack(
lead('Inventaire CPE 2.3 et avis CERT-FR','Correspondance normalisée entre les composants déployés chez Aurora (CPE 2.3), les bulletins CERT-FR et les risques de faux positifs liés aux bannières.',jump('Bulletins','feed')),
info('Comment un scanner relie un actif à une CVE','1) Le scanner identifie le composant et sa version pour construire un identifiant CPE 2.3 (ex. cpe:2.3:a:aurora_sport:aurora-web:3.4.1-1). 2) Il interroge la base NVD/CVE sur cette plage de versions. 3) En scan externe, la bannière masque souvent les rétroportages de distribution Linux (ex. -2 ou -5), créant des faux positifs qu’un scan authentifié élimine.','blue'),
stats(
stat('CPE suivis',rows.length,'Un composant clé par actif'),
stat('Avis CERT-FR actifs',rows.filter(r=>open(L,r.f)).length,'Dossiers ouverts',rows.some(r=>open(L,r.f))?'amber':'green'),
stat('Bannières non vérifiées',rows.filter(r=>!V.evidence(L,r.f)).length,'Preuve locale manquante',rows.some(r=>!V.evidence(L,r.f))?'red':'green'),
stat('Rétroportages suspects',rows.filter(r=>r.backport).length,'À confirmer par scan auth.')
),
tab('cpeTable',[
['Actif',r=>host(r.a.id)+small(r.a.platform)],
['CPE 2.3 actif',r=>mono(r.cpe)],
['Avis CERT-FR',r=>mono(r.certfr)+small(r.c.cwe)],
['Source',r=>tag(r.f.signal,r.f.signal==='Paquet'?'green':'amber')],
['État',r=>stateTag(status(L,r.f))],
['Action',r=>link('Vérifier','asset/'+r.a.id)]
],rows,'Aucun CPE.'),
panel('Anatomie d’un identifiant CPE 2.3',facts([
['cpe:2.3','Version de la spécification Common Platform Enumeration (NIST).'],
['Part (a / o / h)','a = application, o = système d’exploitation, h = matériel / firmware réseau.'],
['Vendor & Product','Éditeur et nom normalisé du composant (ex. microsoft:windows_11, aurora_sport:aurora-web).'],
['Version & Update','Version exacte et révision de paquet ; c’est ce champ qui distingue une version vulnérable d’un rétroportage corrigé.'],
['CERT-FR (AVI / ALE)','AVI = Avis de vulnérabilité (information et correctif), ALE = Alerte (exploitation active ou risque critique immédiat).']
]))
);
}
function committeeView(){
const m=metrics(L);
const openList=L.findings.filter(f=>open(L,f));
const topRisks=V.queue(L).slice(0,5);
const waivers=L.findings.filter(f=>V.waived(L,f));
const byService=V.group(L,'service');
const slaRate=L.findings.length?Math.round((L.findings.length-m.late)*100/L.findings.length):100;
return stack(
lead('Synthèse Comité Sécurité (DSI / COMEX)','Vue de pilotage pour Karim : couverture authentifiée, respect des SLA, MTTR, dérogations actives et risques majeurs.',row(action('Figer ce bilan en rapport','newReport','','reports'),jump('Rapports','reports'))),
stats(
stat('Couverture authentifiée',percent(m.coverage),m.covered+' / '+m.total+' actifs',m.coverage>=90?'green':m.coverage>=60?'blue':'red'),
stat('Respect des SLA',percent(slaRate),m.late+' dossier(s) hors délai',m.late===0?'green':'red'),
stat('MTTR mesuré',hours(m.mttr),m.fixed+' remédiation(s) vérifiée(s)','blue'),
stat('Dérogations actives',waivers.length,'Sous mesure compensatoire',waivers.length?'amber':'green')
),
split(
panel('Conformité par service métier',stack(...byService.map(g=>{
const okCount=g.metrics.total-g.metrics.open;
return `<div class="vu-line"><span>${esc(g.key)}</span>${bar(okCount,g.metrics.total,g.metrics.late?'red':g.metrics.open?'amber':'green')}<b>${okCount}/${g.metrics.total} soldés</b></div>`;
}))),
panel('Décisions attendues du comité',stack(
info('Arbitrages P1 et zero-day',m.urgent?m.urgent+' dossier(s) P1 nécessitent une validation immédiate des fenêtres d’intervention ou du confinement.':'Aucune urgence P1 ouverte à cet instant.',m.urgent?'red':'green'),
info('Couverture et angles morts',m.covered<m.total?(m.total-m.covered)+' actif(s) ne disposent pas encore d’une preuve authentifiée fraîche.':'100 % du parc dispose d’une preuve authentifiée fraîche.',m.covered<m.total?'amber':'green'),
info('Gouvernance des dérogations',waivers.length?waivers.length+' dérogation(s) active(s) à réviser avant expiration.':'Aucune dérogation active sur le parc.',waivers.length?'amber':'blue')
))
),
panel('Top 5 des risques prioritaires',tab('comTop',[
['Priorité',x=>ptag(x.priority)],['Actif',x=>host(x.host)],['Dossier',x=>result(x.id)],['Responsable',x=>esc(x.owner)],['Solde SLA',x=>tag(hours(x.remaining),x.remaining<0?'red':'neutral'),x=>x.remaining],['Action attendue',x=>link(x.action,x.route)]
],topRisks,'Aucun risque ouvert.')),
panel('Dérogations et mesures compensatoires actives',tab('comWaiv',[
['Dossier',f=>result(f.id)],['Actif',f=>host(f.host)],['Mesure compensatoire',f=>esc(f.control?.type||'—')],['Expiration',f=>esc(time(f.exception?.until))],['Motif',f=>esc(f.exception?.reason||'—')]
],waivers,'Aucune dérogation active.'))
);
}
function patchbookView(){
const byChan=V.group(L,'channel');
const winAssets=L.assets.filter(a=>a.platform==='Windows');
const linAssets=L.assets.filter(a=>a.platform==='Linux');
const netAssets=L.assets.filter(a=>a.platform==='Réseau');
const decisionSvg=`<svg class="vu-flow" viewBox="0 0 680 175" role="img" aria-label="Arbre de décision de priorisation et remédiation">
<rect x="8" y="16" width="146" height="52" rx="8" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.35"/>
<text x="81" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">1. Scan authentifié</text>
<text x="81" y="54" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">Preuve paquet / registre</text>
<path d="M154 42 L182 42" stroke="currentColor" stroke-width="1.6"/>
<rect x="182" y="16" width="146" height="52" rx="8" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.35"/>
<text x="255" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">2. Risque (KEV/EPSS)</text>
<text x="255" y="54" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">Exposition × Criticité</text>
<path d="M328 42 L356 42" stroke="currentColor" stroke-width="1.6"/>
<rect x="356" y="16" width="146" height="52" rx="8" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.35"/>
<text x="429" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">3. Correctif dispo ?</text>
<text x="429" y="54" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">Oui → Anneau / APT</text>
<path d="M502 42 L530 42" stroke="currentColor" stroke-width="1.6"/>
<rect x="530" y="16" width="142" height="52" rx="8" fill="#16a34a" fill-opacity="0.14" stroke="#16a34a" stroke-opacity="0.6"/>
<text x="601" y="38" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">4. Recette + Preuve</text>
<text x="601" y="54" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">Clôture + Revue 4 yeux</text>
<path d="M429 68 L429 102" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4 3"/>
<rect x="280" y="102" width="298" height="56" rx="8" fill="#d97706" fill-opacity="0.12" stroke="#d97706" stroke-opacity="0.6"/>
<text x="429" y="124" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">Si zero-day ou contrainte métier bloquante</text>
<text x="429" y="142" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.8">Mesure compensatoire vérifiée → Dérogation approuvée (Karim)</text>
</svg>`;
const channelsGuide=[
['Windows — Intune / Windows Autopatch','Utilisé pour les postes clients (adm-ql01, caisse01, vente01, borne07). Autopatch orchestre automatiquement les anneaux Pilote → Limité → Général, avec pause automatique en cas de régression et délai de grâce pour le redémarrage.'],
['Windows Server — WSUS','Utilisé pour les serveurs critiques sur site (SRV-NPS01). Permet d’approuver explicitement chaque KB après test en préproduction et de contrôler la fenêtre de maintenance sans téléchargement direct sur Internet.'],
['Linux — APT & unattended-upgrades','Utilisé pour web01, mon01, archive01, sync01, srv-web01, bastion. unattended-upgrades applique automatiquement les correctifs de sécurité (-security) ; un redémarrage du service ou du noyau reste nécessaire pour charger la révision en mémoire.'],
['Réseau — Firmware constructeur','Utilisé pour gw-boutique (pare-feu / passerelle). Exige impérativement 3 prérequis avant installation : bascule sur le nœud de secours (HA), sauvegarde horodatée de la configuration et vérification de l’empreinte SHA-256 de l’image.']
];
return stack(
lead('Canaux de déploiement et procédures de correctifs','Architecture de mise à jour d’Aurora Sport par plateforme : Windows (Intune, Autopatch, WSUS), Linux (APT, unattended-upgrades) et équipements réseau.',jump('Anneaux Windows','rings')),
panel('Chaîne décisionnelle de remédiation',decisionSvg),
stats(
stat('Postes & serveurs Windows',winAssets.length,winAssets.filter(a=>a.active===catalog[a.component].fixed).length+' à jour'),
stat('Serveurs Linux',linAssets.length,linAssets.filter(a=>a.automatic).length+' en unattended-upgrades'),
stat('Équipements réseau',netAssets.length,netAssets.filter(a=>a.standby&&a.backup&&a.integrity).length+' prêt(s) au flashage'),
stat('Canaux actifs',byChan.length,'Intune, WSUS, APT, Constructeur')
),
grid(...channelsGuide.map(([t,b])=>panel(t,`<p>${esc(b)}</p>`))),
panel('Répartition des actifs par canal',tab('chanGrp',[
['Canal',g=>esc(g.key)],['Actifs',g=>esc(g.metrics.total)],['Couverture',g=>percent(g.metrics.coverage)],['Ouverts',g=>esc(g.metrics.open)],['Retards',g=>esc(g.metrics.late)]
],byChan,'Aucun canal.'))
);
}
function readinessView(){
const rows=L.assets.map(a=>{
const f=finding(L,a),c=catalog[a.component];
const gates=[
['Responsable CMDB',!!a.owner&&a.source==='CMDB'],
['En ligne',a.online],
['Connecteur auth.',a.credential],
['Preuve fraîche',V.evidence(L,f)],
['Correctif dispo.',V.available(L,a)],
['Version active',a.active===c.fixed&&!a.pending],
['Recette OK',V.tested(a)]
];
const score=gates.filter(([,ok])=>ok).length;
return {a,f,c,gates,score};
});
return stack(
lead('Matrice de préparation du parc','Vue synthétique des 7 jalons opérationnels pour chaque actif Aurora, de l’inventaire CMDB jusqu’à la recette post-correctif.',jump('Actifs','assets')),
stats(
stat('Actifs prêts (7/7)',rows.filter(r=>r.score===7).length+' / '+rows.length,'Chaîne complète',rows.every(r=>r.score===7)?'green':'blue'),
stat('Blocages inventaire',rows.filter(r=>!r.a.owner||r.a.source!=='CMDB').length,'Responsable ou CMDB'),
stat('Blocages collecte',rows.filter(r=>!r.a.credential||!V.evidence(L,r.f)).length,'Connecteur ou preuve'),
stat('Activations en attente',rows.filter(r=>r.a.pending).length,'Redémarrage / service')
),
tab('readiness',[
['Actif',r=>host(r.a.id)+small(r.a.service)],
['CMDB',r=>bool(r.gates[0][1],'OK','Manque')],
['En ligne',r=>bool(r.gates[1][1],'OK','Hors')],
['Auth.',r=>bool(r.gates[2][1],'OK','Refus')],
['Preuve',r=>bool(r.gates[3][1],'Fraîche','Non')],
['Dispo.',r=>bool(r.gates[4][1],'OK','0-day')],
['Actif',r=>bool(r.gates[5][1],'Corrigé','Ancien')],
['Recette',r=>bool(r.gates[6][1],'OK','Non')],
['Score',r=>tag(r.score+'/7',r.score===7?'green':r.score>=4?'blue':'amber'),r=>r.score]
],rows,'Aucun actif.')
);
}
function render(route){
const parts=String(route||'board').split('/').filter(Boolean);
const head=parts[0]||'board',arg=parts[1],arg2=parts[2];
switch(head){
case 'board':return board();
case 'queue':return queue();
case 'analytics':return analytics();
case 'forecast':return forecast();
case 'assets':return assets();
case 'results':return results();
case 'scans':return scans();
case 'plans':return plans();
case 'feed':return feed();
case 'tickets':return tickets();
case 'exceptions':return exceptions();
case 'rings':return rings();
case 'crisis':return crisis();
case 'audit':return audit();
case 'reports':return reports();
case 'reviews':return reviews();
case 'events':return events();
case 'settings':return settings();
case 'watch':return watch();
case 'cvss':return cvssView();
case 'cpe':return cpeView();
case 'committee':return committeeView();
case 'patchbook':return patchbookView();
case 'readiness':return readinessView();
case 'playbooks':return playbooksView();
case 'standards':return standardsView();
case 'guide':return guide();
case 'asset':return arg?assetDetail(arg):assets();
case 'result':return arg?resultDetail(arg):results();
case 'bulletin':return arg?bulletinDetail(arg):feed();
case 'report':return arg?reportDetail(arg):reports();
case 'rule':return arg?ruleDetail(arg):audit();
case 'compare':return arg&&arg2?compareView(arg,arg2):reports();
case 'review':return arg?reviewDetail(arg):reviews();
case 'dossier':return arg?dossierDetail(arg):reviews();
case 'plan':return arg?planDetail(arg):plans();
case 'batch':return batchView();
default:return board();
}
}
return {render};
}

V.mountConsole=function(el,ctx){
const L=ctx.L;
if(!L.ui)L.ui={route:'board',filters:{},sort:{},selected:[]};
if(!L.ui.filters)L.ui.filters={};
if(!L.ui.sort)L.ui.sort={};
if(!L.ui.selected)L.ui.selected=[];
let navOpen=false,flash=null,searchOpen=false,searchQuery='';
const sections=['Pilotage','Diagnostic','Remédiation','Assurance','Organisation'];
function activeKey(route){
const head=String(route||'board').split('/')[0]||'board';
return parents[head]||head;
}
function notify(ok,msg){
flash={ok,msg};
if(ctx.toast)ctx.toast(esc(msg));
}
function searchResults(q){
const s=String(q||'').trim().toLowerCase();
if(!s)return `<p class="vu-sub">Saisis un nom d’hôte (ex. web01, sync01), un dossier (R101), un bulletin, un service ou un responsable.</p>`;
const hits=[];
for(const a of L.assets){
if([a.id,a.service,a.site,a.owner,a.platform,a.serial,a.ip].some(v=>String(v||'').toLowerCase().includes(s))){
hits.push({kind:'Actif',title:a.id+' · '+a.service,sub:a.platform+' · '+a.site+' · '+(a.owner||'Non affecté'),route:'asset/'+a.id});
}
}
for(const f of L.findings){
const c=catalog[f.key];
if([f.id,f.host,c.ref,c.name,c.cwe,f.ticket?.id].some(v=>String(v||'').toLowerCase().includes(s))){
hits.push({kind:'Résultat',title:f.id+' · '+f.host+' ('+priority(L,f)+')',sub:c.ref+' · '+status(L,f),route:'result/'+f.id});
}
}
for(const [k,c] of Object.entries(catalog)){
if([k,c.ref,c.name,c.pkg,c.cwe].some(v=>String(v||'').toLowerCase().includes(s))){
hits.push({kind:'Bulletin',title:c.ref+' · '+c.name,sub:c.pkg+' · CVSS '+(c.cvss??'N/A'),route:'bulletin/'+k});
}
}
if(!hits.length)return empty('Aucun résultat pour « '+q+' »','Essaie un autre terme.');
return `<ul class="vu-searchlist">${hits.slice(0,12).map(h=>`<li><button type="button" class="vu-searchitem" data-action="goSearch" data-value="${esc(h.route)}">${tag(h.kind,'blue')}<div><strong>${esc(h.title)}</strong>${small(h.sub)}</div></button></li>`).join('')}</ul>`;
}
function draw(){
const route=L.ui.route||'board';
const act=activeKey(route);
const m=metrics(L);
const navHtml=sections.map(sec=>{
const items=Object.entries(routes).filter(([,v])=>v[1]===sec);
return `<div class="vu-navgroup"><h4>${esc(sec)}</h4>${items.map(([k,[label,,ic]])=>{
let badge='';
if(k==='crisis'&&m.urgent)badge=`<span class="vu-badge vu-red">${m.urgent}</span>`;
else if(k==='queue'&&m.late)badge=`<span class="vu-badge vu-amber">${m.late}</span>`;
else if(k==='results'&&L.ui.selected.length)badge=`<span class="vu-badge vu-blue">${L.ui.selected.length}</span>`;
return `<button type="button" class="vu-navbtn ${act===k?'vu-active':''}" data-action="go" data-value="${k}">${icon(ic)}<span>${esc(label)}</span>${badge}</button>`;
}).join('')}</div>`;
}).join('');
let mainHtml='';
try{mainHtml=createView(L).render(route);}catch(e){mainHtml=info('Vue indisponible',e.message,'red');}
el.innerHTML=`<div class="vu-root ${navOpen?'vu-navopen':''}">
<header class="vu-top">
<div class="vu-brand"><button type="button" class="vu-btn vu-ghost vu-menubtn" data-action="menu" aria-label="Menu">${icon('menu')}</button><strong>Vigie Aurora</strong>${tag('Gestion des vulnérabilités','blue')}</div>
<div class="vu-clock">${button('Rechercher','openSearch','','ghost','search')}<span>${esc(date(L.now))}</span>${button('+2 h','tick2','','ghost','clock')}${button('+24 h','tick24','','ghost','clock')}</div>
</header>
<div class="vu-shell">
<nav class="vu-nav" aria-label="Navigation Vigie">${navHtml}</nav>
<main class="vu-main">${flash?`<div class="vu-flash ${flash.ok?'vu-green':'vu-red'}" role="status" aria-live="polite">${esc(flash.msg)}<button type="button" class="vu-btn vu-mini" data-action="dismissFlash" aria-label="Fermer">${icon('close')}</button></div>`:''}${mainHtml}</main>
</div>
${searchOpen?`<div class="vu-modalbg" data-action="closeSearch"><div class="vu-modal" role="dialog" aria-modal="true" aria-label="Recherche rapide Vigie" onclick="event.stopPropagation()"><header><h3>Recherche rapide dans Vigie</h3><button type="button" class="vu-btn vu-mini" data-action="closeSearch" aria-label="Fermer">${icon('close')}</button></header><div class="vu-modalbody"><input type="search" class="vu-searchinput" data-search="1" value="${esc(searchQuery)}" placeholder="Actif, dossier R101, CVE, CWE, responsable…" autofocus>${searchResults(searchQuery)}</div></div></div>`:''}
</div>`;
}
function go(route,push=true){
const clean=String(route||'board').replace(/^https?:\/\/[^/]+\/?/,'').replace(/^\/+/,'')||'board';
L.ui.route=clean;
navOpen=false;
if(push&&ctx.setUrl)ctx.setUrl('https://'+base+clean);
draw();
}
function run(fn,msg){
L.origin='Console';
try{
fn();
if(msg)notify(true,msg);
if(ctx.changed)ctx.changed();
draw();
}catch(e){
notify(false,e.message||String(e));
draw();
}
}
function onClick(ev){
const btn=ev.target.closest('[data-action]');
if(!btn)return;
const act=btn.getAttribute('data-action'),val=btn.getAttribute('data-value')||'';
if(act==='go'){go(val);return;}
if(act==='goSearch'){searchOpen=false;go(val);return;}
if(act==='openSearch'){searchOpen=true;draw();const inp=el.querySelector('[data-search]');if(inp)inp.focus();return;}
if(act==='closeSearch'){searchOpen=false;draw();return;}
if(act==='menu'){navOpen=!navOpen;draw();return;}
if(act==='dismissFlash'){flash=null;draw();return;}
if(act==='tick2'){run(()=>V.advance(L,2),'Horloge avancée de 2 heures.');return;}
if(act==='tick24'){run(()=>V.advance(L,24),'Horloge avancée de 24 heures.');return;}
if(act==='sort'){
const [k,idx]=val.split(':'),i=Number(idx),cur=L.ui.sort[k]||{};
L.ui.sort[k]={index:i,direction:cur.index===i?-cur.direction:1};
draw();return;
}
if(act==='page'){
const [k,p]=val.split(':');
L.ui.page=L.ui.page||{};L.ui.page[k]=Math.max(0,Number(p));
draw();return;
}
if(act==='size'){
L.ui.size=L.ui.size||{};L.ui.size[val]=L.ui.size[val]===50?15:50;
if(L.ui.page)L.ui.page[val]=0;
draw();return;
}
if(act==='quick'){L.ui.filters={priority:val};go('results');return;}
if(act==='reset'){L.ui.filters={};draw();return;}
if(act==='selectFiltered'){
const ids=V.filter(L,L.ui.filters).map(f=>f.id);
L.ui.selected=[...new Set([...L.ui.selected,...ids])];
draw();return;
}
if(act==='clearSelection'){L.ui.selected=[];draw();return;}
if(act==='batch'){go('batch');return;}
if(act==='saveView'){run(()=>V.saveView(L,'Vue '+(L.saved.length+1),L.ui.filters),'Vue enregistrée.');return;}
if(act==='loadView'){
const v=L.saved.find(x=>x.id===val);
if(v){L.ui.filters=V.clone(v.criteria);draw();}
return;
}
if(act==='forget'){run(()=>V.forget(L,val),'Vue supprimée.');return;}
if(act==='newReport'){run(()=>{const r=V.report(L,'Bilan '+date(L.now),'Parc');L.ui.route='report/'+r.id;if(ctx.setUrl)ctx.setUrl('https://'+base+L.ui.route);},'Rapport figé.');return;}
if(act==='setOnline'){run(()=>V.edit(L,val,{online:true}),val+' reconnecté.');return;}
if(act==='setCred'){run(()=>V.edit(L,val,{credential:true}),'Connecteur autorisé sur '+val+'.');return;}
if(act==='scanExt'){run(()=>V.scan(L,val,'Externe'),'Scan externe exécuté sur '+val+'.');return;}
if(act==='scanAuth'){run(()=>V.scan(L,val,'Authentifié'),'Scan authentifié exécuté sur '+val+'.');return;}
if(act==='updateIdx'){run(()=>V.update(L,val),'Index APT actualisé sur '+val+'.');return;}
if(act==='prepStandby'){run(()=>V.prepare(L,val,'standby'),'Bascule secours préparée sur '+val+'.');return;}
if(act==='prepBackup'){run(()=>V.prepare(L,val,'backup'),'Configuration sauvegardée sur '+val+'.');return;}
if(act==='prepIntegrity'){run(()=>V.prepare(L,val,'integrity'),'Empreinte vérifiée sur '+val+'.');return;}
if(act==='installPatch'){run(()=>V.install(L,val),'Correctif installé sur '+val+'.');return;}
if(act==='activatePatch'){run(()=>{const a=asset(L,val);V.activate(L,val,catalog[a.component].reload);},'Activation effectuée sur '+val+'.');return;}
if(act==='runTest'){run(()=>{const ok=V.test(L,val);if(!ok)throw new Error('Recette échouée : dépendance métier dégradée.');},'Recette métier validée sur '+val+'.');return;}
if(act==='reconcileAsset'){run(()=>V.reconcile(L,val),'Dépendance rétablie sur '+val+'.');return;}
if(act==='closeFinding'){run(()=>V.close(L,val),'Dossier '+val+' clos.');return;}
if(act==='verifyControl'){run(()=>V.verify(L,val),'Mesure compensatoire vérifiée sur '+val+'.');return;}
if(act==='approveException'){run(()=>V.approve(L,val),'Dérogation approuvée sur '+val+'.');return;}
if(act==='releaseZero'){run(()=>V.release(L),'Correctif éditeur publié pour le zero-day.');return;}
if(act==='togglePlan'){run(()=>V.togglePlan(L,val),'État de la planification mis à jour.');return;}
if(act==='deployRing'){run(()=>V.deploy(L,val),'Déploiement lancé sur l’anneau '+val+'.');return;}
if(act==='previewPolicy'){
const fEl=el.querySelector('form[data-form="settings"]');
if(fEl){
const fd=new FormData(fEl);
const cfg={fresh:fd.get('fresh'),epss:fd.get('epss'),P1:fd.get('P1'),P2:fd.get('P2'),P3:fd.get('P3'),P4:fd.get('P4')};
try{L.ui.policyDraft=cfg;L.ui.policyPreview=V.preview(L,cfg);notify(true,'Simulation d’impact calculée (aucune modification appliquée).');}
catch(e){notify(false,e.message);}
draw();
}
return;
}
}
function onChange(ev){
const pick=ev.target.closest('input[data-pick]');
if(!pick)return;
const id=pick.getAttribute('data-pick');
if(pick.checked){if(!L.ui.selected.includes(id))L.ui.selected.push(id);}
else L.ui.selected=L.ui.selected.filter(x=>x!==id);
draw();
}
function onSubmit(ev){
const fEl=ev.target.closest('form[data-form]');
if(!fEl)return;
ev.preventDefault();
const kind=fEl.getAttribute('data-form'),id=fEl.getAttribute('data-id')||'';
const fd=new FormData(fEl);
const val=k=>String(fd.get(k)??'');
if(kind==='filters'){
const next={};
for(const [k,v] of fd.entries())if(String(v).trim())next[k]=String(v).trim();
L.ui.filters=next;if(L.ui.page)L.ui.page={};
draw();return;
}
if(kind==='editAsset'){
run(()=>V.edit(L,id,{owner:val('owner'),criticality:Number(val('criticality')),exposure:val('exposure'),ring:val('ring'),channel:val('channel'),online:fd.has('online'),credential:fd.has('credential'),automatic:fd.has('automatic'),hold:fd.has('hold')}),'Fiche actif '+id+' mise à jour.');return;
}
if(kind==='rollbackAsset'){run(()=>V.rollback(L,id,val('reason')),'Restauration exécutée sur '+id+'.');return;}
if(kind==='ticket'){run(()=>V.ticket(L,id,val('owner'),val('reason')),'Ticket affecté pour '+id+'.');return;}
if(kind==='rate'){run(()=>V.rate(L,id,val('priority'),val('reason')),'Priorité enregistrée pour '+id+'.');return;}
if(kind==='dismiss'){run(()=>V.dismiss(L,id,val('reason')),'Dossier '+id+' classé faux positif.');return;}
if(kind==='control'){run(()=>V.control(L,id,val('type'),val('duration')),'Mesure compensatoire appliquée sur '+id+'.');return;}
if(kind==='exception'){run(()=>V.exception(L,id,val('duration'),val('reason')),'Demande de dérogation enregistrée pour '+id+'.');return;}
if(kind==='incident'){run(()=>V.incident(L,id,val('reason')),'Astreinte saisie pour '+id+'.');return;}
if(kind==='comment'){run(()=>V.record(L,id,val('body')),'Note ajoutée.');return;}
if(kind==='runScan'){run(()=>V.scan(L,val('host'),val('method')),'Contrôle exécuté.');return;}
if(kind==='createPlan'){run(()=>V.plan(L,val('title'),fd.getAll('hosts'),val('method'),val('delay'),val('period')),'Planification créée.');return;}
if(kind==='advanceSchedule'){run(()=>V.schedule(L,val('hours')),'Horloge avancée et plans exécutés.');return;}
if(kind==='createReport'){run(()=>{const r=V.report(L,val('title'),val('scope'));go('report/'+r.id);},'Rapport figé.');return;}
if(kind==='compareReports'){go('compare/'+val('left')+'/'+val('right'));return;}
if(kind==='signoff'){run(()=>V.signoff(L,id,val('owner'),val('comment')),'Revue indépendante signée.');return;}
if(kind==='settings'){run(()=>{V.configure(L,{fresh:val('fresh'),epss:val('epss'),P1:val('P1'),P2:val('P2'),P3:val('P3'),P4:val('P4')});L.ui.policyDraft=null;L.ui.policyPreview=null;},'Politique mise à jour.');return;}
if(kind==='cvssCalc'){
L.ui.cvss={av:val('av'),ac:val('ac'),at:val('at'),pr:val('pr'),ui:val('ui'),vc:val('vc'),vi:val('vi'),va:val('va'),sc:val('sc'),si:val('si'),sa:val('sa'),epss:val('epss'),kev:val('kev'),exp:val('exp'),crit:val('crit')};
draw();return;
}
if(kind==='watch'){run(()=>V.watch(L,val('service'),val('priority'),val('owner')),'Abonnement ajouté.');return;}
if(kind==='forecast'){L.ui.forecastHours=Number(val('hours'))||48;draw();return;}
if(kind==='runBatch'){run(()=>V.batch(L,L.ui.selected,val('operation'),{owner:val('owner'),priority:val('priority'),reason:val('reason')}),'Traitement groupé terminé.');return;}
}
function onInput(ev){
const sEl=ev.target.closest('input[data-search]');
if(!sEl)return;
searchQuery=sEl.value;
const listBox=el.querySelector('.vu-modalbody');
if(listBox){
const existing=listBox.querySelector('.vu-searchlist,.vu-empty,.vu-sub');
if(existing)existing.outerHTML=searchResults(searchQuery);
}
}
function onKey(ev){
if(ev.key==='Escape'){
if(searchOpen){searchOpen=false;draw();}
else if(navOpen){navOpen=false;draw();}
}
}
el.addEventListener('click',onClick);
el.addEventListener('change',onChange);
el.addEventListener('input',onInput);
el.addEventListener('submit',onSubmit);
el.addEventListener('keydown',onKey);
if(ctx.setUrl)ctx.setUrl('https://'+base+(L.ui.route||'board'));
draw();
return {
go:r=>go(r,false),
destroy:()=>{
el.removeEventListener('click',onClick);
el.removeEventListener('change',onChange);
el.removeEventListener('input',onInput);
el.removeEventListener('submit',onSubmit);
el.removeEventListener('keydown',onKey);
}
};
};
})(typeof window!=='undefined'?window:globalThis);
