(function (G) {
'use strict';

const X = G.SUP;
const A = X.api;
const H = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const rows = object => Object.values(object);
const own = (o,k) => Object.hasOwn(o,k);
const S = new Intl.NumberFormat('fr-FR',{ maximumFractionDigits:2 });
const P = new Intl.NumberFormat('fr-FR',{ maximumFractionDigits:3 });
const D = new Intl.DateTimeFormat('fr-FR',{ timeZone:'Europe/Paris',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit' });
const shortTime = new Intl.DateTimeFormat('fr-FR',{ timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit' });
const n = v => v == null || !Number.isFinite(v) ? '—' : S.format(v);
const percent = v => v == null || !Number.isFinite(v) ? '—' : P.format(v)+' %';
const when = t => t==null ? '—' : D.format(t*1000);
const duration = s => s==null ? '—' : s>=86400 ? n(s/86400)+' j' : s>=3600 ? n(s/3600)+' h' : s>=60 ? n(s/60)+' min' : n(s)+' s';
const size = a => a>=1e12 ? n(a/1e12)+' To' : a>=1e9 ? n(a/1e9)+' Go' : a>=1e6 ? n(a/1e6)+' Mo' : a>=1e3 ? n(a/1e3)+' ko' : n(a)+' o';
const url = 'https://mon01.aurora.local/';
const slug = v => encodeURIComponent(v);
const icons = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  hosts:'<rect x="4" y="3" width="16" height="8" rx="2"/><rect x="4" y="13" width="16" height="8" rx="2"/><path d="M8 7h1m-1 10h1m4-10h4m-4 10h4"/>',
  services:'<path d="M2 12h4l3-6 4 12 3-6h6"/>',
  topology:'<circle cx="12" cy="5" r="2"/><rect x="3" y="16" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><path d="M12 7v5m-6 4v-4h12v4"/>',
  metrics:'<path d="M4 3v17h17M7 16l5-6 3 2 5-7"/>',
  targets:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 10v4m-2-2h4"/>',
  snmp:'<path d="M3 9a15 15 0 0 1 18 0M6 13a10 10 0 0 1 12 0m-9 4a5 5 0 0 1 6 0"/><circle cx="12" cy="20" r="1"/>',
  flows:'<path d="M3 7h16l-4-4m4 4-4 4m6 6H5l4-4m-4 4 4 4"/>',
  journals:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
  rules:'<path d="M6 10a6 6 0 0 1 12 0v5l2 3H4l2-3zm4 11h4"/>',
  windows:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-12 5h6"/>',
  periods:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
  slo:'<path d="M4 18 8 7l4 7 3-4 5 8M3 21h18M3 4v17"/>',
  capacity:'<path d="M4 19h16M6 16v-3m4 3V9m4 7V6m4 10V3"/>',
  notes:'<path d="M6 3h8l4 4v14H6zM9 10h6m-6 4h6m-6 4h3"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  edit:'<path d="m5 16-1 4 4-1L19 8l-3-3L5 16zm9-9 3 3"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  back:'<path d="M19 12H5m6-6-6 6 6 6"/>',
  audit:'<path d="m12 3 8 3v6c0 3-2 7-8 9-6-2-8-6-8-9V6zM8 12l3 3 5-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  run:'<path d="m8 5 11 7-11 7z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 10v6m0-9v1"/>',
  search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'
};
const ico = name => '<svg class="sup-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name] || icons.info)+'</svg>';
const menu = [
  ['Exploitation',[['dashboard','Tableaux de bord'],['hosts','Hôtes'],['services','Services'],['topology','Dépendances']]],
  ['Collecte',[['metrics','Métriques'],['targets','Exportateurs'],['snmp','SNMP'],['flows','Flux réseau'],['journals','Journaux']]],
  ['Pilotage',[['rules','Règles d’alerte'],['windows','Maintenances'],['periods','Périodes'],['slo','Objectifs de service'],['capacity','Capacité'],['notes','Carnet de suivi']]]
];
const labels = Object.fromEntries(menu.flatMap(([,items])=>items));
const choices = values => values.map(v=>Array.isArray(v)?v:[v,v]);
const custom = (value, label) => [value,label];
const pairs = (map, label) => rows(map).map(item=>[item.id,label(item)]);
const stateLabel = {
  OK:'OK', WARNING:'WARNING', CRITICAL:'CRITICAL', UNKNOWN:'UNKNOWN', PENDING:'En attente', UP:'Joignable',DOWN:'Hors ligne',
  UNREACHABLE:'Injoignable', DISABLED:'Désactivé', alerting:'Envoi effectué', pending:'En temporisation', muted:'Inhibée',
  idle:'Inactive', disabled:'Désactivée', info:'Info', warning:'Avertissement',error:'Erreur'
};
const stateClass = {
  OK:'good',UP:'good',WARNING:'warn',warning:'warn',pending:'warn',CRITICAL:'bad',DOWN:'bad',error:'bad',alerting:'bad',
  UNKNOWN:'neutral',PENDING:'neutral',UNREACHABLE:'warn',DISABLED:'neutral',muted:'neutral',idle:'neutral',disabled:'neutral',info:'info'
};
const badge = (state, label = stateLabel[state] || state) => '<span class="sup-badge sup-tone-'+(stateClass[state] || 'neutral')+'"><i aria-hidden="true"></i>'+H(label)+'</span>';
const code = v => '<code class="sup-code">'+H(v)+'</code>';
const btn = (label, action, key = '', style = '', icon = '') =>
  '<button type="button" class="sup-btn '+(style?'sup-btn-'+style:'')+'" data-sup-action="'+action+'" data-sup-key="'+H(key)+'">'+(icon?ico(icon):'')+H(label)+'</button>';
const link = (label, route, icon = '') =>
  '<button type="button" class="sup-link" data-sup-route="'+H(route)+'">'+(icon?ico(icon):'')+H(label)+'</button>';
const nav = (label, route, icon = '') =>
  '<button type="button" class="sup-btn" data-sup-route="'+H(route)+'">'+(icon?ico(icon):'')+H(label)+'</button>';
function pageHead(title, summary, actions = '', back = '') {
  return '<header class="sup-pagehead"><div>'+(back?'<div class="sup-crumb">'+back+'</div>':'')+'<h1>'+H(title)+'</h1><p>'+H(summary)+'</p></div>'+(actions?'<div class="sup-actions">'+actions+'</div>':'')+'</header>';
}
const note = (title, body, tone = 'info') => '<aside class="sup-note sup-note-'+tone+'">'+ico('info')+'<div><strong>'+H(title)+'</strong><p>'+body+'</p></div></aside>';
const empty = (title, explanation = '', action = '') => '<div class="sup-empty">'+ico('search')+'<strong>'+H(title)+'</strong>'+(explanation?'<p>'+H(explanation)+'</p>':'')+action+'</div>';
const panel = (title, summary, content, action = '') =>
  '<section class="sup-panel"><header class="sup-panelhead"><div><h2>'+H(title)+'</h2>'+(summary?'<p>'+H(summary)+'</p>':'')+'</div>'+action+'</header>'+content+'</section>';
const stat = (title, value, desc = '', tone = '') =>
  '<div class="sup-stat '+(tone?'sup-stat-'+tone:'')+'"><h3>'+H(title)+'</h3><div class="sup-statvalue">'+H(value)+'</div>'+(desc?'<p>'+H(desc)+'</p>':'')+'</div>';
const stats = (...items) => '<div class="sup-stats">'+items.join('')+'</div>';
const facts = entries => '<dl class="sup-facts">'+entries.map(([key,value])=>'<div><dt>'+H(key)+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
const label = (name, body, hint = '') => '<label class="sup-field"><span>'+H(name)+'</span>'+body+(hint?'<small>'+H(hint)+'</small>':'')+'</label>';
function select(name, opts, value, attr = '') {
  return '<select name="'+name+'" '+attr+'>'+choices(opts).map(([v,t])=>'<option value="'+H(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+H(t)+'</option>').join('')+'</select>';
}
function input(name,value,opts = {}) {
  const { type = 'text', required = false, min, max, step, placeholder = '', list = '', pattern = '', attr = '' } = opts;
  return '<input name="'+name+'" type="'+type+'" value="'+H(value)+'" '+(required?'required ':'')+(min==null?'':'min="'+min+'" ')+(max==null?'':'max="'+max+'" ')+
    (step==null?'':'step="'+step+'" ')+(placeholder?'placeholder="'+H(placeholder)+'" ':'')+(list?'list="'+list+'" ':'')+(pattern?'pattern="'+H(pattern)+'" ':'')+attr+'>';
}
const browse = (name, value, hint = '') => input(name,value,{ type:'search',placeholder:hint,attr:'autocomplete="off" spellcheck="false"' });
const numberField = (name,title,value,min,max,step = 1,hint = '') => label(title,input(name,value,{type:'number',required:true,min,max,step}),hint);
const textarea = (name,value,max = 500) => '<textarea name="'+name+'" required maxlength="'+max+'" rows="4">'+H(value)+'</textarea>';
const check = (name,title,value) => '<label class="sup-check"><input name="'+name+'" type="checkbox" '+(value?'checked':'')+'><span>'+H(title)+'</span></label>';
const submit = (label = 'Appliquer') => '<button class="sup-btn sup-btn-primary" type="submit">'+H(label)+'</button>';
const block = (title, content) => '<fieldset class="sup-fieldset"><legend>'+H(title)+'</legend><div class="sup-formgrid">'+content+'</div></fieldset>';
const toolbar = (name, content, label = 'Filtrer') => '<form class="sup-toolbar" data-sup-filter="'+name+'">'+content+'<div class="sup-formaction">'+submit(label)+
  '<button type="button" class="sup-btn" data-sup-action="reset" data-sup-key="'+name+'">Réinitialiser</button></div></form>';
const dropdown = (title,name,all,list,value) => label(title,select(name,[['',all],...list],value));
const overview = (title,render) => panel(title,'',render);
const textField = (name,title,value,max = 120,hint = '',extra = '') => label(title,input(name,value,{required:true,attr:'maxlength="'+max+'" '+extra}),hint);
const getFilter = (V,id,initial = {}) => ({ ...initial,...V.filters[id] });
const highlight = (text, term) => {
  const value = String(text ?? '');
  const i = term ? value.toLowerCase().indexOf(term.toLowerCase()) : -1;
  return i < 0 ? H(value) : H(value.slice(0,i))+'<mark>'+H(value.slice(i,i+term.length))+'</mark>'+H(value.slice(i+term.length));
};
const contains = (filter,...values) => !filter || values.some(v=>String(v ?? '').toLocaleLowerCase('fr').includes(String(filter).toLocaleLowerCase('fr')));
const statusOf = (L,s) => A.serviceView(L,s);
const hostOptions = L => pairs(L.hosts,h=>h.id+' · '+h.site);
const serviceOptions = L => pairs(L.services,s=>s.id);
const periodOptions = L => Object.entries(L.periods).map(([key,p])=>[key,p.label]);
const profileOptions = Object.entries(X.profiles).map(([key,p])=>[key,p.label]);
const actions = (...items) => '<div class="sup-cellactions">'+items.join('')+'</div>';
const readout = (label,value) => '<div class="sup-readout"><span>'+H(label)+'</span><strong>'+H(value)+'</strong></div>';
const itemList = entries => '<ul class="sup-list">'+entries.map(e=>'<li>'+e+'</li>').join('')+'</ul>';
const mono = value => '<pre class="sup-pre">'+H(value)+'</pre>';

function table(V, id, fields, data, opts = {}) {
  const sort = V.sort[id] || { key:opts.sort || fields[0].key, descending:!!opts.descending };
  const pageSize = opts.pageSize || 12;
  const col = fields.find(f=>f.key===sort.key) || fields[0];
  const value = row => col.sort ? col.sort(row) : row[col.key];
  const compare = (x,y) => {
    const a=value(x), b=value(y);
    if(a==null && b==null)return 0;
    if(a==null)return 1;
    if(b==null)return -1;
    const c=typeof a==='number' && typeof b==='number'?a-b:String(a).localeCompare(String(b),'fr',{numeric:true});
    return sort.descending?-c:c;
  };
  const array=data.slice().sort(compare);
  if(!array.length)return empty(opts.empty || 'Aucun résultat',opts.emptyHint || 'Ajuste les filtres ou vérifie la collecte sur la fenêtre sélectionnée.');
  const maxPage=Math.max(0,Math.ceil(array.length/pageSize)-1);
  const page=Math.min(V.pages[id] || 0,maxPage);
  const visible=array.slice(page*pageSize,(page+1)*pageSize);
  const header=fields.map(f=>{
    const sortState=col.key===f.key?' aria-sort="'+(sort.descending?'descending':'ascending')+'"':'';
    return '<th scope="col"'+sortState+'>'+(f.noSort?H(f.label):'<button type="button" class="sup-sort" data-sup-action="sort" data-sup-key="'+id+'|'+f.key+'">'+H(f.label)+'<span aria-hidden="true">'+(col.key===f.key?(sort.descending?'↓':'↑'):'↕')+'</span></button>')+'</th>';
  }).join('');
  return '<div class="sup-tablewrap" tabindex="0" role="region" aria-label="'+H(opts.caption || 'Tableau de résultats')+'"><table class="sup-table"><caption class="sup-sr">'+
    H(opts.caption || 'Tableau de résultats')+'</caption><thead><tr>'+header+'</tr></thead><tbody>'+visible.map(row=>'<tr>'+fields.map((f,i)=>{
      const tag=i===0?'th':'td';
      return '<'+tag+(i===0?' scope="row"':'')+(f.numeric?' class="sup-num"':'')+'>'+(f.cell?f.cell(row):H(row[f.key] ?? '—'))+'</'+tag+'>';
    }).join('')+'</tr>').join('')+'</tbody></table></div><footer class="sup-tablefoot"><span>'+n(page*pageSize+1)+'–'+n(Math.min(array.length,(page+1)*pageSize))+' sur '+n(array.length)+'</span>'+
    (maxPage?'<div class="sup-pages">'+(page?btn('Précédent','page',id+'|'+(page-1)):'')+'<span>Page '+(page+1)+' / '+(maxPage+1)+'</span>'+
      (page<maxPage?btn('Suivant','page',id+'|'+(page+1)):'')+'</div>':'')+'</footer>';
}
const column = (key,label,cell,sort) => ({key,label,cell,sort});
const numeric = (key,label,cell) => ({key,label,cell,numeric:true});
const cellAction = (cell,label = 'Actions') => ({key:'action',label,cell,noSort:true});

function graph(title, series, opts = {}) {
  const w=780,h=246,l=66,r=24,t=19,b=38, W=w-l-r,Hh=h-t-b;
  const points=series.flatMap(line=>line.points.filter(p=>p[1]!==null && Number.isFinite(p[1])));
  if(!points.length)return empty('Aucune mesure sur cette fenêtre','Une absence de collecte reste visible sous forme d’intervalle vide.');
  const all=series.flatMap(line=>line.points);
  const x0=Math.min(...all.map(p=>p[0])),x1=Math.max(...all.map(p=>p[0]));
  const limits=opts.lines || [];
  const ys=points.map(p=>p[1]).concat(limits.map(m=>m.value));
  const min=opts.min ?? (Math.min(...ys)>=0?0:Math.min(...ys));
  const max=opts.max ?? Math.max(min+1,Math.max(...ys)*1.1);
  const Xx=x=>l+(x-x0)/Math.max(x1-x0,1)*W;
  const Yy=y=>t+(max-y)/(max-min || 1)*Hh;
  const formatX = opts.formatX || (value=>shortTime.format(value*1000));
  const formatY = opts.formatY || n;
  const grid=Array.from({ length:5 },(_,i)=>min+(max-min)*i/4).map(v=>
    '<path class="sup-chartgrid" d="M'+l+' '+Yy(v)+'H'+(w-r)+'"/><text x="'+(l-9)+'" y="'+(Yy(v)+4)+'" text-anchor="end">'+H(formatY(v))+'</text>').join('');
  const timeTicks=Array.from({ length:5 },(_,i)=>x0+(x1-x0)*i/4).map((v,i)=>
    '<text x="'+Xx(v)+'" y="'+(h-10)+'" text-anchor="'+(i===0?'start':i===4?'end':'middle')+'">'+H(formatX(v))+'</text>').join('');
  const guides=limits.map((line,i)=>'<path class="sup-threshold sup-threshold-'+i+'" d="M'+l+' '+Yy(line.value)+'H'+(w-r)+'"><title>'+H(line.name)+' '+H(formatY(line.value))+'</title></path>').join('');
  const paths=series.map((line,i)=>{
    let linked=false,path='';
    for(const [x,y] of line.points) {
      if(y===null || !Number.isFinite(y)) {linked=false;continue;}
      path+=(linked?'L':'M')+Xx(x).toFixed(2)+' '+Yy(y).toFixed(2); linked=true;
    }
    const last=line.points.filter(p=>p[1]!==null && Number.isFinite(p[1])).at(-1);
    return '<path class="sup-plot sup-plot-'+i%6+'" d="'+path+'"><title>'+H(line.name)+'</title></path>'+(last?
      '<circle class="sup-point sup-plot-'+i%6+'" cx="'+Xx(last[0])+'" cy="'+Yy(last[1])+'" r="3"><title>'+H(line.name)+' · '+H(formatY(last[1]))+'</title></circle>':'');
  }).join('');
  const legend=series.map((line,i)=>'<li><i class="sup-plot-'+i%6+'"></i>'+H(line.name)+'</li>')
    .concat(limits.map((line,i)=>'<li><i class="sup-threshold-'+i+'"></i>'+H(line.name)+' '+H(formatY(line.value))+'</li>')).join('');
  const summary=series.map(line=>{
    const vals=line.points.filter(p=>p[1]!==null && Number.isFinite(p[1]));
    return '<tr><th scope="row">'+H(line.name)+'</th><td>'+vals.length+'</td><td>'+H(vals.length?formatY(Math.min(...vals.map(p=>p[1]))):'—')+
      '</td><td>'+H(vals.length?formatY(Math.max(...vals.map(p=>p[1]))):'—')+'</td><td>'+H(vals.length?formatY(vals.at(-1)[1]):'—')+'</td></tr>';
  }).join('');
  return '<figure class="sup-chart"><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+H(title)+'">'+grid+timeTicks+guides+paths+'</svg>'+
    '<figcaption><ul class="sup-chartlegend">'+legend+'</ul></figcaption><details class="sup-chartdata"><summary>Résumé des points représentés</summary>'+
    '<table class="sup-table"><thead><tr><th scope="col">Série</th><th scope="col">Points</th><th scope="col">Min.</th><th scope="col">Max.</th><th scope="col">Dernier</th></tr></thead><tbody>'+
    summary+'</tbody></table></details></figure>';
}
function volumeBars(data, label, value, format = n) {
  if(!data.length)return empty('Aucune donnée à comparer');
  const max=Math.max(1,...data.map(value));
  return '<ol class="sup-bars">'+data.map((r,i)=>{
    const amount=value(r);
    return '<li><div><span class="sup-barrank">'+(i+1)+'</span><strong>'+H(label(r))+'</strong><span>'+H(format(amount))+'</span></div>'+
      '<meter min="0" max="'+max+'" value="'+amount+'" aria-label="'+H(label(r))+'">'+H(format(amount))+'</meter></li>';
  }).join('')+'</ol>';
}
function timeBand(start,end,events,labeler) {
  const span=end-start || 1;
  return '<ol class="sup-timeband" aria-label="Chronologie">'+events.map(e=>{
    const pct=Math.max(0,Math.min(100,(e.time-start)/span*100));
    return '<li style="--sup-at:'+pct+'%"><i class="sup-tick-'+(stateClass[e.state] || 'neutral')+'" aria-hidden="true"></i><span>'+H(labeler(e))+'</span></li>';
  }).join('')+'</ol>';
}

function hostTable(V,data,name='hosts') {
  return table(V,name,[
    column('id','Hôte',h=>link(h.id,'hosts/'+slug(h.id),'hosts')),
    column('ip','Adresse',h=>code(h.ip)),column('site','Site'),column('team','Équipe'),
    column('state','État',h=>badge(A.hostState(V.L,h)),h=>A.hostState(V.L,h)),
    column('parent','Parent',h=>h.parent?link(h.parent,'hosts/'+slug(h.parent)):'—'),
    numeric('checks','Contrôles',h=>n(h.checks.length))
  ], data,{caption:'Inventaire des hôtes'});
}
function svcTable(V,data,name='services',opts={}) {
  const L=V.L;
  return table(V,name,[
    column('id','Service',s=>link(s.id,'services/'+slug(s.id),'services')),
    column('hard','État confirmé',s=>badge(s.enabled?s.hard:'DISABLED')),
    column('mode','Mode',s=>s.mode==='active'?'Actif':'Passif'),
    numeric('value','Mesure',s=>s.value==null?'—':H(n(s.value)+' '+X.profiles[s.profile].unit)),
    column('checked','Dernier passage',s=>H(when(s.checked))),
    column('suppressed','Notification',s=>H(A.suppression(L,s) || 'Autorisée'),s=>A.suppression(L,s)),
    ...(opts.actions ? [cellAction(s=>s.hard!=='OK' && s.hard!=='PENDING'?btn(s.ack?'Lever l’acquittement':'Acquitter',s.ack?'unack':'edit-ack',s.id):'—')] : [])
  ],data,{caption:'Liste des contrôles',...opts});
}
function hostIndex(V) {
  const L=V.L,f=getFilter(V,'hosts');
  const available=rows(L.hosts);
  const found=available.filter(h=>contains(f.search,h.label,h.id,h.ip) && (!f.site || h.site===f.site) && (!f.team || h.team===f.team) &&
    (!f.state || A.hostState(L,h)===f.state));
  const controls=toolbar('hosts',label('Hôte ou IP',browse('search',f.search,'Nom, adresse, fonction'))+
    dropdown('Site','site','Tous les sites',X.sites,f.site)+dropdown('Équipe','team','Toutes les équipes',X.teams,f.team)+
    dropdown('État réseau','state','Tous les états',[['UP','Joignable'],['DOWN','Hors ligne'],['UNREACHABLE','Injoignable'],['DISABLED','Désactivé']],f.state));
  return pageHead('Hôtes','Inventaire des équipements et de leur joignabilité depuis mon01.',btn('Ajouter un hôte','edit-host','','primary','add'))+
    stats(stat('Inventaire',available.length),stat('Joignables',available.filter(h=>A.hostState(L,h)==='UP').length,'Chemin réseau joignable','good'),
      stat('Injoignables',available.filter(h=>['DOWN','UNREACHABLE'].includes(A.hostState(L,h))).length,'Panne locale ou dépendance','warn'))+
    panel('Inventaire','Sélectionne un hôte pour voir son parent et ses services.',controls+hostTable(V,found));
}
function hostDetail(V,id) {
  const L=V.L;
  const h=A.get(L.hosts,id,'Hôte');
  const services=rows(L.services).filter(s=>s.host===id);
  const children=rows(L.hosts).filter(o=>o.parent===id);
  const endpointList=Object.entries(L.endpoints[id] || {});
  return pageHead(h.id,h.label,actions(btn('Modifier','edit-host',id,'','edit'),btn('Ajouter un service','edit-service-new',id,'primary','add')),link('Hôtes','hosts','back'))+
    '<div class="sup-detailgrid">'+overview('Identité',facts([['Adresse',code(h.ip)],['Site',H(h.site)],['Équipe',H(h.team)],
      ['État réseau',badge(A.hostState(L,h))],['Parent',h.parent?link(h.parent,'hosts/'+slug(h.parent)):'Aucun'],
      ['Enfants',H(children.length)]]))+
    overview('Collecte',facts([['Agent SNMP',L.snmp[id]?link('Interroger '+id,'snmp/'+slug(id)):'Absent'],
      ['Exportateurs',endpointList.length?itemList(endpointList.map(([port,kind])=>code(id+':'+port+'/metrics')+' · '+H(kind))):'Aucun'],
      ['Export de flux',L.collectors[id]?link('Ouvrir les flux','flows/'+slug(id)):'Absent']]))+'</div>'+
    panel('Contrôles associés','Les états sont calculés indépendamment de la joignabilité brute.',svcTable(V,services,'host-services',{pageSize:8,actions:true}))+
    (children.length?panel('Hôtes dépendants','Un parent injoignable peut masquer la cause locale.',hostTable(V,children,'host-children')):'');
}
function servicesIndex(V) {
  const L=V.L,f=getFilter(V,'services');
  const list=rows(L.services);
  const shown=list.filter(s=>contains(f.search,s.id,X.profiles[s.profile].label,s.output) && (!f.host || s.host===f.host) &&
    (!f.state || (s.enabled?s.hard:'DISABLED')===f.state) && (!f.mode || s.mode===f.mode) &&
    (!f.suppression || (f.suppression==='muted'?!!A.suppression(L,s):!A.suppression(L,s))));
  const toolbarHtml=toolbar('services',label('Recherche',browse('search',f.search,'Nom, profil ou dernière sortie'))+
    dropdown('Hôte','host','Tous les hôtes',hostOptions(L),f.host)+dropdown('État','state','Tous les états',X.states.concat('PENDING','DISABLED').map(s=>[s,stateLabel[s]]),f.state)+
    dropdown('Mode','mode','Actif et passif',[['active','Actif'],['passive','Passif']],f.mode)+
    dropdown('Notification','suppression','Toutes',[['muted','Inhibée'],['ready','Autorisée']],f.suppression));
  return pageHead('Services','Contrôles planifiés et résultats reçus sur les équipements d’Aurora.',btn('Ajouter un service','edit-service-new','','primary','add'))+
    stats(stat('Confirmés en défaut',list.filter(s=>s.enabled && ['CRITICAL','WARNING'].includes(s.hard)).length,'WARNING ou CRITICAL','bad'),
      stat('Résultats absents',list.filter(s=>s.enabled && ['PENDING','UNKNOWN'].includes(s.hard)).length,'UNKNOWN ou en attente','warn'),
      stat('Acquittements actifs',list.filter(s=>s.ack && s.ack.until>L.now).length,'Incident pris en charge'))+
    panel('Contrôles','Clique sur un service pour inspecter les tentatives et ajuster son comportement.',toolbarHtml+svcTable(V,shown,'services',{actions:true}));
}
function serviceDetail(V,key) {
  const L=V.L,s=A.get(L.services,key,'Service'),p=X.profiles[s.profile],detail=statusOf(L,s);
  const f=getFilter(V,'service-graph',{range:'60'});
  const series=A.serviceSeries(L,s,{minutes:+f.range,count:90});
  const details=facts([['État confirmé',badge(s.hard)],['Dernier résultat',badge(s.soft)],['Tentative',H(s.count+' / '+s.attempts)],
    ['Dernier contrôle',H(when(s.checked))],['Prochain contrôle',H(when(s.next))],['Sortie du contrôle',code(s.output)],
    ['Notification',H(detail.suppressed || 'Autorisée')],['Flapping',s.flap?badge('WARNING','Instable'):badge('OK','Stable')]]);
  const schedule=facts([['Mode',s.mode==='active'?'Actif':'Passif'],['Profil',H(p.label)],['Warning',H(n(s.warning)+' '+p.unit)],['Critical',H(n(s.critical)+' '+p.unit)],
    ['Période',H(L.periods[s.period].label)],['Dépendance',s.dependency?link(s.dependency,'services/'+slug(s.dependency)):'Aucune'],
    ['Intervalle',H(duration(s.interval))],['Nouvelle tentative',H(duration(s.retry))],['Fraîcheur passive',H(duration(s.freshness))]]);
  const opts=toolbar('service-graph',label('Historique',select('range',[['15','15 minutes'],['60','1 heure'],['360','6 heures'],['1440','24 heures']],f.range)),'Afficher');
  const active=s.enabled?(s.mode==='active'?btn('Lancer un contrôle','check',key,'','run'):btn('Recevoir un résultat','edit-passive',key,'','run')):'';
  const acknowledgements=s.ack?note('Incident acquitté',H(s.ack.text)+' · expiration '+H(when(s.ack.until))+' '+btn('Lever','unack',s.id),'warn'):
    X.states.slice(1).includes(s.hard)?note('Incident confirmé','Un acquittement suspend les notifications jusqu’au rétablissement ou à l’expiration. '+btn('Acquitter','edit-ack',key),'warn'):'';
  return pageHead(s.id,p.label+' · '+L.hosts[s.host].site,actions(active,btn('Configurer','edit-service',key,'primary','edit')),link('Services','services','back'))+
    acknowledgements+'<div class="sup-detailgrid">'+overview('État du contrôle',details)+overview('Configuration appliquée',schedule)+'</div>'+
    panel('Courbe du signal',s.mode==='active'?'Mesures déterministes du monde simulé. Les seuils courants sont superposés.':'Les résultats passifs sont visibles dans l’historique des contrôles.',
      s.mode==='active'?opts+graph(s.id,[{name:p.label,points:series}],{formatY:v=>n(v)+' '+p.unit,lines:[{name:'Warning',value:s.warning},{name:'Critical',value:s.critical}]}):'',
      s.mode==='active'?link('Étudier la tendance','capacity/'+slug(s.id)):'')+
    panel('Tentatives récentes','Le journal des contrôles distingue les observations intermédiaires des incidents confirmés.',
      svcHistory(V,s));
}
function svcHistory(V,s) {
  return table(V,'attempts',[column('time','Heure',r=>H(when(r.time))),column('state','Résultat',r=>badge(r.state)),
    numeric('value','Valeur',r=>H(n(r.value)))],s.history.map((r,i)=>({...r,index:i})),
    {sort:'time',descending:true,pageSize:8,caption:'Tentatives récentes'});
}
function topology(V) {
  const L=V.L, f=getFilter(V,'topology',{focus:''}), all=rows(L.hosts);
  const relevant=f.focus ? (h => h.id===f.focus || h.parent===f.focus || h.id===L.hosts[f.focus]?.parent) : () => true;
  function branch(parent, depth, ancestors) {
    return all.filter(h=>h.parent===parent && !ancestors.includes(h.id)).map(h=>{
      const children=branch(h.id,depth+1,[...ancestors,h.id]);
      if(!relevant(h) && !children)return '';
      return '<li class="sup-treeitem"><div class="sup-node">'+ico('hosts')+link(h.id,'hosts/'+slug(h.id))+badge(A.hostState(L,h))+
        '<span class="sup-nodesite">'+H(h.site)+'</span></div>'+(children?'<ul>'+children+'</ul>':'')+'</li>';
    }).join('');
  }
  const dependencies=rows(L.services).filter(s=>s.dependency);
  return pageHead('Dépendances','Trois points de lecture : portée réseau, contrôle parent et décision de notification.')+
    panel('Hiérarchie des hôtes','Une relation parent traduit le chemin observé par le collecteur.',
      toolbar('topology',dropdown('Hôte de référence','focus','Toutes les branches',hostOptions(L),f.focus),'Isoler')+
      '<ul class="sup-tree">'+branch('',0,[])+'</ul>')+
    panel('Dépendances de services','Une dépendance en défaut inhibe la notification du service aval. Le contrôle continue.',
      table(V,'dependencies',[column('id','Enfant',s=>link(s.id,'services/'+slug(s.id))),column('dependency','Parent',s=>link(s.dependency,'services/'+slug(s.dependency))),
        column('hard','État enfant',s=>badge(s.hard)),column('suppressed','Décision',s=>H(A.suppression(L,s) || 'Notification autorisée'))],dependencies,
        {caption:'Dépendances de contrôle',empty:'Aucune dépendance de service',emptyHint:'Configure une relation depuis la fiche d’un service.'}));
}
