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
audit:['Audit','Assurance','check'],reports:['Rapports','Assurance','reports'],reviews:['Revues','Assurance','tickets'],events:['Journal','Assurance','log'],settings:['Politique','Organisation','settings'],watch:['Abonnements','Organisation','clock'],guide:['Guide','Organisation','help']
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
return stack(lead('File de remédiation','Priorité retenue puis temps restant. Le geste proposé dépend des preuves et de la disponibilité du correctif.',jump('Tous les résultats','results')),queueTable(list,'queue'),panel('Répartition de la charge',grid(...[...new Set(list.map(x=>x.owner))].map(owner=>{const rows=list.filter(x=>x.owner===owner);return `<article class="vu-tile"><h4>${esc(owner)}</h4>${line('Dossiers',rows.length,list.length)}${line('Urgents',rows.filter(x=>x.priority==='P1').length,rows.length,'red')}</article>`}))))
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
return stack(lead('Résultats','Une ligne par couple actif et bulletin. Les preuves peuvent vieillir ou devenir caduques après intervention.',jump('Bulletins','feed')),filterForm(),batchTools(),tab('results',[
['Choix',selection],['Référence',f=>result(f.id)+small(f.host)],['Bulletin',f=>bulletin(f.key)+small(catalog[f.key].name)],['Priorité',f=>ptag(priority(L,f))+small(risk(L,f).points+' points')],['État',f=>stateTag(status(L,f))],['CVSS-B',f=>esc(catalog[f.key].cvss??'—'),f=>catalog[f.key].cvss??-1],['EPSS',f=>esc(epss(catalog[f.key])),f=>catalog[f.key].epss??-1],['KEV',f=>catalog[f.key].kev?tag('Oui','red'):'—'],['Délai',deadline,f=>due(L,f)],['Ticket',f=>esc(f.ticket?.id||'—')],['Preuve',proof]
],current(),'Aucun résultat. Retire un filtre pour élargir le périmètre.'))
}

