(function(G){
'use strict';
const B=G.BKP;
B.mount=function(el,ctx){

const L=ctx.L, {sources,stages,groups,fields,date,day}=B;
const roles=['Quentin','Karim','Sofiane','Hugo','Léa','Thomas','Ondalis'];
// Vues du volet de navigation (bas gauche) et arborescence de chaque vue, comme dans la console Veeam B&R.
// Les identifiants de page restent ceux de la version précédente (L.ui.route est sauvegardé).
const VIEWS=[
 {id:'home',label:'Home',icon:'home',tree:[
  ['home','Threat Center'],
  ['jobs','Jobs',[['jobs','Backup'],['retention','GFS Retention']]],
  ['points','Backups',[['points/local','Disk'],['points/cloud','Object Storage'],['points/tape','Tape']]],
  ['runs/24h','Last 24 Hours',[['runs/ok','Success'],['runs/warn','Warning'],['runs/fail','Failed']]],
  ['plan','Recovery Plans',[['incident','Crisis Timeline'],['window','Recovery Window'],['matrix','Dependencies'],['transfer','Transfer Estimate'],['drill','Failure Simulation']]],
  ['audit','Security & Compliance',[['reviews','Reviews'],['exports','Snapshots']]]
 ]},
 {id:'inventory',label:'Inventory',icon:'inventory',tree:[
  ['coverage','Protected Workloads'],['connectors','Microsoft 365 & Entra ID'],['alerts','Malware Detection & Alarms']
 ]},
 {id:'infra',label:'Backup Infrastructure',icon:'infra',tree:[
  ['repos','Backup Repositories',[['repo/local','Repo01-Durci'],['repo/cloud','S3-Paris']]],
  ['host','Managed Servers',[['host','repo01 (Linux)']]],
  ['keys','Credentials & Passwords',[['keys','Data Encryption Passwords']]]
 ]},
 {id:'storage',label:'Storage Infrastructure',icon:'storage',tree:[
  ['capacity','Capacity Planning'],['copies','Off-site Copies']
 ]},
 {id:'tape',label:'Tape Infrastructure',icon:'tape',tree:[
  ['repo/tape','Libraries',[['repo/tape','MSL-Ondalis']]],['points/tape','Media',[['points/tape','ONDA01L9']]]
 ]},
 {id:'files',label:'Files',icon:'files',tree:[
  ['guides','vbr01',[['guides','C:\\PRA\\Procédures'],['notes','C:\\PRA\\Consignes']]],['host','repo01',[['host','/srv/vault']]]
 ]},
 {id:'history',label:'History',icon:'history',tree:[
  ['runs','Jobs'],['tests','Restore'],['reports','Restore Reports'],['events','System'],['timeline','Lab Clock',[['calendar','Schedule']]]
 ]}
];
const titles={home:'Threat Center',alerts:'Malware Detection & Alarms',coverage:'Protected Workloads',timeline:'Lab Clock',events:'System',
 jobs:'Jobs',runs:'Sessions',connectors:'Microsoft 365 & Entra ID',points:'Backups',retention:'GFS Retention',
 repos:'Backup Repositories',host:'repo01 (Linux)',keys:'Data Encryption Passwords',capacity:'Capacity Planning',copies:'Off-site Copies',
 tests:'Restore',reports:'Restore Reports',plan:'Recovery Plans',transfer:'Transfer Estimate',drill:'Failure Simulation',
 audit:'Security & Compliance',reviews:'Reviews',exports:'Snapshots',notes:'Consignes',guides:'Procédures',
 job:'Edit Backup Job',repo:'Edit Backup Repository',point:'Restore Point',test:'Restore Session',report:'Restore Report',group:'Control Group',control:'Control',auditfile:'Compliance Snapshot',guide:'Procédure',source:'Workload',compare:'Compare Restore Points',key:'Data Encryption Password',run:'Session Report',incident:'Crisis Timeline',forecast:'Write Forecast',search:'Search',note:'Consigne',calendar:'Schedule',trace:'Traceability',diff:'Snapshot Diff',matrix:'Dependencies',window:'Recovery Window',simulation:'Simulation Result'};
const parents={job:'jobs',repo:'repos',point:'points',test:'tests',report:'reports',group:'audit',control:'audit',auditfile:'exports',guide:'guides',source:'coverage',compare:'points',key:'keys',run:'runs',incident:'plan',forecast:'capacity',search:'home',note:'notes',calendar:'timeline',trace:'reports',diff:'exports',matrix:'plan',window:'plan',simulation:'drill',retention:'jobs'};
const icons={
'home':'M3 11l9-7 9 7v9H5v-9 M9 20v-6h6v6',
'inventory':'M4 5h16v4H4z M4 11h16v4H4z M4 17h16v3H4z',
'infra':'M3 4h18v6H3z M3 14h18v6H3z M6 7h3m-3 10h3',
'storage':'M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0z M4 6c0 2 16 2 16 0 M4 12c0 2 16 2 16 0',
'tape':'M3 6h18v12H3z M8 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M16 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M8 14.5h8',
'files':'M3 6h7l2 2h9v11H3z',
'history':'M4 10a8 8 0 1 1 1 7 M4 4v6h6 M12 8v5l3 2',
'Retour':'M18 12H5m7-7-7 7 7 7',
'Actualiser':'M4 10a8 8 0 1 1 1 7 M4 4v6h6',
'Recherche':'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
'menu':'M4 6h16M4 12h16M4 18h16',
'job':'M4 5h16v14H4z M4 9h16 M8 13h8',
'start':'M7 4l13 8-13 8z',
'full':'M5 4h14v16H5z M9 9h6 M9 13h6',
'stop':'M6 6h12v12H6z',
'restore':'M4 12a8 8 0 1 0 3-6.3 M4 4v5h5',
'validate':'M5 12l4 4 10-10',
'scan':'M12 3 4 6v6q0 6 8 9 8-3 8-9V6z M9 12l2 2 4-4',
'copy':'M8 8h12v12H8z M4 4h12v4 M4 4v12h4',
'edit':'M4 20h4L19 9l-4-4L4 16z',
'enable':'M12 3v9 M6.3 7.3a8 8 0 1 0 11.4 0',
'repo':'M4 6c0-2 16-2 16 0v12c0 2-16 2-16 0z M4 6c0 2 16 2 16 0',
'secure':'M6 11h12v9H6z M8 11V7a4 4 0 0 1 8 0v4',
'clock':'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 7v5l3 2',
'import':'M12 3v12 M7 10l5 5 5-5 M4 20h16',
'export':'M12 15V3 M7 8l5-5 5 5 M4 20h16',
'key':'M14 7a4 4 0 1 1-1.2 2.8L4 18v2h3v-2h2v-2h2l1.8-1.8',
'plan':'M5 4h14v16H5z M8 9h8 M8 13h8 M8 17h4',
'chevron':'M9 6l6 6-6 6'
};
const viewOf=route=>{const [pg,ix]=route.split('/');for(const v of VIEWS){const flat=v.tree.flatMap(([r,,kids])=>[r,...(kids||[]).map(k=>k[0])]);if(flat.includes(route))return v.id}for(const v of VIEWS){const flat=v.tree.flatMap(([r,,kids])=>[r,...(kids||[]).map(k=>k[0])]).map(x=>x.split('/')[0]);if(flat.includes(pg))return v.id}return 'home'};
const esc=x=>String(x??'').replace(/[<>&'"]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;',"'":'&#39;','"':'&quot;'}[c]));
const svg=name=>`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const fmt=n=>Number(n).toLocaleString('fr-FR');
const gib=n=>fmt(n)+' Gio',min=n=>n==null?'Non mesuré':fmt(n)+' min',pct=(a,b)=>b?Math.round(a/b*100):0;
const jobName=id=>sources[id]?.job||id,repoName=id=>L.repo[id]?.label||id||'Aucune';
const labels=obj=>Object.entries(obj).map(([id,x])=>[id,x.label]);
const repoOptions=()=>labels(L.repo);
const keyOptions=()=>Object.keys(L.key.versions);
const idList=(list,key='id')=>list.map(x=>x[key]);
const tag=(s,type='neutral')=>`<span class="bk-tag bk-${type}">${esc(s)}</span>`;
const status=(ok,yes='Oui',no='Non')=>tag(ok?yes:no,ok?'ok':'warn');
const verdict=s=>tag(s,['OK','Éprouvé','Sans détection','Validé','Success','Clean'].includes(s)?'ok':['Alerte','Urgent','Échec','Écart','Critique','Failed','Infected'].includes(s)?'bad':'warn');
const vdate=t=>{if(t==null)return '';const d=date(t);return d.slice(8,10)+'/'+d.slice(5,7)+'/'+d.slice(0,4)+' '+d.slice(11)};
const vres=s=>({OK:'Success',Partiel:'Warning','Échec':'Failed'}[s]||s);
const fmtDur=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+':00';
const jobType=id=>id==='mail'?'Microsoft 365 Backup':id==='entra'?'Entra ID Backup':'VMware Backup';
const small=x=>`<span class="bk-sub">${esc(x)}</span>`;
const mono=x=>`<code>${esc(x)}</code>`;
const stamp=t=>t==null?'—':`<time datetime="${date(t).replace(' ','T')}:00Z">${date(t)}</time>`;
const list=(items,ordered=false)=>{const type=ordered?'ol':'ul';return `<${type} class="bk-list">${items.map(x=>`<li>${x}</li>`).join('')}</${type}>`};
const stack=(...xs)=>`<div class="bk-stack">${xs.join('')}</div>`;
const row=(...xs)=>`<div class="bk-row">${xs.join('')}</div>`;
const grid=(...xs)=>`<div class="bk-grid">${xs.join('')}</div>`;
const actions=(...xs)=>`<div class="bk-actions">${xs.join('')}</div>`;
const section=(title,body,suffix='')=>`<section class="bk-panel"><header><h3>${esc(title)}</h3>${suffix}</header><div class="bk-body">${body}</div></section>`;
const text=x=>`<p>${esc(x)}</p>`;
const hint=(title,body,kind='info')=>`<aside class="bk-callout bk-${kind}"><strong>${esc(title)}</strong>${text(body)}</aside>`;
const empty=(title,body='',action='')=>`<div class="bk-empty"><b>${esc(title)}</b>${body?text(body):''}${action}</div>`;
const details=(title,body,open=false)=>`<details class="bk-details"${open?' open':''}><summary>${esc(title)}</summary>${body}</details>`;
const kv=items=>`<dl class="bk-kv">${items.map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${b??'—'}</dd></div>`).join('')}</dl>`;
const metric=(label,value,detail='',tone='')=>`<div class="bk-metric bk-${tone||'normal'}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${small(detail)}</div>`;
const stats=(...xs)=>`<div class="bk-stats">${xs.join('')}</div>`;
const meter=(value,max,label,reverse=false)=>{const ratio=pct(value,max);return `<div class="bk-meter"><div><span>${esc(label)}</span><b>${ratio} %</b></div><progress class="bk-${reverse?(ratio>=80?'warn':'ok'):ratio===100?'ok':'info'}" value="${Math.max(0,Math.min(value,max))}" max="${Math.max(1,max)}" aria-label="${esc(label)}"></progress></div>`};
const stepLine=(name,body,foot,kind='normal')=>`<li class="bk-step bk-${kind}"><div><b>${esc(name)}</b>${body}${foot||''}</div></li>`;
const steps=items=>`<ol class="bk-steps">${items.join('')}</ol>`;
let page='home',id='',extra='',sequence=0,callbacks={},forms={},notice='',noticeType='ok',destroyed=false,lastSeq=L.seq,dialogReturn=null;
const tableState={},local={};
let cache={};
const root=document.createElement('div');root.className='bk-root';el.appendChild(root);
function button(label,fn,style='',disabled=false,icon=''){
 const key=++sequence;callbacks[key]=fn;
 return `<button type="button" class="bk-btn ${style?'bk-'+style:''}" data-bk="${key}"${disabled?' disabled':''} aria-label="${esc(label)}">${icon?svg(icon):''}${esc(label)}</button>`
}
const link=(route,label,style='link')=>button(label,()=>go(route),style);
const back=(route,label)=>button(label,()=>go(route),'quiet',false,'Retour');
const pointLink=p=>p&&B.getPoint(L,p)?link('point/'+p,p):mono(p||'—');
const jobLink=id=>link('job/'+id,jobName(id));
const repoLink=id=>link('repo/'+id,repoName(id));
const form=(title,body,label,fn,description='')=>{
 const key=++sequence;forms[key]=fn;
 return `<form class="bk-form" data-form="${key}" aria-label="${esc(title)}">${description?text(description):''}<div class="bk-fields">${body}</div><div class="bk-submit"><button type="submit" class="bk-btn bk-primary">${esc(label)}</button><span class="bk-error" role="alert"></span></div></form>`
};
function field(label,control,help='',wide=false){return `<label class="bk-field${wide?' bk-wide':''}"><span>${esc(label)}</span>${control}${help?small(help):''}</label>`}
function number(name,label,value,min=0,max=1000000,help=''){
 return field(label,`<input type="number" name="${esc(name)}" required min="${min}" max="${max}" step="1" value="${esc(value)}">`,help)
}
function input(name,label,value='',help='',length=100,required=true){
 return field(label,`<input type="text" name="${esc(name)}" ${required?'required':''} maxlength="${length}" value="${esc(value)}" autocomplete="off">`,help)
}
function area(name,label,value='',help=''){
 return field(label,`<textarea required rows="3" maxlength="1200" name="${esc(name)}">${esc(value)}</textarea>`,help,true)
}
function select(name,label,options,value,help=''){
 return field(label,`<select name="${esc(name)}">${options.map(x=>{const [key,label]=Array.isArray(x)?x:[x,x];return `<option value="${esc(key)}"${String(key)===String(value)?' selected':''}>${esc(label)}</option>`}).join('')}</select>`,help)
}
function check(name,label,value,help=''){
 return `<label class="bk-check"><input type="checkbox" name="${esc(name)}" value="1"${value?' checked':''}><span>${esc(label)}${help?small(help):''}</span></label>`
}
const plain=html=>String(html??'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
const fold=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const compactTables=['Jobs','Sessions','Backup Repositories','Restore','Data Encryption Passwords','Restore points','Targets','RPO','Objects','Objects in job','Projected sessions'];
function table(name,heads,rows,emptyText='Aucune ligne pour cette sélection.'){
 if(!rows.length)return empty(emptyText);
 const key=String(++sequence);
 cache[key]={name,heads,rows,emptyText};
 const st=tableState[name]??={q:'',order:-1,dir:1,offset:0,size:12};
 return `<div class="bk-table${compactTables.includes(name)?' vb-compact':''}" data-table="${key}"><div class="bk-tools"><label>${svg('Recherche')}<input type="search" value="${esc(st.q)}" placeholder="Type in an object name to search for" aria-label="Search ${esc(name)}"></label></div><div data-results>${tableBody(key)}</div></div>`
}
function tableBody(key){
 const {name,heads,rows}=cache[key],st=tableState[name];
 let data=rows.filter(r=>fold(plain(r.join(' '))).includes(fold(st.q)));
 if(st.order>=0)data.sort((a,b)=>st.dir*plain(a[st.order]).localeCompare(plain(b[st.order]),'fr',{numeric:true}));
 if(st.offset>=data.length)st.offset=0;
 const subset=data.slice(st.offset,st.offset+st.size);
 const head=heads.map((h,i)=>`<th scope="col" aria-sort="${i!==st.order?'none':st.dir>0?'ascending':'descending'}"><button type="button" data-sort="${i}">${esc(h)} ${i===st.order?st.dir>0?'↑':'↓':'↕'}</button></th>`).join('');
 return `<div class="bk-scroll" tabindex="0" role="region" aria-label="${esc(name)}"><table><thead><tr>${head}</tr></thead><tbody>${subset.map(r=>`<tr>${r.map(x=>`<td>${x??'—'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${!subset.length?empty('Aucun résultat','Essaie un terme plus court ou enlève le filtre.') :''}<footer class="bk-pager"><span aria-live="polite">${data.length?st.offset+1:0}–${st.offset+subset.length} sur ${data.length}</span><button type="button" data-page="-1"${st.offset?'':' disabled'}>Précédent</button><button type="button" data-page="1"${st.offset+st.size>=data.length?' disabled':''}>Suivant</button></footer>`
}
function refreshTable(node,fn){
 const key=node.dataset.table;fn(tableState[cache[key].name]);
 const result=node.querySelector('[data-results]');
 const scrollLeft=result.querySelector('.bk-scroll')?.scrollLeft||0;
 result.innerHTML=tableBody(key);
 result.querySelector('.bk-scroll').scrollLeft=scrollLeft
}
function tell(msg,type='ok'){notice=msg;noticeType=type}
function mutate(fn,message,route){
 try{
 const result=fn();
 tell(typeof message==='function'?message(result):message||'Modification enregistrée.');
 if(route)go(typeof route==='function'?route(result):route);
 else {render();ctx.changed()}
 }catch(e){tell(e.message,'bad');ctx.changed();if(L.seq!==lastSeq)render();else announce()}
}
function action(label,fn,message,route,style=''){
 return button(label,()=>mutate(fn,message,route),style)
}
function submit(fn,msg,route){
 return data=>mutate(()=>fn(data),msg,route)
}
function announce(){
 const node=root.querySelector('.bk-notice');if(!node)return;
 node.className='bk-notice bk-'+noticeType;node.textContent=notice;node.hidden=!notice;
 if(notice){node.setAttribute('tabindex','-1');node.focus({preventScroll:true});node.scrollIntoView({block:'nearest'})}
}
function dismiss(){
 const modal=root.querySelector('dialog');if(!modal)return;
 modal.close();modal.remove();dialogReturn?.focus()
}
function confirm(title,description,label,fn){
 dialogReturn=document.activeElement;
 const modal=document.createElement('dialog');modal.className='bk-dialog';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label',title);
 modal.innerHTML=`<h3>${esc(title)}</h3>${text(description)}${actions(button('Annuler',dismiss),button(label,()=>{dismiss();fn()},'danger'))}`;
 modal.addEventListener('cancel',e=>{e.preventDefault();dismiss()});root.appendChild(modal);modal.showModal()
}
function go(route,silent=false){
 const parts=String(route||'home').split('/');
 page=Object.hasOwn(titles,parts[0])?parts[0]:'home';id=parts[1]||'';extra=parts[2]||'';
 L.ui.route=[page,id,extra].filter(Boolean).join('/');
 ctx.setUrl('vbr01.aurora.local/console/'+L.ui.route);
 render(true);if(!silent)ctx.changed()
}
function missing(route='home'){
 return empty('Élément absent','La référence a expiré ou la session a changé.',link(route,titles[route],'primary'))
}
function owners(name='owner',current='Quentin'){return select(name,'Responsable',roles,current)}
function metricAge(ex){return ex.age==null?'—':min(ex.age)}
function rangeLabel(a,b){return date(a)+' → '+date(b)+' UTC'}
function connection(k){return status(B.ready(L,k),'Available','Unavailable')}
function integrity(p){
 const reason=B.reason(L,p);
 return reason?tag(reason,'bad'):p.verified?tag('Validated','ok'):tag('Not validated','warn')
}
function lockInfo(p){
 if(p.hold)return tag('Legal hold','info');
 if(!p.until)return tag('Not immutable');
 return tag((p.until>L.now?'Immutable until ':'Expired ')+vdate(p.until),p.until>L.now?'ok':'warn')
}
function jobBadges(j){
 return row(status(j.enabled,'Active','Suspendue'),tag(j.method,j.method==='Crash'?'warn':'info'),j.crypto?tag('Chiffrée','ok'):tag('En clair','warn'))
}
function home(){
 const jobs=Object.values(L.jobs),ex=jobs.map(j=>B.exposure(L,j.id)),alerts=B.tasks(L);
 const active=jobs.filter(j=>j.enabled),day=L.runs.filter(r=>L.now-r.time<1440);
 const score=(n,d)=>d?Math.round(n/d*100):0;
 const cards=[['Platform Security Compliance',score(Object.keys(groups).reduce((n,g)=>n+B.score(L,g).ok,0),Object.keys(fields).length),'audit'],
  ['Data Recovery Health',score(ex.filter(x=>x.safe>0).length,jobs.length),'points'],
  ['Data Protection Status',score(active.length,jobs.length),'jobs'],
  ['Backup Immutability',score(ex.filter(x=>x.immutable>0).length,jobs.length),'repos']];
 return stack(
 L.plan.incident?hint('Incident en cours','Collecte suspendue. Travaille depuis le réseau de reprise : Recovery Plans › Crisis Timeline.','bad'):'',
 section('Data Platform Scorecard',`<div class="vb-score">${cards.map(([t,v,r])=>{const k=++sequence;callbacks[k]=()=>go(r);return `<button type="button" class="vb-card" data-bk="${k}"><span>${esc(t)}</span><strong class="bk-${v>=80?'ok':v>=40?'warn':'bad'}">${v} %</strong><progress value="${v}" max="100" aria-label="${esc(t)}"></progress></button>`}).join('')}</div>`),
 grid(section('Malware Detection',kv([['Clean restore points',L.points.filter(p=>p.scan==='Sans détection').length],['Infected',L.points.filter(p=>p.scan==='Alerte').length],['Not scanned',L.points.filter(p=>p.scan==='À analyser').length]]),link('alerts','Details')),
  section('Last 24 Hours',kv([['Sessions',day.length],['Success',day.filter(r=>r.status==='OK').length],['Warning',day.filter(r=>r.status==='Partiel').length],['Failed',day.filter(r=>r.status==='Échec').length]]),link('runs/24h','Show sessions'))),
 section('Top Protected Workloads with RPO Anomalies',table('RPO',['Workload','Job','Last restore point','Age','RPO','Status'],ex.map(x=>[link('source/'+x.id,sources[x.id].label),jobLink(x.id),pointLink(B.latest(L,x.id)?.id),x.age==null?'—':min(x.age),min(L.plan.rpo),x.age==null?tag('No restore point','warn'):verdict(x.age<=L.plan.rpo?'Success':'Warning')]))),
 section('Storage',stack(...Object.keys(L.repo).map(repo=>storageBar(repo))),link('capacity','Capacity Planning')),
 alerts.length?section('Attention Required',alertRows(alerts.slice(0,5)),link('alerts','All alarms')):''
 )
}
function storageBar(id){
 const r=L.repo[id],used=B.used(L,id);
 return `<div class="bk-storage">${row(repoLink(id),connection(id))}${meter(used,r.limit,gib(used)+' sur '+gib(r.limit),true)}</div>`
}
function alertRows(alerts){
 return table('Alertes',['Priorité','Périmètre','Diagnostic','Accès'],alerts.map(a=>[verdict(a.level),esc(a.subject),esc(a.message),link(a.route,titles[a.route]||'Examiner')]),'Aucune alerte sur les règles surveillées.')
}
function alerts(){
 const alerts=B.tasks(L),urgent=alerts.filter(x=>x.level==='Urgent');
 return stack(stats(metric('Prioritaires',urgent.length,'Écarts techniques','bad'),metric('À anticiper',alerts.length-urgent.length,'Entretien et couverture','warn'),metric('Sans tâche',Object.values(L.jobs).filter(j=>!j.enabled).length,'Vérifier le périmètre')),
 hint('Portée des alertes','Un service sans tâche ni point n’entre pas dans toutes les règles automatiques. Utilise Couverture pour examiner les six sources. La disparition d’une alerte ne vaut pas recette métier.'),
 section('Écarts en cours',alertRows(alerts)),section('Traiter une exception',text('Conserve la décision, la mesure temporaire et le responsable avec les consignes de quart.')+actions(link('notes','Consignes'),link('coverage','Couverture'),link('audit','Audit'))))
}
function eventRows(events){
 return table('Journal',['N°','UTC','Famille','État','Détail'],events.map(e=>[mono(e.seq),stamp(e.time),esc(e.category),verdict(e.status),esc(e.detail)]),'Le journal est encore vide.')
}
function events(){
 const categories=[...new Set(L.ev.map(e=>e.category))];
 const filter=local.events||{};
 const rows=L.ev.filter(e=>(!filter.category||filter.category===e.category)&&(!filter.fault||e.status!=='OK')&&(!filter.period||e.time>=L.now-filter.period));
 return stack(section('Périmètre du journal',form('Filtrer le journal',select('category','Famille',[['','Toutes'],...categories],filter.category)+select('period','Période',[['','Depuis le début'],['60','Dernière heure'],['1440','Dernier jour'],['10080','Sept jours']],filter.period)+check('fault','Masquer les succès',filter.fault),'Appliquer',d=>{local.events=d;render()})),
 section('Journal des opérations',eventRows(rows),button('Effacer les filtres',()=>{delete local.events;delete tableState.Journal;render()})),hint('Ordre des faits','Les numéros de séquence départagent les opérations effectuées à la même minute. Les identifiants de point et d’essai utilisent aussi cette séquence, ce qui explique les sauts.'))
}
function coverage(){
 const items=Object.keys(sources).map(id=>B.exposure(L,id));
 return stack(section('Inventaire des charges',table('Charges',['Source','Tâche','Dernier lisible','Dépôts','Vérifiés et analysés','Rapports'],items.map(x=>[link('source/'+x.id,jobName(x.id)),status(x.enabled,'Active','Arrêtée'),tag(metricAge(x),x.within?'ok':'warn'),esc(x.targets.map(repoName).join(' · ')||'—'),x.safe,x.evidence]))),
 section('Résilience par charge',table('Résilience',['Charge','Sites de sauvegarde','Chaînes verrouillées','Point qualifié récent','Actions'],items.map(x=>[esc(jobName(x.id)),esc(x.sites.join(', ')||'Aucun'),x.immutable,x.latestSafe?pointLink(x.latestSafe.id):'—',link('job/'+x.id,'Configurer')]))),
 hint('Lecture du tableau','Une chaîne qualifiée ici est cohérente, lisible, vérifiée et sans détection. En crise, elle précède aussi le premier indice. Seule une recette prouve la restitution d’un usage donné.'))
}
function source(){
 const s=sources[id];if(!s)return missing('coverage');
 const ex=B.exposure(L,id),j=L.jobs[id];
 return stack(section(s.label,kv([['Référent',esc(s.owner)],['Taille logique',gib(s.size)],['Changement par passage',gib(s.delta)],['Méthode attendue',esc(s.method)],['Mise en œuvre',jobBadges(j)],['RPO courant du plan',min(L.plan.rpo)],['Âge du dernier lisible',metricAge(ex)],['Prochaine collecte',j.enabled?stamp(j.next):'Inactive']]),link('job/'+id,'Paramètres')),
 grid(section('Objets disponibles',list(s.objects.map(mono))),section('Contrôle métier',text(s.test)+link('tests','Restore'))),
 section('Points de la charge',pointRows(L.points.filter(p=>p.job===id))),section('Historique de preuve',reportRows(L.reports.filter(r=>r.job===id))))
}


const modes=['Complète','Incrémentale','Différentielle','Synthétique'];
const modeText={
'Complète':'Chaque exécution relit la totalité de la source. Chaque point peut servir de base sans son prédécesseur.',
'Incrémentale':'Après la complète, chaque passage ajoute les changements depuis le dernier point. La lecture de tous les parents est requise.',
'Différentielle':'Chaque passage cumule ici les changements depuis la base du cycle. Seules la base complète et la différentielle choisie sont nécessaires.',
'Synthétique':'Après amorçage par une complète, les incréments alimentent une nouvelle complète reconstruite au dépôt en fin de cycle. Le modèle impute le volume logique entier au stockage.'
};
const methodText={
 files:'Le rédacteur VSS coordonne la pause des écritures. Vérifie aussi les ACL, les formules et les références externes du document.',
 sql:'Le traitement SQL prépare une image cohérente. Les journaux sont une intention de collecte. Le laboratoire ne matérialise pas de séquence LSN.',
 ad:'L’état système du contrôleur inclut les éléments nécessaires à une récupération prise en charge. La procédure de forêt doit rester disponible hors domaine.',
 mail:'La collecte API utilise le périmètre M365 autorisé. Une boîte témoin évite de toucher au message courant du commercial.',
 entra:'Collecte des manifestes de configuration et des correspondances. Les certificats privés et autres secrets ne figurent pas dans ces exports.',
 web:'Le script de préparation stabilise les fichiers avant la prise de vue. Les secrets de déploiement suivent un processus de récupération distinct.'
};








function jobs(){
 const rows=Object.values(L.jobs).map(j=>{
  const r=L.runs.find(x=>x.job===j.id),last=r?vres(r.status):'';
  return [jobLink(j.id),esc(jobType(j.id)),esc(sources[j.id].label),esc(j.enabled?'Stopped':'Disabled'),r?vdate(r.time):'',last?verdict(last):'',j.enabled?vdate(j.next):'&lt;Disabled&gt;',esc(repoName(j.repo))+(j.copy?small('Copy → '+B.backupName(L,j.id,j.copy)):''),button('Start',()=>execute(j.id),'quiet',!j.enabled,'start')]
 });
 return stack(table('Jobs',['Name','Type','Objects','Status','Last Run','Last Result','Next Run','Target',''],rows),
 hint('Lire la grille','Le nom ouvre l’assistant Edit Backup Job. Start lance un passage immédiat avec la politique enregistrée sans décaler Next Run. Une tâche désactivée (Disable) ne s’exécute ni à la demande ni à l’échéance.'),
 details('Types de sauvegarde du simulateur',kv(modes.map(m=>[modeLabel[m],esc(modeText[m])]))))
}
function execute(job,force){
 mutate(()=>B.run(L,job,force),p=>jobName(job)+' · '+(p.full?'full':'incremental')+' restore point '+p.id+' · '+gib(p.size)+(L.jobs[job].copy?' · backup copy completed':''))
}
const typeLabel=t=>({'Complète':'Full','Incrémentale':'Increment','Différentielle':'Differential','Synthétique':'Synthetic full','Copie autonome':'Full (copy)'}[t]||t);
const modeLabel={'Complète':'Active full on every run','Incrémentale':'Incremental','Différentielle':'Differential (simulation)','Synthétique':'Incremental + synthetic full'};
const methodLabel=m=>({Crash:'Disabled (crash-consistent)',VSS:'Application-aware processing (VSS)',SQL:'Application-aware processing + SQL Server','État système':'Application-aware processing (system state)',API:'Microsoft Graph API (no guest processing)',Script:'Pre-freeze / post-thaw scripts'}[m]||m);
function wizard(name,stepsList,body,label,fn){
 const key=++sequence;forms[key]=fn;
 const cur=Math.min(local.wizard?.[name]??0,stepsList.length-1);
 return `<form class="bk-form vb-wizard" data-form="${key}" data-wizard="${esc(name)}" aria-label="${esc(name)}"><ol class="vb-wsteps">${stepsList.map((t,i)=>`<li><button type="button" data-wstep="${i}"${i===cur?' aria-current="step"':''}>${esc(t)}</button></li>`).join('')}</ol><div class="vb-wbody">${body.map((b,i)=>`<section class="vb-wpage" data-i="${i}"${i===cur?'':' hidden'}><h3>${esc(stepsList[i])}</h3>${b}</section>`).join('')}<div class="vb-wnav"><button type="button" class="bk-btn" data-wmove="-1">&lt; Previous</button><button type="button" class="bk-btn" data-wmove="1">Next &gt;</button><button type="submit" class="bk-btn bk-primary">${esc(label)}</button><span class="bk-error" role="alert"></span></div></div></form>`
}
function job(){
 const j=L.jobs[id],s=sources[id];if(!j)return missing('jobs');
 const api=Object.hasOwn(L.scopes,id),preview=B.layout(L,j),last=B.latest(L,id,j.repo),session=L.runs.find(x=>x.job===id);
 const warnings=[];
 if(!B.ready(L,j.repo))warnings.push('Target repository unavailable.');
 if(j.copy&&!B.ready(L,j.copy))warnings.push('Backup copy target unavailable.');
 if(api&&!L.scopes[id])warnings.push('Microsoft 365 / Entra ID permissions not granted (Inventory).');
 if(j.crypto&&!L.key.versions[L.key.active].available)warnings.push('Active encryption password unavailable.');
 if(j.method==='Crash')warnings.push('Application-aware processing is disabled: crash-consistent backups only.');
 if(L.plan.incident)warnings.push('Collecte suspendue pendant le confinement.');
 const stepsList=['Name',api?'Objects':'Virtual Machines','Storage','Secondary Target','Guest Processing','Schedule','Summary'];
 const pages=[
  field('Name',`<input type="text" value="${esc(s.job)}" readonly>`)+field('Description',`<textarea rows="2" readonly>${esc('Sauvegarde de '+s.label+' · référent '+s.owner)}</textarea>`,'',true),
  `<div class="vb-objs">${table('Objects in job',['Name','Type','Size'],[[esc(s.label),esc(api?'Microsoft 365 / Entra ID':'Virtual machine'),gib(s.size)]])}</div>`+small('Éléments restaurables : '+s.objects.join(' · ')),
  select('repo','Backup repository',repoOptions().filter(([k])=>k!=='tape'),j.repo,'Free: '+gib(L.repo[j.repo].limit-B.used(L,j.repo)))+
  number('cycle','Retention policy · restore points in chain',j.cycle,2,90,'Simulation : une nouvelle complète démarre quand la chaîne atteint ce nombre.')+
  `<fieldset class="vb-adv"><legend>Advanced Settings</legend>${select('mode','Backup mode',modes.map(m=>[m,modeLabel[m]]),j.mode)}${check('crypto','Enable backup file encryption',j.crypto,'Password: '+L.key.active+(L.key.versions[L.key.active].available?'':' (unavailable)'))}${api?hint('Changed block tracking','Not applicable to Microsoft 365 / Entra ID backups (API).'):check('cbt','Use changed block tracking data',j.cbt,'Lit seulement les blocs modifiés sur la source.')}</fieldset>`,
  select('copy','Configure secondary destinations for this job',[['','None'],...repoOptions().filter(([k])=>k!==j.repo&&k!=='tape').map(([k,l])=>[k,'Backup copy job → '+l])],j.copy,'Immediate copy: une image autonome est écrite sur le second dépôt après chaque passage.'),
  select('method','Guest processing',['Crash',s.method].map(m=>[m,methodLabel(m)]),j.method)+(id==='sql'?number('log','SQL Server · Backup logs every (minutes)',j.log,0,1440,'0 = Truncate logs only. Requires application-aware processing.'):''),
  check('enabled','Run the job automatically',j.enabled,'Décoché = tâche désactivée (Disable).')+number('interval','Periodically every (minutes)',j.interval,15,10080,'1 440 = Daily at 22:00'),
  kv([['Job name',esc(s.job)],['Source',esc(s.label)],['Target',esc(repoName(j.repo))],['Next restore point',esc(typeLabel(preview.type))+' · '+gib(preview.size)],['Source read',gib(preview.read)],['Secondary target',j.copy?esc(repoName(j.copy)):'None'],['Repository immutability',esc(L.repo[j.repo].mode==='Aucun'?'Disabled':L.repo[j.repo].mode+' · '+L.repo[j.repo].days+' days')]])+small('Finish enregistre la tâche. Start (ruban) lance un passage immédiat.')
 ];
 return stack(warnings.length?hint('Attention required',warnings.join(' '),'warn'):'',
  wizard('job-'+id,stepsList,pages,'Finish',submit(d=>B.config(L,id,readJob(d)),'Job saved. Use Start to run it now.')),
  grid(section('Last session',kv([['Last restore point',pointLink(last?.id)],['Result',session?verdict(vres(session.status)):'None'],['Details',esc(session?.detail||'—')],['Owner',esc(s.owner)]])+actions(link('runs','History'),api?link('connectors','Permissions'):'')),
  section('Next run',kv([['Start',j.enabled?vdate(j.next):'&lt;Disabled&gt;'],['Type',esc(typeLabel(preview.type))],['Parent',pointLink(preview.parent)],['Write',gib(preview.size)],['Copy',gib(j.copy?s.size:0)]]))),
  section('Sessions',runRows(L.runs.filter(r=>r.job===id))))
}
function readJob(d){
 return {enabled:!!d.enabled,crypto:!!d.crypto,repo:d.repo,copy:d.copy,mode:d.mode,method:d.method,interval:+d.interval,cycle:+d.cycle,cbt:!!d.cbt,log:+(d.log||0)}
}
function runDuration(r){return r.read==null?0:Math.max(1,Math.round((r.read*1024)/(r.job==='mail'||r.job==='entra'?60:r.read===r.size?380:240)/60))}
function bottleneck(r){const q=B.getPoint(L,r.secondary);return q&&q.repo==='cloud'?'Network':r.read&&r.read<(sources[r.job]?.size||0)?'Target':r.job==='mail'||r.job==='entra'?'Source (API throttling)':'Source'}
function runRows(rows, projected=false){
 return table(projected?'Projected sessions':'Sessions',['Job Name','Session Type','Status','Start Time','End Time','Read','Transferred','Details'],rows.map(r=>[projected?esc(jobName(r.job)):link('run/'+(L.runs.length-L.runs.indexOf(r)),jobName(r.job)),esc(r.secondary?'Backup + Backup Copy':r.detail==='Incrémentale'?'Incremental':'Backup'),projected?'—':verdict(vres(r.status)),vdate(r.time),projected?'—':vdate(r.time+runDuration(r)),r.read==null?'—':gib(r.read),r.size==null?'—':gib(r.size),esc(r.status==='OK'?(r.point?r.point+(r.secondary?' + '+r.secondary:''):''):r.detail)]),'No sessions. Start an enabled job.')
}
function runs(){
 const f={ok:r=>r.status==='OK',warn:r=>r.status==='Partiel',fail:r=>r.status==='Échec','24h':r=>L.now-r.time<1440}[id]||(()=>true);
 const rows=L.runs.filter(f),failed=L.runs.filter(x=>x.status==='Échec').length,partial=L.runs.filter(x=>x.status==='Partiel').length;
 return stack(stats(metric('Sessions',rows.length,id?'Filtre actif':'Toutes'),metric('Success',L.runs.filter(x=>x.status==='OK').length,'',''),metric('Warning',partial,'Copie ou seconde écriture en défaut',partial?'warn':'ok'),metric('Failed',failed,'Aucun point écrit',failed?'bad':'ok')),
 runRows(rows),hint('Suite à une erreur','Ouvre la session pour lire le journal d’actions. Si l’image principale existe, copie-la depuis Backups (Copy Backup) plutôt que de relire la production. La session initiale reste en Warning.'))
}
function run(){
 const r=L.runs[L.runs.length-Number(id)];if(!r)return missing('runs');
 const p=B.getPoint(L,r.point),q=B.getPoint(L,r.secondary),dur=runDuration(r),bn=bottleneck(r);
 const rate=r.read?Math.round(r.read*1024/Math.max(1,dur*60)):0;
 const lines=[[0,'Job started at '+vdate(r.time)+':00','ok'],[0,'Building list of objects to process','ok'],
  ...(p?[[0,'Processing '+sources[r.job].label,'ok'],[0,(r.read===r.size?'Full backup: ':'Using changed block tracking: ')+gib(r.read)+' read','ok'],[dur,'Restore point '+p.id+' created on '+repoName(p.repo)+(p.until?' (immutable until '+vdate(p.until)+')':''),'ok']]:[[0,r.detail,'bad']]),
  ...(q?[[dur,'Backup copy: '+q.id+' written to '+repoName(q.repo),'ok']]:r.status==='Partiel'?[[dur,'Backup copy failed: '+r.detail,'warn']]:[]),
  [dur,'Load: Source '+(bn.startsWith('Source')?93:41)+'% > Proxy 38% > Network '+(bn==='Network'?91:22)+'% > Target '+(bn==='Target'?88:17)+'%','ok'],
  [dur,'Primary bottleneck: '+bn,'ok'],[dur,'Job finished at '+vdate(r.time+dur)+':00',r.status==='OK'?'ok':'warn']];
 return stack(`<div class="vb-report"><div class="vb-rhead"><b>Job: ${esc(jobName(r.job))}</b>${verdict(vres(r.status))}</div>
 <div class="vb-rsum">${kv([['Duration',fmtDur(dur)],['Processing rate',rate+' MB/s'],['Bottleneck',esc(bn)]])}${kv([['Processed',gib(sources[r.job].size)],['Read',r.read!=null?gib(r.read):'—'],['Transferred',r.size!=null?gib(r.size)+(q?' + '+gib(q.size):''):'—']])}${kv([['Success',r.status==='OK'?1:0],['Warnings',r.status==='Partiel'?1:0],['Errors',r.status==='Échec'?1:0]])}</div>
 ${table('Objects',['Name','Status','Start time','End time','Size','Read','Transferred','Duration'],[[esc(sources[r.job].label),verdict(vres(r.status)),vdate(r.time),vdate(r.time+dur),gib(sources[r.job].size),r.read!=null?gib(r.read):'—',r.size!=null?gib(r.size):'—',fmtDur(dur)]])}
 <ol class="vb-log">${lines.map(([t,txt,k])=>`<li class="vb-${k}"><time>${esc(vdate(r.time+t).slice(11))}</time><span>${esc(txt)}</span></li>`).join('')}</ol></div>`,
 section('Opérations à la même minute',eventRows(L.ev.filter(e=>e.time===r.time))),actions(jobLink(r.job),pointLink(r.point)))
}
function connectors(){
 return stack(hint('Autorisation de laboratoire','L’accord porte sur les charges listées. La simulation ne demande aucun secret ni jeton réel. La révocation empêche les prochaines collectes et laisse intactes les copies déjà produites.'),
 ...Object.keys(L.scopes).map(k=>{
 const s=sources[k],allowed=L.scopes[k],j=L.jobs[k];
 return section(s.label,stack(row(status(allowed,'Autorisé','En attente'),jobBadges(j)),text(methodText[k]),kv([['Référent',s.owner],['Type de lecture','API'],['Périmètre',list(s.objects.map(mono))],['Dernier point',pointLink(B.latest(L,k)?.id)],['Destination',repoLink(j.repo)]]),
 actions(allowed?button('Révoquer',()=>confirm('Suspendre la lecture ?','Les nouveaux passages de cette source échoueront tant que le consentement sera absent.','Révoquer',()=>mutate(()=>B.authorize(L,k,false),'Périmètre révoqué.')),'danger'):action('Accorder le périmètre',()=>B.authorize(L,k,true),'Autorisation de lecture enregistrée.',null,'primary'),link('job/'+k,'Configurer la tâche'),link('source/'+k,'Contrôler la collecte'))))
 }),section('Révision des consentements',text('Valide le traitement des nouveaux sites, les limites de débit et les correspondances d’objets dans la revue SaaS.')+link('group/saas','Ouvrir la revue SaaS')))
}


function host(){
 const h=L.host;
 const checks=[
 ['Montage',h.mounted,'/srv/vault','findmnt /srv/vault','sudo mount /srv/vault'],
 ['Propriété',h.owner==='vault'&&h.group==='vault',h.owner+':'+h.group,'stat -c "%U:%G" /srv/vault','sudo chown vault:vault /srv/vault'],
 ['Permissions',h.mode==='700',h.mode,'stat -c "%a" /srv/vault','sudo chmod 700 /srv/vault'],
 ['Temps synchronisé',h.sync,h.sync?'Oui':'Non','timedatectl status','sudo timedatectl set-ntp true'],
 ['Veeam Data Mover',h.service,h.service?'active':'inactive','systemctl is-active veeamtransport','sudo systemctl start veeamtransport'],
 ['Data Mover au démarrage',h.boot,h.boot?'enabled':'disabled','systemctl is-enabled veeamtransport','sudo systemctl enable veeamtransport'],
 ['SSH arrêté',!h.ssh,h.ssh?'En écoute':'Arrêté','systemctl is-active sshd','sudo systemctl stop sshd'],
 ...(L.n===3?[[
 'Compte et pare-feu',B.maintenanceReady(L),h.vaultAccount?'Compte présent':'Compte absent','id vault · sudo ufw status verbose','Voir les indices de la mission'
 ]]:[]),
 ['SSH désactivé',!h.sshBoot,h.sshBoot?'Activé':'Désactivé','systemctl is-enabled sshd','sudo systemctl disable sshd']
 ];
 return stack(section('repo01 · 10.40.8.12',stack(row(status(B.hardened(L),'Durci','Durcissement incomplet'),connection('local'),repoLink('local')),meter(checks.filter(c=>c[1]).length,checks.length,'Contrôles satisfaits'))),
 hint('Console de maintenance locale','Utilise le terminal repo01. Vérifie que le canal de secours fonctionne avant toute coupure de SSH. Les modifications du terminal sont visibles dans cette vue. Actualise au besoin.','warn'),
 section('État système',table('Durcissement',['Contrôle','Mesure','Verdict','Lecture','Correction possible'],checks.map(([name,ok,current,cmd,fix])=>[esc(name),mono(current),status(ok,'Conforme','Écart'),mono(cmd),ok?'—':mono(fix)]))),
 grid(section('Diagnostic rapide',list(['sudo systemctl status veeamtransport','df -hT /srv/vault','journalctl -u veeamtransport -n 10','sudo lsattr /srv/vault/BJ-AD01'].map(mono))),section('Politique de conservation',text('Le verrou exige que les contrôles de durcissement soient satisfaits. Configure la durée du dépôt puis crée un nouveau point. Le verrou se règle dans Backup Repositories › Repo01-Durci (Make recent backups immutable) ou avec Set-VBRBackupRepository sur vbr01.')+link('repo/local','Edit Repo01-Durci'))),
 section('Événements de maintenance',eventRows(L.ev.filter(e=>['repo01','systemd','Dépôt'].includes(e.category)))))
}



function pointRows(rows){
 return table('Restore points',['Restore point','Backup · creation time','Repository','Type','Immutability','Health'],rows.map(p=>[pointLink(p.id),esc(B.backupName(L,p.job,p.repo))+small(vdate(p.time)),repoLink(p.repo),esc(p.type==='Copie autonome'?'Full (copy)':p.full?'Full':'Increment')+small(gib(p.size)),lockInfo(p)+small((p.key?'Encrypted · '+p.key:'Not encrypted')),stack(integrity(p),verdict(scanLabel(p.scan)))]),'No restore points. Check the filter and the job sessions.')
}
const scanLabel=s=>({'Sans détection':'Clean','Alerte':'Infected','À analyser':'Not scanned'}[s]||s);
function points(){
 const repo=Object.hasOwn(L.repo,id)?id:'';
 const groups=[];
 for(const p of L.points.slice().reverse()){if(repo&&p.repo!==repo)continue;let g=groups.find(x=>x.job===p.job&&x.repo===p.repo);if(!g)groups.push(g={job:p.job,repo:p.repo,list:[]});g.list.unshift(p)}
 const q=fold(local.pointsQuery||'');
 const shown=groups.filter(g=>!q||fold(B.backupName(L,g.job,g.repo)+' '+sources[g.job].label).includes(q));
 const searchKey=++sequence;forms[searchKey]=d=>{local.pointsQuery=d.q;render()};
 return stack(`<form class="vb-search" data-form="${searchKey}" role="search"><label>${svg('Recherche')}<input type="search" name="q" value="${esc(local.pointsQuery||'')}" placeholder="Type in an object name to search for" aria-label="Search backups"></label></form>`,
 shown.length?`<div class="bk-scroll vb-grid" tabindex="0" role="region" aria-label="Backups"><table><thead><tr><th scope="col">Job Name</th><th scope="col">Creation Time</th><th scope="col">Restore Points</th><th scope="col">Repository</th><th scope="col">Immutable Until</th><th scope="col">Malware</th></tr></thead><tbody>${shown.map(g=>{
  const first=g.list[g.list.length-1],locked=g.list.filter(p=>p.until>L.now).map(p=>p.until);
  return `<tr class="vb-grp"><td><b>${esc(B.backupName(L,g.job,g.repo))}</b>${small(sources[g.job].label)}</td><td>${vdate(first.time)}</td><td>${g.list.length}</td><td>${repoLink(g.repo)}</td><td>${locked.length?vdate(Math.max(...locked)):'—'}</td><td>${g.list.some(p=>p.scan==='Alerte')?verdict('Infected'):''}</td></tr>`+
  g.list.map(p=>`<tr class="vb-sub"><td>${pointLink(p.id)} <span class="bk-sub">${esc(p.type==='Copie autonome'?'Full (copy)':p.full?'Full':'Increment')}</span></td><td>${vdate(p.time)}</td><td>${gib(p.size)}</td><td>${integrity(p)}</td><td>${lockInfo(p)}</td><td>${verdict(scanLabel(p.scan))}</td></tr>`).join('')
 }).join('')}</tbody></table></div>`:empty(repo?'No backups on '+repoName(repo):'No backups','Start a job, or check the selected node in the tree.',link('jobs','Jobs','primary')),
 hint('Choisir un point','Ouvre un point de restauration : le ruban Backup propose Validate (relecture de toute la chaîne), Scan Backup (antivirus) et Copy Backup. L’assistant Restore est en bas de la fiche. L’heure de capture est conservée à la copie, le verrou de destination est calculé à l’écriture.'))
}
function pointOptions(points=L.points){
 return points.map(p=>[p.id,p.id+' · '+B.backupName(L,p.job,p.repo)+' · '+vdate(p.time)])
}
function restoreWizard(p){
 const s=sources[p.job],targets=['Enclave','Recette','Dossier alternatif',...(p.job==='mail'?['Boîte témoin']:[])];
 const api=p.job==='mail'||p.job==='entra';
 const modesList=api?[['items','Restore items (Microsoft Graph)'],['all','Restore entire organization data']]:[['all','Entire VM restore'],['instant','Instant Recovery'],['items',p.job==='sql'?'Application items (SQL Server)':p.job==='ad'?'Application items (Active Directory)':'Guest files restore']];
 const chain=B.chain(L,p);
 const pages=[
  `<div class="vb-radio">${modesList.map(([k,l],i)=>`<label><input type="radio" name="rmode" value="${k}"${i===0?' checked':''}><span>${esc(l)}</span></label>`).join('')}</div>`+small('Entire VM / Instant Recovery restaurent la charge complète (« Tout »). Le mode granulaire restaure un seul élément.'),
  kv([['Restore point',esc(p.id+' · '+vdate(p.time))],['Backup',esc(B.backupName(L,p.job,p.repo))],['Repository',esc(repoName(p.repo))],['Chain',esc(chain.map(x=>x.id+(x.full?' (full)':'')).join(' → ')||'broken')],['Malware',esc(scanLabel(p.scan))]]),
  select('object','Item to restore (granular mode)',p.objects,p.objects[0],'Ignoré en Entire VM / Instant Recovery.'),
  select('target','Restore destination',targets,'Enclave','La production ne figure pas parmi les destinations.'),
  input('reason','Restore reason',p.job==='mail'?'Devis manquant · SD-241':'Exercice de restauration','Consigné dans l’historique de restauration.',120,false),
  text('Finish lance la session de restauration. Elle apparaît dans History › Restore, où le référent valide la recette.')
 ];
 return wizard('restore-'+p.id,['Restore Mode','Restore Point','Items','Destination','Reason','Summary'],pages,'Finish',submit(d=>B.restore(L,p.id,d.rmode==='items'?d.object:'Tout',d.target),t=>'Restore session '+t.id+' started. Business validation pending in History › Restore.',t=>'test/'+t.id));
}
function point(){
 const p=B.getPoint(L,id);if(!p)return missing('points');
 const chain=B.chain(L,p),children=L.points.filter(x=>x.parent===id),s=sources[p.job];
 const reasons=B.keep(L)[p.id]||[],related=L.points.filter(q=>q.origin===id);
 return stack(
 section(p.id+' · '+B.backupName(L,p.job,p.repo),stack(row(tag(p.type==='Copie autonome'?'Full (copy)':p.full?'Full':'Increment','info'),integrity(p),verdict(scanLabel(p.scan)),status(p.consistent,'Application-consistent','Crash-consistent')),kv([['Creation time',vdate(p.time)+' UTC'],['Age',min(L.now-p.time)],['Repository',repoLink(p.repo)],['Source restore point',pointLink(p.origin)],['Backup size',gib(p.size)],['Source size',gib(s.size)],['Immutability',lockInfo(p)],['Guest processing',esc(methodLabel(p.method))],['Encryption password',p.key?link('key/'+p.key,p.key):'None'],['Retention reason',esc(reasons.map(ruleLabel).join(' · ')||'Can be deleted')]]),
 actions(action('Validate',()=>B.verify(L,id),'Backup Validator: all files of the chain match their checksums.',null,'primary'),action('Scan Backup',()=>B.scan(L,id),r=>'Scan Backup · '+scanLabel(r))))),
 L.plan.incident?hint('Limite d’investigation · '+vdate(L.plan.cutoff)+' UTC',p.time>=L.plan.cutoff?'Point trop récent pour la reprise. Préserve cette version pour analyse.':'Vérifie la cohérence avec les journaux externes avant de restaurer dans l’enclave.',p.time>=L.plan.cutoff?'bad':'warn'):'',
 p.scan==='Alerte'?hint('Infected','Le signal détecté sur la chaîne interdit la restitution. Préserve le point et cherche une autre génération.','bad'):'',
 `<section class="bk-panel" id="vb-restore"><header><h3>Restore</h3></header><div class="bk-body">${text(s.test)}${restoreWizard(p)}</div></section>`,
 section('Restore point chain · '+chain.length,chain.length?steps(chain.map(q=>stepLine(q.id+' · '+(q.full?'Full':'Increment'),row(esc(vdate(q.time)),mono(q.key||'Not encrypted'),lockInfo(q)),row(pointLink(q.id),tag(gib(q.size)),q.id===id?tag('Selected','info'):tag('Parent')),B.reason(L,q)?'bad':'ok'))):hint('Broken chain','No accessible full backup in the catalog.','bad')),
 `<section class="bk-panel" id="vb-copy"><header><h3>Copy Backup</h3>${link('copies','Off-site Copies')}</header><div class="bk-body">${copyForm(p)}</div></section>`,
 p.repo==='cloud'&&p.mode!=='Aucun'?section('Legal hold',stack(text('Le gel maintient cette version indépendamment de la date de rétention. Sa levée laisse en vigueur toute durée restante.'),p.hold?button('Remove hold',()=>confirm('Remove the legal hold?','La date de verrouillage initiale reste applicable.','Remove hold',()=>mutate(()=>B.hold(L,id,false),'Hold removed.')),'danger'):action('Apply legal hold',()=>B.hold(L,id,true),'Legal hold applied.'))):'',
 details('Dependent restore points and copies',stack(pointRows(children),pointRows(related))),details('Technical details',kv([['Id',mono(p.id)],['Parent',pointLink(p.parent)],['Immutability mode',mono(p.mode)],['SQL log backup',min(p.log)],['Scanned',p.scanned!=null?vdate(p.scanned):'—'],['Items',list(p.objects.map(mono))]])))
}
function copyForm(p){
 const targets=repoOptions().filter(([key])=>key!==p.repo);
 return form('Copy '+p.id,select('repo','Target repository',targets,targets[0][0],'Taille d’une image autonome · '+gib(sources[p.job].size)),'Copy',submit(d=>B.copy(L,p.id,d.repo),q=>'Copy '+q.id+' created. Validate and scan it before removing the media.',q=>'point/'+q.id),'Copy Backup matérialise toute la chaîne en une image indépendante sur la cible. Les contrôles se refont sur la copie.')
}
function repos(){
 const rows=Object.entries(L.repo).map(([k,r])=>[repoLink(k),esc({local:'Linux (Hardened Repository)',cloud:'S3 Compatible',tape:'Tape library'}[k]),esc({local:'repo01.aurora.local',cloud:'s3-paris.aurora.local',tape:'vbr01 (MSL-Ondalis)'}[k]),mono({local:'/srv/vault',cloud:'aurora-backup-paris/veeam',tape:'ONDA01L9'}[k]),gib(r.limit),gib(r.limit-B.used(L,k)),esc(r.mode==='Aucun'?'—':(r.mode==='Linux'?'Immutable':r.mode)+' · '+r.days+' days'),status(B.ready(L,k),k==='tape'?'In library':'Available',k==='tape'?'Exported':'Unavailable')]);
 return stack(table('Backup Repositories',['Name','Type','Host','Path','Capacity','Free','Immutability','Status'],rows),
 section('Jobs targeting these repositories',table('Targets',['Job','Enabled','Repository','Backup copy','Last restore point'],Object.values(L.jobs).map(j=>[jobLink(j.id),status(j.enabled,'Yes','No'),repoLink(j.repo),j.copy?repoLink(j.copy):'—',pointLink(B.latest(L,j.id,j.repo)?.id)]))),
 hint('Portée des réglages','L’immuabilité s’applique aux nouvelles écritures. Elle ne raccourcit jamais le verrou d’un point existant. Dans le simulateur, une nouvelle écriture protégée prolonge au besoin le verrou de ses parents.'))
}
function repo(){
 const r=L.repo[id];if(!r)return missing('repos');
 const guidance={
 local:['Hardened Repository','Le dépôt exige le volume monté, le temps synchronisé, vault:vault en mode 700, le service veeamtransport actif au démarrage et SSH coupé. Ces contrôles se font sur la console locale de repo01.'],
 cloud:['S3 Object Lock','Le bucket est versionné. Governance autorise un contournement avec droit et demande explicites. Compliance interdit de réduire la durée d’une version protégée, même au compte racine. Veeam s’appuie sur Compliance.'],
 tape:['Tape','Import Tape place la cartouche dans la librairie pour écrire ou relire. Après contrôle, Export Tape la sort par l’I/E slot pour la remise au convoyeur. Une bande exportée figure dans l’inventaire sans être lisible.']
 };
 const pts=L.points.filter(p=>p.repo===id),locked=r.mode!=='Aucun';
 const fields=id==='tape'?check('online','Tape in library (imported)',r.online,'Décoché = cartouche exportée hors de la librairie.'):
  check('immutable','Make recent backups immutable for the number of days below',locked,id==='local'?'Hardened Repository : verrou posé par le service sur le système de fichiers XFS.':'S3 Object Lock : verrou posé sur chaque version d’objet.')+
  number('days','Immutability period (days)',r.days||(id==='local'?21:14),1,3650,'Veeam impose 7 jours minimum en production.')+
  (id==='cloud'?select('lockmode','Object Lock mode (bucket)',['Compliance','Governance'],r.mode==='Governance'?'Governance':'Compliance'):'')+
  check('online','Repository reachable',r.online,'Décoché = simulation de perte du site ou du serveur.');
 return stack(section(r.label,stack(storageBar(id),kv([['Location',esc(r.site)],['Type',esc(r.type)],['Free',gib(r.limit-B.used(L,id))],['Immutable restore points',pts.filter(p=>B.locked(L,p)).length]])),back('repos','Backup Repositories')),
 hint(...guidance[id]),
 `<section class="bk-panel" id="vb-repoform"><header><h3>${esc(id==='tape'?'Tape media':'Repository')}</h3></header><div class="bk-body">${form('Repository',fields+number('limit','Capacity (GB)',r.limit,Math.max(1,B.used(L,id)),1000000,'Impossible de descendre sous le volume occupé.'),'Apply',submit(d=>B.setRepo(L,id,readRepo(d)),'Repository settings saved.'))}</div></section>`,
 id==='local'?section('Managed server',row(status(B.hardened(L),'Hardened','Not hardened'),link('host','repo01 (Linux)'))):'',
 section('Restore points on this repository',pointRows(pts)),actions(link('capacity','Capacity Planning'),link('copies','Off-site Copies'),link('drill','Failure Simulation')))
}
function readRepo(d){
 if(id==='tape')return {online:!!d.online,limit:+d.limit};
 const on=!!d.immutable;
 return {mode:on?(id==='local'?'Linux':d.lockmode||'Compliance'):'Aucun',days:on?+d.days:0,online:!!d.online,limit:+d.limit};
}
function keys(){
 const data=Object.entries(L.key.versions);
 return stack(stats(metric('Active password',L.key.active,'Nouvelles écritures'),metric('Recovery tested',data.filter(([,k])=>k.tested).length+' / '+data.length,'Toutes générations'),metric('Unencrypted restore points',L.points.filter(p=>!p.key).length,'À requalifier')),
 table('Data Encryption Passwords',['Hint','Last edit','State','Escrow (SequestreAurora)','Recovery tested','Restore points','Actions'],data.map(([k,v])=>[link('key/'+k,k)+(k===L.key.active?small('Active'):''),vdate(v.created??-43200),status(v.available,'Available','Suspended'),status(v.escrow,'Escrowed','No'),status(v.tested,'Tested','No'),L.points.filter(p=>p.key===k).length,keyActions(k)])),
 hint('Séquestre','Seul l’indice du mot de passe est affiché. Escrow dépose le mot de passe dans le coffre SequestreAurora (hors domaine) ; Test recovery le relit depuis ce coffre et réactive une version suspendue. Add Password (ruban) ne rechiffre pas l’historique.'),
 section('Contrôles croisés',actions(link('drill','Failure Simulation'),link('group/object','Revue des versions'),link('points','Backups'))))
}
function keyActions(k){
 const v=L.key.versions[k];
 return actions(!v.escrow?action('Escrow',()=>B.keys(L,k,'escrow'),'Password '+k+' escrowed in SequestreAurora.'):tag('Escrowed','ok'),
 action('Test recovery',()=>B.keys(L,k,'test'),'Recovery from escrow succeeded · '+k,null,'primary'),
 v.available?button('Suspend',()=>confirm('Suspend '+k+'?','Every restore point encrypted with this password becomes unreadable until it is recovered from escrow.','Suspend',()=>mutate(()=>B.keys(L,k,'disable'),'Password suspended.')),'danger'):'')
}
function key(){
 const v=L.key.versions[id];if(!v)return missing('keys');
 const direct=L.points.filter(p=>p.key===id),dependent=L.points.filter(p=>p.key!==id&&B.chain(L,p).some(q=>q.key===id));
 return stack(section('Password '+id,kv([['Usage',id===L.key.active?'New backups':'History only'],['State',status(v.available,'Available','Suspended')],['Escrow',status(v.escrow,'Escrowed','No')],['Recovery tested',status(v.tested,'Tested','No')]])+keyActions(id)),section('Restore points encrypted with this password',pointRows(direct)),section('Indirect dependencies',pointRows(dependent)),hint('Changement de génération','Un incrément sous un nouveau mot de passe peut dépendre de sa base sous l’ancien. L’inventaire des références directes ne suffit pas pour décider d’un retrait.'))
}
function copies(){
 const rows=L.points.filter(p=>p.origin);
 const units=Object.keys(sources).map(job=>{
 const data=L.points.filter(p=>p.job===job);
 return [link('source/'+job,jobName(job)),...Object.keys(L.repo).map(repo=>{
 const items=data.filter(p=>p.repo===repo);
 return items.length?stack(pointLink(items[0].id),small(items.length+' point(s) · '+items.filter(p=>p.full).length+' autonomes')):'—'
 }),[...new Set(data.map(p=>L.repo[p.repo].site))].length]
 });
 return stack(section('Répartition hors production',table('Répartition',['Source',...Object.values(L.repo).map(r=>r.label),'Sites'],units)),section('Trajets réalisés',table('Trajets',['Source','Original','Copie','Lieu','Verrou','Lecture'],rows.map(p=>[esc(jobName(p.job)),pointLink(p.origin),pointLink(p.id),repoLink(p.repo),lockInfo(p),integrity(p)]),'Aucune copie matérialisée.')),
 section('Nouvelle copie',L.points.length?form('Choisir un point',select('point','Point de départ',pointOptions(),L.points[0]?.id),'Ouvrir pour copier',d=>go('point/'+d.point)):empty('Catalogue vide','Crée une image de départ avant la copie.',link('jobs','Jobs'))),
 hint('Indépendance','Deux chaînes sur le même support n’ajoutent aucun site de secours. Vérifie aussi les dépendances communes au coffre de clés, au lecteur et au plan de contrôle.'))
}
function compare(){
 const a=B.getPoint(L,id)||L.points[0],b=B.getPoint(L,extra)||L.points.find(p=>p!==a&&p.job===a?.job)||L.points.find(p=>p!==a);
 if(!a||!b)return empty('Deux points nécessaires','Crée une copie ou un second passage.',link('points','Catalogue'));
 const fields=[
 ['Source',p=>jobName(p.job)],['Capture UTC',p=>date(p.time)],['Dépôt',p=>repoName(p.repo)],['Site',p=>L.repo[p.repo].site],['Mode',p=>p.type],['Traitement',p=>p.method],['Lecture',p=>B.reason(L,p)||'Possible'],['Chaîne',p=>B.chain(L,p).map(x=>x.id).join(' → ')],['Stockage',p=>gib(p.size)],['Clé',p=>p.key||'Aucune'],['Fin du verrou',p=>p.until?date(p.until):'—'],['Gel',p=>p.hold?'Oui':'Non'],['Vérification',p=>p.verified?'Effectuée':'Absente'],['Analyse',p=>p.scan],['Objets',p=>p.objects.join(' · ')]
 ];
 const shared=B.chain(L,a).filter(x=>B.chain(L,b).includes(x));
 return stack(section('Versions à comparer',form('Comparer deux images',select('a','Première',pointOptions(),a.id)+select('b','Seconde',pointOptions(),b.id),'Comparer',d=>go('compare/'+d.a+'/'+d.b))),
 section('Différences de manifeste',table('Comparaison',['Attribut',a.id,b.id,'Comparaison'],fields.map(([name,fn])=>[esc(name),esc(fn(a)),esc(fn(b)),fn(a)===fn(b)?tag('Identique'):tag('Différent','info')]))),
 section('Dépendances communes',kv([['Parents partagés',shared.length?row(...shared.map(x=>pointLink(x.id))):'Aucun'],['Clé finale commune',a.key&&a.key===b.key?mono(a.key):'Aucune'],['Écart de capture',min(Math.abs(a.time-b.time))],['Même lieu',status(L.repo[a.repo].site!==L.repo[b.repo].site,'Sites distincts','Site commun')]])),actions(pointLink(a.id),pointLink(b.id)))
}
const ruleLabel=k=>({daily:'Jours',weekly:'Semaines',monthly:'Mois',yearly:'Années'}[k]||k);
function retention(){
 const reasons=B.keep(L),eligible=L.points.filter(p=>!reasons[p.id]&&B.ready(L,p.repo)),blocked=L.points.filter(p=>!reasons[p.id]&&!B.ready(L,p.repo));
 const volume=eligible.reduce((n,p)=>n+p.size,0);
 return stack(section('GFS · générations conservées',form('Rétention GFS',Object.entries(L.policy).map(([k,v])=>number(k,ruleLabel(k),v,k==='daily'?1:0,3650,k==='daily'?'Fenêtre glissante pour tous les points':'Nombre de périodes distinctes avec une complète')).join(''),'Enregistrer la rétention',submit(d=>B.retention(L,d),'Politique recalculée. La purge reste manuelle.'))),
 hint('Sélection des générations','Le laboratoire retient une complète par période et par couple charge / dépôt, en parcourant le catalogue des écritures récentes aux anciennes. Les parents nécessaires, les gels et les verrous s’ajoutent à cette sélection.'),
 stats(metric('Suppression possible',eligible.length,'Dépôts en ligne'),metric('Espace récupérable',gib(volume),'Volume logique'),metric('Supports absents',blocked.length,'Points à réexaminer')),
 section('Prévisualiser la purge',table('Justifications',['Point','Source','Capture UTC','Dépôt','Motifs de conservation','Taille'],L.points.map(p=>[pointLink(p.id),esc(jobName(p.job)),stamp(p.time),repoLink(p.repo),reasons[p.id]?esc(reasons[p.id].map(ruleLabel).join(' · ')):tag(B.ready(L,p.repo)?'Purge possible':'Dépôt absent','warn'),gib(p.size)]),'Aucun point à évaluer.')),
 section('Maintenance manuelle',text('Seuls les points non retenus sur un dépôt accessible seront retirés du catalogue. Les rapports historiques restent consultables.')+button('Purger les points expirés',()=>confirm('Confirmer la purge ?','La sélection comporte '+eligible.length+' point(s) pour '+gib(volume)+'. Cette opération supprime les versions de la simulation.','Confirmer la purge',()=>mutate(()=>B.purge(L),'Purge effectuée. Consulte le journal.')),'danger',!eligible.length)))
}



function tests(){
 const passed=L.tests.filter(t=>t.passed),schedule=L.schedule;
 return stack(stats(metric('Restore sessions',L.tests.length,'Toutes destinations'),metric('Validated',passed.length,'Recette métier'),metric('Test reminder',schedule.interval?schedule.interval+' days':'Off',schedule.interval?'Next · '+vdate(schedule.next):'À programmer')),
 testRows(L.tests),
 section('Restore test reminder',form('Restore test reminder',number('interval','Remind every (days)',schedule.interval,0,365,'0 suspend les rappels. Le contrôle reste manuel.'),'Apply',submit(d=>B.schedule(L,d.interval),'Restore test reminder saved.'))),
 section('À contrôler',eventRows(L.ev.filter(e=>e.category==='Exercices'&&e.status==='À faire'))),hint('Conserver la preuve','Chaque restauration crée une session. Le référent de la charge valide la recette depuis la session, puis Issue report fige l’état du plan à cet instant.'))
}
function testRows(rows){
 return table('Restore',['Name','Restore Type','Initiated By','Status','Start Time','Destination','Business validation'],rows.map(t=>[link('test/'+t.id,t.id+' · '+sources[t.job].label.split(' ')[0])+small(t.object),esc(t.object==='Tout'?(t.target==='Enclave'?'Entire VM restore':'Entire VM restore'):t.job==='mail'?'Microsoft 365 items':t.job==='sql'?'Application items':'Guest files restore'),'AURORA\\quentin',verdict('Success'),vdate(t.time),esc(t.target),status(t.passed,'Validated','Pending')+small(t.reviewer)]),'No restore sessions yet.')
}
function test(){
 const t=L.tests.find(t=>t.id===id);if(!t)return missing('tests');
 const p=B.getPoint(L,t.point),s=sources[t.job];
 return stack(section('Restore session '+t.id+' · '+s.label,kv([['Start time',vdate(t.time)],['Restore point',pointLink(t.point)],['Item',esc(t.object==='Tout'?'Entire VM':t.object)],['Destination',esc(t.target)],['Duration',min(t.minutes)],['Restore point age',p?min(t.time-p.time):'Restore point removed'],['Business validation',status(t.passed,'Validated','Pending')]]),back('tests','Restore')),
 p?section('Prerequisites',stack(row(integrity(p),verdict(scanLabel(p.scan)),status(p.consistent,'Application-consistent','Crash-consistent')),actions(action('Validate',()=>B.verify(L,p.id),'Chain read successfully.'),action('Scan Backup',()=>B.scan(L,p.id),r=>'Scan Backup · '+scanLabel(r)),pointLink(p.id)))):hint('Restore point expired','La session reste dans l’historique mais le point n’est plus disponible pour un nouveau rapport.','warn'),
 section('Business validation',stack(hint('Contrôles attendus · '+s.owner,s.test),t.passed?row(tag('Validated by '+t.reviewer,'ok'),action('Issue report',()=>B.report(L,id),r=>'Report '+r.id+' issued.',r=>'report/'+r.id,'primary')):form('Validate restore',select('reviewer','Validated by',roles,s.owner)+check('done','Je confirme les contrôles décrits pour cet objet',false,'Attestation de recette simulée.'),'Validate',submit(d=>{B.requireState(d.done,'Confirme la réalisation des contrôles métier.');B.accept(L,id,d.reviewer)},'Validation saved. You can issue the report.')))),
 section('Recovery plan at this time',kv([['Steps completed',L.plan.started.length+' / '+Object.keys(stages).length],['Plan time',min(L.plan.elapsed)],['RTO',min(L.plan.rto)]]),link('plan','Recovery Plans')),
 section('Reports for this session',reportRows(L.reports.filter(r=>r.test===t.id))))
}
function reportRows(rows){
 return table('Rapports',['Référence','Émission UTC','Charge','Objet','Valideur','Point','Temps du plan'],rows.map(r=>[link('report/'+r.id,r.id),stamp(r.issued),esc(jobName(r.job)),esc(r.object),esc(r.reviewer),pointLink(r.point),r.steps.length?min(r.elapsed):'Non exercé']),'Aucun rapport émis sur ce périmètre.')
}
function reports(){
 const coverage=new Set(L.reports.map(r=>r.job)),all=new Set(L.reports.filter(r=>r.object==='Tout').map(r=>r.job));
 return stack(stats(metric('Preuves',L.reports.length,'Versions figées'),metric('Charges documentées',coverage.size,'Au moins un objet'),metric('Charges intégrales',all.size,'Au moins une image entière')),
 section('Registre des restitutions',reportRows(L.reports),link('tests','Émettre depuis un essai')),
 section('Périmètre restant',table('Preuves par charge',['Source','Dernière preuve','Preuve intégrale','Responsable'],Object.entries(sources).map(([id,s])=>{const r=L.reports.find(r=>r.job===id);return [link('source/'+id,s.label),r?link('report/'+r.id,r.id):'—',status(all.has(id)),esc(s.owner)]}))),
 hint('Lecture des mesures','La durée d’une copie granulaire ne prédit pas la reprise du service. Le temps du plan est pertinent si toutes les étapes sont validées. Les rapports sont des instantanés pédagogiques, sans signature cryptographique.'))
}
function report(){
 const r=L.reports.find(r=>r.id===id);if(!r)return missing('reports');
 const complete=r.steps.length===Object.keys(stages).length;
 return stack(`<article class="bk-paper"><header><span class="bk-eyebrow">Aurora · preuve de restitution</span><h2>${esc(r.id)} / ${esc(jobName(r.job))}</h2>${row(stamp(r.issued),tag('Recette validée','ok'))}</header>
 ${kv([['Essai',link('test/'+r.test,r.test)],['Capture',stamp(r.sourceTime)],['Début du test',stamp(r.time)],['Dépôt',esc(repoName(r.repo))],['Chaîne',row(...r.chain.map(pointLink))],['Traitement',esc(r.method)],['Analyse',verdict(r.scan)],['Objet restitué',esc(r.object)],['Cible',esc(r.target)],['Durée technique',min(r.minutes)]])}
 <h3>Validation de ${esc(r.reviewer)}</h3>${text(r.result)}
 <h3>Mesures à l’émission</h3>${kv([['Âge / RPO',row(tag(min(r.age)+' / '+min(r.rpo),r.age<=r.rpo?'ok':'bad'))],['Plan / RTO',complete?tag(min(r.elapsed)+' / '+min(r.rto),r.elapsed<=r.rto?'ok':'bad'):tag('Partiel · '+r.steps.length+' étape(s)','warn')],['Ordre validé',esc(r.steps.map(k=>stages[k].label).join(' → ')||'Aucune étape')]])}
 ${small('Registre d’exercice · heure UTC · les changements ultérieurs ne réécrivent pas cette preuve.')}</article>`,
 actions(link('trace/'+r.point,'Voir les références'),link('reports','Tous les rapports'),link('notes','Consigner les écarts')))
}
function trace(){
 const p=B.getPoint(L,id),reports=L.reports.filter(r=>r.chain.includes(id)),tests=L.tests.filter(t=>t.point===id);
 return stack(section('Référence '+id,p?kv([['Charge',esc(jobName(p.job))],['Capture',stamp(p.time)],['Origine',pointLink(p.origin)],['Chaîne requise',row(...B.chain(L,p).map(q=>pointLink(q.id)))]]):text('Cette image a quitté le catalogue. Les attestations figées restent disponibles.')),
 section('Copies issues de ce point',pointRows(L.points.filter(q=>q.origin===id))),section('Essais directs',testRows(tests)),section('Rapports utilisant cette référence',reportRows(reports)),
 section('Journal associé',eventRows(L.ev.filter(e=>e.detail.split(/\W+/).some(t=>[id,...idList(tests),...idList(reports)].includes(t))))))
}

function targets(){
 const a=L.plan;
 return form('Objectifs de reprise',number('rpo','RPO en minutes',a.rpo,1,10080,'Âge maximal au moment de la rupture.')+
 number('rto','RTO en minutes',a.rto,1,10080,'Jusqu’au service rendu.')+
 number('mtd','MTD en minutes',a.mtd,2,43200,'Doit rester supérieur au RTO pour ce service.')+
 owners('owner',a.owner||'Karim'),'Enregistrer les objectifs',submit(d=>B.budget(L,d),'Objectifs consignés.'));
}
function plan(){
 const a=L.plan, complete=a.started.includes('vente');
 return stack(
 stats(metric('Perte admissible',min(a.rpo),'RPO'),metric('Service à rétablir',min(a.rto),'RTO'),metric('Interruption maximale',min(a.mtd),'MTD'),metric('Plan exercé',min(a.elapsed),complete?'Vente témoin terminée':'Durée partielle',a.elapsed<=a.rto?'ok':'bad')),
 section('Contrat de reprise',targets(),link('window','Calculer la fenêtre')),
 section('Zone de reprise',stack(row(status(a.isolated,'Enclave isolée','Isolement à préparer'),a.incident?status(a.clean,'Accès assainis','Accès à vérifier'):''),
 text('L’enclave reçoit des services reconstruits. Les opérations du plan simulent leur recette et n’agissent jamais sur la production.'),
 actions(!a.isolated?action('Ouvrir l’enclave',()=>B.isolate(L),'Zone isolée prête.',null,'primary'):'',
 a.incident&&a.isolated&&!a.clean?action('Assainir les accès',()=>B.sanitize(L),'Accès de secours assainis.'): '',
 a.incident?link('incident','Chronologie de crise'):link('tests','Essais fonctionnels')))),
 section('Ordre de redémarrage',steps(Object.entries(stages).map(([k,s])=>{
 const done=a.started.includes(k), wait=s.needs.some(dep=>!a.started.includes(dep)), locked=!a.isolated||wait;
 return stepLine(s.label,text(s.check),row(tag(min(s.minutes)),done?tag('Validé','ok'):
 locked?tag(wait?'Attendre '+s.needs.map(x=>stages[x].label).join(', '):'Isoler d’abord','warn'):
 action('Valider '+s.label,()=>B.step(L,k),'Étape validée.')),done?'ok':locked?'warn':'info');
 })),link('matrix','Voir les dépendances')),
 section('Décision de remise en service',stack(kv([['Décideur',esc(a.owner||'À désigner')],['Critère',a.incident?'Vente témoin, preuve SQL complète et accès assainis':'Vente témoin et RTO respecté'],['Décision',status(a.approved,'Ouverture progressive autorisée','En attente')]]),
 actions(!a.approved&&complete?action('Autoriser l’ouverture progressive',()=>B.approve(L),'Décision de Karim enregistrée.',null,'primary'):'',link('tests','Valider la recette ou émettre la preuve'),link('reports','Relire les rapports'))))
 );
}
function incident(){
 const a=L.plan;
 if(!a.incident)return section('Situation nominale',stack(text('Aucun incident déclaré dans cet atelier. Le plan est disponible pour un exercice isolé.'),link('plan','Recovery Plans','primary')));
 const candidates=L.points.filter(p=>p.job==='sql').slice().sort((x,y)=>y.time-x.time);
 return stack(
 hint('Siège confiné', 'Garde le coffre local déconnecté. Récupère les accès depuis un poste sain. La limite d’investigation est fixée au premier indice crédible dans cet exercice.','warn'),
 section('Repères UTC',kv([['Déclaration',stamp(a.declaredAt??0)],['Premier indice',stamp(a.cutoff)],['Point le plus ancien admissible',stamp((a.declaredAt??0)-a.rpo)],['Enclave',status(a.isolated)],['Secrets de secours',status(a.clean)]]),link('window','Fenêtre de reprise')),
 section('Candidats SQL',table('Points en crise',['Point','Capture','Fenêtre','Analyse','Lisibilité','Protection'],candidates.map(p=>[pointLink(p.id),stamp(p.time),verdict(p.time>=a.cutoff?'Suspect':p.time<(a.declaredAt??0)-a.rpo?'Hors RPO':'Candidat'),verdict(p.scan),esc(B.reason(L,p)||'Accessible'),lockInfo(p)]))),
 section('Actions de reprise',actions(link('plan','Préparer l’enclave','primary'),link('keys','Récupérer une clé'),link('tests','Recettes'),link('events','Journal'))),
 section('Faits sauvegarde',eventRows(L.ev.filter(e=>['Confinement','Réseau','Identités','Analyse','Décision','Gel'].includes(e.category))))
 );
}
function windowReport(){
 const a=L.plan, cutoff=a.incident?a.cutoff:L.now+1, lower=(a.incident?(a.declaredAt??0):L.now)-a.rpo;
 const pts=L.points.slice().sort((x,y)=>x.time-y.time);
 const ok=pts.filter(p=>p.time>=lower&&p.time<cutoff&&!B.reason(L,p));
 const ready=ok.filter(p=>p.consistent&&p.verified&&p.scan==='Sans détection');
 return stack(stats(metric('Début inclus',date(lower),'Déclaration moins RPO'),metric('Fin',a.incident?date(cutoff):date(L.now),a.incident?'Premier indice exclu':'Heure courante'),metric('Accessibles',ok.length,'Dans la fenêtre'),metric('Préqualifiés',ready.length,'Relus, analysés, cohérents')),
 lower>=cutoff?hint('Fenêtre vide','La date maximale de confiance est antérieure au plus ancien point toléré. Documente l’écart de perte et fais arbitrer les alternatives.','bad'):
 section('Points dans la fenêtre',table('Fenêtre',['Point','Charge','Horodatage','Dépôt','Intégrité','Traitement','Analyse'],ok.map(p=>[pointLink(p.id),esc(jobName(p.job)),stamp(p.time),repoLink(p.repo),integrity(p),esc(p.method),verdict(p.scan)]))),
 section('Points écartés',table('Écartés',['Point','Charge','Capture','Motif'],pts.filter(p=>!ok.includes(p)).map(p=>[pointLink(p.id),esc(jobName(p.job)),stamp(p.time),esc(p.time<lower?'Plus ancien que la perte tolérée':p.time>=cutoff?'Capture trop récente':B.reason(L,p))]))),
 hint('Qualification','Les points de cette fenêtre restent des candidats. L’analyse peut manquer une compromission. Rapproche le résultat avec la chronologie externe et la recette métier.'),
 actions(link('plan','Plan de reprise'),link('transfer','Estimer le transfert'),link('reports','Consulter les preuves')));
}
function transfer(){
 const d=local.transfer||{size:240,rate:1000,efficiency:70,setup:12,review:15};
 const result=B.transfer(d.size,d.rate,d.efficiency,d.setup,d.review);
 const a=L.plan, residual=a.rto-result.total;
 return stack(
 section('Circuit de restitution',form('Estimer la durée',number('size','Volume à relire en Gio',d.size,1,1000000,'Volume restauré, avec les dépendances et la marge retenue.')+
 number('rate','Débit nominal en Mbit/s',d.rate,1,100000)+number('efficiency','Part utile du débit (%)',d.efficiency,1,100,'Intègre les protocoles et limites du chemin.')+
 number('setup','Préparation (min)',d.setup,0,1440)+number('review','Recette (min)',d.review,0,1440),'Calculer',data=>{local.transfer=data;render()})),
 stats(metric('Transfert',min(result.minutes),'Conversion Gio vers bits'),metric('Durée estimée',min(result.total),'Préparation et recette incluses'),metric('Solde RTO',min(residual),residual>=0?'Pour les autres dépendances':'Dépassement',residual>=0?'ok':'bad')),
 section('Comparaison des chemins',table('Transferts',['Circuit témoin','Nominal','Utile','Copie','Total avec préparation et recette'],[['Inter-site',200,75],['Lien local',1000,70],['Segment de reprise',2500,60]].map(([label,rate,eff])=>{
 const estimate=B.transfer(d.size,rate,eff,d.setup,d.review);
 return [label,fmt(rate)+' Mbit/s',fmt(rate*eff/100)+' Mbit/s',min(estimate.minutes),min(estimate.total)];
 })),
 link('plan','Contrat RTO')),hint('Chemin critique','Sur un transfert réel, compare le débit observé du support, du réseau et de la cible. Ajoute l’attente de montage, les vérifications, la décompression et les tâches qui ne se chevauchent pas.'));
}
function capacity(){
 const sizes=Object.keys(L.repo).map(repo=>storageBar(repo));
 return stack(section('Occupation par support',grid(...sizes)),
 section('Projection des écritures',form('Prévoir',select('job','Tâche',labels(sources),'sql')+
 number('days','Horizon en jours',7,1,365),'Calculer',d=>{local.horizon=d.days;go('forecast/'+d.job)}),
 text('Le calcul part de la cadence, du cycle et des tailles du modèle. La purge, la compression et la déduplication restent exclues de ce budget.')),
 section('Répartition du catalogue',table('Capacité',['Charge','Taille d’une complète','Données modifiées','Inventaire local','Inventaire distant','Inventaire bande'],Object.entries(sources).map(([k,s])=>[
 jobLink(k),gib(s.size),gib(s.delta),...Object.keys(L.repo).map(repo=>gib(L.points.filter(p=>p.job===k&&p.repo===repo).reduce((n,p)=>n+p.size,0)))
 ]))),hint('Rétention et capacité','Allonger un verrou immobilise la place jusqu’à échéance. Avant tout changement, estime aussi les chevauchements de chaînes et le coût de récupération hors site.'));
}
function forecastView(){
 const j=L.jobs[id];if(!j)return missing('capacity');
 const days=local.horizon||7, f=B.forecast(L,id,days), r=L.repo[j.repo];
 return stack(
 stats(metric('Nouvelles écritures',gib(f.total),f.count+' passages sur '+days+' j'),metric('Lecture source',gib(f.read),'Effet de la cadence et du CBT'),metric('Copies autonomes',gib(f.copies),j.copy?repoName(j.copy):'Seconde destination absente'),metric('Solde principal',gib(f.free),f.free<0?'Saturation prévue':r.label,f.free<0?'bad':'ok')),
 section('Séquence modélisée',table('Projection',['Passage','Type','Écrit','Lu sur la source','Cumul'],f.series.map(x=>[
 fmt(x.index),tag(x.isFull?'Complète':j.mode,x.isFull?'info':'neutral'),gib(x.size),gib(x.sourceRead),gib(x.total)
 ]),'Aucune période entière dans cet horizon.'),small(f.count>f.series.length?'Premières '+f.series.length+' écritures affichées.':'Horizon complet affiché.')),
 section('Hypothèses',kv([['Tâche',jobLink(id)],['Cadence',min(j.interval)],['Mode',esc(j.mode)],['Cycle',fmt(j.cycle)+' passages'],['Image la plus volumineuse',gib(f.max)],['Complètes',f.full],['Destination de copie',j.copy?repoLink(j.copy):'Aucune']]),back('capacity','Capacité')),
 hint('Interprétation','Le budget raisonne sur des écritures brutes. Vérifie les mêmes ordres de grandeur avec des mesures par génération avant de retenir un dimensionnement.'));
}
function timeline(){
 const active=Object.values(L.jobs).filter(j=>j.enabled);
 const preview=local.projection;
 return stack(
 stats(metric('Heure simulée',date(L.now),'UTC'),metric('Tâches actives',active.length,'Cadence calculée en minutes'),metric('Recette suivante',L.schedule.interval?date(L.schedule.next):'À programmer','Rappel périodique')),
 section('Déplacer l’horloge',form('Horloge',number('minutes','Minutes à avancer',60,1,43200,'Le modèle traite les passages dus jusqu’à l’heure demandée.'),
 'Avancer',submit(d=>{B.advance(L,d.minutes);delete local.projection},'Heure mise à jour.')),link('calendar','Échéancier')),
 section('Prévisualiser sans exécuter',form('Prévision',number('minutes','Horizon en minutes',60,1,43200),'Prévisualiser',d=>{
 local.projection={at:L.now,seq:L.seq,data:B.project(L,d.minutes)};render();
 })),
 preview&&preview.at===L.now&&preview.seq===L.seq?section('Estimation au '+date(preview.data.end)+' UTC',stack(runRows(preview.data.runs,true),
 table('Variation de capacité',['Dépôt','Avant','Après','Reste'],preview.data.storage.map(r=>[repoLink(r.repo),gib(r.initial),gib(r.final),gib(r.remaining)])),
 alertRows(preview.data.alerts))):'',
 section('Prochaines collectes',table('Collectes à venir',['Tâche','Échéance','Cadence','Dépôt'],active.slice().sort((a,b)=>a.next-b.next).map(j=>[jobLink(j.id),stamp(j.next),min(j.interval),repoLink(j.repo)]))),
 section('Exécutions déjà enregistrées',runRows(L.runs),link('runs','Ouvrir les sessions')));
}
function calendar(){
 const upcoming=Object.values(L.jobs).filter(j=>j.enabled).map(j=>[j.next,jobName(j.id),'Collecte',jobLink(j.id)]);
 if(L.schedule.interval)upcoming.push([L.schedule.next,'Contrôle de restauration','Recette',link('tests','Restore')]);
 for (const [k,v] of Object.entries(L.exceptions)) upcoming.push([v.until,fields[k].title,'Dérogation',link('control/'+k,'Contrôle')]);
 for (const p of L.points) if(p.until>L.now) upcoming.push([p.until,p.id,'Fin du verrou',pointLink(p.id)]);
 upcoming.sort((a,b)=>a[0]-b[0]);
 return stack(section('Échéances UTC',table('Échéances',['Date','Type','Objet','Accès'],upcoming.map(([when,what,type,ref])=>[stamp(when),tag(type),esc(what),ref]),'Aucune échéance enregistrée.')),
 section('État des engagements',actions(link('timeline','Lab Clock'),link('tests','Rappel de recette'),link('retention','Politique GFS'),link('reviews','Contrôles'))),
 hint('Expiration','La fin d’un verrou rend une suppression possible du point de vue du stockage. Le calendrier GFS, le gel spécifique et les dépendances peuvent encore imposer la conservation.'));
}
function drill(){
 return stack(hint('Panne simulée','Le calcul clone l’état du laboratoire. Les dépôts et les clés réels de la mission gardent leur réglage.'),
 section('Perte de dépendances',form('Définir une panne',select('repo','Dépôt indisponible',[['','Tous disponibles'],...repoOptions()],'local')+
 select('key','Clé indisponible',[['','Toutes disponibles'],...keyOptions()],''),
 'Éprouver le catalogue',submit(d=>{
 const record={id:'S'+(L.seq+1),time:L.now,repo:d.repo,key:d.key,rows:B.drill(L,d.repo,d.key)};
 L.scenarios.unshift(record);B.entry(L,'Simulation',record.id+' · test de dépendances');return record;
 },r=>'Simulation '+r.id+' enregistrée.',r=>'simulation/'+r.id))),
 section('Historique des simulations',table('Simulations',['Référence','Heure','Dépôt perdu','Clé perdue','Points devenus illisibles'],L.scenarios.map(s=>[
 link('simulation/'+s.id,s.id),stamp(s.time),s.repo?esc(repoName(s.repo)):'Aucun',mono(s.key||'Aucune'),s.rows.reduce((n,r)=>n+r.lost,0)
 ]))));
}
function simulation(){
 const s=L.scenarios.find(s=>s.id===id);if(!s)return missing('drill');
 return stack(section('Conditions de '+id,kv([['Heure',stamp(s.time)],['Dépôt',esc(s.repo?repoName(s.repo):'Aucun')],['Clé',mono(s.key||'Aucune')]]),back('drill','Pannes simulées')),
 section('Résultat par charge',table('Résultat de panne',['Charge','Lisibles avant','Lisibles après','Âge après','Préqualifié après','Obstacle à la lecture'],s.rows.map(r=>[
 jobLink(r.id),r.before.valid,r.after.valid,metricAge(r.after),pointLink(r.after.latestSafe?.id),esc(r.reason||'Aucun sur le dernier point')
 ]))),hint('Étape suivante','Exerce une restauration depuis la copie survivante avec un catalogue de secours. Une simulation d’accessibilité écarte certaines architectures, puis l’essai confirme l’usage de la copie.'));
}
function matrix(){
 const points=L.points.filter(p=>p.key||p.parent);
 return stack(section('Démarrage du service',table('Dépendances du plan',['Étape','Prérequis','Durée','Validation'],Object.entries(stages).map(([k,s])=>[
 esc(s.label),esc(s.needs.map(d=>stages[d].label).join(' → ')||'Enclave isolée'),min(s.minutes),status(L.plan.started.includes(k),'Terminée','En attente')
 ])),link('plan','Ouvrir le plan')),
 section('Lecture des points',table('Dépendances de lecture',['Point','Parent','Références de clés','Supports','Lisibilité'],points.map(p=>{
 const chain=B.chain(L,p), keys=[...new Set(chain.map(x=>x.key).filter(Boolean))], repos=[...new Set(chain.map(x=>x.repo))];
 return [pointLink(p.id),pointLink(p.parent),row(...keys.map(k=>link('key/'+k,k))),row(...repos.map(repoLink)),esc(B.reason(L,p)||'Accessible')];
 })),link('drill','Tester les défaillances')),hint('Dépendance masquée','Une clé historique peut être nécessaire alors que la dernière image référence une version plus récente. Remonte toute la chaîne.'));
}
function auditRows(records){
 return table('Contrôles',['Contrôle','Valeur','Responsable','Priorité','Verdict','Dernière preuve'],records.map(a=>[
 link('control/'+a.id,fields[a.id].title),esc(a.value),esc(a.owner),verdict(a.priority),verdict(a.status),
 a.last?small(a.last.note)+stamp(a.last.time):'—'
 ]));
}
function audit(){
 const data=B.score(L);
 return stack(stats(metric('En conformité',data.ok+' / '+data.count,'Profil de référence Aurora'),metric('Éprouvés',data.verified,'Revue récente au réglage courant'),metric('Critiques ouverts',data.urgent,'Sans dérogation active',data.urgent?'bad':'ok')),
 section('Dossiers de contrôle',grid(...Object.values(groups).map(g=>{
 const d=B.score(L,g.id);
 return '<article class="bk-audit-card">'+row(link('group/'+g.id,g.title),tag(g.label,'info'))+
 text(g.caseText)+meter(d.verified,d.count,'Éprouvés')+small(d.ok+' conformes · '+g.owner)+'</article>';
 }))),section('Écarts critiques',auditRows(data.list.filter(a=>a.priority==='Critique'&&!a.compliant&&!a.waiver)),
 link('reviews','Registre des revues')),actions(link('matrix','Dépendances'),link('exports','Bilans figés'),link('notes','Suivi des écarts')));
}
function group(){
 const g=groups[id];if(!Object.hasOwn(groups,id))return missing('audit');
 const d=B.score(L,id);
 return stack(section(g.title,stack(text(g.caseText),row(tag(g.owner,'info'),tag(d.ok+' conformes'),tag(d.verified+' éprouvés','ok'))),back('audit','Dossiers')),
 section('Contrôles du dossier',auditRows(d.list)),
 section('Figer le bilan',stack(text('Le bilan conserve les valeurs et les dernières revues. Une correction effectuée ensuite apparaîtra dans le dossier courant et dans un nouveau bilan.'),
 actions(action('Émettre le bilan',()=>B.exportAudit(L,id),r=>'Bilan '+r.id+' figé.',r=>'auditfile/'+r.id,'primary'),link('exports','Consulter les bilans')))),
 section('Restes à traiter',table('Restes à traiter',['Contrôle','Verdict','Travail à réaliser','Pièce attendue'],d.list.filter(a=>!a.verified).map(a=>[
 link('control/'+a.id,fields[a.id].title),verdict(a.status),esc(fields[a.id].action),esc(fields[a.id].evidence)
 ]),'Chaque contrôle de ce dossier est éprouvé.')));
}
function control(){
 if(!Object.hasOwn(fields,id))return missing('audit');
 const f=fields[id], a=B.audit(L,id);
 return stack(
 section(f.title,kv([['Dossier',link('group/'+f.group,groups[f.group].title)],['Responsable',esc(a.owner)],['Priorité',verdict(a.priority)],['État',verdict(a.status)],['Valeur attendue',esc(f.expected)],['Valeur actuelle',esc(a.value)]])),
 hint('Risque couvert',f.risk,a.compliant?'info':'warn'),
 section('Réglage de la politique',form('Modifier le contrôle',select('value','Choix autorisé',f.choices,a.value),'Enregistrer le contrôle',submit(d=>B.changeControl(L,id,d.value),'Contrôle enregistré.'))),
 section('Revue contradictoire',stack(kv([['Exercice',esc(f.action)],['Pièce à référencer',esc(f.evidence)]]),
 form('Consigner la revue',owners('owner',a.owner)+input('note','Référence et observation','','Identifiant d’exercice ou de ticket, sans secret.',240)+check('pass','Preuve examinée et contrôle réussi',false),
 'Consigner la revue',submit(d=>B.review(L,id,d.owner,d.note,!!d.pass),'Revue consignée.')))),
 section('Contrôles liés',table('Contrôles liés',['Contrôle','État courant'],a.related.map(r=>[link('control/'+r.id,fields[r.id].title),status(r.ok,'Conforme','Écart')]),'Aucun contrôle lié.')),
 !a.compliant?section('Dérogation bornée',stack(
 a.waiver?kv([['Expiration',stamp(a.waiver.until)],['Motif',esc(a.waiver.reason)]]):text('Aucune dérogation active.'),
 form('Consigner une dérogation',number('days','Validité en jours',Math.min(7,a.deadline),1,a.deadline)+area('reason','Risque accepté et mesure provisoire'),
 'Consigner la dérogation',submit(d=>B.waive(L,id,d.days,d.reason),'Dérogation enregistrée.')))):'',
 section('Historique du contrôle',reviewRows(L.reviews.filter(r=>r.id===id)),link('reviews','Toutes les revues')));
}
function reviewRows(data){
 return table('Revues',['UTC','Contrôle','Valeur testée','Signataire','Résultat','Référence'],data.map(r=>[
 stamp(r.time),link('control/'+r.id,fields[r.id].title),esc(r.value),esc(r.owner),status(r.pass,'Succès','À revoir'),esc(r.note)
 ]),'Aucune revue enregistrée.');
}
function reviews(){
 const latest=Object.keys(fields).map(k=>B.audit(L,k));
 return stack(stats(metric('Actes de revue',L.reviews.length,'Réglages et recettes'),metric('Preuves en vigueur',latest.filter(r=>r.verified).length,'Profil courant et 90 jours maximum'),metric('Dérogations actives',latest.filter(r=>r.waiver).length,'Suivre avant échéance')),
 section('Registre des actes',reviewRows(L.reviews),link('audit','Sélectionner un dossier')),
 section('Dérogations à suivre',table('Dérogations',['Contrôle','Échéance','Responsable','Motif'],latest.filter(r=>r.waiver).map(r=>[
 link('control/'+r.id,fields[r.id].title),stamp(r.waiver.until),esc(r.owner),esc(r.waiver.reason)
 ]),'Aucune dérogation en vigueur.')),hint('Version courante','Un changement de politique exige une nouvelle revue. La preuve courante dépend de la valeur attestée et de l’âge de la revue.'));
}
function exportRows(exports){
 return table('Bilans',['Bilan','Dossier','Émission','Conformes','Éprouvés','Responsable'],exports.map(r=>[
 link('auditfile/'+r.id,r.id),link('group/'+r.group,groups[r.group].title),stamp(r.time),r.ok+' / '+r.items.length,r.verified+' / '+r.items.length,esc(r.owner)
 ]),'Aucun bilan figé.');
}
function exportsView(){
 return stack(section('Bilan d’un dossier',form('Émettre un bilan',select('group','Dossier',Object.values(groups).map(g=>[g.id,g.title]),'access'),
 'Émettre le bilan',submit(d=>B.exportAudit(L,d.group),r=>'Bilan '+r.id+' enregistré.',r=>'auditfile/'+r.id))),
 section('Versions archivées',exportRows(L.exports)),
 hint('Portée du registre','La preuve d’une restitution se trouve dans Rapports. Les bilans attestent des paramètres et des revues d’un dossier à une date donnée.'));
}
function auditfile(){
 const r=L.exports.find(x=>x.id===id);if(!r)return missing('exports');
 const g=groups[r.group], other=L.exports.filter(x=>x.group===r.group&&x.id!==r.id);
 return stack(
 section(g.title+' · '+r.id,kv([['Émission',stamp(r.time)],['Responsable',esc(r.owner)],['Conformes',r.ok+' / '+r.items.length],['Éprouvés',r.verified+' / '+r.items.length]]),back('exports','Bilans')),
 section('Configuration et preuves à cette date',auditRows(r.items),link('group/'+r.group,'État courant')),
 section('Observer les changements',stack(
 actions(link('diff/'+id+'/courant','Comparer à l’état courant','primary'),...other.slice(0,5).map(x=>link('diff/'+id+'/'+x.id,'Comparer à '+x.id))),
 exportRows(other))),
 section('Écarts ouverts à l’émission',table('Écarts à l’émission',['Contrôle','État','Motif de dérogation à cette date'],r.items.filter(a=>!a.compliant).map(a=>[
 link('control/'+a.id,fields[a.id].title),verdict(a.status),a.waiver?esc(a.waiver.reason):'—'
 ]),'Aucun écart à l’émission.')));
}
function diffView(){
 const r=L.exports.find(x=>x.id===id),other=L.exports.find(x=>x.id===extra);
 if(!r||(extra!=='courant'&&other?.group!==r.group))return missing('exports');
 const current=other?other.items:B.score(L,r.group).list;
 const rows=r.items.map(a=>[a,current.find(b=>b.id===a.id)]).filter(([a,b])=>
 b&&(a.value!==b.value||a.status!==b.status||a.last?.note!==b.last?.note||a.last?.time!==b.last?.time)
 );
 return stack(section('Périmètre',kv([['Dossier',esc(groups[r.group].title)],['Référence',link('auditfile/'+r.id,r.id)],['Comparé à',other?link('auditfile/'+other.id,other.id):'Profil courant'],['Changements',rows.length]])),
 section('Écarts de réglage et de preuve',table('Écarts comparés',['Contrôle','Valeur avant','Valeur après','Statut avant','Statut après','Preuve avant','Preuve après'],rows.map(([a,b])=>[
 link('control/'+a.id,fields[a.id].title),esc(a.value),esc(b.value),verdict(a.status),verdict(b.status),esc(a.last?.note||'—'),esc(b.last?.note||'—')
 ]),'Aucun changement sur ce dossier.')));
}
function notes(){
 const scopes=[['Quart','Passage de quart'],['Incident','Incident'],['PRA','Plan de reprise'],...Object.values(groups).map(g=>[g.title,g.title])];
 return stack(
 section('Consigne de suivi',form('Ouvrir une consigne',select('scope','Périmètre',scopes,'Quart')+owners()+area('body','Observation et action attendue'),
 'Ouvrir la consigne',submit(d=>B.note(L,d.scope,d.owner,d.body),n=>'Consigne '+n.id+' ouverte.',n=>'note/'+n.id))),
 section('Registre des décisions',table('Consignes',['Référence','Création','Périmètre','Responsable','État','Observation'],L.notes.map(n=>[
 link('note/'+n.id,n.id),stamp(n.time),esc(n.scope),esc(n.owner),status(n.closed,'Close','Ouverte'),esc(n.body)
 ]),'Aucune consigne enregistrée.')),hint('Passage de quart','Indique la décision attendue, les références internes à vérifier et l’identité de la personne chargée du suivi.'));
}
function noteView(){
 const n=L.notes.find(x=>x.id===id);if(!n)return missing('notes');
 return stack(section(n.id+' · '+n.scope,stack(kv([['Ouverture',stamp(n.time)],['Responsable',esc(n.owner)],['État',status(n.closed,'Close','Ouverte')]]),
 '<blockquote>'+text(n.body)+'</blockquote>'),back('notes','Consignes')),
 n.closed?section('Décision de clôture',stack(text(n.reason),stamp(n.at))):
 section('Décision de clôture',form('Clore la consigne',area('reason','Action réalisée et preuve'),
 'Clore la consigne',submit(d=>B.closeNote(L,id,d.reason),'Consigne close.'))));
}
const procedures={
 first:{
 title:'Protéger un partage de fichiers',
 context:'Léa doit conserver le budget en cas de perte du local technique. Le contrat porte sur le fichier, ses permissions et une copie hors siège.',
 trigger:'Nouvelle charge, nouveau volume ou changement de site.',
 owner:'Léa',
 steps:[
 {title:'Inventorier la source',how:'Ouvre la fiche SRV-FICHIERS01. Vérifie le volume, la méthode VSS et les objets de recette avant de choisir la cadence. Demande à Léa quels dossiers et droits entrent dans le périmètre.',route:'source/files',proof:'Un objet DAF identifié et un compte témoin autorisé.'},
 {title:'Préparer le dépôt distant',how:'Choisis la durée de conservation des futures versions. Vérifie les droits de lecture depuis le poste de secours et la séparation administrative avant la première écriture.',route:'repo/cloud',proof:'Site de Paris, capacité disponible, mode et durée applicables aux nouvelles versions.'},
 {title:'Exécuter la protection',how:'Choisis le coffre Linux comme principal et l’objet distant comme copie. Enregistre le chiffrement et la méthode VSS. Lance une exécution et relis séparément les deux résultats.',route:'job/files',proof:'Deux références pour la même capture et deux destinations.'},
 {title:'Éprouver le chemin distant',how:'Relis la chaîne sur le dépôt de Paris. La vérification contrôle la lecture et les empreintes. Analyse puis restaure le budget dans un dossier alternatif pour la recette.',route:'copies',proof:'Un rapport qui cite le dépôt distant et la validation DAF.'}
 ],
 stop:'Une collecte avec une copie secondaire en erreur exige d’examiner l’erreur de capacité, de connexion ou de politique avant de clore le ticket.',
 ticket:'Charge, cadence, compte témoin, capture UTC, références des points, site, clé, test et état de la copie.'
 },
 chain:{
 title:'Diagnostiquer une chaîne SQL',
 context:'La billetterie a une image récente. L’équipe doit savoir si elle peut lire toute la chaîne et retrouver les transactions utiles.',
 trigger:'Erreur de lecture, échec de fenêtre de collecte ou perte d’une version de clé.',
 owner:'Sofiane',
 steps:[
 {title:'Relever le contrat',how:'Lis le mode de capture et le cycle. Le chiffre de cadence des journaux exprime une demande. En exploitation, vérifie les derniers journaux effectivement collectés et leur continuité.',route:'job/sql',proof:'Horodatages de la base, des sauvegardes suivantes et de la dernière transaction admissible.'},
 {title:'Parcourir les parents',how:'À partir du point, remonte jusqu’à la complète. Inspecte les références de clés et l’état de chaque dépôt nécessaire à la reconstruction.',route:'matrix',proof:'Une chaîne complète dans l’ordre et des identifiants de clés disponibles.'},
 {title:'Contrôler le contenu',how:'Lance la relecture puis l’analyse du candidat sur son propre dépôt. Cherche une autre génération si une dépendance est absente, périmée ou suspecte.',route:'points',proof:'Un candidat accessible, cohérent et préqualifié avant restauration.'},
 {title:'Valider la réservation',how:'Restaure la base complète en enclave. Compare le dernier billet avec la référence métier et vérifie une réservation avec annulation.',route:'tests',proof:'Résultat de recette, heure de fin et écart de données observé.'}
 ],
 stop:'Toute rupture de la chaîne rend inexploitable le point dépendant. Une copie autonome sur un autre support peut encore être utilisable.',
 ticket:'Identifiant du point, références des parents, ordre de lecture, clés, dépôt, restauration, dernier billet et écart.'
 },
 linux:{
 title:'Préparer le coffre Linux',
 context:'Le dépôt reçoit les sauvegardes locales. Le prochain exercice doit prouver que le volume et son agent sont prêts après un redémarrage.',
 trigger:'Mise en service de repo01 ou intervention sur le montage, le temps et l’accès distant.',
 owner:'Quentin',
 steps:[
 {title:'Confirmer l’accès hors réseau',how:'Teste d’abord la console locale de maintenance. Prends note de l’état de SSH et de sa persistance au démarrage avant de modifier les unités.',route:'host',proof:'Accès de secours validé et unité SSH identifiée.'},
 {title:'Contrôler le chemin de stockage',how:'Vérifie le montage dédié avec findmnt puis la propriété et le mode avec stat. Un répertoire vide sur la partition système ne remplace jamais le volume.',route:'host',proof:'Chemin /srv/vault sur le volume attendu, vault:vault, mode 700.'},
 {title:'Valider l’heure et le service',how:'Compare la source de temps et les états de l’agent. Arrête et désactive SSH depuis la console locale. Vérifie les sorties du journal et les états après intervention.',route:'host',proof:'Synchronisation active, agent démarré et persistant, SSH arrêté et désactivé.'},
 {title:'Contrôler l’immuabilité',how:'Applique le verrou Linux du laboratoire et crée une image de test. Vérifie la protection du point, puis effectue une relecture. Le système de fichiers seul ne remplace pas un dispositif de conservation éprouvé.',route:'repo/local',proof:'Version nouvellement écrite, date de fin du verrou et contrôle du point.'}
 ],
 stop:'Si le volume dédié est absent ou si l’accès local de secours est indisponible, suspends la modification et fais rétablir le prérequis.',
 ticket:'Hôte, volume, propriété, droits, état des unités, durée du verrou et identifiant d’image relue.'
 },
 vault:{
 title:'Exercer le séquestre et la rotation',
 context:'Un point historique doit rester lisible après la rotation et en l’absence du service de clés habituel.',
 trigger:'Changement de clé, perte du coffre d’administration ou renouvellement d’une procédure d’accès.',
 owner:'Quentin',
 steps:[
 {title:'Inventorier les références',how:'Ouvre une version de clé. Inspecte les références directes et les points dépendants. Identifie la génération la plus ancienne à conserver.',route:'keys',proof:'Liste des points et chaînes dépendants de chaque version.'},
 {title:'Exercer le séquestre historique',how:'Teste la récupération de la version déjà utilisée avant d’activer une nouvelle version. En exploitation, exige une restitution en enclave avec accès normal indisponible.',route:'keys',proof:'Récupération datée de l’ancienne version, gardiens et copie de contrôle.'},
 {title:'Créer et contrôler une génération',how:'Effectue la rotation, puis exerce le séquestre de la nouvelle version. Une collecte ultérieure doit afficher cette référence dans le manifeste.',route:'jobs',proof:'Point récent sous nouvelle clé, points historiques encore lisibles.'},
 {title:'Tester la bande autonome',how:'Écris une copie autonome sur la bande connectée, puis vérifie et analyse cette destination. Déconnecte le lecteur une fois le contrôle terminé.',route:'repo/tape',proof:'Copie sous nouvelle clé, inventaire de retrait et référence de relecture.'}
 ],
 stop:'Le retrait d’une version est bloquant tant qu’une chaîne conservée en dépend. Vérifie la capacité à retrouver les clés en dehors du SI restauré.',
 ticket:'Références des clés, gardiens, date du test, points représentatifs et suivi du support amovible.'
 },
 mail:{
 title:'Restituer un message SaaS',
 context:'Hugo doit contrôler le devis retrouvé sans toucher à la boîte active de Thomas.',
 trigger:'Suppression d’un objet, demande de contrôle de périmètre ou indisponibilité du locataire source.',
 owner:'Hugo',
 steps:[
 {title:'Confirmer le périmètre',how:'Vérifie que la boîte est couverte par le connecteur et que la collecte précède la disparition du devis. Documente la différence avec l’inventaire Entra.',route:'connectors',proof:'Accord du propriétaire, période et assemblage des objets attendus.'},
 {title:'Sélectionner le point',how:'Ouvre la copie qui contient le message et exerce sa lecture. Vérifie que le site ou la boîte n’a pas été mis hors périmètre après un changement de consentement.',route:'points',proof:'Référence du point, identité de la boîte et nom de l’objet.'},
 {title:'Copier sur une cible de contrôle',how:'Choisis le message exact et la Boîte témoin. Compare expéditeur, destinataires et pièce jointe. Contrôle les droits indépendamment de la présence du contenu.',route:'tests',proof:'Validation de Hugo sur un objet et une cible explicitement identifiés.'},
 {title:'Prouver et fermer la demande',how:'Émets le rapport après la recette. Conserve la référence et les limites observées dans le ticket. Procède à la mise à disposition selon le canal validé par le métier.',route:'reports',proof:'Référence de preuve et trace de la validation de la demande.'}
 ],
 stop:'Si l’objet ou ses métadonnées manquent, consigne le périmètre exact et les possibilités de retour vers une autre cible avec le propriétaire.',
 ticket:'Source, identifiant du message, cible, destinataires contrôlés, empreinte ou comparaison de la pièce jointe, valideur et référence.'
 },
 crisis:{
 title:'Reprise sous confinement',
 context:'Un indice de compromission précède l’arrêt de la production. Tu cherches un point cohérent dont la remise en service ne réintroduit pas le risque.',
 trigger:'Cellule de crise ouverte, collecte suspendue, fenêtre d’investigation en cours.',
 owner:'Karim',
 steps:[
 {title:'Préserver les preuves et borner la fenêtre',how:'Consigne le premier indice crédible et l’heure de rupture. Préserve les versions suspectes et leurs journaux. Utilise le RPO convenu pour obtenir la borne la plus ancienne admissible.',route:'incident',proof:'Chronologie UTC, sources de preuve et fenêtre admissible.'},
 {title:'Préparer l’enclave',how:'Vérifie l’absence de route vers le siège, les accès propres et les clés de secours. Requalifie les points avant d’admettre les données dans la zone de reprise.',route:'plan',proof:'Isolement confirmé, secrets renouvelés et clés éprouvées.'},
 {title:'Rapprocher point et activité',how:'Restaure SQL et fais comparer la dernière transaction aux preuves externes. Le signal d’un scanner sert à écarter des copies, puis la recette confirme la cohérence du service.',route:'window',proof:'Point antérieur à la borne, âge compatible et test métier passé.'},
 {title:'Dérouler et soumettre la décision',how:'Valide les dépendances, termine la vente témoin et émets la preuve après ce jalon. Demande à Karim l’ouverture progressive surveillée.',route:'reports',proof:'Recette complète, durée du plan et décision de mise en service.'}
 ],
 stop:'Si aucune copie ne satisfait la fenêtre de confiance, traduis l’écart en perte chiffrée et fais arbitrer la reprise manuelle ou un point plus ancien.',
 ticket:'Chronologie, candidat et chaînage, contrôles d’enclave, dernière transaction, temps du plan, rapport, décideur.'
 },
 audit:{
 title:'Conduire une revue contradictoire',
 context:'Au prochain comité, Karim veut distinguer le profil affiché, le contrôle essayé et la pièce qui atteste du résultat.',
 trigger:'Exercice de perte de site, changement de contrôles ou échéance d’une dérogation.',
 owner:'Léa',
 steps:[
 {title:'Définir la situation de panne',how:'Choisis le dossier et prépare le périmètre. Une absence de liaison au siège ou au domaine est une condition d’essai, à consigner avec le poste et les références.',route:'audit',proof:'Situation décrite, pièces attendues et propriétaires connus.'},
 {title:'Appliquer et prouver le contrôle',how:'Ouvre chaque fiche. Compare la valeur et le profil, réalise l’essai décrit et consigne une revue sous le responsable désigné. Déclare un échec si la pièce manque.',route:'group/access',proof:'Référence qui cite la condition et le résultat observé.'},
 {title:'Déposer l’attestation de service',how:'Restaure depuis la copie attendue, relève l’identité du valideur métier et conserve le rapport. La revue d’accès ne remplace pas la preuve de lecture et de restitution.',route:'reports',proof:'Rapport de restitution distinct du bilan de contrôles.'},
 {title:'Figer et suivre les corrections',how:'Émets le bilan. Consigne les exceptions avec une durée bornée et une mesure compensatoire. Compare un bilan ultérieur au premier pour vérifier l’avancement.',route:'exports',proof:'Références des deux bilans et consignes attribuées.'}
 ],
 stop:'Une revue positive exige la configuration conforme et une référence exploitable. Une dérogation laisse visible le risque et son échéance.',
 ticket:'Dossier, profil, version du bilan, pièces, responsables, échéances et preuve de correction.'
 }
};
function guides(){
 return stack(section('Modes opératoires Aurora',grid(...Object.entries(procedures).map(([k,p])=>
 '<article class="bk-guide-card">'+row(tag(p.owner,'info'),link('guide/'+k,p.title))+text(p.context)+small(p.trigger)+'</article>'))),
 section('Reprendre un exercice',actions(link('tests','Restaurations de contrôle'),link('plan','Plan en cours'),link('notes','Consignes ouvertes'))));
}
function guide(){
 if(!Object.hasOwn(procedures,id))return missing('guides');
 const p=procedures[id];
 return stack(section(p.title,stack(text(p.context),kv([['Déclencheur',esc(p.trigger)],['Responsable',esc(p.owner)]])),back('guides','Procédures')),
 section('Déroulement',steps(p.steps.map(s=>stepLine(s.title,stack(text(s.how),'<p><strong>Résultat attendu</strong> '+esc(s.proof)+'</p>'),link(s.route,'Ouvrir '+(titles[s.route.split('/')[0]]||'la vue')))))),
 hint('Critère d’arrêt',p.stop,'warn'),
 section('Compte rendu à remettre',stack(text(p.ticket),actions(link('reports','Preuves de reprise'),link('notes','Consigner le résultat')))));
}
function search(){
 const term=(local.query||'').trim();
 const items=[
 ...Object.entries(titles).filter(([k])=>!parents[k]).map(([k,t])=>['Navigation',t,'',k]),
 ...Object.entries(sources).map(([k,s])=>['Source',s.label,s.owner+' '+s.objects.join(' '),'source/'+k]),
 ...Object.entries(L.repo).map(([k,r])=>['Dépôt',r.label,r.type+' '+r.site,'repo/'+k]),
 ...L.points.map(p=>['Point',p.id,jobName(p.job)+' '+repoName(p.repo)+' '+p.objects.join(' '),'point/'+p.id]),
 ...L.reports.map(r=>['Rapport',r.id,jobName(r.job)+' '+r.object+' '+r.reviewer,'report/'+r.id]),
 ...Object.values(fields).map(f=>['Contrôle',f.title,groups[f.group].title+' '+f.expected,'control/'+f.id]),
 ...Object.entries(procedures).map(([k,p])=>['Procédure',p.title,p.context+' '+p.owner,'guide/'+k]),
 ...L.notes.map(n=>['Consigne',n.id,n.scope+' '+n.owner+' '+n.body,'note/'+n.id])
 ];
 const results=term?items.filter(x=>fold(x.slice(0,3).join(' ')).includes(fold(term))):[];
 return stack(section('Recherche dans le laboratoire',form('Recherche',input('query','Référence ou texte',term,'Exemples · SQL, séquestre, devis',80),'Rechercher',d=>{local.query=d.query;render()})),
 term?section('Résultats',table('Recherche',['Type','Objet','Contexte'],results.map(([kind,name,detail,route])=>[tag(kind),link(route,name),esc(detail.slice(0,180))]),'Aucun résultat pour cette recherche.')):
 hint('Périmètre','La recherche indexe l’état courant, les charges, les écrans, les références de preuve et les consignes. Pour les événements techniques, utilise les filtres du journal.'));
}
const views={
 home,alerts,coverage,timeline,events,jobs,runs,connectors,points,retention,repos,host,keys,capacity,copies,tests,reports,plan,transfer,drill,
 audit,reviews,exports:exportsView,notes,guides,job,repo,point,test,report,group,control,auditfile,guide,source,compare,key,run,incident,
 forecast:forecastView,search,note:noteView,calendar,trace,diff:diffView,matrix,window:windowReport,simulation
};
function ribbonButton(label,icon,fn,disabled=false,small=false){
 const key=++sequence;callbacks[key]=fn;
 return `<button type="button" class="vb-rb${small?' vb-rb-s':''}" data-bk="${key}"${disabled?' disabled':''}>${svg(icon)}<span>${esc(label)}</span></button>`
}
const rgroup=(label,...xs)=>`<div class="vb-rgroup"><div class="vb-rbtns">${xs.join('')}</div><span class="vb-rlabel">${esc(label)}</span></div>`;
function contextual(){
 if(page==='job'&&L.jobs[id]){const j=L.jobs[id];return ['Job',[
  rgroup('Job Control',ribbonButton('Start','start',()=>execute(id)),ribbonButton('Active Full','full',()=>execute(id,'Complète')),ribbonButton(j.enabled?'Disable':'Enable','enable',()=>mutate(()=>B.config(L,id,{enabled:!j.enabled}),j.enabled?'Job disabled.':'Job enabled.'))),
  rgroup('Details',ribbonButton('Statistics','history',()=>{const r=L.runs.find(x=>x.job===id);go(r?'run/'+(L.runs.length-L.runs.indexOf(r)):'runs')},!L.runs.some(x=>x.job===id)),ribbonButton('Backups','repo',()=>go('points/'+j.repo)))]]}
 if(page==='point'&&B.getPoint(L,id)){const p=B.getPoint(L,id);return ['Backup',[
  rgroup('Restore',ribbonButton('Restore','restore',()=>root.querySelector('#vb-restore')?.scrollIntoView({block:'start'}))),
  rgroup('Actions',ribbonButton('Validate','validate',()=>mutate(()=>B.verify(L,id),'Backup Validator: all files of the chain match their checksums.')),ribbonButton('Scan Backup','scan',()=>mutate(()=>B.scan(L,id),r=>'Scan Backup · '+(r==='Alerte'?'Infected':'Clean'))),ribbonButton('Copy Backup','copy',()=>root.querySelector('#vb-copy')?.scrollIntoView({block:'start'}))),
  rgroup('Compare',ribbonButton('Compare','full',()=>go('compare/'+id)),ribbonButton('Trace','plan',()=>go('trace/'+id)))]]}
 if(page==='repo'&&L.repo[id]){const r=L.repo[id];return [id==='tape'?'Tape':'Repository',[
  id==='tape'?rgroup('Media',ribbonButton('Import Tape','import',()=>mutate(()=>B.setRepo(L,'tape',{online:true}),'ONDA01L9 imported into slot 3.'),r.online),ribbonButton('Export Tape','export',()=>mutate(()=>B.setRepo(L,'tape',{online:false}),'ONDA01L9 moved to the I/E slot and handed to Ondalis.'),!r.online)):
  rgroup('Manage',ribbonButton('Edit Repository','edit',()=>root.querySelector('#vb-repoform')?.scrollIntoView({block:'start'})),ribbonButton('Rescan','Actualiser',()=>{tell('Rescan completed · '+r.label+' · '+(B.ready(L,id)?'available':'unavailable'),B.ready(L,id)?'ok':'bad');render()})),
  rgroup('Backups',ribbonButton('Show Backups','repo',()=>go('points/'+id)))]]}
 if(page==='keys'||page==='key')return ['Passwords',[rgroup('Manage',ribbonButton('Add Password','key',()=>confirm('Add a new data encryption password?','The new password becomes the active one for the next backups. Existing restore points keep their password: escrow and test the older ones too.','Add',()=>mutate(()=>B.rotate(L),()=>'Active password · '+L.key.active))))]];
 if(page==='run')return ['Session',[rgroup('Report',ribbonButton('All Sessions','history',()=>go('runs')))]];
 return null;
}
function ribbon(ctxTab){
 const tab=local.tab==='ctx'&&!ctxTab?'home':local.tab||'home';
 let body;
 if(tab==='view')body=[rgroup('Layout',ribbonButton(local.navHidden?'Show Navigation':'Hide Navigation','menu',()=>{local.navHidden=!local.navHidden;render()})),rgroup('Data',ribbonButton('Refresh','Actualiser',()=>render()),ribbonButton('Search','Recherche',()=>go('search')))];
 else if(tab==='ctx')body=ctxTab[1];
 else body=[
  rgroup('Primary Jobs',ribbonButton('Backup Job','job',()=>go('jobs'))),
  rgroup('Restore',ribbonButton('Restore','restore',()=>go('points'))),
  rgroup('Plans',ribbonButton('Recovery Plans','plan',()=>go('plan'))),
  rgroup('Security',ribbonButton('Security & Compliance','scan',()=>go('audit')),ribbonButton('Passwords','key',()=>go('keys'))),
  rgroup('Lab',ribbonButton('Lab Clock','clock',()=>go('timeline')))];
 const tabs=[['home','Home'],['view','View'],...(ctxTab?[['ctx',ctxTab[0]]]:[])];
 const tabKey=t=>{const k=++sequence;callbacks[k]=()=>{local.tab=t;render()};return k};
 return `<div class="vb-tabs" role="tablist">${tabs.map(([t,label])=>`<button type="button" role="tab" class="vb-tab${t===tab?' vb-on':''}${t==='ctx'?' vb-ctx':''}" aria-selected="${t===tab}" data-bk="${tabKey(t)}">${esc(label)}</button>`).join('')}</div><div class="vb-ribbon" role="toolbar" aria-label="Ribbon">${body.join('')}</div>`;
}
function treeHtml(view,route){
 const node=(r,label,kids,level)=>{
  const on=r===route,open=kids&&(kids.some(k=>k[0]===route)||on||level===0);
  const key=++sequence;callbacks[key]=()=>{local.view=view.id;go(r)};
  return `<li><button type="button" class="vb-node${on?' vb-sel':''}" data-bk="${key}" style="--lvl:${level}"${on?' aria-current="page"':''}>${kids?svg('chevron'):'<i></i>'}<span>${esc(label)}</span></button>${kids&&open?`<ul>${kids.map(([kr,kl])=>node(kr,kl,null,level+1)).join('')}</ul>`:''}</li>`;
 };
 return `<ul class="vb-tree" role="tree" aria-label="${esc(view.label)}">${view.tree.map(([r,l,k])=>node(r,l,k,0)).join('')}</ul>`;
}
function render(navigate=false){
 if(destroyed)return;
 const main=root.querySelector('.bk-content'), offset=navigate?0:main?.scrollTop||0;
 callbacks={};forms={};cache={};sequence=0;
 const route=[page,id].filter(Boolean).join('/');
 const inView=v=>v.tree.flatMap(([r,,k])=>[r,...(k||[]).map(x=>x[0])]).some(r=>r===route||r===page||r===(parents[page]||''));
 const view=VIEWS.find(v=>v.id===local.view&&inView(v))||VIEWS.find(v=>v.id===viewOf(route))||VIEWS[0];
 local.view=view.id;
 const ctxTab=contextual();
 if(navigate&&ctxTab&&local.tabPage!==route){local.tab='ctx';local.tabPage=route}
 const body=views[page]();
 const crumbs=[view.label,...(parents[page]&&parents[page]!==page?[titles[parents[page]]]:[]),titles[page]+(id&&!['points','runs'].includes(page)?' · '+(page==='job'?jobName(id):page==='repo'?repoName(id):id):page==='points'&&id?' · '+({local:'Disk',cloud:'Object Storage',tape:'Tape'}[id]||id):page==='runs'&&id?' · '+({ok:'Success',warn:'Warning',fail:'Failed','24h':'Last 24 Hours'}[id]||id):'')];
 const viewButtons=VIEWS.map(v=>{const k=++sequence;callbacks[k]=()=>{local.view=v.id;go(v.tree[0][0])};return `<button type="button" class="vb-view${v.id===view.id?' vb-on':''}" data-bk="${k}"${v.id===view.id?' aria-current="true"':''}>${svg(v.icon)}<span>${esc(v.label)}</span></button>`}).join('');
 root.innerHTML=`<header class="vb-top"><button type="button" class="vb-menu" aria-label="Main menu" data-bk="${(()=>{const k=++sequence;callbacks[k]=()=>go('search');return k})()}">${svg('menu')}</button>${ribbon(ctxTab)}</header>
 <div class="bk-shell${local.navHidden?' vb-nonav':''}"><nav class="bk-nav vb-nav" aria-label="Navigation"><div class="vb-navhead">${esc(view.label)}</div><div class="vb-navtree">${treeHtml(view,route)}</div><div class="vb-views">${viewButtons}</div></nav>
 <main class="bk-content" aria-label="${esc(titles[page])}">
 <header class="bk-pagehead"><div class="bk-crumb">${crumbs.slice(0,-1).map(c=>`<span>${esc(c)}</span>`).join('')}</div><h2 tabindex="-1">${esc(crumbs[crumbs.length-1])}</h2></header>
 <div class="bk-notice" hidden aria-live="polite"></div><div class="bk-pagebody">${body}</div></main></div>
 <footer class="vb-status"><span>${svg('infra')}Connected to: vbr01.aurora.local</span><span>AURORA\\quentin</span><span class="vb-grow"></span><span>Lab time (UTC): ${esc(date(L.now))}</span><span>Enterprise Plus Edition</span></footer>`;
 const scroller=root.querySelector('.bk-content');scroller.scrollTop=offset;
 root.querySelector('.vb-sel')?.scrollIntoView?.({block:'nearest'});
 lastSeq=L.seq;
 if(notice)announce();
 else if(navigate)root.querySelector('h2[tabindex]')?.focus({preventScroll:true});
}
function click(e){
 const choice=e.target.closest('button');
 if(!choice||choice.disabled)return;
 const tab=choice.closest('[data-table]');
 if(tab&&choice.hasAttribute('data-sort')){
 const i=+choice.dataset.sort;
 refreshTable(tab,s=>{s.dir=s.order===i?-s.dir:1;s.order=i;s.offset=0});
 tab.querySelector('[data-sort="'+i+'"]')?.focus();return;
 }
 if(tab&&choice.hasAttribute('data-page')){
 const dir=+choice.dataset.page;
 refreshTable(tab,s=>{s.offset=Math.max(0,s.offset+dir*s.size)});
 (tab.querySelector('[data-page="'+dir+'"]:not(:disabled)')||tab.querySelector('.bk-scroll'))?.focus();return;
 }
 const wiz=choice.closest('[data-wizard]');
 if(wiz&&(choice.dataset.wstep||choice.dataset.wmove)){
  const pages=[...wiz.querySelectorAll('.vb-wpage')],cur=pages.findIndex(x=>!x.hidden);
  const next=choice.dataset.wstep!=null?+choice.dataset.wstep:Math.max(0,Math.min(pages.length-1,cur+ +choice.dataset.wmove));
  pages.forEach((x,i)=>x.hidden=i!==next);
  wiz.querySelectorAll('[data-wstep]').forEach((b,i)=>i===next?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));
  (local.wizard??={})[wiz.dataset.wizard]=next;
  wiz.querySelector('[data-wstep="'+next+'"]')?.focus();
  return;
 }
 if(choice.hasAttribute('data-bk')){
 const fn=callbacks[choice.dataset.bk];
 notice='';
 if(fn)fn();
 }
}
function filter(e){
 if(!e.target.matches('input[type="search"]'))return;
 const tab=e.target.closest('[data-table]');
 if(tab)refreshTable(tab,s=>{s.q=e.target.value;s.offset=0});
}
function onSubmit(e){
 const target=e.target.closest('[data-form]');
 if(!target)return;
 e.preventDefault();
 notice='';
 const data=Object.fromEntries(new FormData(target).entries());
 const error=target.querySelector('.bk-error');
 if(error)error.textContent='';
 try{forms[target.dataset.form]?.(data)}catch(err){if(error)error.textContent=err.message;else{tell(err.message,'bad');announce()}}
}
root.addEventListener('click',click);
root.addEventListener('input',filter);
root.addEventListener('submit',onSubmit);
const first=L.ui.route||'home';
// Pas de ctx.changed() pendant le montage : l'espace de mission n'est pas encore prêt à enregistrer.
go(first,true);
const sync=setInterval(()=>{
 if(destroyed||L.seq===lastSeq)return;
 if(root.querySelector('dialog[open]')||root.contains(document.activeElement))return;
 notice='';render();
},800);
return {go:route=>{notice='';go(route)},destroy(){destroyed=true;clearInterval(sync);root.remove()}};
};
})(typeof window !== 'undefined' ? window : globalThis);
