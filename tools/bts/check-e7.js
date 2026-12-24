// usage : node tools/bts/check-e7.js  — vérifie la structure de tous les sujets de bts/e7/index.js
const fs=require('fs'),path=require('path');const R=path.resolve(__dirname,'../..');
require(R+'/catalog.js');const CAT=globalThis.Uptime.catalog;let bad=0;const E=(...a)=>{bad++;console.log('  ✗',...a)};
require(R+'/bts/e7/index.js');require(R+'/bts/e7/methode.js');const D=globalThis.UPTIME_BTS.e7;
const inf=/^(?:[A-ZÀ-Ü][a-zà-ÿ]*(?:er|ir|re|oir))\b/;const strs=o=>typeof o==='string'?[o]:o&&typeof o==='object'?Object.values(o).flatMap(strs):[];
for(const [kind,l] of [['sujet',D.index.sujets],['cas',D.index.cas]])for(const x of l){const f=`${R}/bts/e7/${x.id}.js`;if(!fs.existsSync(f)){E('fichier absent',x.id);continue}require(f);const S=D[x.id];console.log(kind,x.id,(fs.statSync(f).size/1024).toFixed(0)+' Ko');if(!S){E('clé');continue}
 for(const k of['id','org','title','minutes','contexte','docs','dossiers'])if(!S[k])E('champ',k);if(S.id!==x.id||S.org!==x.org||S.minutes!==x.minutes)E('index différent');
 const T={ip:1,port:1,num:1,date:1,heure:1,liste:1,txt:1,choix:1};let tot=0,c={},n=0;const used=new Set(),ids=S.docs.map(d=>d.id);if(new Set(ids).size!==ids.length)E('docs doubles');
 S.dossiers.forEach((d,di)=>{if(d.id!=='ABC'[di])E('id dossier',d.id);let dt=0;d.missions.forEach((m,mi)=>{for(const k of['title','intro','docs'])if(!m[k])E('mission',k);m.docs.forEach(i=>{used.add(i);if(!ids.includes(i))E('doc inconnu',i)});
  m.qs.forEach((q,qi)=>{n++;if(q.id!==`${d.id}.${mi+1}.${qi+1}`)E('id',q.id);if(!inf.test(q.q))E('verbe',q.id,q.q);if(!/\.$/.test(q.q)||/[.?!] [A-ZÀ]/.test(q.q))E('une phrase',q.id);
   const p=(q.champs||[]).reduce((a,k)=>a+k.pts,0)+(q.grille||[]).reduce((a,g)=>a+g[0],0);if(!p)E('points',q.id);if(!q.rep||!q.rep.length)E('corrigé',q.id);if(!q.err||!q.err.length)E('erreurs',q.id);if(!q.voir)E('voir',q.id);
   (q.voir||[]).forEach(v=>{if(!CAT.courses.find(z=>z.id===v))E('cours',v)});if(!/^B3\.[1-5]\.[a-f]$/.test(q.comp))E('comp',q.comp);
   (q.champs||[]).forEach(k=>{if(k.type&&!T[k.type])E('type',k.type);if(!k.ok||!k.ok.length||!k.label||!k.pts)E('champ',q.id,k.id);if(k.type==='choix'&&!k.options.includes(k.ok[0]))E('option',q.id)});
   const kk=q.comp.slice(0,4);c[kk]=(c[kk]||0)+p;tot+=p;dt+=p})});console.log('   dossier',d.id,dt)});
 if(!S.dossiers.some(d=>d.missions.some(m=>m.qs.some(q=>q.grille))))E('aucune grille');ids.forEach(i=>used.has(i)||E('doc inutilisé',i));
 if(kind==='sujet'&&tot!==80)E('total',tot);if(kind==='cas'&&tot!==x.points)E('total',tot);if(x.points!==tot)E('points index');if(kind==='sujet'&&['1','2','3','4','5'].some(k=>!c['B3.'+k]))E('compétence absente');
 for(const s of strs(S)){for(const m of s.matchAll(/document (\d+)/gi))if(+m[1]>S.docs.length)E('numéro doc',s.slice(0,60));if(/<\/?(p|b|i|ul|li|br|a|div|span|code|strong|em)\b[^@]*>/i.test(s))E('HTML ?',s.slice(0,60));if(/…\.|\.\.\.| ,|—/.test(s))E('typo',s.slice(0,80));for(const m of s.matchAll(/\{(bts\w+)\}/g))if(!CAT.courses.find(z=>z.id===m[1]))E('lien',m[1])}
 console.log('  ',n,'questions',tot,'points',JSON.stringify(c),S.docs.length,'documents')}
console.log(bad?bad+' erreurs':'OK');process.exit(bad?1:0);
