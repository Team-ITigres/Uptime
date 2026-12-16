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
  ['Collecte',[['metrics','Métriques'],['targets','Exportateurs'],['snmp','SNMP'],['traps','Traps'],['coverage','Couverture'],['flows','Flux réseau'],['journals','Journaux']]],
  ['Pilotage',[['rules','Règles d’alerte'],['incidents','Incidents'],['rotations','Astreinte'],['windows','Maintenances'],['periods','Périodes'],['slo','Objectifs de service'],['capacity','Capacité'],['notes','Carnet de suivi']]]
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
    '<path class="sup-grid" d="M'+l+' '+Yy(v)+'H'+(w-r)+'"/><text x="'+(l-9)+'" y="'+(Yy(v)+4)+'" text-anchor="end">'+H(formatY(v))+'</text>').join('');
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
      '<circle class="sup-plot-'+i%6+'" cx="'+Xx(last[0])+'" cy="'+Yy(last[1])+'" r="3"><title>'+H(line.name)+' · '+H(formatY(last[1]))+'</title></circle>':'');
  }).join('');
  const legend=series.map((line,i)=>'<li><i class="sup-plot-'+i%6+'"></i>'+H(line.name)+'</li>')
    .concat(limits.map((line,i)=>'<li><i class="sup-threshold-'+i+'"></i>'+H(line.name)+' '+H(formatY(line.value))+'</li>')).join('');
  const summary=series.map(line=>{
    const vals=line.points.filter(p=>p[1]!==null && Number.isFinite(p[1]));
    return '<tr><th scope="row">'+H(line.name)+'</th><td>'+vals.length+'</td><td>'+H(vals.length?formatY(Math.min(...vals.map(p=>p[1]))):'—')+
      '</td><td>'+H(vals.length?formatY(Math.max(...vals.map(p=>p[1]))):'—')+'</td><td>'+H(vals.length?formatY(vals.at(-1)[1]):'—')+'</td></tr>';
  }).join('');
  return '<figure class="sup-chart"><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+H(title)+'">'+grid+timeTicks+guides+paths+'</svg>'+
    '<figcaption><ul class="sup-plotlegend">'+legend+'</ul></figcaption><details class="sup-disclosure sup-chartdata"><summary>Résumé des points représentés</summary>'+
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
  return pageHead(s.id,p.label+' · '+L.hosts[s.host].site,actions(active,link('Disponibilité','availability/'+slug(s.id)),btn('Configurer','edit-service',key,'primary','edit')),link('Services','services','back'))+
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

