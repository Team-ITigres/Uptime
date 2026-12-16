// Usage: node tools/profile.js <id>...  — métriques comparables (charge via catalog.js files)
const fs=require('fs'),vm=require('vm'),path=require('path');
const strip=h=>String(h||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
for(const cid of process.argv.slice(2)){
 const ctx={console:{log(){},warn(){},error(){}},setTimeout,clearTimeout,setInterval,clearInterval,performance:{now:()=>0},matchMedia:()=>({matches:false}),requestAnimationFrame:()=>0,
  document:{createElement:()=>({}),createElementNS:()=>({}),head:{appendChild(){}},addEventListener(){}},navigator:{},localStorage:{getItem:()=>null,setItem(){}}};
 ctx.window=ctx.globalThis=ctx.self=ctx; vm.createContext(ctx);
 for(const f of ['catalog.js','kit/widgets.js','kit/games.js','kit/vgames.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx);
 const cat=ctx.Uptime.catalog.courses.find(c=>c.id===cid); ctx.GAMES=Object.create(ctx.GAMES);
 for(const f of cat.files.filter(f=>f.endsWith('.js'))) vm.runInContext(fs.readFileSync(path.join('courses',cid,f),'utf8'),ctx);
 const CH=ctx.CHAPTERS,LABS=ctx.LABS,E=ctx.ENGINE; const sc=CH.flatMap(c=>c.scenes);
 const say=sc.filter(s=>s.k==='say'),qz=sc.filter(s=>s.k==='quiz');
 const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):0;
 // terminal : nb de lignes de solution distinctes (premier mot) et réponses aux commandes inconnues
 let verbs=new Set(),sol=0; for(const l of LABS){ if(l.solution) for(const r in l.solution) for(const ln of String(l.solution[r]).split('\n')){ if(ln.trim()){sol++; verbs.add(ln.trim().split(/\s+/).slice(0,2).join(' '));} } }
 const kb=cat.files.reduce((a,f)=>a+fs.statSync(path.join('courses',cid,f)).size,0)/1024;
 console.log([cid.padEnd(11),'Ko',kb.toFixed(0),'| écrans',sc.length,'say',say.length,'Ø say',avg(say.map(s=>strip(s.b).length)),'| quiz',qz.length,'Ø expl',avg(qz.map(s=>strip(s.e).length)),
  '| jeux',sc.filter(s=>s.k==='game').length,'expl.',sc.filter(s=>s.k==='explore').length,'| cartes',CH.reduce((a,c)=>a+c.cards.length,0),
  '| obj',LABS.reduce((a,l)=>a+l.objectives.length,0),'Ø indice',avg(LABS.flatMap(l=>l.hints).map(h=>strip(h).length)),'| sol.lignes',sol,'verbes',verbs.size,'| mins',CH.reduce((a,c)=>a+(c.mins||0),0)].join(' '));
}
