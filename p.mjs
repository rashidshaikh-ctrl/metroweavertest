import {readFileSync} from 'node:fs';
import * as G from './js/graph.js'; import * as M from './js/metrics.js'; import {design} from './js/designer.js';
const city=JSON.parse(readFileSync('data/city-data.json'));
const home=city.locations.map(l=>G.toKm(l.position.latitude,l.position.longitude));
const names=city.locations.map(l=>l.name), pop=city.locations.map(l=>l.population.value);
const s={names,pop,home,pos:home,barriers:G.buildBarriers(city),rivers:[],budget:80,lines:[[],[],[]]};
const w=M.weights(names,pop); console.log('subtracted:',names.map((n,i)=>pop[i]-w[i]?`${n} -${pop[i]-w[i]} of ${pop[i]}`:0).filter(Boolean));
console.log('barrier shapes',s.barriers.map(b=>b.type+':'+b.points.length).join(' '));
for(const b of [30,50,80,100,120,150]){const t=Date.now(),L=design({...s,budget:b}),m=M.evaluate({...s,budget:b,lines:L});
 const sets=L.map(l=>new Set(l));let c=new Set(sets[0]);for(let k=0;k<3;k++)for(const x of sets)if([...x].some(v=>c.has(v)))x.forEach(v=>c.add(v));
 console.log(b,'used',m.used.toFixed(1),'time',m.time.toFixed(1),'score',m.score.toFixed(2),'unserved',m.unserved.length,'connected',sets.every(x=>[...x].every(v=>c.has(v))),'ms',Date.now()-t)
 if(b===80){let t0=performance.now();for(let i=0;i<10;i++){M.evaluate({...s,lines:L});M.trip({...s,lines:L},1,21)}console.log('recalc ms',((performance.now()-t0)/10).toFixed(1));
  const river=Array.from({length:200},(_,i)=>[2+i*0.08,15+Math.sin(i/5)]);t0=performance.now();M.evaluate({...s,lines:L,rivers:[river]});M.trip({...s,lines:L,rivers:[river]},1,21);console.log('recalc with long river ms',(performance.now()-t0).toFixed(0), 'time', M.evaluate({...s,lines:L,rivers:[river]}).time.toFixed(1));}}
const toy=d=>({names:['h','x','y'],pop:[1,1,1],home:[[0,0],[d,0],[d+20,0]],pos:[[d,0],[d,0],[d+20,0]],barriers:[],rivers:[],lines:[[1,2],[],[]]});
for(const d of [1.2,1.21,2]) console.log('access',d,'km -> trip',M.trip({...toy(d),pos:[[0,50],[d,0],[d+20,0]]},0,2).time.toFixed(1));
try{const e=G.buildBarriers({locations:[{barriers:[]}]});console.log('empty barriers shapes',e.length)}catch(e){console.log(e.message)}