const protocols = ['NetFlow v9','IPFIX','sFlow'];
const latencies = [['0.1','100 ms'],['0.25','250 ms'],['0.5','500 ms'],['1','1 s'],['2.5','2,5 s']];
const boardPanels = Object.entries(X.dashboardPanels);
const topics = [['investigation','Diagnostic'],['capacity','Capacité'],['handoff','Passation']];
const targetState = (L,t) => t.enabled ? A.endpoint(L,t.host,t.port,t.path).status : null;
const toggle = (name,title,v) => check(name,title,v !== false);
const choice = (name,title,list,v,hint) => label(title,select(name,list,v),hint);
const locked = (name,value,title) => label(title,input(name,value,{attr:'readonly'}));
const form = (title,op,key,body,save='Enregistrer') => ({title,op,key,body,save});
const daysText = p => [0,1,2,3,4,5,6].filter(i=>p.days.includes(i)).map(i=>['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'][i]).join(' ');
const hm = minute => String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
const serviceForm = (L,key,host) => {
  const s=L.services[key] || {host,profile:'http',mode:'active',warning:350,critical:750,period:'24x7',attempts:3,interval:60,retry:30,freshness:180};
  return form(key?'Configurer '+key:'Ajouter un service','service',key,
    block('Identité du contrôle',(key?locked('host',s.host,'Hôte')+locked('name',s.name,'Nom'):choice('host','Hôte',hostOptions(L),s.host)+textField('name','Nom du service','',48,'Lettres, chiffres, tirets et points.'))+
      choice('profile','Profil',profileOptions,s.profile,'Les unités dépendent du profil choisi.')+choice('mode','Mode',[['active','Actif'],['passive','Passif']],s.mode)+toggle('enabled','Contrôle activé',s.enabled))+
    block('Seuils et confirmation',numberField('warning','Warning',s.warning,0,10000000,'any')+numberField('critical','Critical',s.critical,0,10000000,'any')+
      numberField('attempts','Tentatives avant confirmation',s.attempts,1,10)+numberField('retry','Nouvelle tentative (s)',s.retry,15,3600)+numberField('interval','Intervalle normal (s)',s.interval,15,3600)+numberField('freshness','Fraîcheur maximale (s)',s.freshness,30,86400))+
    block('Ordonnancement',choice('period','Période de contrôle',periodOptions(L),s.period)+dropdown('Dépendance de notification','dependency','Aucune',serviceOptions(L).filter(([id])=>id!==key),s.dependency)));
};
const editors = {
  'edit-host': (L,key) => {
    const h=L.hosts[key] || {site:'Stade',team:'Réseau'};
    return form(key?'Modifier '+key:'Ajouter un hôte','host',key,block('Inventaire',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+textField('ip','Adresse IPv4',h.ip,15)+textField('label','Description',h.label)+
      choice('site','Site',X.sites,h.site)+choice('team','Équipe',X.teams,h.team)+dropdown('Parent réseau','parent','Aucun',hostOptions(L).filter(([id])=>id!==key),h.parent)+toggle('enabled','Hôte supervisé',h.enabled)));
  },
  'edit-service': (L,key) => serviceForm(L,key),
  'edit-service-new': (L,host) => serviceForm(L,'',host),
  'edit-ack': (L,key) => form('Acquitter '+key,'ack',key,block('Prise en charge',label('Commentaire',textarea('text','',180),'Indique le ticket ou l’intervention en cours.')+
    numberField('duration','Durée (s)',900,60,86400)),'Acquitter'),
  'edit-passive': (L,key) => form('Soumettre un résultat pour '+key,'passive',key,block('Résultat du producteur',
    choice('code','Code',X.states.map((s,i)=>[i,i+' · '+s]),0)+label('Sortie du contrôle',textarea('output','',400))),'Recevoir le résultat'),
  'edit-target': (L,key) => {
    const t=L.targets[key] || {port:9100,job:'node',path:'/metrics',interval:30};
    return form(key?'Modifier '+key:'Ajouter une cible','target',key,block('Collecte HTTP',
      (key?locked('host',t.host,'Hôte')+locked('port',t.port,'Port'):choice('host','Hôte',hostOptions(L),t.host)+numberField('port','Port TCP',t.port,1,65535))+
      textField('job','Job',t.job,48)+textField('path','Chemin',t.path,120)+numberField('interval','Intervalle de collecte (s)',t.interval,15,300)+toggle('enabled','Collecte activée',t.enabled)));
  },
  'edit-snmp': (L,key) => form('Profil de collecte · '+key,'snmp',key,block('Transport SNMP',choice('version','Version',['2c','3'],L.snmp[key].pollVersion,'Le profil 3 utilise authPriv dans le laboratoire.'))),
  'edit-collector': (L,key) => {
    const c=L.collectors[key];
    return form('Configurer les flux de '+key,'collector',key,block('Export de flux',
      choice('protocol','Protocole',protocols,c.protocol)+numberField('sampling','Échantillonnage (1 sur N)',c.sampling,1,8192)+toggle('enabled','Export activé',c.enabled)));
  },
  'edit-rule': (L,key) => {
    const r=L.rules[key] || {state:'CRITICAL',hold:120,period:'24x7',team:'Plateforme',escalateAfter:600};
    return form(key?'Modifier '+key:'Ajouter une règle','rule',key,block('Condition',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+choice('target','Contrôle concerné',serviceOptions(L),r.target)+
      choice('state','État confirmé',X.states.slice(1),r.state)+numberField('hold','Persistance avant envoi (s)',r.hold,0,3600)+toggle('enabled','Règle activée',r.enabled))+
      block('Acheminement',choice('period','Période de notification',periodOptions(L),r.period)+choice('team','Première équipe',X.teams,r.team)+
      dropdown('Escalade','escalate','Aucune',choices(X.teams),r.escalate)+numberField('escalateAfter','Délai après envoi initial (s)',r.escalateAfter,0,86400)+
      label('Action immédiate ou lien du runbook',textarea('runbook',r.runbook,360))));
  },
  'edit-window': (L,key) => form('Planifier une maintenance','window',key,block('Impact et durée',
    choice('target','Hôte ou service',hostOptions(L).concat(serviceOptions(L)),key)+numberField('delay','Démarrage dans (s)',0,0,86400)+
    numberField('duration','Durée (s)',1800,60,86400)+textField('reason','Motif','',180)),'Planifier'),
  'edit-period': (L,key) => {
    const p=L.periods[key] || {days:[6],start:1020,end:1380};
    return form(key?'Modifier '+key:'Ajouter une période','period',key,block('Horaire de Paris',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+textField('label','Libellé',p.label,180)+
      textField('days','Jours',p.days.join(','),20,'0 est dimanche et 6 est samedi. Sépare les jours par des virgules.')+
      textField('start','Début (HH:MM)',hm(p.start),5)+textField('end','Fin (HH:MM)',hm(p.end),5,'24:00 représente la fin de journée.')));
  },
  'edit-slo': (L,key) => {
    const s=L.slos[key] || {host:'web01',goal:99.9,window:30,type:'success',limit:0.5,owner:'Plateforme'};
    return form(key?'Modifier '+key:'Ajouter un objectif','slo',key,block('Périmètre et méthode',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+textField('title','Libellé',s.title,180)+
      choice('host','Hôte applicatif',hostOptions(L).filter(([id])=>Object.values(L.endpoints[id]||{}).includes('app')),s.host)+choice('owner','Équipe responsable',X.teams,s.owner)+
      choice('type','Indicateur',[['success','Requêtes réussies'],['latency','Requêtes sous une borne']],s.type)+choice('limit','Borne instrumentée',latencies,s.limit,'Utilisée pour l’objectif de latence.')+
      numberField('goal','Objectif (%)',s.goal,50,99.999,0.001)+numberField('window','Fenêtre glissante (jours)',s.window,1,90)));
  },
  'edit-dashboard': (L,key) => {
    const d=L.boards[key] || {audience:'operations',panels:['health'],horizon:24};
    return form(key?'Modifier '+key:'Créer un tableau de bord','dashboard',key,block('Public et période',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+textField('title','Titre',d.title,180)+
      choice('audience','Public',[['operations','Équipe d’exploitation'],['direction','Direction']],d.audience)+numberField('horizon','Fenêtre (heures)',d.horizon,1,720))+
      block('Panneaux',boardPanels.map(([id,title])=>check('panel-'+id,title,d.panels.includes(id))).join('')));
  },
  'edit-note': (L,key) => {
    const r=L.notes[key] || {topic:'investigation'};
    return form(key?'Modifier '+key:'Ajouter une note','note',key,block('Carnet opérationnel',
      (key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+choice('topic','Catégorie',topics,r.topic)+
      textField('title','Titre',r.title,180)+label('Observations, décision et prochaine vérification',textarea('body',r.body,1800))));
  },
  'edit-time': () => form('Avancer l’horloge','time','',block('Temps simulé',numberField('seconds','Secondes à avancer',60,1,86400)+
      note('Planification','Les contrôles planifiés, la fraîcheur, les maintenances et les délais de notification évoluent pendant cet intervalle.')),'Avancer')
};

function journals(V) {
  const f=getFilter(V,'journals',{hours:'24'}), L=V.L;
  const kinds=[...new Set(L.ev.map(e=>e.kind))].sort();
  const sources=[...new Set(L.ev.map(e=>e.source))].sort();
  const entries=A.logSearch(L,{...f,start:L.now-f.hours*3600});
  return pageHead('Journaux','Corrèle contrôles, décisions, collecte et notifications avec la même horloge.')+
    panel('Chronologie',entries.length+' événements dans le filtre courant.',
      toolbar('journals',label('Recherche',browse('search',f.search,'Message, équipe, champ structuré'))+
        dropdown('Catégorie','kind','Toutes',choices(kinds),f.kind)+dropdown('Source','source','Toutes',choices(sources),f.source)+
        dropdown('Niveau','level','Tous',choices(['info','warning','error']),f.level)+numberField('hours','Horizon (h)',f.hours,1,720))+
      table(V,'journal',[column('time','Heure',r=>H(when(r.time))),column('kind','Catégorie',r=>code(r.kind)),
        column('source','Source',r=>H(r.source)),column('level','Niveau',r=>badge(r.level==='error'?'CRITICAL':r.level==='warning'?'WARNING':'OK',r.level)),
        column('message','Événement',r=>'<details class="sup-logdetails"><summary>'+highlight(r.message,f.search)+'</summary>'+mono(JSON.stringify(r.fields,null,2))+'</details>')],
      entries,{sort:'time',descending:true,pageSize:16,caption:'Événements du collecteur'}));
}
function targets(V) {
  const L=V.L, f=getFilter(V,'targets');
  const data=rows(L.targets).filter(t=>contains(f.search,t.id,t.job,t.path)&&(!f.job||f.job===t.job));
  const options=[...new Set(rows(L.targets).map(t=>t.job))].sort();
  return pageHead('Exportateurs','Compare la cible déclarée et le point de terminaison HTTP réellement disponible.',btn('Ajouter une cible','edit-target','','primary','add'))+
    stats(stat('Cibles déclarées',rows(L.targets).length),stat('Collectes accessibles',rows(L.targets).filter(t=>targetState(L,t)===200).length),
      stat('Échecs de collecte',rows(L.targets).filter(t=>t.enabled && targetState(L,t)!==200).length,'Cibles activées','warn'))+
    panel('Cibles de collecte','Une réponse HTTP 200 mesure la capacité de collecte.',toolbar('targets',
      label('Recherche',browse('search',f.search,'Hôte, job, chemin'))+dropdown('Job','job','Tous',choices(options),f.job))+
      table(V,'targets',[column('id','Instance',t=>link(t.id,'targets/'+slug(t.id))),column('job','Job',t=>code(t.job)),
        column('path','Chemin',t=>code(t.path)),numeric('interval','Pas',t=>H(duration(t.interval))),
        column('state','Collecte',t=>{const c=targetState(L,t);return c==null?badge('DISABLED'):badge(c===200?'UP':'DOWN','HTTP '+c);},t=>targetState(L,t)),
        cellAction(t=>btn('Configurer','edit-target',t.id))],data,{caption:'Cibles Prometheus',empty:'Aucune cible dans le filtre'}))+
    panel('Points de terminaison recensés','Un exportateur peut répondre avant d’être enregistré comme cible.',
      table(V,'endpoints',[column('host','Hôte',r=>link(r.host,'hosts/'+slug(r.host))),numeric('port','Port',r=>H(r.port)),column('kind','Famille',r=>H(r.kind)),
        column('id','Cible enregistrée',r=>L.targets[r.id]?link(r.id,'targets/'+slug(r.id)):'—')],Object.entries(L.endpoints).flatMap(([host,ports])=>
        Object.entries(ports).map(([port,kind])=>({host,port:+port,kind,id:host+':'+port}))),{pageSize:8}));
}
function targetDetail(V,key) {
  const L=V.L,t=A.get(L.targets,key,'Cible');
  const sample=V.results.exposition;
  return pageHead(t.id,'Configuration de collecte et exposition brute.',btn('Configurer','edit-target',key,'primary','edit'),link('Exportateurs','targets','back'))+
    overview('Collecte',facts([['URL',code('http://'+t.id+t.path)],['Job',code(t.job)],['Intervalle',H(duration(t.interval))],
      ['État',t.enabled?H('HTTP '+targetState(L,t)):badge('DISABLED')],['Hôte',link(t.host,'hosts/'+slug(t.host))]]))+
    panel('Exposition brute','Vérifie les familles et les types avant d’écrire une requête.',
      sample?.key===key?mono(sample.text):empty('Aucun relevé dans cette vue','Interroge l’exportateur pour afficher sa réponse.'),
      btn('Lire /metrics','exposition',key,'','run'));
}

const promExamples = [
  ['Collecte par instance','up'],
  ['Nombre de requêtes par seconde','sum by (job) (rate(http_requests_total[5m]))'],
  ['Taux d’erreur HTTP','100 * sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))'],
  ['Latence p95 par job','histogram_quantile(0.95, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))'],
  ['Espace libre (octets)','node_filesystem_avail_bytes']
];
function metrics(V) {
  const f=getFilter(V,'metrics',{query:'up',minutes:'30',step:'30',mode:'instant'});
  const q=V.results.metrics;
  const presets=promExamples.map(([p,e])=>btn(p,'prom-example',e)).join('');
  const formHtml=toolbar('metrics',
    label('Expression PromQL',textarea('query',f.query,2000),'Garde les guillemets autour des valeurs d’étiquette.')+
    choice('mode','Évaluation',[['instant','Instantanée'],['range','Sur une plage']],f.mode)+numberField('minutes','Horizon (min)',f.minutes,1,360)+
    numberField('step','Pas du graphe (s)',f.step,15,3600),'Exécuter');
  let result=empty('Aucune requête exécutée','Évalue une expression pour afficher ses séries.');
  if(q?.error) result=note('Requête refusée',H(q.error),'bad');
  else if(q) {
    const series=q.result.kind==='scalar'?[{name:'scalaire',labels:{},value:q.result.value}]:q.result.rows;
    const metricName=r=>r.name+(Object.keys(r.labels).length?'{'+A.labelString(r.labels)+'}':'') || 'Résultat';
    const resultTable=table(V,'prom-results',[column('series','Série',r=>code(r.series)),numeric('value','Dernière valeur',r=>H(n(r.value))),
      numeric('points','Échantillons',r=>H(r.points))],series.map(r=>({series:metricName(r),value:r.value ?? r.points?.at(-1)?.[1],points:r.points?.length ?? 1})),
      {caption:'Séries retournées',empty:'Vecteur vide',emptyHint:'Vérifie les noms, les étiquettes et la fraîcheur des cibles.'});
    result=(q.result.kind==='matrix' && q.range && series.length?graph('Séries PromQL',series.slice(0,12).map(r=>({name:metricName(r),points:r.points}))) :'')+resultTable+
      '<details class="sup-disclosure"><summary>Réponse au format API</summary>'+mono(JSON.stringify(A.promJSON(q.result,q.end),null,2))+'</details>';
  }
  return pageHead('Métriques','Interroge les mêmes cibles que le terminal. Compare série brute, agrégat et fenêtre.')+
    panel('Explorateur PromQL','Bibliothèque d’expressions', '<div class="sup-presets">'+presets+'</div>'+formHtml)+
    panel('Résultat',q?.query || '',result)+panel('Catalogue', 'Familles de métriques exposées par les exportateurs simulés.',
      table(V,'metric-dict',[column('name','Métrique',r=>code(r.name)),column('type','Type',r=>H(r.type)),column('help','Description',r=>H(r.help))],
        Object.entries(X.definitions).map(([name,[type,help]])=>({name,type,help})),{pageSize:8}));
}
function snmp(V,key) {
  const L=V.L;
  if (!key) return pageHead('SNMP','Inventaire des agents et profils de collecte sur le réseau de gestion.')+
    panel('Équipements','Interroge un objet scalaire ou parcours les instances d’une branche.',
      table(V,'snmp-agents',[column('id','Équipement',r=>link(r.id,'snmp/'+slug(r.id))),column('version','Profil du poller',r=>code(r.version)),
        column('v2','Agent v2c',r=>r.v2?'Disponible':'Désactivé'),column('state','Hôte',r=>badge(r.state)),
        cellAction(r=>btn('Configurer','edit-snmp',r.id))],Object.entries(L.snmp).map(([id,a])=>({id,version:a.pollVersion,v2:a.v2,state:A.hostState(L,L.hosts[id])}))));
  const agent=A.get(L.snmp,key,'Agent');
  const f=getFilter(V,'snmp-'+key,{version:agent.pollVersion,oid:'sysName.0',operation:'get'});
  const result=V.results.snmp?.key===key?V.results.snmp:null;
  const read=toolbar('snmp-'+key,choice('version','Version',['2c','3'],f.version)+choice('operation','Opération',[['get','GET'],['walk','WALK']],f.operation)+
    textField('oid','OID ou symbole',f.oid,180,'Exemples : sysName.0, IF-MIB::ifXTable, 1.3.6.1.2.1.1'),'Interroger');
  return pageHead(key,'Lectures SNMP depuis mon01.',actions(link('Relevés de compteurs','counters/'+slug(key+'/1')),link('Notifications','traps/'+slug(key)),btn('Configurer la collecte','edit-snmp',key,'primary','edit')),link('Agents SNMP','snmp','back'))+
    overview('Agent',facts([['Adresse',code(L.hosts[key].ip)],['Transport',code('UDP/161')],['Version collectée',code(agent.pollVersion)],
      ['Sécurité v3','authPriv · SHA-256 · AES'],['Accès v2c',agent.v2?'Disponible dans le laboratoire':'Désactivé']]))+
    panel('Interrogation','La console utilise les identifiants de lecture dédiés au laboratoire.',read+
      (result?.error?note('Requête refusée',H(result.error),'bad'):result?table(V,'snmp-oid',[column('oid','OID',r=>code(r.oid)),column('name','Nom',r=>code(r.name)),
        column('type','Type',r=>H(r.type)),column('value','Valeur',r=>code(r.value))],result.rows,{empty:'Aucune instance retournée',emptyHint:'Vérifie le suffixe .0 ou l’index de l’interface.'}):
        empty('Aucune lecture pour cet agent','Choisis une opération et un identifiant.')))+
    panel('Interfaces','Les compteurs haut débit se lisent par index d’interface.',
      table(V,'snmp-interfaces',[numeric('index','ifIndex',r=>H(r.index)),column('name','Nom',r=>code(r.name)),column('alias','Alias',r=>H(r.alias)),
        numeric('speed','Vitesse',r=>H(n(r.speed/1e6)+' Mbit/s')),column('oper','Lien',r=>badge(r.oper?'UP':'DOWN'))],A.interfaces(L,key)));
}
function flows(V,key) {
  const L=V.L;
  const f=getFilter(V,'flows',{exporter:key || 'fw01',minutes:'15',by:'src',order:'bytes'});
  const start=L.now-f.minutes*60;
  const records=A.flowRecords(L,{...f,start});
  const grouped=A.topTalkers(records,f.by,f.order);
  const bytes=records.reduce((sum,r)=>sum+r.bytes,0);
  const filtered=toolbar('flows',dropdown('Exportateur','exporter','Tous les exportateurs',pairs(L.collectors,c=>c.host+' · '+c.protocol),f.exporter)+
    numberField('minutes','Fenêtre (min)',f.minutes,1,1440)+label('Conversation',browse('search',f.search,'Adresse ou application'))+
    dropdown('Transport','transport','Tous',[['6','TCP'],['17','UDP']],f.transport)+dropdown('Direction','direction','Les deux',[['in','Entrante'],['out','Sortante']],f.direction)+
    choice('by','Regrouper',[['src','Source'],['dst','Destination'],['app','Application'],['conversation','Conversation'],['exporter','Exportateur']],f.by)+
    choice('order','Classer',[['bytes','Octets'],['packets','Paquets'],['records','Enregistrements']],f.order));
  const configs=table(V,'flow-collectors',[column('host','Équipement',r=>link(r.host,'flows/'+slug(r.host))),column('protocol','Protocole',r=>H(r.protocol)),
    numeric('sampling','Échantillonnage',r=>H('1 sur '+r.sampling)),column('enabled','Export',r=>badge(r.enabled?'UP':'DISABLED')),
    cellAction(r=>btn('Configurer','edit-collector',r.host))],rows(L.collectors));
  return pageHead('Flux réseau','Classe les conversations par volume sur un point d’observation explicite.',link('Comparer deux fenêtres','traffic/'+slug(f.exporter || 'fw01')))+
    panel('Exportateurs','Privilégie un seul exportateur pour éviter de compter plusieurs fois le même trafic.',configs)+
    panel('Analyse des flux','Fenêtre : '+when(start)+' – '+when(L.now),filtered)+
    stats(stat('Volume reconstitué',size(bytes),'Estimation pour les exports échantillonnés'),stat('Enregistrements',records.length),stat('Groupes',grouped.length))+
    panel('Principaux émetteurs et destinations','Les barres sont proportionnelles au critère de classement.',
      (grouped.length ? volumeBars(grouped.slice(0,8),r=>r.key,r=>r[f.order],f.order==='bytes'?size:n):'')+
      table(V,'flow-top',[column('key','Groupe',r=>code(r.key)),numeric('bytes','Octets',r=>H(size(r.bytes))),numeric('packets','Paquets',r=>H(n(r.packets))),
        numeric('records','Enregistrements',r=>H(r.records)),column('sampled','Estimation',r=>r.sampled?'Oui':'—')],
      grouped,{sort:f.order,descending:true,pageSize:10,empty:'Aucun flux',emptyHint:'Vérifie l’état d’export, la fenêtre et les filtres.'}))+
    panel('Enregistrements','Les adresses et ports décrivent une conversation au point de collecte.',
      table(V,'flow-records',[column('time','Fin du lot',r=>H(when(r.time))),column('exporter','Exportateur',r=>H(r.exporter)),
        column('src','Source',r=>code(r.src+':'+r.sport)),column('dst','Destination',r=>code(r.dst+':'+r.dport)),
        column('proto','Transport',r=>r.proto===6?'TCP':'UDP'),column('app','Application',r=>H(r.app)),
        numeric('bytes','Volume',r=>H(size(r.bytes)))],records,{sort:'time',descending:true,pageSize:12,empty:'Aucun enregistrement'}));
}

function rules(V) {
  const L=V.L, f=getFilter(V,'rules');
  const data=rows(L.rules).filter(r=>contains(f.search,r.id,r.target,r.runbook)&&(!f.team||r.team===f.team));
  const decisions=data.map(r=>{
    const a=L.alerts[r.id], s=L.services[r.target];
    const reason=!r.enabled?'Règle désactivée':s.hard!==r.state?'État différent':
      A.suppression(L,s)||(!A.periodOpen(L,r.period)?'Hors période de notification':a?.sent!=null?'Notification envoyée':'En attente de persistance');
    return {...r,reason,a};
  });
  const emitted=A.logSearch(L,{kind:'notification',start:L.now-86400});
  return pageHead('Règles d’alerte','Contrôle la condition, le délai de persistance et la chaîne d’astreinte.',btn('Ajouter une règle','edit-rule','','primary','add'))+
    stats(stat('Règles actives',rows(L.rules).filter(r=>r.enabled).length),stat('Conditions présentes',rows(L.alerts).length),stat('Notifications sur 24 h',emitted.length))+
    panel('Décisions de routage','Le contrôle et la notification ont des périodes et des états distincts.',toolbar('rules',
      label('Recherche',browse('search',f.search,'Règle, cible ou action'))+dropdown('Équipe','team','Toutes',choices(X.teams),f.team))+
      table(V,'rules',[column('id','Règle',r=>link(r.id,'rules/'+slug(r.id))),column('target','Contrôle',r=>link(r.target,'services/'+slug(r.target))),
        column('state','Condition',r=>badge(r.state)),column('team','Astreinte',r=>H(r.team)),numeric('hold','Persistance',r=>H(duration(r.hold))),
        column('reason','Décision',r=>H(r.reason)),cellAction(r=>btn('Configurer','edit-rule',r.id))],decisions,{empty:'Aucune règle dans ce filtre'}))+
    panel('Derniers envois','Remonte jusqu’au premier envoi, à l’escalade ou à la résolution.',
      table(V,'notifications',[column('time','Heure',r=>H(when(r.time))),column('source','Destinataire',r=>H(r.source)),column('message','Événement',r=>H(r.message)),
        column('target','Contrôle',r=>r.fields.target?link(r.fields.target,'services/'+slug(r.fields.target)):'—')],emitted,{sort:'time',descending:true,pageSize:8}));
}
function ruleDetail(V,key) {
  const L=V.L,r=A.get(L.rules,key,'Règle'),s=L.services[r.target],a=L.alerts[key];
  const events=A.logSearch(L,{kind:'notification',search:key}).filter(e=>e.message.endsWith(': '+key));
  return pageHead(r.id,'Évaluation et événements de notification.',btn('Configurer','edit-rule',key,'primary','edit'),link('Règles d’alerte','rules','back'))+
    '<div class="sup-detailgrid">'+overview('Condition',facts([['Contrôle',link(r.target,'services/'+slug(r.target))],['État attendu',badge(r.state)],['État observé',badge(s.hard)],
      ['Activation',badge(r.enabled?'UP':'DISABLED')],['Persistance',H(duration(r.hold))],['Début observé',H(when(a?.since))],['Inhibition',H(A.suppression(L,s)||'Aucune')]]))+
    overview('Astreinte',facts([['Première équipe',H(r.team)],['Période',H(L.periods[r.period].label)],['Premier envoi',H(when(a?.sent))],
      ['Escalade',H(r.escalate?r.escalate+' après '+duration(r.escalateAfter):'Aucune')],['Escalade envoyée',H(when(a?.escalated))],['Action',H(r.runbook)]]))+'</div>'+
    panel('Historique de la règle','L’horloge de mon01 cadence les décisions.',
      table(V,'rule-history',[column('time','Heure',r=>H(when(r.time))),column('source','Équipe',r=>H(r.source)),column('message','Message',r=>H(r.message))],
        events,{sort:'time',descending:true,empty:'Aucun envoi pour cette règle'}));
}
function windows(V) {
  const L=V.L,f=getFilter(V,'windows');
  const data=rows(L.windows).map(w=>({...w,state:L.now>=w.end?'DONE':L.now<w.start?'PENDING':'ACTIVE'}));
  const shown=data.filter(w=>(!f.state||w.state===f.state)&&contains(f.search,w.reason,w.target));
  return pageHead('Maintenances','Planifie une inhibition bornée aux équipements et services concernés.',btn('Planifier','edit-window','','primary','add'))+
    panel('Fenêtres planifiées','Les contrôles continuent pendant la maintenance.',toolbar('windows',label('Périmètre',browse('search',f.search,'Cible ou motif'))+
      dropdown('État','state','Tous',[['ACTIVE','En cours'],['PENDING','À venir'],['DONE','Terminée']],f.state))+
      table(V,'windows',[column('target','Cible',w=>link(w.target,(L.services[w.target]?'services/':'hosts/')+slug(w.target))),
        column('state','État',w=>badge(w.state==='ACTIVE'?'WARNING':w.state==='DONE'?'OK':'PENDING',w.state==='ACTIVE'?'En cours':w.state==='DONE'?'Terminée':'À venir')),
        column('start','Début',w=>H(when(w.start))),column('end','Fin',w=>H(when(w.end))),column('reason','Motif',w=>H(w.reason)),
        cellAction(w=>w.end>L.now?btn('Annuler','confirm-window',w.id):'—')],shown,{sort:'start',empty:'Aucune maintenance'}));
}
function periodsIndex(V) {
  const L=V.L;
  return pageHead('Périodes','Définis le calendrier des contrôles et les horaires de notification.',btn('Ajouter une période','edit-period','','primary','add'))+
    panel('Calendrier de mon01','Heure locale du scénario. Une fin à 24:00 inclut la dernière minute du jour.',
      table(V,'periods',[column('id','Identifiant',r=>code(r.id)),column('label','Libellé',r=>H(r.label)),column('days','Jours',r=>H(daysText(r))),
        numeric('start','Début',r=>H(hm(r.start))),numeric('end','Fin',r=>H(hm(r.end))),
        column('open','Maintenant',r=>r.open?badge('UP','Ouverte'):badge('DISABLED','Fermée')),
        numeric('count','Usages',r=>H(r.count)),cellAction(r=>btn('Modifier','edit-period',r.id))],
        Object.entries(L.periods).map(([id,p])=>({...p,id,open:A.periodOpen(L,id),count:rows(L.services).concat(rows(L.rules)).filter(r=>r.period===id).length}))));
}
function sloTable(V,data,name='slo') {
  return table(V,name,[column('title','Objectif',s=>link(s.title,'slo/'+slug(s.id))),column('host','Hôte',s=>link(s.host,'hosts/'+slug(s.host))),
    column('owner','Équipe'),numeric('window','Fenêtre',s=>H(s.window+' j')),numeric('goal','Cible',s=>H(percent(s.goal))),
    column('sli','Mesuré',s=>H(s.report?.ratio==null?'—':percent(s.report.ratio*100)),s=>s.report?.ratio),
    column('remaining','Budget restant',s=>H(n(s.report?.remaining)),s=>s.report?.remaining),
    column('state','Verdict',s=>s.report?.ratio==null?badge('UNKNOWN','Indéterminé'):s.report.ratio*100>=s.goal?badge('OK','Tenu'):badge('CRITICAL','Hors cible'))],
    data,{caption:'Objectifs de service et budget d’erreur'});
}
function sloIndex(V) {
  const L=V.L;
  const f=getFilter(V,'slo');
  const data=rows(L.slos).filter(s=>!f.owner||f.owner===s.owner).map(s=>({...s,report:A.sloReport(L,s)}));
  return pageHead('Objectifs de service','Mesure l’expérience du service avec un périmètre et une fenêtre explicites.',btn('Ajouter un objectif','edit-slo','','primary','add'))+
    panel('Catalogue d’objectifs','Le budget d’erreur s’exprime ici en requêtes admissibles sur la fenêtre.',
      toolbar('slo',dropdown('Équipe','owner','Toutes les équipes',choices(X.teams),f.owner))+sloTable(V,data));
}
function sloDetail(V,key) {
  const L=V.L,s=A.get(L.slos,key,'Objectif'),r=A.sloReport(L,s);
  const used=r.burn==null?null:100*r.burn;
  return pageHead(s.title,'Mesure et budget de '+s.window+' jours glissants.',actions(link('Vitesse de consommation','burn/'+slug(s.id)),btn('Configurer','edit-slo',key,'primary','edit')),link('Objectifs de service','slo','back'))+
    stats(stat('Indicateur',r.ratio==null?'Indéterminé':percent(100*r.ratio),r.ratio!=null&&100*r.ratio<s.goal?'Sous l’objectif':'Fenêtre glissante'),
      stat('Objectif',percent(s.goal),s.type==='success'?'Requêtes réussies':'Latence ≤ '+n(s.limit*1000)+' ms'),
      stat('Budget consommé',percent(used),'Dépassement possible au-delà de 100 %',used>100?'bad':''))+
    (r.reason?note('Collecte insuffisante',H(r.reason),'warn'):'')+
    overview('Calcul sur la fenêtre',facts([['Périmètre',link(s.host,'hosts/'+slug(s.host))],['Responsable',H(s.owner)],['Début',H(when(r.start))],['Fin',H(when(r.end))],
      ['Mesures éligibles',H(n(r.total))],['Mesures bonnes',H(n(r.good))],['Mesures mauvaises',H(n(r.bad))],['Budget admissible',H(n(r.budget))],['Budget restant',H(n(r.remaining))]]));
}
function capacityView(V,key) {
  const L=V.L;
  const eligible=rows(L.services).filter(s=>s.mode==='active'&&X.profiles[s.profile].unit==='%');
  if (!eligible.length) return pageHead('Capacité','Étudie l’évolution des ressources mesurées.')+empty('Aucun signal en pourcentage');
  const f=getFilter(V,'capacity',{service:key || 'srv-fichiers01/disk',days:'30',limit:'85',lead:'60'});
  const s=L.services[f.service] || eligible[0],p=X.profiles[s.profile],c=A.capacity(L,s,+f.days,+f.limit);
  const trend=c.daysUntil==null?'Non projetée':c.daysUntil===0?'Limite atteinte':n(c.daysUntil)+' jours';
  const date=c.daysUntil==null?null:L.now+c.daysUntil*86400;
  const decision=c.daysUntil==null?'Complète l’historique avant de fixer une échéance.':c.daysUntil<=+f.lead?
    'Le délai de mise en service couvre ou dépasse la marge estimée. Prépare une mesure transitoire.':'Prévois une revue avant la date limite de lancement.';
  const plot=graph('Historique de '+s.id,[{name:p.label,points:c.series}],{formatX:t=>D.format(t*1000).split(' ')[0],
    formatY:percent,lines:[{name:'Garde-fou',value:+f.limit}]});
  const filter=toolbar('capacity',choice('service','Signal',eligible.map(s=>[s.id,s.id]),s.id)+
    numberField('days','Historique (jours)',f.days,1,90)+numberField('limit','Garde-fou (%)',f.limit,1,100)+numberField('lead','Délai de mise en service (jours)',f.lead,1,365),'Calculer');
  return pageHead('Capacité','Quantifie la marge et documente les hypothèses avant de transmettre une décision.',actions(link(s.id,'services/'+slug(s.id),'services'),link('Scénarios de croissance','planning/'+slug(s.id))))+
    panel('Hypothèses','La pente est estimée par régression linéaire sur les points disponibles.',filter)+
    stats(stat('Dernière valeur',percent(c.last)),stat('Pic / p95',percent(c.peak)+' / '+percent(c.p95)),
      stat('Pente (points / jour)',n(c.slope)),stat('Horizon estimé',trend,date==null?'':when(date)))+
    panel('Mesures historiques','L’évolution peut changer en cas de campagne, de migration ou de modification de la collecte.',plot)+
    panel('Décision de capacité','Relis les hypothèses avant d’utiliser la projection comme date de changement.',
      facts([['Observations',H(c.n)],['Écart résiduel',H(n(c.error)+' points')],['Délai de mise en service',H(f.lead+' j')],['Décision',H(decision)]]),
      btn('Documenter dans le carnet','edit-note','','','edit'));
}
function notes(V,key) {
  const L=V.L;
  if (key) {
    const row=A.get(L.notes,key,'Note');
    return pageHead(row.title,'Dernière modification '+when(row.updated),btn('Modifier','edit-note',key,'primary','edit'),link('Carnet','notes','back'))+
      panel(topics.find(([id])=>id===row.topic)[1],'', '<p class="sup-note-body">'+H(row.body)+'</p>');
  }
  const f=getFilter(V,'notes');
  return pageHead('Carnet de suivi','Consigne les preuves, la décision et la prochaine vérification.',btn('Ajouter une note','edit-note','','primary','add'))+
    panel('Notes de suivi','',toolbar('notes',label('Recherche',browse('search',f.search,'Titre ou contenu'))+
      dropdown('Catégorie','topic','Toutes',topics,f.topic))+
      table(V,'notes',[column('title','Titre',r=>link(r.title,'notes/'+slug(r.id))),column('topic','Catégorie',r=>H(topics.find(([id])=>id===r.topic)[1])),
        column('updated','Dernière mise à jour',r=>H(when(r.updated))),cellAction(r=>btn('Modifier','edit-note',r.id))],
        rows(L.notes).filter(r=>(!f.topic||f.topic===r.topic)&&contains(f.search,r.title,r.body)),{sort:'updated',descending:true,empty:'Aucune note de suivi'}));
}

const widgets = {
  health(V) {
    const L=V.L, services=rows(L.services);
    const counts=X.states.concat('PENDING').map(state=>({state,count:services.filter(s=>s.enabled&&s.hard===state).length}));
    return panel('Santé des contrôles','Répartition des derniers états confirmés.',volumeBars(counts,r=>stateLabel[r.state],r=>r.count),link('Services','services'));
  },
  incidents(V,board) {
    const data=A.logSearch(V.L,{kind:'check',start:V.L.now-board.horizon*3600}).filter(e=>['CRITICAL','UNKNOWN'].includes(e.fields.state)).slice(0,20);
    return panel('Incidents confirmés','Transitions récentes vers un état critique ou inconnu.',
      table(V,'board-incidents',[column('time','Heure',r=>H(when(r.time))),column('message','Transition',r=>link(r.message,'services/'+slug(r.fields.service)))],
        data,{sort:'time',descending:true,pageSize:4,empty:'Aucune transition dans cette fenêtre'}),link('Journaux','journals'));
  },
  flows(V,board) {
    const rec=A.flowRecords(V.L,{exporter:'fw01',start:V.L.now-Math.min(board.horizon,24)*3600});
    const top=A.topTalkers(rec).slice(0,5);
    return panel('Principaux émetteurs','fw01 · octets reconstitués sur '+Math.min(board.horizon,24)+' h.',volumeBars(top,r=>r.key,r=>r.bytes,size),link('Détail des flux','flows/fw01'));
  },
  slo(V) {
    const L=V.L;
    return panel('Objectifs de service','Chaque objectif conserve sa propre fenêtre glissante.',
      sloTable(V,rows(L.slos).map(s=>({...s,report:A.sloReport(L,s)})),'board-slo'),link('Objectifs','slo'));
  },
  capacity(V) {
    const L=V.L;
    const series=rows(L.services).filter(s=>s.profile==='disk').map(s=>({...s,projection:A.capacity(L,s,30,85)}));
    return panel('Tendances de capacité','Stockage · garde-fou commun de 85 % · historique 30 jours.',
      table(V,'board-capacity',[column('id','Stockage',r=>link(r.id,'capacity/'+slug(r.id))),column('last','Dernière mesure',r=>H(percent(r.projection.last)),r=>r.projection.last),
        column('horizon','Délai estimé',r=>r.projection.daysUntil==null?'—':H(n(r.projection.daysUntil)+' j'),r=>r.projection.daysUntil)],series),link('Capacité','capacity'));
  },
  work(V) {
    const data=rows(V.L.notes).sort((a,b)=>b.updated-a.updated).slice(0,4);
    return panel('Suivi opérationnel','Dernières décisions documentées.',data.length?
      itemList(data.map(r=>link(r.title,'notes/'+slug(r.id))+' · '+H(when(r.updated)))):empty('Aucune décision consignée'),link('Carnet','notes'));
  },
  coverage(V) {
    const L=V.L, checked=rows(L.targets);
    const ok=checked.filter(t=>targetState(L,t)===200).length;
    const passive=rows(L.services).filter(s=>s.mode==='passive'&&s.enabled);
    const fresh=passive.filter(s=>s.passive&&L.now-s.passive.time<s.freshness).length;
    return panel('Couverture de collecte','Une lacune de mesure doit rester visible.',
      facts([['Exportateurs HTTP accessibles',H(ok+' / '+checked.length)],['Résultats passifs frais',H(fresh+' / '+passive.length)],
        ['Équipements avec agent SNMP',H(rows(L.snmp).length)],['Exportateurs de flux actifs',H(rows(L.collectors).filter(c=>c.enabled).length)]]),link('Exportateurs','targets'));
  }
};
function dashboard(V,key) {
  const L=V.L,d=L.boards[key || 'exploitation'] || L.boards.exploitation;
  return pageHead(d.title,(d.audience==='direction'?'Vue direction':'Vue exploitation')+' · fenêtre '+d.horizon+' h',
    actions(btn('Configurer','edit-dashboard',d.id,'','edit'),btn('Créer un tableau','edit-dashboard','','primary','add')))+
    '<div class="sup-boardnav" aria-label="Tableaux disponibles">'+rows(L.boards).map(b=>nav(b.title,'dashboard/'+slug(b.id),'dashboard')).join('')+'</div>'+
    '<div class="sup-widgetgrid">'+d.panels.map(id=>widgets[id](V,d)).join('')+'</div>';
}

const trapStates = [['queued','En attente'],['delivered','Remis au service'],['unmapped','Sans règle applicable'],['rejected','Rejeté par la politique']];
const incidentStates=[['investigating','Investigation'],['mitigating','Atténuation'],['watching','Surveillance'],['closed','Clôturé']];
const choiceName=(list,key)=>list.find(([id])=>id===key)?.[1]||key;
const trapOptions=Object.entries(A.trapCatalog).map(([id,t])=>[id,id+' · '+t.title]);
const trapAgentOptions=L=>Object.keys(L.snmp).map(id=>[id,id+' · '+L.hosts[id].site]);
const opLabel=(state,list)=>H(choiceName(list,state));
const trapBadge=t=>badge(t.status==='delivered'?'OK':t.status==='rejected'?'CRITICAL':t.status==='unmapped'?'WARNING':'PENDING',choiceName(trapStates,t.status));
const incidentBadge=r=>badge(r.status==='closed'?'OK':r.status==='watching'?'PENDING':r.severity==='P1'?'CRITICAL':'WARNING',choiceName(incidentStates,r.status));
const operationsEditors = {
  'edit-counter-reset':(L,key)=>form('Rejouer une discontinuité de compteur','counterReset',key,
    block('Équipement simulé',locked('host',key,'Agent')+
      note('Effet sur la mesure','Les compteurs de cet agent repartent. Les paires qui traversent cet instant deviennent invalides.')),'Rejouer'),
  'edit-trap-route':(L,key)=>{
    const r=L.trapRoutes[key]||{host:'sw-stade01',event:'linkDown',index:1};
    const targets=serviceOptions(L).filter(([id])=>L.services[id].mode==='passive');
    return form(key?'Modifier le routage '+key:'Acheminer une notification','trapRoute',key,
      block('Correspondance de la notification',(key?locked('id',r.id,'Identifiant'):textField('id','Identifiant','',48))+
        choice('host','Agent source',trapAgentOptions(L),r.host)+choice('event','Événement',trapOptions,r.event)+
        numberField('index','ifIndex',r.index||1,1,2147483647,1,'Ignoré pour un redémarrage de l’agent.'))+
      block('Remise du résultat',choice('target','Service passif',targets,r.target,'Le service doit être rattaché à l’agent source.')+
        toggle('enabled','Acheminement activé',r.enabled)));
  },
  'edit-trap-receive':(L,key)=>form('Rejouer une notification de laboratoire','trapReceive',key,
    block('Échantillon reçu',choice('host','Agent source',trapAgentOptions(L),key || 'sw-stade01')+
      choice('event','Notification',trapOptions,'linkDown')+numberField('index','ifIndex',1,1,2147483647,1,'Utilisé pour linkDown et linkUp.')+
      choice('version','Version',['3','2c'],'3')+numberField('delay','Arrivée dans (s)',0,0,86400,1,'Un délai de zéro livre immédiatement la notification.')),'Rejouer'),
  'edit-incident':L=>form('Ouvrir un incident','incidentOpen','',
    block('Identification',textField('id','Identifiant','',48)+textField('title','Intitulé','',180)+
      choice('severity','Priorité',['P1','P2','P3'],'P2')+choice('target','Signal de référence',serviceOptions(L),'web01/http'))+
    block('Coordination',choice('team','Équipe responsable',X.teams,'Plateforme')+textField('owner','Coordinateur','',180,'Nom de l’intervenant qui tient la chronologie.'))),
  'edit-incident-update':(L,key)=>{
    const r=A.get(L.incidents,key,'Incident');
    return form('Mettre à jour '+key,'incidentUpdate',key,
      block('Point de situation',choice('status','Étape',incidentStates.slice(0,3),r.status)+
        label('Dernière preuve, action et prochaine vérification',textarea('message','',1400))),'Consigner');
  },
  'edit-incident-close':(L,key)=>form('Clôturer '+key,'incidentClose',key,
    block('Retour à la normale',
      note('Contrôle attendu','Le dernier résultat et le dernier état confirmé doivent être OK pour le service de référence.')+
      label('Action appliquée et résultat vérifié',textarea('summary','',1400))),'Clôturer'),
  'edit-rotation':(L,key)=>{
    const r=L.rotations[key];
    return form(key?'Replanifier '+key:'Planifier un créneau','rotationConfig',key,
      block('Affectation',(key?locked('id',key,'Identifiant'):textField('id','Identifiant','',48))+
        choice('team','Équipe',X.teams,r?.team)+textField('contact','Titulaire',r?.contact,80)+
        choice('channel','Canal',choices(['astreinte','appel','ticket']),r?.channel||'astreinte'))+
      block('Créneau',numberField('delay','Début dans (s)',r?Math.max(0,r.start-L.now):86400,0,1209600)+
        numberField('duration','Durée (s)',r?Math.max(60,r.end-Math.max(r.start,L.now)):86400,60,1209600)));
  }
};
function traps(V,key) {
  const L=V.L,f=getFilter(V,'traps',{host:key || ''});
  const all=A.trapView(L,f);
  const routes=rows(L.trapRoutes).filter(r=>!f.host||f.host===r.host);
  const policies=Object.entries(L.trapSources).map(([host,p])=>({host,...p}));
  const menu=toolbar('traps',dropdown('Agent','host','Tous les agents',trapAgentOptions(L),f.host)+
    dropdown('Résultat','status','Tous les résultats',trapStates,f.status)+dropdown('Événement','event','Tous les événements',trapOptions,f.event));
  const history=table(V,'trap-reception',[column('time','Réception prévue',r=>H(when(r.time))),column('host','Agent',r=>link(r.host,'snmp/'+slug(r.host))),
    column('event','Événement',r=>code(r.event)+' '+code(r.oid)),numeric('index','ifIndex',r=>H(r.index??'—')),column('version','SNMP',r=>H(r.version)),
    column('status','Traitement',trapBadge),column('target','Service',r=>r.target?link(r.target,'services/'+slug(r.target)):'—')],
    all,{sort:'time',descending:true,caption:'Réception des notifications',empty:'Aucune notification reçue',emptyHint:'Rejoue un événement pour vérifier la politique et le service destinataire.'});
  const mapping=table(V,'trap-routes',[column('id','Règle',r=>code(r.id)),column('host','Agent',r=>link(r.host,'snmp/'+slug(r.host))),
    column('event','Type',r=>H(r.event)),numeric('index','ifIndex',r=>H(r.index??'—')),column('target','Récepteur',r=>link(r.target,'services/'+slug(r.target))),
    column('enabled','État',r=>badge(r.enabled?'UP':'DISABLED')),cellAction(r=>btn('Modifier','edit-trap-route',r.id))],routes,
    {empty:'Aucune règle de remise',emptyHint:'Ajoute un contrôle passif sur l’hôte avant de configurer son acheminement.'});
  return pageHead('Notifications SNMP','Observe la réception et l’acheminement vers les contrôles passifs.',actions(
    btn('Rejouer un trap','edit-trap-receive',f.host,'','run'),btn('Ajouter une règle','edit-trap-route','','primary','add')))+
    stats(stat('Reçus et remis',L.traps.filter(t=>t.status==='delivered').length),stat('À associer',L.traps.filter(t=>t.status==='unmapped').length),
      stat('Rejetés',L.traps.filter(t=>t.status==='rejected').length,'Version ou source non autorisée','warn'))+
    panel('Boîte de réception','Transport de notification émulé sur UDP/162. Une réception et la remise au service sont deux événements distincts.',menu+history)+
    panel('Acheminement','Les règles associent agent, événement et interface à un résultat passif.',mapping)+
    panel('Profils de réception','Le récepteur n’accepte que les profils autorisés dans le scénario.',
      table(V,'trap-policy',[column('host','Agent',r=>link(r.host,'snmp/'+slug(r.host))),column('version','Version attendue',r=>code(r.version)),
        column('accepted','Politique',r=>badge(r.accepted?'UP':'DISABLED',r.accepted?'Autorisé':'Refusé'))],policies));
}
function coverageView(V) {
  const L=V.L,f=getFilter(V,'coverage');
  const states=[['healthy','Disponible'],['failed','En échec'],['missing','Absent'],['stale','Périmé'],['disabled','Désactivé']];
  const families=[['scrape','Scrape HTTP'],['passive','Résultat passif'],['snmp','Profil SNMP'],['flows','Export de flux']];
  const data=A.coverageReport(L);
  const filtered=data.filter(r=>(!f.host||r.host===f.host)&&(!f.source||r.source===f.source)&&(!f.status||r.status===f.status));
  const counts=families.map(([source,label])=>{const group=data.filter(r=>r.source===source);return stat(label,group.filter(r=>r.status==='healthy').length+' / '+group.length,'Disponibles');});
  const read=r=>r.source==='scrape'?'targets/'+slug(r.id):r.source==='passive'?'services/'+slug(r.id):r.source==='snmp'?'snmp/'+slug(r.host):'flows/'+slug(r.host);
  return pageHead('Couverture de collecte','Localise les lacunes par mécanisme, équipement et état.')+
    stats(...counts)+panel('Collectes présentes','La disponibilité d’un canal de collecte se vérifie indépendamment de la santé du service.',
      toolbar('coverage',dropdown('Hôte','host','Tous les hôtes',hostOptions(L),f.host)+dropdown('Collecte','source','Toutes les familles',families,f.source)+
        dropdown('Statut','status','Tous les statuts',states,f.status))+
      table(V,'coverage',[column('id','Signal',r=>link(r.id,read(r))),column('host','Hôte',r=>link(r.host,'hosts/'+slug(r.host))),
        column('source','Collecte',r=>opLabel(r.source,families)),column('status','État',r=>badge(r.status==='healthy'?'UP':r.status==='failed'?'CRITICAL':r.status==='disabled'?'DISABLED':'UNKNOWN',choiceName(states,r.status))),
        column('detail','Explication',r=>H(r.detail))],filtered,{caption:'Couverture des signaux',empty:'Aucune collecte dans ce filtre'}))+
    panel('Contrôles de second niveau','Cherche d’abord la mesure primaire associée à la lacune.',
      '<div class="sup-detailgrid">'+overview('Métriques et journaux',itemList([link('Comparer up et une métrique métier','metrics'),link('Chercher les changements de collecte','journals')]))+
      overview('Réseau et notifications',itemList([link('Inspecter les profils SNMP','snmp'),link('Vérifier la remise des traps','traps'),link('Ouvrir la vue des flux','flows')]))+'</div>');
}
function incidentConsole(V,key) {
  const L=V.L;
  if (key) {
    const r=A.get(L.incidents,key,'Incident'),s=A.get(L.services,r.target,'Service'),owner=A.onCall(L,r.team);
    const start=Math.max(r.opened-900,L.now-86400);
    const events=A.logSearch(L,{start}).filter(e=>e.fields.target===r.target||e.fields.service===r.target).slice(0,50);
    const panelActions=r.status==='closed'?'':actions(btn('Point de situation','edit-incident-update',r.id,'primary','edit'),btn('Clôturer','edit-incident-close',r.id));
    return pageHead(r.title,'Incident '+r.id+' · '+r.severity,panelActions,link('Incidents','incidents','back'))+
      '<div class="sup-detailgrid">'+overview('Pilotage',facts([['Étape',incidentBadge(r)],['Ouvert',H(when(r.opened))],['Mise à jour',H(when(r.updated))],
        ['Clôturé',H(when(r.closed))],['Équipe',H(r.team)],['Coordinateur',H(r.owner)],['Titulaire de garde',H(owner?.contact || 'Créneau non couvert')]]))+
      overview('Signal associé',facts([['Contrôle',link(s.id,'services/'+slug(s.id))],['État confirmé',badge(s.hard)],['Dernier contrôle',badge(s.soft)],
        ['Dernière mesure',H(n(s.value)+' '+X.profiles[s.profile].unit)],['Inhibition',H(A.suppression(L,s)||'Aucune')],['Mesure à',H(when(s.checked))]]))+'</div>'+
      panel('Points de situation','La chronologie est alimentée par les personnes qui traitent l’incident.',
        table(V,'incident-updates',[column('time','Heure',u=>H(when(u.time))),column('status','Étape',u=>opLabel(u.status,incidentStates)),
          column('message','Compte rendu',u=>'<div class="sup-note-body">'+H(u.message)+'</div>')],r.timeline,
          {sort:'time',descending:true,empty:'Aucun point consigné',emptyHint:'Ajoute une preuve, une action et un prochain contrôle.'}))+
      panel('Événements de supervision','Événements portant le même identifiant de service depuis avant l’ouverture.',
        table(V,'incident-events',[column('time','Heure',e=>H(when(e.time))),column('source','Source',e=>H(e.source)),column('kind','Type',e=>code(e.kind)),
          column('message','Message',e=>H(e.message))],events,{sort:'time',descending:true,pageSize:8}));
  }
  const f=getFilter(V,'incidents');
  const all=A.incidentView(L,f).filter(r=>contains(f.search,r.id,r.title,r.owner,r.target));
  return pageHead('Incidents','Coordonne la prise en charge autour d’un signal de référence.',btn('Ouvrir un incident','edit-incident','','primary','add'))+
    stats(stat('Ouverts',rows(L.incidents).filter(r=>r.closed==null).length),stat('Priorité P1',rows(L.incidents).filter(r=>r.closed==null&&r.severity==='P1').length),
      stat('Clôturés',rows(L.incidents).filter(r=>r.closed!=null).length))+
    panel('Dossiers de suivi','Une ouverture crée un dossier de coordination sans modifier le statut du contrôle.',
      toolbar('incidents',label('Recherche',browse('search',f.search,'Identifiant, signal, coordinateur'))+
        dropdown('Priorité','severity','Toutes',choices(['P1','P2','P3']),f.severity)+dropdown('Équipe','team','Toutes',choices(X.teams),f.team)+
        dropdown('Étape','status','Toutes',incidentStates,f.status))+
      table(V,'incidents',[column('id','Identifiant',r=>link(r.id,'incidents/'+slug(r.id))),column('title','Intitulé',r=>H(r.title)),
        column('severity','Priorité',r=>code(r.severity)),column('status','Étape',incidentBadge),column('team','Équipe'),column('owner','Coordinateur'),
        column('target','Signal',r=>link(r.target,'services/'+slug(r.target))),numeric('duration','Durée',r=>H(duration(r.duration)))],all,
        {sort:'severity',caption:'Incidents suivis',empty:'Aucun incident dans le filtre'}));
}
function rotationView(V) {
  const L=V.L,f=getFilter(V,'rotations');
  const rotationRows=rows(L.rotations).filter(r=>!f.team||r.team===f.team);
  const roster=X.teams.map(team=>({team,active:A.onCall(L,team),next:rows(L.rotations).filter(r=>r.team===team&&r.start>L.now).sort((a,b)=>a.start-b.start)[0]}));
  const calendar=table(V,'rota-calendar',[column('id','Créneau',r=>code(r.id)),column('team','Équipe'),column('contact','Titulaire'),column('channel','Canal'),
    column('start','Début',r=>H(when(r.start))),column('end','Fin',r=>H(when(r.end))),column('state','État',r=>L.now<r.start?badge('PENDING','À venir'):L.now<r.end?badge('UP','Actif'):badge('DISABLED','Terminé')),
    cellAction(r=>btn('Replanifier','edit-rotation',r.id))],rotationRows,{sort:'start',caption:'Créneaux d’astreinte'});
  return pageHead('Astreinte','Vérifie la couverture de chaque équipe au moment du routage.',btn('Planifier un créneau','edit-rotation','','primary','add'))+
    panel('Titulaire actuel','Les règles d’alerte nomment une équipe. Le calendrier indique le titulaire et le canal.',
      table(V,'rota-roster',[column('team','Équipe'),column('contact','Titulaire',r=>H(r.active?.contact||'Créneau non couvert'),r=>r.active?.contact),
        column('channel','Canal',r=>H(r.active?.channel||'—'),r=>r.active?.channel),column('end','Fin du créneau',r=>H(when(r.active?.end)),r=>r.active?.end),
        column('next','Prochain début',r=>H(when(r.next?.start)),r=>r.next?.start)],roster))+
    panel('Calendrier','Le moteur refuse deux créneaux actifs qui se chevauchent pour la même équipe.',
      toolbar('rotations',dropdown('Équipe','team','Toutes',choices(X.teams),f.team))+calendar);
}
function trafficView(V,key) {
  const L=V.L;
  const f=getFilter(V,'traffic',{exporter:key || 'fw01',minutes:'15',by:'src'});
  const report=A.trafficReport(L,{...f,start:L.now-f.minutes*60});
  const totals=r=>r.reduce((sum,entry)=>sum+entry.bytes,0);
  const before=totals(report.baseline), now=totals(report.current);
  const lead=report.summary[0];
  const options=toolbar('traffic',choice('exporter','Point d’observation',pairs(L.collectors,c=>c.host+' · '+c.protocol),f.exporter)+
    choice('by','Regroupement',[['src','Source'],['dst','Destination'],['conversation','Conversation'],['app','Application']],f.by)+
    dropdown('Sens','direction','Deux sens',[['in','Entrée'],['out','Sortie']],f.direction)+numberField('minutes','Fenêtre (min)',f.minutes,1,1440),'Comparer');
  return pageHead('Évolution des volumes','Compare deux fenêtres adjacentes de durée identique au même point de mesure.',link('Flux réseau','flows/'+slug(f.exporter),'back'))+
    panel('Périmètre',when(report.start)+' → '+when(report.end),options)+
    stats(stat('Fenêtre précédente',size(before)),stat('Fenêtre courante',size(now)),stat('Variation',now>=before?'+'+size(now-before):'−'+size(before-now)),
      stat('Premier groupe',lead?.key||'—',lead?size(lead.bytes):''))+
    panel('Profil minute par minute','Les intervalles sans enregistrement restent visibles comme lacunes.',
      graph('Débit moyen reconstitué par minute',[{name:'Entrée',points:report.timeSeries.in},{name:'Sortie',points:report.timeSeries.out}],{formatY:v=>n(v/1e6)+' Mbit/s'}))+
    panel('Écarts par groupe','Le volume précédent est tiré de la fenêtre immédiatement antérieure.',
      table(V,'traffic-delta',[column('key','Groupe',r=>code(r.key)),numeric('previous','Précédent',r=>H(size(r.previous))),numeric('bytes','Courant',r=>H(size(r.bytes))),
        numeric('delta','Écart',r=>H((r.delta<0?'−':'+')+size(Math.abs(r.delta)))),numeric('multiple','Facteur',r=>r.multiple==null?'—':H(n(r.multiple)+'×')),
        column('sampled','Mesure',r=>r.sampled?'Estimée':'Comptabilisée')],report.summary,{sort:'bytes',descending:true,caption:'Comparaison des groupes'}));
}
function availabilityView(V,key) {
  const L=V.L;
  const f=getFilter(V,'availability',{id:key || 'web01/http',hours:'24'});
  const s=A.get(L.services,f.id,'Service');
  const r=A.availability(L,s,L.now-f.hours*3600);
  const opts=toolbar('availability',choice('id','Contrôle',serviceOptions(L),s.id)+numberField('hours','Horizon (h)',f.hours,1,720),'Analyser');
  const legend=Object.entries(r.durations).filter(([,v])=>v).map(([state,value])=>'<li>'+badge(state)+' '+H(duration(value))+'</li>').join('');
  const strip='<div class="sup-availability-strip" aria-label="États dans la fenêtre">'+r.segments.map(e=>
    '<span class="sup-strip-'+(stateClass[e.state]||'neutral')+'" style="flex-grow:'+(e.end-e.start)+'" title="'+H(stateLabel[e.state]+' · '+when(e.start)+' – '+when(e.end))+'"></span>').join('')+'</div>';
  return pageHead('Disponibilité du contrôle','Relis les états confirmés et la couverture de l’historique.',link(s.id,'services/'+slug(s.id),'back'))+
    panel('Fenêtre d’analyse',when(r.start)+' → '+when(r.end),opts)+
    stats(stat('Part OK sur durée connue',r.ratio==null?'—':percent(r.ratio*100)),stat('Couverture',percent(r.coverage*100)),
      stat('Durée inconnue',duration(r.unknown),'UNKNOWN ou période antérieure à la première preuve','warn'))+
    panel('Distribution temporelle','Ce rapport porte sur le contrôle, avec un dénominateur de durée connue.',
      strip+'<ul class="sup-availability-legend">'+legend+'</ul>'+
      table(V,'availability-states',[column('start','Début',e=>H(when(e.start))),column('end','Fin',e=>H(when(e.end))),column('state','État confirmé',e=>badge(e.state)),
        numeric('seconds','Durée',e=>H(duration(e.seconds)))],r.segments.map(e=>({...e,seconds:e.end-e.start})),{sort:'start',descending:true}));
}
function burnView(V,key) {
  const L=V.L,s=A.get(L.slos,key,'Objectif de service');
  const windows=A.burnWindows(L,s);
  const report=A.sloReport(L,s);
  return pageHead('Vitesse de consommation','Compare les fractions récentes au taux d’erreur permis.',link(s.title,'slo/'+slug(s.id),'back'))+
    stats(stat('Objectif de service',percent(s.goal)),stat('Fraction mauvaise permise',percent(100-s.goal)),
      stat('Budget restant sur le SLO',n(report.remaining),'Événements sur '+s.window+' jours'))+
    panel('Fenêtres récentes','Le facteur est rapporté au taux permis. Un facteur de 1 représente le rythme admissible.',
      table(V,'burn-rates',[numeric('minutes','Fenêtre',r=>H(duration(r.minutes*60))),numeric('total','Événements',r=>H(n(r.total))),
        numeric('good','Bons',r=>H(n(r.good))),numeric('ratio','Part bonne',r=>r.ratio==null?'—':H(percent(100*r.ratio))),
        numeric('burn','Facteur',r=>r.burn==null?'—':H(n(r.burn)+'×'))],windows,{sort:'minutes'}))+
    panel('Comparaison visuelle','Vérifie le dénominateur avant de conclure sur une fenêtre courte.',
      volumeBars(windows.filter(r=>r.burn!=null),r=>duration(r.minutes*60),r=>r.burn,v=>n(v)+'×'));
}

function counterView(V,key) {
  const L=V.L;
  const [host,index]=String(key||'fw01/1').split('/');
  const i=A.interfaces(L,host).find(i=>i.index===+index);
  if (!i) throw Error('Index inconnu sur '+host+'.');
  const data=A.counterTimeline(L,host,i.index);
  const recent=data.deltas.at(-1);
  const selector='<div class="sup-boardnav" aria-label="Interfaces disponibles">'+A.interfaces(L,host)
    .map(r=>nav(r.name+' · '+r.alias,'counters/'+slug(host+'/'+r.index))).join('')+'</div>';
  const reading=table(V,'counter-reads',[column('time','Heure',r=>H(when(r.time))),column('name','Interface',r=>code(r.name)),
    numeric('inOctets','Octets reçus',r=>code(r.inOctets)),numeric('outOctets','Octets émis',r=>code(r.outOctets)),
    numeric('errors','Erreurs',r=>H(n(r.errors))),numeric('discontinuity','Discontinuité (ticks)',r=>code(r.discontinuity)),column('version','SNMP',r=>H(r.version))],
    data.readings,{sort:'time',descending:true,pageSize:8,empty:'Aucun relevé',emptyHint:'Prends un relevé, avance l’horloge, puis prends le suivant.'});
  const comparisons=table(V,'counter-deltas',[column('time','Fin du relevé',r=>H(when(r.time))),numeric('elapsed','Écart',r=>H(duration(r.elapsed))),
    numeric('inbound','Entrée',r=>r.inbound==null?'—':H(n(r.inbound/1e6)+' Mbit/s')),numeric('outbound','Sortie',r=>r.outbound==null?'—':H(n(r.outbound/1e6)+' Mbit/s')),
    numeric('inPercent','Usage entrant',r=>H(percent(r.inPercent))),numeric('outPercent','Usage sortant',r=>H(percent(r.outPercent))),
    column('status','Validité',r=>r.status==='ok'?badge('OK','Paire valide'):H(r.reason))],data.deltas,{sort:'time',descending:true,pageSize:8,empty:'Aucune paire disponible'});
  return pageHead('Relevés IF-MIB · '+host,'Comparer des compteurs 64 bits du même port.',actions(
    btn('Prélever','counter-capture',host+'/'+i.index,'primary','run'),btn('Discontinuité de test','edit-counter-reset',host)),link('Agent SNMP','snmp/'+slug(host),'back'))+
    selector+overview('Interface mesurée',facts([['ifIndex',H(i.index)],['Nom',code(i.name)],['Alias',H(i.alias)],['Capacité par sens',H(n(i.speed/1e6)+' Mbit/s')],
      ['État',badge(i.oper?'UP':'DOWN')],['Profil SNMP',code(L.snmp[host].pollVersion)]]))+
    (recent&&recent.status!=='ok'?note('Dernière paire invalide',H(recent.reason),'warn'):'')+
    panel('Échantillons', 'Les captures gardent la valeur du compteur et son indicateur de continuité.',reading)+
    panel('Débits', 'Le calcul utilise les octets et le temps écoulé. Les paires invalides sont exclues de la courbe.',
      graph('Débit des paires valides',[{name:'Entrée',points:data.inbound},{name:'Sortie',points:data.outbound}],{formatY:v=>n(v/1e6)+' Mbit/s'})+comparisons);
}
function planningView(V,key) {
  const L=V.L;
  const f=getFilter(V,'planning',{id:key || 'srv-fichiers01/disk',days:30,limit:85,lead:90,review:7,horizon:120,multiplier:1.5});
  const s=A.get(L.services,f.id,'Service');
  if (X.profiles[s.profile].unit!=='%') throw Error('La planification demande un contrôle exprimé en pourcentage.');
  const data=A.capacityPlan(L,s,f);
  const options=toolbar('planning',choice('id','Signal',serviceOptions(L).filter(([id])=>X.profiles[L.services[id].profile].unit==='%'),s.id)+
    numberField('days','Historique (j)',f.days,1,90)+numberField('limit','Garde-fou (%)',f.limit,1,100)+
    numberField('lead','Délai de mise en service (j)',f.lead,1,365)+numberField('review','Revue dans (j)',f.review,1,90)+
    numberField('horizon','Projection (j)',f.horizon,1,365)+numberField('multiplier','Coefficient du scénario haut',f.multiplier,1,4,0.05),'Recalculer');
  const names={low:'Croissance réduite',base:'Tendance centrale',high:'Croissance accélérée'};
  const decisions={unknown:'Horizon indéterminé',start:'Lancer la décision',review:'Revoir avant l’échéance',watch:'Surveiller'};
  return pageHead('Scénarios de croissance','Compare une estimation centrale et deux hypothèses de variation de la pente.',link('Capacité','capacity/'+slug(s.id),'back'))+
    panel('Hypothèses',s.id,options)+
    stats(stat('Dernière mesure',percent(data.current.last)),stat('Écart résiduel',n(data.current.error),'Points de pourcentage'),
      stat('Décision prudente',decisions[data.decision],'Plus contraignante des trajectoires',data.decision==='start'?'warn':''))+
    panel('Trajectoires conditionnelles','Le scénario réduit retient 75 % de la pente centrale. Le scénario haut applique le coefficient choisi.',
      graph('Projection de capacité',data.scenarios.map(r=>({name:names[r.id],points:r.projection})),
        {formatX:t=>D.format(t*1000).split(' ')[0],formatY:percent,max:100,lines:[{name:'Garde-fou',value:data.limit}]}))+
    panel('Échéances de décision','La date de lancement inclut le délai complet de mise en service.',
      table(V,'planning-scenarios',[column('id','Scénario',r=>H(names[r.id])),numeric('slope','Pente (points / j)',r=>H(n(r.slope))),
        numeric('daysUntil','Franchissement',r=>r.daysUntil==null?'—':H(n(r.daysUntil)+' j')),column('latestStart','Lancement au plus tard',r=>H(when(r.latestStart))),
        column('decision','Décision',r=>H(decisions[r.decision]))],data.scenarios,{caption:'Scénarios de capacité'}));
}

const routes = {
  counters:counterView, planning:planningView, traps, coverage:coverageView, incidents:incidentConsole, rotations:rotationView, traffic:trafficView, availability:availabilityView, burn:burnView,
  dashboard, hosts:(V,key)=>key?hostDetail(V,key):hostIndex(V), services:(V,key)=>key?serviceDetail(V,key):servicesIndex(V),
  topology, targets:(V,key)=>key?targetDetail(V,key):targets(V), metrics, snmp, flows, journals,
  rules:(V,key)=>key?ruleDetail(V,key):rules(V), windows, periods:periodsIndex, slo:(V,key)=>key?sloDetail(V,key):sloIndex(V),
  capacity:capacityView, notes
};
const destination = {
  host:r=>'hosts/'+slug(r),service:r=>'services/'+slug(r),target:r=>'targets/'+slug(r),collector:r=>'flows/'+slug(r),
  trapRoute:()=> 'traps', trapReceive:()=> 'traps', incidentOpen:r=>'incidents/'+slug(r), incidentUpdate:r=>'incidents/'+slug(r), incidentClose:r=>'incidents/'+slug(r), rotationConfig:()=> 'rotations',
  snmp:r=>'snmp/'+slug(r),rule:r=>'rules/'+slug(r),slo:r=>'slo/'+slug(r),dashboard:r=>'dashboard/'+slug(r),note:r=>'notes/'+slug(r)
};
const formBooleans = new Set(['host','service','target','collector','rule','trapRoute']);
function formValues(node) {
  const fields={};
  for (const element of node.elements) {
    if (!element.name || element.type==='submit' || element.type==='button') continue;
    fields[element.name]=element.type==='checkbox'?element.checked:element.value;
  }
  return fields;
}
function routeParts(route) {
  const [segment,key]=String(route || 'dashboard').split('/');
  if (!own(routes,segment)) return ['dashboard',''];
  try {return [segment,key?decodeURIComponent(key):''];} catch {return ['dashboard',''];}
}
function doFilter(V,key,fields) {
  const L=V.L;
  V.filters[key]=fields;
  V.pages=Object.create(null);
  if (key==='metrics') {
    V.results.metrics={query:fields.query,end:L.now};
    const output=V.results.metrics;
    try {
      const range=fields.mode==='range';
      output.result=A.promQuery(L,fields.query,range?{start:L.now-60*fields.minutes,end:L.now,step:+fields.step}:{});
      output.range=range;
      A.observe(L,'prom',fields.query,{kind:output.result.kind,size:output.result.rows?.length ?? 1});
      V.ctx.changed();
    } catch (e) {output.error=e.message;}
  } else if (key.startsWith('snmp-')) {
    const host=key.slice(5);
    V.results.snmp={key:host};
    try {
      V.results.snmp.rows=A.snmpQuery(L,host,{version:fields.version,oid:fields.oid,walk:fields.operation==='walk',
        community:'aurora-read-lab',user:'mon-read',level:'authPriv',auth:'SHA-256',priv:'AES',authKey:'atelier-auth',privKey:'atelier-priv'});
      V.ctx.changed();
    } catch (e) {V.results.snmp.error=e.message;}
  } else if (key==='flows') {
    const records=A.flowRecords(L,{...fields,start:L.now-fields.minutes*60});
    const group=A.topTalkers(records,fields.by,fields.order);
    A.observe(L,'flows',fields.exporter || 'all',{first:group[0]?.key,count:records.length});
    V.ctx.changed();
  } else if (key==='journals' && fields.search) {
    const events=A.logSearch(L,{...fields,start:L.now-fields.hours*3600});
    A.observe(L,'logs',fields.search,{count:events.length});
    V.ctx.changed();
  } else if (key==='capacity') {
    const s=A.get(L.services,fields.service,'Service');
    const report=A.capacity(L,s,+fields.days,+fields.limit);
    A.observe(L,'capacity',s.id,{days:+fields.days,limit:+fields.limit,lead:+fields.lead,daysUntil:report.daysUntil});
    V.ctx.changed();
  }
}

function mount(el,ctx) {
  const V={L:ctx.L,ctx,filters:Object.create(null),sort:Object.create(null),pages:Object.create(null),results:{},ver:ctx.L.ver};
  const document=el.ownerDocument;
  const root=document.createElement('div');
  root.className='sup-root';
  root.innerHTML='<a class="sup-skip" href="#sup-main">Aller au contenu</a><header class="sup-top"></header><div class="sup-frame"><nav class="sup-nav" aria-label="Navigation mon01"></nav><main class="sup-main" tabindex="-1"></main></div><div class="sup-status sup-sr" role="status" aria-live="polite"></div><dialog class="sup-dialog" aria-label="Configuration"></dialog>';
  el.replaceChildren(root);
  const top=root.querySelector('.sup-top'), sidebar=root.querySelector('.sup-nav'), main=root.querySelector('.sup-main');
  const status=root.querySelector('.sup-status'), dialog=root.querySelector('.sup-dialog');
  let editor=null, trigger=null;
  const notify=(message,tone='')=>{
    status.className='sup-status'+(tone==='bad'?' sup-status-bad':'');
    status.textContent=message;
  };
  function render() {
    V.ver=V.L.ver;
    const [page,key]=routeParts(V.L.ui.route);
    const critical=rows(V.L.services).filter(s=>s.enabled&&s.hard==='CRITICAL').length;
    top.innerHTML='<div class="sup-brand">'+ico('dashboard')+'<div><strong>Supervision Aurora</strong><small>mon01 · Centreon</small></div></div><div class="sup-topactions">'+
      badge(critical?'CRITICAL':'OK',critical+' critique'+(critical===1?'':'s'))+'<span class="sup-clock">'+H(when(V.L.now))+'</span>'+
      btn('Avancer l’horloge','edit-time','','','clock')+'</div>';
    sidebar.innerHTML=menu.map(([title,items])=>'<section class="sup-navset"><h2>'+H(title)+'</h2>'+items.map(([id,label])=>
      '<button type="button" class="sup-navitem" data-sup-route="'+id+'" '+(id===page?'aria-current="page"':'')+'>'+ico(id)+H(label)+'</button>').join('')+'</section>').join('');
    try {main.innerHTML=routes[page](V,key);}
    catch (e) {main.innerHTML=pageHead('Vue indisponible',e.message,link('Tableaux de bord','dashboard'));}
  }
  function go(route,focus=false, publish=false) {
    const [page,key]=routeParts(route);
    const previous=V.L.ui.route;
    V.L.ui.route=page+(key?'/'+slug(key):'');
    if (previous!==V.L.ui.route && page==='flows' && key) V.filters.flows={...V.filters.flows,exporter:key};
    if (previous!==V.L.ui.route && page==='traffic') delete V.filters.traffic;
    if (previous!==V.L.ui.route && page==='traps') delete V.filters.traps;
    if (previous!==V.L.ui.route && page==='availability') delete V.filters.availability;
    if (previous!==V.L.ui.route && page==='planning') delete V.filters.planning;
    if (previous!==V.L.ui.route && page==='capacity' && key) V.filters.capacity={...V.filters.capacity,service:key};
    ctx.setUrl(url+V.L.ui.route);
    render();
    if (focus) {main.scrollTop=0;main.focus();}
    if (publish) ctx.changed();
  }
  function open(spec,source) {
    editor=spec;
    trigger=source;
    dialog.setAttribute('aria-label',spec.title);
    dialog.innerHTML='<form class="sup-form" data-sup-editor><header class="sup-modalhead"><h2>'+H(spec.title)+'</h2>'+
      btn('Fermer','close-editor','','','close')+'</header><div class="sup-modalbody">'+spec.body+'</div><p class="sup-formerror" role="alert"></p>'+
      '<footer class="sup-modalfoot">'+btn('Annuler','close-editor')+submit(spec.save)+'</footer></form>';
    if (!dialog.open) dialog.showModal();
  }
  function mutate(op,data) {
    const result=A.act(V.L,op,data,'console');
    if (dialog.open) dialog.close();
    if (own(destination,op)) go(destination[op](result),true);
    else render();
    notify(op==='time'?'Horloge avancée à '+when(V.L.now)+'.':'Modification enregistrée.');
    ctx.changed();
  }
  const controller=new AbortController();
  const options={signal:controller.signal};
  root.addEventListener('click', event=>{
    const skip=event.target.closest('.sup-skip');
    if (skip) {event.preventDefault();main.focus();return;}
    const route=event.target.closest('[data-sup-route]');
    if (route) {go(route.dataset.supRoute,true,true);return;}
    const node=event.target.closest('[data-sup-action]');
    if (!node) return;
    const {supAction:action,supKey:key}=node.dataset;
    const L=V.L;
    try {
      if (own(operationsEditors,action)) open(operationsEditors[action](L,key),node);
      else if (own(editors,action)) open(editors[action](L,key),node);
      else if (action==='close-editor') dialog.close();
      else if (action==='counter-capture') {
        const [host,index]=key.split('/');
        mutate('counterCapture',{host,index});
      }
      else if (action==='check' || action==='unack') mutate(action,{id:key});
      else if (action==='confirm-window') {
        open(form('Annuler la maintenance','cancelWindow',key,note('Conséquence','Les notifications pourront reprendre pour cette cible.'),'Confirmer'),node);
      } else if (action==='sort') {
        const [id,field]=key.split('|'),prev=V.sort[id];
        V.sort[id]={key:field,descending:prev?.key===field?!prev.descending:node.closest('th')?.getAttribute('aria-sort')==='ascending'};
        V.pages[id]=0;
        render();
        [...main.querySelectorAll('[data-sup-action="sort"]')].find(x=>x.dataset.supKey===key)?.focus();
      } else if (action==='page') {
        const [id,page]=key.split('|');
        V.pages[id]=+page;
        render();
        [...main.querySelectorAll('[data-sup-action="page"],[data-sup-action="sort"]')].find(x=>x.dataset.supKey.startsWith(id+'|'))?.focus();
      } else if (action==='reset') {
        delete V.filters[key];
        if (key==='metrics') delete V.results.metrics;
        if (key.startsWith('snmp-')) delete V.results.snmp;
        V.pages=Object.create(null);
        render();
      } else if (action==='prom-example') {
        V.filters.metrics={...V.filters.metrics,query:key};
        render();
        main.querySelector('[name=query]')?.focus();
      } else if (action==='exposition') {
        const t=A.get(L.targets,key,'Cible');
        const exposed=A.exposition(L,t.host,t.port,t.path);
        V.results.exposition={key,text:exposed.status===200?exposed.body:'HTTP '+exposed.status};
        if (exposed.status===200) A.observe(L,'exporter',key,{path:t.path,status:200});
        render();
        ctx.changed();
      }
    } catch(e) {notify(e.message,'bad');}
  },options);
  root.addEventListener('submit',event=>{
    event.preventDefault();
    const node=event.target;
    const fields=formValues(node);
    if (node.dataset.supFilter) {
      try {doFilter(V,node.dataset.supFilter,fields);render();notify('Résultats actualisés.');}
      catch(e) {notify(e.message,'bad');}
      return;
    }
    if (!node.hasAttribute('data-sup-editor') || !editor) return;
    const {op,key}=editor;
    if (['ack','passive','cancelWindow','incidentUpdate','incidentClose'].includes(op)) fields.id=key;
    if (['snmp','collector'].includes(op)) fields.host=key;
    if (formBooleans.has(op)) fields.enabled=!!fields.enabled;
    if (op==='dashboard') fields.panels=boardPanels.filter(([p])=>fields['panel-'+p]).map(([p])=>p);
    try {mutate(op,fields);}
    catch(e) {dialog.querySelector('.sup-formerror').textContent=e.message;}
  },options);
  dialog.addEventListener('close',()=>{
    editor=null;
    if (trigger?.isConnected) trigger.focus();
    trigger=null;
  },options);
  const refresh=G.setInterval(()=>{
    const focused=document.activeElement;
    if (V.ver===V.L.ver || dialog.open || root.contains(focused)) return;
    render();
  },400);
  const [page,key]=routeParts(V.L.ui.route);
  V.L.ui.route=page+(key?'/'+slug(key):'');
  ctx.setUrl(url+V.L.ui.route);
  render();
  return {go:route=>go(route),destroy(){G.clearInterval(refresh);controller.abort();if(dialog.open)dialog.close();root.remove();}};
}

X.consoles = L => [{id:'mon',label:'Supervision mon01',url:url+(L.ui.route || 'dashboard'),icon:'monitor',mount}];
})(typeof window !== 'undefined' ? window : globalThis);
