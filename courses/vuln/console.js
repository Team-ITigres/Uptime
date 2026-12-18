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
// Navigation calquée sur Tenable Vulnerability Management : les clés de route restent stables (progression sauvegardée).
const routes={
board:['Vue d’ensemble','Tableaux de bord','board'],analytics:['Tendances et indicateurs','Tableaux de bord','reports'],committee:['Synthèse comité DSI','Tableaux de bord','tickets'],forecast:['Projection','Tableaux de bord','clock'],
results:['Résultats','Explorer','results'],assets:['Actifs','Explorer','assets'],feed:['Vulnérabilités','Explorer','alert'],readiness:['Matrice de préparation','Explorer','plans'],cpe:['CPE et avis CERT-FR','Explorer','search'],
scans:['Analyses','Analyses','scans'],plans:['Créer une analyse','Analyses','plus'],
queue:['File de remédiation','Remédiation','check'],tickets:['Tickets','Remédiation','tickets'],exceptions:['Acceptations de risque','Remédiation','exceptions'],rings:['Anneaux Windows','Remédiation','rings'],crisis:['Urgences','Remédiation','alert'],patchbook:['Canaux de correctifs','Remédiation','plans'],playbooks:['Runbooks','Remédiation','check'],
reports:['Rapports','Rapports','reports'],reviews:['Revues 4 yeux','Rapports','tickets'],audit:['Audit de conformité','Rapports','check'],events:['Journal d’activité','Rapports','log'],
settings:['Politique SLA','Paramètres','settings'],watch:['Abonnements d’alerte','Paramètres','clock'],cvss:['Calculateur CVSS','Paramètres','reports'],standards:['Référentiels','Paramètres','help'],guide:['Guide opérateur','Paramètres','help']
};
const parents={asset:'assets',result:'results',bulletin:'feed',report:'reports',rule:'audit',compare:'reports',review:'reviews',batch:'results',plan:'scans',dossier:'reviews'};
const crumbs={asset:'Actif',result:'Résultat',bulletin:'Vulnérabilité',report:'Rapport',rule:'Règle',compare:'Comparaison',review:'Revue',batch:'Actions groupées',plan:'Analyse',dossier:'Dossier de preuve'};
const host_='cloud.tenable.com',base=host_+'/tio/app.html#/';
const button=(label,action,value='',style='',symbol='',disabled=false)=>`<button type="button" class="vu-btn ${style?'vu-'+style:''}" data-action="${esc(action)}" data-value="${esc(value)}" ${disabled?'disabled':''}>${symbol?icon(symbol):''}${esc(label)}</button>`;
const link=(text,path)=>button(text,'go',path,'link');
const jump=(text,path,symbol='next')=>button(text,'go',path,'ghost',symbol);
const action=(text,command,id='',symbol='')=>button(text,command,id,'primary',symbol);
const tag=(text,tone='neutral')=>`<span class="vu-tag vu-${tone}">${esc(text)}</span>`;
const ptag=p=>tag(p,({P1:'red',P2:'amber',P3:'blue',P4:'neutral'})[p]);
const sevClass={Critique:'crit',Élevée:'high',Moyenne:'med',Faible:'low',Info:'info'};
const sevTag=sev=>`<span class="vu-sev vu-sev-${sevClass[sev]||'info'}">${esc(sev)}</span>`;
const vprTag=v=>v==null?'<span class="vu-sub">—</span>':`<span class="vu-vpr vu-sev-${sevClass[V.vprLevel(v)]||'low'}">${esc(v.toFixed(1))}</span>`;
const pname=(t,r)=>`<span class="vu-pname">${link(t,r)}</span>`;
const sevOf=f=>V.severity(catalog[f.key]);
const sevRank=sev=>V.severities.indexOf(sev);
const tenState=(L,f)=>!open(L,f)?(status(L,f)==='Faux positif'?['Faux positif','neutral']:['Corrigé','green']):(L.now-f.detected<=24?['Nouveau','blue']:['Actif','blue']);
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
return `<div class="vu-tablebox">${tools}<div class="vu-scroll" tabindex="0" role="region" aria-label="Tableau ${esc(key)}"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>${!list.length?empty(emptyText):''}<footer>${small(list.length+' ligne(s) · page '+(page+1)+' sur '+pages)}${list.length>15?row(button(pageSize===15?'50 lignes':'15 lignes','size',key,'ghost'),button('Précédente','page',key+':'+(page-1),'ghost','back',page===0),button('Suivante','page',key+':'+(page+1),'ghost','next',page>=pages-1)):''}</footer></div>`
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
const openList=L.findings.filter(f=>open(L,f));
const bySev=V.severities.slice(0,4).map(sev=>[sev,openList.filter(f=>sevOf(f)===sev)]);
const top=Object.keys(catalog).map(k=>({k,c:catalog[k],n:openList.filter(f=>f.key===k).length})).filter(x=>x.n).sort((x,y)=>(y.c.plugin.vpr??10.5)-(x.c.plugin.vpr??10.5)).slice(0,6);
const kevOpen=openList.filter(f=>catalog[f.key].kev);
return stack(lead('Vue d’ensemble de la gestion des vulnérabilités','Tableau de bord par défaut · périmètre Aurora Sport · résultats actifs uniquement (les faux positifs et les résultats corrigés sont exclus).',row(jump('Projection','forecast','clock'),action('Figer un rapport','newReport','','reports'))),
`<div class="vu-sevtiles">${bySev.map(([sev,list])=>`<button type="button" class="vu-sevtile vu-sev-${sevClass[sev]}" data-action="quickSev" data-value="${esc(sev)}"><span>${esc(sev)}</span><strong>${list.length}</strong><small>${list.filter(f=>catalog[f.key].kev).length} au catalogue KEV</small></button>`).join('')}<div class="vu-sevtile vu-sev-total"><span>Couverture authentifiée</span><strong>${esc(percent(m.coverage))}</strong><small>${m.covered} sur ${m.total} actifs · MTTR ${esc(hours(m.mttr))}</small></div></div>`,
info('Exercice hors ligne','Les produits Aurora, les références LAB-2026-41xx et les ID de plugin 9901xx sont fictifs ; les vecteurs CVSS, la logique EPSS/KEV/VPR et les commandes du terminal sont réels. L’horloge de l’exercice avance à ta demande.'),
split(panel('Tendance des vulnérabilités ouvertes',trendChart(),tag(openList.length+' ouvertes','neutral')),
panel('Vulnérabilités les plus prioritaires (VPR)',tab('topVpr',[['VPR',x=>vprTag(x.c.plugin.vpr),x=>x.c.plugin.vpr??11],['Nom du plugin',x=>pname(x.c.plugin.title,'bulletin/'+x.k)+small(V.severity(x.c)+(x.c.kev?' · CISA KEV':''))],['Actifs',x=>esc(x.n),x=>x.n]],top,'Aucune vulnérabilité ouverte.'),jump('Vulnérabilités','feed'))),
split(panel('Couverture de l’analyse authentifiée',`<div class="vu-coverage">${donut(m.covered,m.total,'du parc')}<div>${services.map(g=>line(g.key,g.metrics.covered,g.metrics.total,'green')).join('')}</div></div>`,jump('Actifs','assets')),
panel('Délais de remédiation (SLA Aurora)',stack(...V.priorities.map(p=>{
const list=openList.filter(f=>priority(L,f)===p);
return `<div class="vu-priority">${ptag(p)}${bar(list.length,m.open,{P1:'red',P2:'amber',P3:'blue',P4:'neutral'}[p])}${button(list.length+' résultat(s)','quick',p,'link')}${small(hours(L.policies[p]))}</div>`
}),small('Le délai court depuis la première détection, même si le ticket est créé plus tard. '+m.late+' résultat(s) hors délai.')),jump('Politique SLA','settings'))),
panel('Prochaines actions de remédiation',queueTable(urgent,'first'),jump('File de remédiation','queue')),
split(panel('Exploitation connue (CISA KEV)',kevOpen.length?stack(...kevOpen.map(f=>`<div class="vu-item">${sevTag(sevOf(f))}${pname(catalog[f.key].plugin.title,'bulletin/'+f.key)}${small(f.host+' · échéance CISA '+(catalog[f.key].plugin.kevDue||'—'))}</div>`)):empty('Aucun résultat ouvert au catalogue KEV'),jump('Vulnérabilités','feed')),
panel('Activité récente',timeline(L.ev,4),jump('Journal d’activité','events'))))
}
function trendChart(){
const first=Math.min(...L.findings.map(f=>f.detected));
const from=first-6,to=Math.max(L.now,from+24),n=12,step=(to-from)/(n-1);
const pts=Array.from({length:n},(_,i)=>{const h=from+i*step;const list=V.openAt(L,h);return {h,by:V.severities.slice(0,4).map(sev=>list.filter(f=>sevOf(f)===sev).length)}});
const max=Math.max(4,...pts.map(p=>p.by.reduce((a,b)=>a+b,0)));
const W=520,H=190,x0=34,y0=160,bw=(W-x0-10)/n;
const cols=['crit','high','med','low'];
const bars=pts.map((p,i)=>{let y=y0;return p.by.map((v,k)=>{const h=v/max*(y0-14);y-=h;return v?`<rect class="vu-sevfill-${cols[k]}" x="${(x0+i*bw+3).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw-6).toFixed(1)}" height="${h.toFixed(1)}"><title>${esc(V.severities[k]+' : '+v)}</title></rect>`:''}).join('')}).join('');
const ticks=[0,Math.round(max/2),max].map(v=>`<line x1="${x0}" x2="${W-6}" y1="${(y0-v/max*(y0-14)).toFixed(1)}" y2="${(y0-v/max*(y0-14)).toFixed(1)}" class="vu-gridline"/><text x="${x0-6}" y="${(y0-v/max*(y0-14)+4).toFixed(1)}" text-anchor="end" class="vu-axis">${v}</text>`).join('');
const labels=[0,Math.floor(n/2),n-1].map(i=>`<text x="${(x0+i*bw+bw/2).toFixed(1)}" y="${y0+18}" text-anchor="middle" class="vu-axis">${esc(date(Math.round(pts[i].h)).slice(5,16))}</text>`).join('');
return `<svg class="vu-trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Résultats ouverts par gravité, de ${esc(date(Math.round(from)))} à ${esc(date(Math.round(to)))}">${ticks}${bars}${labels}</svg><div class="vu-legend">${cols.map((c,k)=>`<span><i class="vu-sevfill-${c}"></i>${esc(V.severities[k])}</span>`).join('')}</div>`;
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
const chips=Object.entries(f).filter(([,v])=>v).map(([k,v])=>tag(({query:'Texte',severity:'Gravité',priority:'Priorité',service:'Service',state:'État'}[k]||k)+' : '+v,'blue')).join('');
return `<section class="vu-filterbar" aria-label="Filtres">`+form('filters','',stack(`<div class="vu-filterrow">${input('query','Rechercher','' +(f.query||''),'','Actif, plugin, paquet, ticket…')}${select('severity','Gravité',V.severities.slice(0,4),f.severity,true)}${select('priority','Priorité Aurora',V.priorities,f.priority,true)}${select('service','Service',V.services,f.service,true)}${select('state','État du dossier',['À qualifier','Confirmé','Activation requise','À vérifier','Contenu','Dérogation','Faux positif','Clos'],f.state,true)}</div>`,
`<details ${Object.keys(f).filter(k=>!['query','severity','priority','service','state'].includes(k)).length?'open':''}><summary>Filtres avancés</summary>${grid(select('platform','Plateforme',V.platforms,f.platform,true),select('site','Site',optionsOf(L.assets,'site'),f.site,true),select('owner','Propriétaire',[...V.owners,'Non affecté'],f.owner,true),select('assigned','Ticket',['Aucun',...V.owners],f.assigned,true),select('ring','Anneau',V.rings,f.ring,true),select('channel','Canal',optionsOf(L.assets,'channel'),f.channel,true),select('exposure','Exposition',['Internet','Interne','Isolé'],f.exposure,true),select('time','Échéance',['En retard','Sous 24 h','Ouvert'],f.time,true),select('proof','Preuve authentifiée',['Fraîche','Absente','Périmée'],f.proof,true),select('signal','Signal de menace',['KEV','EPSS','Alerte éditeur'],f.signal,true))}</details>`),'Appliquer',row(button('Effacer les filtres','reset'),button('Enregistrer la vue','saveView'),button('Sélectionner les lignes filtrées','selectFiltered')))+
`<div class="vu-chips">${tag(current().length+' / '+L.findings.length+' résultats','neutral')}${chips}${L.saved.map(v=>`<span class="vu-saved">${button(v.title,'loadView',v.id,'link','search')}${button('Supprimer '+v.title,'forget',v.id,'mini','close')}</span>`).join('')}</div></section>`
}
const selection=f=>`<label class="vu-select"><input type="checkbox" aria-label="Sélectionner ${esc(f.id)}" data-pick="${f.id}" ${ui.selected.includes(f.id)?'checked':''}></label>`;
function batchTools(){
return row(tag(ui.selected.length+' sélection(s)','blue'),button('Actions groupées','batch','','primary','',!ui.selected.length),button('Vider la sélection','clearSelection'),ui.lastBatch?jump('Dernier lot','batch'):'')
}
function assets(){
return stack(lead('Actifs','Explorer › Actifs › Hôtes. Les filtres et la sélection sont communs avec la vue Résultats.',jump('Résultats','results')),filterForm(),batchTools(),tab('assets',[
['Choix',a=>selection(finding(L,a))],['Nom',a=>host(a.id)+small(a.serial)],['IPv4',a=>mono(a.ip)],['Système',a=>cell(a.platform,a.channel)],['Service',a=>cell(a.service,a.site)],['Responsable',a=>esc(a.owner)||tag('Non affecté','red')],['Criticité',a=>tag(a.criticality+'/4',a.criticality===4?'amber':'neutral'),a=>a.criticality],['Exposition',a=>esc(a.exposure)],['Gravité max.',a=>sevTag(sevOf(finding(L,a))),a=>sevRank(sevOf(finding(L,a)))],['Dernière analyse authentifiée',a=>proof(finding(L,a)),a=>a.authAt??-1e9],['Identifiants',a=>bool(a.credential,'Autorisés','Refusés')],['État',a=>bool(a.online,'En ligne','Hors ligne')]
],current().map(f=>asset(L,f.host)),'Aucun actif ne correspond à ces critères.'))
}
function results(){
const by=ui.groupBy||'none';
const list=current();
const groupTabs=`<div class="vu-seg" role="group" aria-label="Regrouper par">${small('Regrouper par')}${[['none','Aucun'],['plugin','Plugin'],['asset','Actif']].map(([k,l])=>`<button type="button" class="vu-segbtn ${by===k?'vu-on':''}" data-action="groupBy" data-value="${k}" aria-pressed="${by===k}">${esc(l)}</button>`).join('')}</div>`;
let body;
if(by==='plugin'){
const groups=Object.keys(catalog).map(k=>({k,c:catalog[k],rows:list.filter(f=>f.key===k)})).filter(g=>g.rows.length);
body=tab('resPlugin',[['Gravité',g=>sevTag(V.severity(g.c)),g=>sevRank(V.severity(g.c))],['Nom du plugin',g=>pname(g.c.plugin.title,'bulletin/'+g.k)+small('ID '+g.c.plugin.id+' · '+g.c.plugin.family)],['VPR',g=>vprTag(g.c.plugin.vpr),g=>g.c.plugin.vpr??-1],['KEV',g=>g.c.kev?tag('Oui','red'):'—'],['Actifs',g=>esc(g.rows.length),g=>g.rows.length],['Ouverts',g=>esc(g.rows.filter(f=>open(L,f)).length),g=>g.rows.filter(f=>open(L,f)).length]],groups,'Aucun plugin ne correspond aux filtres.');
}else if(by==='asset'){
const groups=L.assets.map(a=>({a,rows:list.filter(f=>f.host===a.id)})).filter(g=>g.rows.length);
body=tab('resAsset',[['Actif',g=>host(g.a.id)+small(g.a.ip)],['Système',g=>esc(g.a.platform)],['Critique',g=>esc(g.rows.filter(f=>sevOf(f)==='Critique'&&open(L,f)).length)],['Élevée',g=>esc(g.rows.filter(f=>sevOf(f)==='Élevée'&&open(L,f)).length)],['Moyenne',g=>esc(g.rows.filter(f=>sevOf(f)==='Moyenne'&&open(L,f)).length)],['Dernière analyse authentifiée',g=>esc(time(g.a.authAt)),g=>g.a.authAt??-1e9]],groups,'Aucun actif ne correspond aux filtres.');
}else{
body=tab('results',[
['Choix',selection],['Actif',f=>host(f.host)],['Gravité',f=>sevTag(sevOf(f)),f=>sevRank(sevOf(f))],['Nom du plugin',f=>pname(catalog[f.key].plugin.title,'result/'+f.id)+small(f.id+' · plugin '+catalog[f.key].plugin.id)],['VPR',f=>vprTag(catalog[f.key].plugin.vpr),f=>catalog[f.key].plugin.vpr??-1],['CVSSv3',f=>esc(catalog[f.key].plugin.cvss3??'—'),f=>catalog[f.key].plugin.cvss3??-1],['EPSS',f=>esc(epss(catalog[f.key])),f=>catalog[f.key].epss??-1],['KEV',f=>catalog[f.key].kev?tag('Oui','red'):'—'],['Statut',f=>{const [t,c]=tenState(L,f);return tag(t,c)}],['Dossier Aurora',f=>stateTag(status(L,f))+small(priority(L,f))],['Échéance',deadline,f=>due(L,f)],['Ticket',f=>esc(f.ticket?.id||'—')],['Preuve',proof]
],list,'Aucun résultat. Retire un filtre pour élargir le périmètre.');
}
return stack(lead('Résultats','Explorer › Résultats › Vulnérabilités. Une ligne par couple actif et plugin ; la priorité Aurora (P1 à P4) complète la gravité et le VPR.',row(jump('Vulnérabilités','feed'),jump('Matrice de préparation','readiness'))),
`<div class="vu-tabs" role="tablist" aria-label="Type de résultat"><button type="button" role="tab" class="vu-tabbtn vu-on" aria-selected="true">Vulnérabilités</button><button type="button" role="tab" class="vu-tabbtn" aria-selected="false" disabled title="Hors périmètre de l’exercice">Audits d’hôte</button><button type="button" role="tab" class="vu-tabbtn" aria-selected="false" disabled title="Hors périmètre de l’exercice">Applications web</button></div>`,
filterForm(),row(groupTabs,batchTools()),body,
info('États du dossier Aurora','« À qualifier » : aucune preuve authentifiée fraîche. « Confirmé » : la version vulnérable est prouvée. « Activation requise » : correctif installé mais pas encore chargé en mémoire. « À vérifier » : recette métier et nouvelle analyse authentifiée attendues avant clôture.','blue'))
}
function assetDetail(id){
const a=asset(L,id),f=finding(L,a),c=catalog[a.component];
const auditRows=V.audit(L,[f]);
const patchActions=[];
if(!a.online)patchActions.push(action('Reconnecter l’actif','setOnline',a.id,'refresh'));
if(!a.credential)patchActions.push(action('Autoriser les identifiants','setCred',a.id,'check'));
patchActions.push(button('Analyse sans identifiants','scanExt',a.id,'ghost','scans'));
patchActions.push(action('Analyse authentifiée','scanAuth',a.id,'scans'));
if(a.platform==='Linux')patchActions.push(button('Mettre à jour l’index APT','updateIdx',a.id,'ghost','refresh'));
if(a.platform==='Réseau'){
patchActions.push(button(a.standby?'Membre HA suspendu':'Suspendre le membre HA','prepStandby',a.id,a.standby?'ghost':'','check',a.standby));
patchActions.push(button(a.backup?'Configuration sauvegardée':'Sauvegarder la configuration','prepBackup',a.id,a.backup?'ghost':'','export',a.backup));
patchActions.push(button(a.integrity?'Image vérifiée':'Télécharger et vérifier l’image','prepIntegrity',a.id,a.integrity?'ghost':'','check',a.integrity));
}
if(a.installed!==c.fixed&&V.available(L,a))patchActions.push(action('Installer '+c.fixed,'installPatch',a.id,'plus'));
if(a.pending)patchActions.push(action(c.reload==='boot'?'Redémarrer l’actif':'Relancer le service','activatePatch',a.id,'refresh'));
if(a.active===c.fixed&&!a.pending)patchActions.push(action('Exécuter la recette','runTest',a.id,'check'));
if(!a.healthy)patchActions.push(action('Rétablir la dépendance','reconcileAsset',a.id,'refresh'));
const editForm=form('editAsset',a.id,stack(
grid(ownerField(a.owner,'owner','Responsable'),select('criticality','Criticité',[['1','1 — Faible'],['2','2 — Modérée'],['3','3 — Élevée'],['4','4 — Critique']],String(a.criticality)),select('exposure','Exposition',['Internet','Interne','Isolé'],a.exposure),select('ring','Anneau',V.rings,a.ring)),
grid(select('channel','Canal de correctif',V.channels[a.platform],a.channel),select('source','Source d’inventaire',['CMDB','Agent'],a.source)),
row(check('online','Actif en ligne','1',a.online),check('credential','Identifiants d’analyse autorisés','1',a.credential),check('automatic','Mises à jour automatiques','1',a.automatic),check('hold','Suspension de déploiement','1',a.hold))
),'Enregistrer');
const rollbackForm=a.revision>0&&a.installed===c.fixed?panel('Restauration d’urgence',form('rollbackAsset',a.id,area('reason','Motif du retour arrière','','Explique la régression constatée lors de la recette ou en production.'),'Restaurer '+c.old)):''
const [ts,tc]=tenState(L,f);
return stack(
`<header class="vu-lead vu-findhead"><div><h2 tabindex="-1">${esc(a.id)}</h2><p>${esc(a.ip+' · '+a.id.toLowerCase()+'.aurora.local · '+a.platform+' · '+a.site+' · n° '+a.serial)}</p><div class="vu-row">${tag('Service : '+a.service,'blue')}${tag('Criticité : '+a.criticality+'/4',a.criticality===4?'amber':'neutral')}${tag('Exposition : '+a.exposure,a.exposure==='Internet'?'red':'neutral')}${tag('Source : '+a.source,'neutral')}</div></div>${row(jump('Actifs','assets','back'),jump('Résultat '+f.id,'result/'+f.id))}</header>`,
`<div class="vu-detail"><div class="vu-stack">`,
panel('Vulnérabilités de l’actif',tab('assetVulns',[['Gravité',x=>sevTag(sevOf(x))],['Nom du plugin',x=>pname(catalog[x.key].plugin.title,'result/'+x.id)+small(x.id)],['VPR',x=>vprTag(catalog[x.key].plugin.vpr)],['Statut',x=>{const [t,k]=tenState(L,x);return tag(t,k)}],['Dossier',x=>stateTag(status(L,x))+small(priority(L,x))]],[f],'Aucune vulnérabilité.')),
panel('Actions',stack(row(...patchActions),small('Ces actions modifient le même état que les terminaux Linux, Windows et réseau.'))),
panel('Propriétés et gouvernance',editForm),
panel('Contrôles de conformité sur cet actif',tab('assetAudit',[['Code',r=>link(r.code,'rule/'+r.code)],['Famille',r=>esc(r.family)],['Exigence',r=>esc(r.title)],['Statut',r=>bool(r.pass,'Conforme','Écart')],['Détail',r=>esc(r.detail)]],auditRows,'Aucune règle applicable.')),
cliRunbook(a,c),
rollbackForm,
panel('Historique de l’actif',timeline(L.ev.filter(e=>e.host===a.id),12)),
`</div><aside class="vu-side">`,
panel('Informations sur l’actif',facts([['Nom',mono(a.id)],['IPv4',mono(a.ip)],['Système',esc(a.platform==='Windows'?(a.id.startsWith('SRV-')?'Windows Server 2025':'Windows 11 Entreprise 24H2'):a.platform==='Linux'?'Ubuntu 24.04 LTS':'AuroraGate OS')],['Composant suivi',mono(c.pkg)],['Version active',mono(a.active)+small('Installée : '+a.installed)],['En ligne',bool(a.online,'Oui','Non')],['Identifiants',bool(a.credential,'Autorisés','Refusés')],['Dernière analyse authentifiée',esc(time(a.authAt))],['Preuve',proof(f)],['Statut du résultat',tag(ts,tc)],['Recette',bool(V.tested(a),'Validée','À exécuter')]])),
panel('Correctif',facts([['Canal',esc(a.channel)],['Activation',esc(c.reload==='boot'?'Redémarrage complet':'Relance du service')],['Mises à jour automatiques',bool(a.automatic,'Activées','Désactivées')],['Anneau',esc(a.ring)],['Santé applicative',bool(a.healthy,'Opérationnelle','Dégradée')]])),
`</aside></div>`
);
}
function pluginSide(c){
const p=c.plugin;
const zeroOpen=c.key==='zero'&&!L.release;
return stack(panel('Détails du plugin',facts([['Gravité',sevTag(V.severity(c))],['ID',mono(p.id)],['Famille',esc(p.family)],['Type',esc(p.type==='local'?'Local (identifiants requis)':'Distant')],['Publication',esc(p.published)],['Correctif publié',esc(zeroOpen?'Aucun':p.patched||'Publié pendant l’exercice')]])),
panel('Informations sur le risque',facts([['Facteur de risque',esc(V.severity(c))],['Score de base CVSS v3.1',esc(p.cvss3??'Non publié')],['Vecteur CVSS v3.1',p.v3?mono(p.v3):'—'],['Score de base CVSS v4.0',esc(p.v4?c.cvss:'Non publié')],['Vecteur CVSS v4.0',p.v4?mono(p.v4):'—'],['EPSS (30 jours)',esc(epss(c))]])),
panel('Vulnerability Priority Rating',facts([['VPR',vprTag(p.vpr)],['Maturité du code d’exploitation',esc(p.maturity)],['Intensité de la menace',esc(p.intensity)],['Récence de la menace',esc(p.recency)],['Sources de la menace',esc(p.sources)]])),
panel('Références',facts([['Référence',mono(c.ref)+small('identifiant d’exercice')],['CWE',mono(c.cwe)],['CPE',mono(c.cpe)],['CISA KEV',c.kev?tag('Ajoutée le '+p.kevAdded,'red')+small('Échéance fédérale : '+p.kevDue):tag('Non listée','neutral')]])))
}
function resultDetail(id){
const f=get(L,id),a=asset(L,f.host),c=catalog[f.key],r=risk(L,f),st=status(L,f),p=c.plugin;
const actions=[];
if(V.repaired(L,f)&&f.closed==null)actions.push(action('Clore le dossier','closeFinding',f.id,'check'));
actions.push(jump('Actif '+a.id,'asset/'+a.id,'assets'));
actions.push(jump('Plugin '+p.id,'bulletin/'+f.key,'alert'));
actions.push(jump('Dossier de preuve','dossier/'+f.id,'tickets'));
const ticketForm=form('ticket',f.id,stack(ownerField(f.ticket?.owner||a.owner||'Quentin','owner','Responsable du ticket'),area('reason','Consigne d’intervention',f.ticket?.reason||'','Précise le périmètre, la fenêtre de maintenance et le test de validation.')),'Affecter le ticket');
const rateForm=form('rate',f.id,stack(select('priority','Priorité retenue',V.priorities,priority(L,f)),area('reason','Justification métier',f.rating?.reason||'','Explique pourquoi le contexte Aurora relève ou abaisse la priorité calculée.')),'Enregistrer la priorité');
const fpForm=form('dismiss',f.id,stack(info('Rétroportage ou faux positif','Un faux positif n’est recevable qu’avec une preuve authentifiée fraîche montrant la version corrigée active.','blue'),area('reason','Preuve du rétroportage ou du faux positif',f.fp?.reason||'','Cite la révision du paquet signé ou le relevé authentifié.')),'Classer faux positif');
const controlForm=form('control',f.id,stack(select('type','Mesure compensatoire',V.controls,f.control?.type||V.controls[0]),numeric('duration','Durée de validité (heures)',f.control?.until?Math.max(1,f.control.until-L.now):72,1,720,'La mesure doit ensuite être vérifiée pour contenir le risque.')),'Appliquer la mesure',f.control&&!f.control.verified?action('Vérifier l’efficacité','verifyControl',f.id,'check'):'');
const excForm=form('exception',f.id,stack(numeric('duration','Expiration de la règle (heures)',f.exception?.until?Math.max(1,f.exception.until-L.now):168,1,720,'Une acceptation de risque exige une mesure compensatoire vérifiée et l’approbation du DSI.'),area('reason','Commentaire de la règle',f.exception?.reason||'','Indique la contrainte métier et la date de remédiation définitive.')),'Demander l’acceptation',f.exception&&!f.exception.approved?action('Approuver (Karim)','approveException',f.id,'check'):'');
const incForm=f.key==='zero'?panel('Cellule de crise zero-day',f.incident?info('Astreinte saisie','Incident '+f.incident.id+' ouvert le '+time(f.incident.at)+' : '+f.incident.reason,'green'):form('incident',f.id,area('reason','Synthèse pour l’astreinte','','Décris l’exposition Internet, l’absence de correctif éditeur et la mesure de confinement.'),'Déclarer l’incident')):''
const commentForm=form('comment',f.id,area('body','Ajouter une note de suivi','','Consigne une observation, un échange métier ou un numéro de changement.',3),'Ajouter la note');
const [ts,tc]=tenState(L,f);
return stack(
`<header class="vu-lead vu-findhead"><div>${sevTag(V.severity(c))}<h2 tabindex="-1">${esc(p.title)}</h2><p>${esc(f.id+' · '+a.id+' ('+a.ip+') · première détection '+time(f.detected)+' · dernière observation '+time(f.evidence?.at??f.detected)+' · source : '+(f.signal==='Paquet'?'contrôle local authentifié':'bannière réseau'))}</p><div class="vu-row">${tag(ts,tc)}${stateTag(st)}${ptag(priority(L,f))}${c.kev?tag('CISA KEV','red'):''}</div></div>${row(...actions)}</header>`,
incForm,
`<div class="vu-detail"><div class="vu-stack">`,
panel('Description',stack(`<p><b>${esc(p.synopsis)}</b></p>`,`<p>${esc(c.advisory)}</p>`,`<p>${esc(c.impact)}</p>`)),
panel('Solution',`<p>${esc(p.solution)}</p>`),
panel('Sortie du plugin',`<pre class="vu-pre">${esc(V.output(L,f))}</pre>`,small(f.signal==='Paquet'?'Contrôle local':'Bannière')),
split(panel('Priorité Aurora et facteurs',stack(facts([['Priorité calculée',ptag(r.priority)+small(r.points+' points')],['Priorité retenue',ptag(priority(L,f))],['Échéance SLA',open(L,f)?tag(hours(due(L,f)-L.now),V.overdue(L,f)?'red':'neutral')+small(date(due(L,f))):tag('Soldé','green')],['Exposition',esc(a.exposure)],['Criticité de l’actif',esc(a.criticality+'/4')]]),tab('factors',[['Facteur',x=>esc(x.reason)],['Poids',x=>tag('+'+x.value,'blue'),x=>x.value]],r.factors,'Aucun facteur'))),
panel('Suivi de la remédiation',checklist([
{label:'Responsable identifié ('+(a.owner||'aucun')+')',pass:!!a.owner},
{label:'Preuve authentifiée fraîche',pass:V.evidence(L,f)},
{label:'Ticket affecté ('+(f.ticket?.id||'aucun')+')',pass:!!f.ticket},
{label:'Version corrigée active ('+c.fixed+')',pass:a.active===c.fixed&&!a.pending},
{label:'Recette métier validée',pass:V.tested(a)},
{label:'Dossier clos ou faux positif justifié',pass:!open(L,f)}
]))),
split(panel('Ticket de remédiation',ticketForm),panel('Arbitrage de priorité',rateForm)),
split(panel('Mesure compensatoire',controlForm),panel('Acceptation du risque',excForm)),
split(panel('Faux positif',fpForm),panel('Notes de suivi ('+f.comments.length+')',stack(f.comments.length?`<ul class="vu-notes">${f.comments.map(n=>`<li><b>${esc(n.author)}</b> <time>${esc(time(n.at))}</time><p>${esc(n.body)}</p></li>`).join('')}</ul>`:empty('Aucune note'),commentForm))),
`</div><aside class="vu-side">`,pluginSide(c),`</aside></div>`
);
}
function scans(){
const quickForm=form('runScan','',grid(select('host','Cible',L.assets.map(a=>[a.id,a.id+' ('+a.ip+')']),L.assets[0]?.id),select('method','Modèle',[['Authentifié','Audit des correctifs authentifié'],['Externe','Analyse réseau de base (sans identifiants)']],'Authentifié')),'Lancer');
const authRuns=L.runs.filter(r=>r.method==='Authentifié');
const okRuns=authRuns.filter(r=>r.success);
const last=p=>{const h=p.history[p.history.length-1];return h?time(h.at):'Jamais'};
const authCell=r=>r.method!=='Authentifié'?tag('Non authentifiée','neutral')+small('Plugin 19506 · Nessus Scan Information'):r.success?tag('Authentification réussie','green')+small('Plugin 117887 · OS Security Patch Assessment Available'):tag('Échec d’authentification','red')+small('Plugin 21745 · OS Security Patch Assessment Failed');
return stack(
lead('Analyses','Analyses › Analyses de gestion des vulnérabilités. Une analyse sans identifiants lit des bannières ; un audit authentifié lit les paquets, les KB et les versions réellement installés.',row(action('Créer une analyse','go','plans','plus'))),
stats(stat('Exécutions',L.runs.length,'Depuis le début de l’exercice'),stat('Audits authentifiés',authRuns.length,okRuns.length+' réussi(s)',okRuns.length===authRuns.length?'green':'amber'),stat('Identifiants refusés',L.assets.filter(a=>!a.credential).length,'Actifs sans compte d’analyse',L.assets.some(a=>!a.credential)?'red':'green'),stat('Fraîcheur maximale',hours(L.settings.fresh),'Au-delà, la preuve est périmée')),
panel('Analyses configurées',tab('scanList',[
['Nom',p=>link(p.title,'plan/'+p.id)+small(p.id)],['Modèle',p=>esc(p.method==='Authentifié'?'Audit des correctifs authentifié':'Analyse réseau de base')],['Planification',p=>esc(p.period?'Toutes les '+hours(p.period):'Une fois')+small('Prochaine : '+time(p.next))],['Dernière exécution',p=>esc(last(p))],['Cibles',p=>esc(p.hosts.length+' actif(s)')],['État',p=>p.active?tag('Planifiée','blue'):tag('Désactivée','neutral')],['Action',p=>button(p.active?'Désactiver':'Activer','togglePlan',p.id,'ghost')]
],L.plans,'Aucune analyse planifiée. Utilise « Créer une analyse ».')),
panel('Lancer une analyse ponctuelle',quickForm),
panel('Historique des exécutions',tab('runs',[
['ID',r=>mono(r.id)],['Début',r=>esc(time(r.at)),r=>r.at],['Cible',r=>host(r.host)],['Modèle',r=>esc(r.method==='Authentifié'?'Audit authentifié':'Réseau de base')],['État',r=>r.success?tag('Terminée','green'):tag('Terminée avec erreurs','amber')],['Authentification',authCell],['Version lue',r=>mono(r.version||'—')],['Détail',r=>esc(r.detail)]
],L.runs.slice().reverse(),'Aucune analyse exécutée pour le moment.')),
info('Compte d’analyse dédié','Linux : compte SSH à clé avec élévation sudo limitée à la lecture (dpkg-query, uname). Windows : compte de domaine membre du groupe Administrateurs local, accès WMI et registre distant. Réseau : compte API en lecture seule. Un échec d’authentification (plugin 21745) crée un angle mort et fait baisser la couverture.','blue')
);
}
function plans(){
const cred=a=>a.platform==='Linux'?'SSH · clé publique · svc-tenable (sudo)':a.platform==='Windows'?'Windows · AURORA\\svc-tenable':'API constructeur · lecture seule';
const createForm=form('createPlan','',stack(
`<ol class="vu-wizard" aria-label="Étapes"><li class="vu-on">1. Modèle</li><li class="vu-on">2. Paramètres</li><li class="vu-on">3. Identifiants</li><li class="vu-on">4. Planification</li></ol>`,
`<fieldset class="vu-templates"><legend>1. Choisir un modèle d’analyse</legend>${[['Authentifié','Audit des correctifs authentifié','Se connecte à chaque cible avec les identifiants fournis pour lister paquets, KB et versions actives.'],['Externe','Analyse réseau de base','Découverte des ports et lecture des bannières, sans identifiants. Vue d’un attaquant, risque de faux positifs.']].map(([v,t,d],i)=>`<label class="vu-template"><input type="radio" name="method" value="${v}" ${i===0?'checked':''}><span><b>${esc(t)}</b>${small(d)}</span></label>`).join('')}</fieldset>`,
`<fieldset class="vu-checks"><legend>2. Paramètres — Général</legend>${grid(input('title','Nom','','Ex. Audit quotidien Billetterie','Audit authentifié quotidien'))}<p class="vu-sub">Cibles</p>${L.assets.map(a=>check('hosts',a.id+' · '+a.ip+' ('+a.service+')',a.id,a.service==='Billetterie')).join('')}</fieldset>`,
`<fieldset class="vu-checks"><legend>3. Identifiants</legend>${tab('creds',[['Cible',a=>esc(a.id)],['Type',a=>esc(cred(a))],['État',a=>a.credential?tag('Autorisé','green'):tag('Refusé par l’actif','red')]],L.assets,'Aucun actif.')}</fieldset>`,
`<fieldset class="vu-checks"><legend>4. Planification</legend>${grid(numeric('delay','Première exécution dans (h)',12,1,720),numeric('period','Fréquence (h, 0 = une seule fois)',24,0,720))}</fieldset>`
),'Enregistrer');
const advForm=form('advanceSchedule','',grid(numeric('hours','Avancer l’horloge de (heures)',24,1,720,'Exécute les analyses planifiées arrivant à échéance.')),'Exécuter la fenêtre');
return stack(
lead('Créer une analyse','Analyses › Créer une analyse. Planifie un audit authentifié pour que les preuves ne dépassent jamais '+hours(L.settings.fresh)+'.',jump('Analyses','scans','back')),
panel('Nouvelle analyse',createForm),
panel('Horloge de l’exercice',stack(info('Heure actuelle : '+date(L.now),'Avancer le temps déclenche les analyses planifiées, fait vieillir les preuves et rapproche les échéances SLA.','blue'),advForm))
);
}
function planDetail(id){
const p=L.plans.find(x=>x.id===id);
if(!p)return empty('Analyse introuvable');
return stack(
lead(p.title,p.id+' · '+(p.method==='Authentifié'?'Audit des correctifs authentifié':'Analyse réseau de base')+' · prochaine exécution : '+time(p.next),row(jump('Analyses','scans','back'),button(p.active?'Désactiver':'Activer','togglePlan',p.id,'primary'))),
panel('Cibles',row(...p.hosts.map(h=>host(h)))),
panel('Historique de l’analyse',tab('planHist',[['Date',h=>esc(time(h.at)),h=>h.at],['Exécutions',h=>esc(h.runs.join(', '))],['Réussies',h=>esc(h.good+' / '+h.runs.length)]],p.history,'Aucune exécution pour le moment.'))
);
}
function feed(){
const items=Object.entries(catalog).map(([key,c])=>({key,c,affected:L.findings.filter(f=>f.key===key&&open(L,f)).length,total:L.findings.filter(f=>f.key===key).length}));
const kevItems=items.filter(i=>i.c.kev).length;
return stack(
lead('Vulnérabilités','Explorer › Résultats regroupés par plugin. Ne trie jamais par le seul CVSS : croise VPR, EPSS, présence au catalogue KEV et contexte de l’actif.',row(jump('Calculateur CVSS','cvss'),jump('CPE et avis CERT-FR','cpe'),jump('Abonnements d’alerte','watch','clock'))),
stats(stat('Plugins détectés',items.length,'Sur le périmètre Aurora'),stat('Catalogue CISA KEV',kevItems,'Exploitation active confirmée',kevItems?'red':'green'),stat('Zero-day suivi',L.release?'Corrigé':'Sans correctif','Alerte éditeur aurora-sync',L.release?'green':'amber'),stat('Résultats ouverts',items.reduce((a,i)=>a+i.affected,0),'Toutes gravités')),
tab('feed',[
['Gravité',i=>sevTag(V.severity(i.c)),i=>sevRank(V.severity(i.c))],['Nom du plugin',i=>pname(i.c.plugin.title,'bulletin/'+i.key)+small('ID '+i.c.plugin.id+' · '+i.c.plugin.family)],['VPR',i=>vprTag(i.c.plugin.vpr),i=>i.c.plugin.vpr??-1],['CVSSv3',i=>esc(i.c.plugin.cvss3??'—'),i=>i.c.plugin.cvss3??-1],['CVSSv4',i=>esc(i.c.plugin.v4?i.c.cvss:'—'),i=>i.c.plugin.v4?i.c.cvss:-1],['EPSS',i=>esc(epss(i.c)),i=>i.c.epss??-1],['KEV',i=>i.c.kev?tag('Oui','red'):'—'],['Correctif',i=>i.key==='zero'&&!L.release?tag('Indisponible','red'):mono(i.c.fixed)],['Actifs ouverts',i=>tag(i.affected+' / '+i.total,i.affected?'amber':'green'),i=>i.affected]
],items,'Aucune vulnérabilité.'),
info('Lire la priorité, pas seulement la gravité','Un CVSS v3.1 de 9,8 indique une gravité technique maximale, pas une urgence. Le VPR de Tenable et l’EPSS de FIRST estiment la menace réelle ; le catalogue KEV de la CISA confirme une exploitation active. La priorité Aurora ajoute l’exposition et la criticité métier.','blue')
);
}
function bulletinDetail(key){
const c=catalog[key];
if(!c)return empty('Vulnérabilité introuvable');
const related=L.findings.filter(f=>f.key===key),p=c.plugin;
return stack(
`<header class="vu-lead vu-findhead"><div>${sevTag(V.severity(c))}<h2 tabindex="-1">${esc(p.title)}</h2><p>${esc('Plugin '+p.id+' · '+p.family+' · '+c.ref+' · '+c.cwe)}</p></div>${row(jump('Vulnérabilités','feed','back'),key==='zero'&&!L.release?action('Simuler la publication du correctif','releaseZero','','refresh'):'')}</header>`,
`<div class="vu-detail"><div class="vu-stack">`,
panel('Synthèse',`<p><b>${esc(p.synopsis)}</b></p><p>${esc(c.advisory)}</p>`),
panel('Solution',stack(`<p>${esc(p.solution)}</p>`,`<h4>Plan de repli</h4><p>${esc(c.fallback)}</p>`,`<h4>Recette attendue</h4><p>${esc(c.test)}</p>`)),
panel('Actifs affectés ('+related.length+')',tab('bulAssets',[['Actif',f=>host(f.host)],['Résultat',f=>result(f.id)],['Statut',f=>{const [t,k]=tenState(L,f);return tag(t,k)}],['Priorité',f=>ptag(priority(L,f))],['Dossier',f=>stateTag(status(L,f))],['Version active',f=>mono(asset(L,f.host).active)]],related,'Aucun actif concerné.')),
`</div><aside class="vu-side">`,pluginSide(c),`</aside></div>`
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
const ruleState=f=>{if(!f.exception)return tag('Aucune règle','neutral');if(!f.exception.approved)return tag('En attente d’approbation','amber');return f.exception.until<L.now?tag('Expirée','red'):tag('Active','green')};
return stack(
lead('Acceptations de risque','Remédiation › Règles d’acceptation et mesures compensatoires. Une règle d’acceptation masque un résultat jusqu’à son échéance ; elle ne corrige rien.',jump('Résultats','results')),
info('Règle de gouvernance Aurora','1) Appliquer une mesure compensatoire. 2) Vérifier son efficacité. 3) Demander une acceptation bornée dans le temps. 4) Obtenir l’approbation de Karim (DSI). À l’échéance, ou si la mesure n’est plus vérifiée, le résultat redevient actif et le compteur SLA reprend.','blue'),
tab('exceptions',[
['Règle',f=>mono('ACC-'+f.id)],['Action',f=>esc(f.exception?'Accepter':'—')],['Plugin',f=>pname(catalog[f.key].plugin.title,'result/'+f.id)+small('ID '+catalog[f.key].plugin.id)],['Cible',f=>host(f.host)],['Expire le',f=>esc(f.exception?time(f.exception.until):'—'),f=>f.exception?.until??1e9],['Mesure compensatoire',f=>f.control?esc(f.control.type)+small('jusqu’au '+time(f.control.until)):'Aucune'],['Vérifiée',f=>f.control?bool(f.control.verified,'Oui','À vérifier'):'—'],['État',ruleState],['Commentaire',f=>esc(f.exception?f.exception.reason.slice(0,60):'—')],['Action requise',f=>f.control&&!f.control.verified?action('Vérifier','verifyControl',f.id,'check'):f.exception&&!f.exception.approved?action('Approuver','approveException',f.id,'check'):link('Ouvrir','result/'+f.id)]
],list,'Aucune règle d’acceptation ni mesure compensatoire. Elles se créent depuis la fiche d’un résultat.')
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
lead('Cellule de crise et zero-day','Gestion des vulnérabilités sans correctif éditeur et des urgences P1 (SLA '+hours(L.policies.P1)+').',!L.release?action('Simuler la publication du correctif','releaseZero','','refresh'):tag('Correctif éditeur publié','green')),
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
lead('Journal d’activité','Rapports › Journal. Trace horodatée commune à la console et aux terminaux Linux, Windows et réseau.',jump('Vue d’ensemble','board')),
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
lead('Politique SLA et seuils','Définit les délais de remédiation par priorité, la durée de fraîcheur des scans authentifiés et le seuil EPSS.',jump('Vue d’ensemble','board')),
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
lead('Abonnements d’alerte','Notifie automatiquement les responsables lorsqu’un résultat ouvert atteint un seuil de priorité sur leur périmètre.',jump('Vulnérabilités','feed')),
split(panel('Nouvel abonnement',addForm),panel('Abonnements actifs ('+L.subscriptions.length+')',tab('subs',[['ID',s=>mono(s.id)],['Service',s=>esc(s.service)],['Seuil',s=>ptag(s.priority)],['Destinataire',s=>esc(s.owner)]],L.subscriptions,'Aucun abonnement.'))),
panel('Alertes générées ('+notes.length+')',tab('notes',[['Abonnement',n=>mono(n.subscription)],['Destinataire',n=>esc(n.owner)],['Service',n=>esc(n.service)],['Dossier',n=>result(n.finding)],['Priorité',n=>ptag(n.priority)],['Solde',n=>hours(n.remaining),n=>n.remaining]],notes,'Aucune alerte active.'))
);
}
function cliRunbook(a,c){
const cmds=a.platform==='Linux'?[
['Vérifier la version installée','dpkg-query -W -f=\'${Package} ${Version}\\n\' '+c.pkg],
['Mettre à jour l’index','sudo apt-get update'],
['Installer la révision','sudo apt-get install --only-upgrade '+c.pkg],
['Repérer ce qui doit redémarrer','sudo needrestart -r l'],
['Activer la révision',c.reload==='boot'?'sudo reboot':'sudo systemctl restart '+c.pkg],
['Analyse authentifiée','vigie-cli scan --auth '+a.id]
]:a.platform==='Windows'?[
['Vérifier les correctifs','Get-HotFix -Id '+c.pkg],
['Lister les mises à jour','Get-WindowsUpdate'],
['Installer la mise à jour','Install-WindowsUpdate -KBArticleID '+c.pkg+' -AcceptAll'],
['Redémarrer l’hôte','Restart-Computer'],
['Analyse authentifiée','vigie-cli scan --auth '+a.id]
]:[
['Vérifier la version active','show system info'],
['Suspendre le membre HA local','request high-availability state suspend'],
['Sauvegarder la configuration','save config to backup-'+a.id+'.xml'],
['Télécharger et vérifier l’image','request system software download version '+c.fixed],
['Installer puis redémarrer','request system software install version '+c.fixed+' ; request restart system']
];
return panel('Équivalent au terminal ('+a.platform+')',`<div class="vu-runbook">${cmds.map(([lbl,cmd])=>`<div class="vu-cmdrow"><span>${esc(lbl)}</span><code>${esc(cmd)}</code></div>`).join('')}</div>`);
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
'Activer les correctifs automatiques de sécurité : sudo dpkg-reconfigure -plow unattended-upgrades.',
'Exécuter la recette métier (vigie-cli test <hôte>), relancer une analyse authentifiée (vigie-cli scan --auth <hôte>), puis clore le dossier.'
]
},
{
title:'Runbook 2 — Anneaux Windows (Intune / Autopatch / WSUS)',
target:'adm-ql01 (Pilote), caisse01 (Limité), vente01 / borne07 / SRV-NPS01 (Général)',
steps:[
'Vérifier les prérequis d’inventaire : chaque poste de l’anneau doit être en ligne, sans suspension (hold) et rattaché à un responsable CMDB.',
'Déployer l’anneau Pilote (adm-ql01), redémarrer (Restart-Computer), exécuter la recette (vigie-cli test adm-ql01) et relancer une analyse authentifiée.',
'Respecter la fenêtre d’observation de 2 heures sans incident avant d’ouvrir l’anneau Limité (caisse01).',
'Valider l’anneau Limité (installation, redémarrage, recette, scan authentifié, 2 h d’observation).',
'Déployer l’anneau Général (vente01, borne07, SRV-NPS01) et vérifier l’activation sur chaque serveur critique.'
]
},
{
title:'Runbook 3 — Firmware réseau sans coupure (HA Active-Passive)',
target:'gw-boutique (Passerelle boutique exposée Internet)',
steps:[
'Vérifier l’état de la paire haute disponibilité : show high-availability state et show system info.',
'Basculer le trafic sur le membre pair : request high-availability state suspend.',
'Sauvegarder la configuration active : save config to <fichier>.xml, puis l’exporter hors de l’équipement.',
'Télécharger l’image : request system software download version <X> (signature et empreinte SHA-256 contrôlées).',
'Installer et redémarrer : request system software install version <X>, puis request restart system.',
'Exécuter la recette réseau (ping host, vigie-cli test), relancer une analyse authentifiée et clore le dossier.'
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
['CVE (Common Vulnerabilities and Exposures)','Identifiant international unique (ex. CVE-2021-44228, Log4Shell) attribué par une CNA (CVE Numbering Authority) coordonnée par MITRE. Permet aux équipes systèmes, SOC, éditeurs et auditeurs de désigner sans ambiguïté la même faille de sécurité.'],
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
lead('Référentiels, normes et glossaire 2026','Synthèse opérationnelle des standards utilisés dans la console et en audit de sécurité.',jump('Guide opérateur','guide')),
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
lead('Guide opérateur','Référentiel méthodologique complet de gestion des vulnérabilités et correctifs chez Aurora Sport.',jump('Vue d’ensemble','board')),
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
const v=Object.assign({av:'N',ac:'L',pr:'N',ui:'N',s:'U',c:'H',i:'H',a:'H',epss:45,kev:'1',exp:'Internet',crit:'4'},ui.cvss||{});
// Formule officielle CVSS v3.1 (FIRST, spécification section 7).
const W={av:{N:0.85,A:0.62,L:0.55,P:0.2},ac:{L:0.77,H:0.44},ui:{N:0.85,R:0.62},cia:{H:0.56,L:0.22,N:0}};
const pr=v.s==='C'?{N:0.85,L:0.68,H:0.5}:{N:0.85,L:0.62,H:0.27};
const roundup=x=>{const n=Math.round(x*100000);return n%10000===0?n/100000:(Math.floor(n/10000)+1)/10};
const iss=1-(1-W.cia[v.c])*(1-W.cia[v.i])*(1-W.cia[v.a]);
const impact=v.s==='U'?6.42*iss:7.52*(iss-0.029)-3.25*Math.pow(iss-0.02,15);
const exploit=8.22*W.av[v.av]*W.ac[v.ac]*pr[v.pr]*W.ui[v.ui];
const baseScore=impact<=0?0:roundup(Math.min((v.s==='U'?1:1.08)*(impact+exploit),10));
const sev=baseScore>=9?'Critique':baseScore>=7?'Élevée':baseScore>=4?'Moyenne':baseScore>0?'Faible':'Aucune';
const vector=`CVSS:3.1/AV:${v.av}/AC:${v.ac}/PR:${v.pr}/UI:${v.ui}/S:${v.s}/C:${v.c}/I:${v.i}/A:${v.a}`;
const pts=Math.round(2*baseScore)+(v.kev==='1'?25:0)+(Number(v.epss)>=L.settings.epss?10:0)+({Internet:25,Interne:10,Isolé:0}[v.exp]||0)+Number(v.crit)*10;
const prio=pts>=90?'P1':pts>=60?'P2':pts>=35?'P3':'P4';
const lvl=[['H','Élevé (H)'],['L','Faible (L)'],['N','Aucun (N)']];
const calcForm=form('cvssCalc','',stack(
`<fieldset class="vu-checks"><legend>Métriques d’exploitabilité</legend>${grid(
select('av','Vecteur d’attaque (AV)',[['N','Réseau (N)'],['A','Adjacent (A)'],['L','Local (L)'],['P','Physique (P)']],v.av),
select('ac','Complexité d’attaque (AC)',[['L','Faible (L)'],['H','Élevée (H)']],v.ac),
select('pr','Privilèges requis (PR)',[['N','Aucun (N)'],['L','Faibles (L)'],['H','Élevés (H)']],v.pr),
select('ui','Interaction utilisateur (UI)',[['N','Aucune (N)'],['R','Requise (R)']],v.ui),
select('s','Portée (S)',[['U','Inchangée (U)'],['C','Modifiée (C)']],v.s))}</fieldset>`,
`<fieldset class="vu-checks"><legend>Métriques d’impact</legend>${grid(
select('c','Confidentialité (C)',lvl,v.c),select('i','Intégrité (I)',lvl,v.i),select('a','Disponibilité (A)',lvl,v.a))}</fieldset>`,
`<fieldset class="vu-checks"><legend>Contexte Aurora (hors CVSS)</legend>${grid(
numeric('epss','EPSS à 30 jours (%)',v.epss,0,100),
select('kev','Catalogue CISA KEV',[['1','Oui — exploitation active'],['0','Non listée']],v.kev),
select('exp','Exposition',[['Internet','Internet'],['Interne','Interne'],['Isolé','Isolé']],v.exp),
select('crit','Criticité métier',[['4','4 — Critique'],['3','3 — Élevée'],['2','2 — Modérée'],['1','1 — Faible']],v.crit))}</fieldset>`
),'Calculer');
return stack(
lead('Calculateur CVSS v3.1 et priorité Aurora','Paramètres › Calculateur. Le score de base mesure la gravité technique ; la priorité Aurora reprend la grille de la console (criticité, exposition, EPSS, KEV).',jump('Vulnérabilités','feed')),
stats(stat('Score de base CVSS v3.1',baseScore.toFixed(1),sev,baseScore>=9?'red':baseScore>=7?'amber':'blue'),stat('Sous-score d’impact',impact<=0?'0.0':roundup(impact).toFixed(1),'ISS '+iss.toFixed(4)),stat('Sous-score d’exploitabilité',roundup(exploit).toFixed(1),'8,22 × AV × AC × PR × UI'),stat('Priorité Aurora',prio,pts+' points · SLA '+hours(L.policies[prio]),prio==='P1'?'red':prio==='P2'?'amber':'blue')),
info('Vecteur',vector,'blue'),
panel('Métriques de base',calcForm),
info('Et CVSS v4.0 ?','CVSS v4.0 (FIRST, 2023) remplace la portée par des impacts séparés sur le système vulnérable (VC/VI/VA) et sur les systèmes subséquents (SC/SI/SA), et ajoute les prérequis d’attaque (AT). Son score se calcule par une table de macro-vecteurs publiée par FIRST : utilise le calculateur officiel, ne l’estime jamais « à la main ». Exemple : AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N vaut 9,3.','neutral')
);
}
function cpeView(){
const cpeOf=(a,c)=>{
const part=a.platform==='Linux'?'a':'o';
const vendor=a.platform==='Windows'?'microsoft':a.platform==='Réseau'?'aurora_lab':'aurora_lab';
const prod=a.platform==='Windows'?(a.id.startsWith('SRV-')?'windows_server_2025':'windows_11_24h2'):a.platform==='Réseau'?'auroragate_os':c.pkg.replace(/[^a-z0-9_]/gi,'_').toLowerCase();
return `cpe:2.3:${part}:${vendor}:${prod}:${a.active}:*:*:*:*:*:*:*`;
};
const rows=L.assets.map(a=>{
const f=finding(L,a),c=catalog[a.component];
return {a,f,c,cpe:cpeOf(a,c),certfr:'LAB-AVI-'+String(410+L.assets.indexOf(a)*7).padStart(4,'0'),backport:a.platform==='Linux'&&a.active===c.fixed&&f.signal==='Bannière'};
});
return stack(
lead('CPE 2.3 et avis CERT-FR','Explorer › Correspondance entre les composants déployés chez Aurora (CPE 2.3), les avis de sécurité et les faux positifs liés aux bannières. Les numéros d’avis LAB-AVI sont fictifs ; les vrais avis CERT-FR sont numérotés CERTFR-AAAA-AVI-NNNN et CERTFR-AAAA-ALE-NNN.',jump('Vulnérabilités','feed')),
info('Comment un scanner relie un actif à une CVE','1) Le scanner identifie le composant et sa version pour construire un identifiant CPE 2.3 (ex. cpe:2.3:a:aurora_lab:aurora_web:3.4.1-1). 2) Il interroge la base NVD/CVE sur cette plage de versions. 3) En scan externe, la bannière masque souvent les rétroportages de distribution Linux (ex. -2 ou -5), créant des faux positifs qu’un scan authentifié élimine.','blue'),
stats(
stat('CPE suivis',rows.length,'Un composant clé par actif'),
stat('Avis ouverts',rows.filter(r=>open(L,r.f)).length,'Dossiers ouverts',rows.some(r=>open(L,r.f))?'amber':'green'),
stat('Bannières non vérifiées',rows.filter(r=>!V.evidence(L,r.f)).length,'Preuve locale manquante',rows.some(r=>!V.evidence(L,r.f))?'red':'green'),
stat('Rétroportages suspects',rows.filter(r=>r.backport).length,'À confirmer par scan auth.')
),
tab('cpeTable',[
['Actif',r=>host(r.a.id)+small(r.a.platform)],
['CPE 2.3 actif',r=>mono(r.cpe)],
['Avis (exercice)',r=>mono(r.certfr)+small(r.c.cwe)],
['Source',r=>tag(r.f.signal,r.f.signal==='Paquet'?'green':'amber')],
['État',r=>stateTag(status(L,r.f))],
['Action',r=>link('Vérifier','asset/'+r.a.id)]
],rows,'Aucun CPE.'),
panel('Anatomie d’un identifiant CPE 2.3',facts([
['cpe:2.3','Version de la spécification Common Platform Enumeration (NIST).'],
['Part (a / o / h)','a = application, o = système d’exploitation (y compris le système d’un équipement réseau), h = matériel.'],
['Vendor & Product','Éditeur et nom normalisé du composant (ex. microsoft:windows_11_24h2, aurora_lab:aurora_web).'],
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
const sections=['Tableaux de bord','Explorer','Analyses','Remédiation','Rapports','Paramètres'];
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
if(!s)return `<p class="vu-sub">Saisis un nom d’hôte (ex. web01, sync01), un résultat (R101), un ID de plugin (990101), une référence LAB, un service ou un responsable.</p>`;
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
if([k,c.ref,c.name,c.pkg,c.cwe,c.plugin.id,c.plugin.title].some(v=>String(v||'').toLowerCase().includes(s))){
hits.push({kind:'Plugin',title:c.plugin.id+' · '+c.plugin.title,sub:c.ref+' · '+V.severity(c)+' · VPR '+(c.plugin.vpr??'—'),route:'bulletin/'+k});
}
}
if(!hits.length)return empty('Aucun résultat pour « '+q+' »','Essaie un autre terme.');
return `<ul class="vu-searchlist">${hits.slice(0,12).map(h=>`<li><button type="button" class="vu-searchitem" data-action="goSearch" data-value="${esc(h.route)}">${tag(h.kind,'blue')}<div><strong>${esc(h.title)}</strong>${small(h.sub)}</div></button></li>`).join('')}</ul>`;
}
function draw(){
const route=L.ui.route||'board';
const act=activeKey(route);
const m=metrics(L);
const notes=V.notices(L);
const navHtml=sections.map(sec=>{
const items=Object.entries(routes).filter(([,v])=>v[1]===sec);
return `<div class="vu-navgroup"><h4>${esc(sec)}</h4>${items.map(([k,[label,,ic]])=>{
let badge='';
if(k==='crisis'&&m.urgent)badge=`<span class="vu-badge vu-red">${m.urgent}</span>`;
else if(k==='queue'&&m.late)badge=`<span class="vu-badge vu-amber">${m.late}</span>`;
else if(k==='results'&&L.ui.selected.length)badge=`<span class="vu-badge vu-blue">${L.ui.selected.length}</span>`;
return `<button type="button" class="vu-navbtn ${act===k?'vu-active':''}" data-action="go" data-value="${k}" ${act===k?'aria-current="page"':''}>${icon(ic)}<span>${esc(label)}</span>${badge}</button>`;
}).join('')}</div>`;
}).join('');
const parts=String(route).split('/');
const headKey=parents[parts[0]]?parents[parts[0]]:(routes[parts[0]]?parts[0]:'board');
const r=routes[headKey];
const trail=[r[1],`<button type="button" class="vu-crumb" data-action="go" data-value="${headKey}">${esc(r[0])}</button>`];
if(parents[parts[0]])trail.push(esc((crumbs[parts[0]]||'')+(parts[1]?' '+parts.slice(1).join(' → '):'')));
let mainHtml='';
try{mainHtml=createView(L).render(route);}catch(e){mainHtml=info('Vue indisponible',e.message,'red');}
el.innerHTML=`<div class="vu-root ${navOpen?'vu-navopen':''}">
<header class="vu-top">
<div class="vu-brand"><button type="button" class="vu-iconbtn vu-menubtn" data-action="menu" aria-label="Afficher le menu" aria-expanded="${navOpen}">${icon('menu')}</button><span class="vu-logo" aria-hidden="true">${icon('scans')}</span><strong>Vulnerability Management</strong><span class="vu-org">Aurora Sport</span></div>
<button type="button" class="vu-topsearch" data-action="openSearch">${icon('search')}<span>Rechercher un actif, un plugin, une CVE…</span><kbd>/</kbd></button>
<div class="vu-tools"><div class="vu-clock" role="group" aria-label="Horloge de l’exercice"><span title="Horloge simulée de l’exercice">${icon('clock')}${esc(date(L.now))}</span><button type="button" class="vu-clockbtn" data-action="tick2">+2 h</button><button type="button" class="vu-clockbtn" data-action="tick24">+24 h</button></div>
<button type="button" class="vu-iconbtn" data-action="go" data-value="watch" aria-label="Notifications (${notes.length})">${icon('alert')}${notes.length?`<span class="vu-dot">${notes.length}</span>`:''}</button>
<button type="button" class="vu-iconbtn" data-action="go" data-value="guide" aria-label="Aide">${icon('help')}</button>
<span class="vu-avatar" title="Compte administrateur Aurora (exercice)">AS</span></div>
</header>
<div class="vu-shell">
<nav class="vu-nav" aria-label="Navigation principale">${navHtml}</nav>
<main class="vu-main"><nav class="vu-crumbs" aria-label="Fil d’Ariane">${trail.map((t,i)=>`<span>${t}</span>`).join('<i aria-hidden="true">›</i>')}</nav>${flash?`<div class="vu-flash ${flash.ok?'vu-green':'vu-red'}" role="status" aria-live="polite">${icon(flash.ok?'check':'alert')}<span>${esc(flash.msg)}</span><button type="button" class="vu-btn vu-mini" data-action="dismissFlash" aria-label="Fermer">${icon('close')}</button></div>`:''}${mainHtml}</main>
</div>
${searchOpen?`<div class="vu-modalbg" data-action="closeSearch"><div class="vu-modal" role="dialog" aria-modal="true" aria-label="Recherche globale" onclick="event.stopPropagation()"><header><h3>Recherche globale</h3><button type="button" class="vu-btn vu-mini" data-action="closeSearch" aria-label="Fermer">${icon('close')}</button></header><div class="vu-modalbody"><input type="search" class="vu-searchinput" data-search="1" aria-label="Rechercher" value="${esc(searchQuery)}" placeholder="Actif, résultat R101, plugin, LAB-2026-…, CWE, responsable…" autofocus>${searchResults(searchQuery)}</div></div></div>`:''}
</div>`;
}
function go(route,push=true){
const clean=String(route||'board').replace(/^https?:\/\/[^/]+\/?/,'').replace(/^tio\/app\.html#?\/?/,'').replace(/^\/+/,'')||'board';
L.ui.route=clean;
navOpen=false;
if(push&&ctx.setUrl)ctx.setUrl('https://'+base+clean);
draw();
if(ctx.changed)ctx.changed(); // une exploration guidée vérifie sa consigne (route ouverte) à chaque navigation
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
if(act==='groupBy'){L.ui.groupBy=val;draw();return;}
if(act==='quickSev'){L.ui.filters={severity:val};go('results');return;}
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
if(act==='approveException'){run(()=>V.approve(L,val),'Acceptation du risque approuvée sur '+val+'.');return;}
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
if(kind==='exception'){run(()=>V.exception(L,id,val('duration'),val('reason')),'Demande d’acceptation du risque enregistrée pour '+id+'.');return;}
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
L.ui.cvss={av:val('av'),ac:val('ac'),pr:val('pr'),ui:val('ui'),s:val('s'),c:val('c'),i:val('i'),a:val('a'),epss:val('epss'),kev:val('kev'),exp:val('exp'),crit:val('crit')};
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
if(ev.key==='/'&&!searchOpen&&!/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)){ev.preventDefault();searchOpen=true;draw();const inp=el.querySelector('[data-search]');if(inp)inp.focus();return;}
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
