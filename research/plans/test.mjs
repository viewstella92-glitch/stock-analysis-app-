import fs from 'fs'; import * as P from './plan.mjs';
const D=JSON.parse(fs.readFileSync('ohlc.json')); const rows=[];
for(const [t,a] of Object.entries(D)){const bars=a.map(([date,open,high,low,close])=>({date,open,high,low,close})); const atr=P.atrSeries(bars),trend=P.trendSeries(bars);
 for(let i=1300;i<bars.length-61;i+=21){ for(const [s,g] of [[2,3],[3,6],[2.5,2.5]]){ const from=i-1260; const pre={bars:bars.slice(from,i+1),atr:atr.slice(from,i+1),trend:trend.slice(from,i+1)};
   const o=P.pastOdds(pre,{stopAtr:s,targetAtr:g}), c=P.pastOdds(pre,{stopAtr:s,targetAtr:g,only:trend[i]}); if(!o.n)continue; const e=bars[i].close,r=P.tradeFrom(bars,i,e-s*atr[i],e+g*atr[i]); if(r)rows.push({t,d:bars[i].date,k:s+'/'+g,o,c,r:r.r,how:r.how,tr:trend[i]}); } } }
const g=(o)=>!o.n?'none':o.first>.05&&o.second>.05?'good':o.first<-.05&&o.second<-.05?'bad':'mixed';
const show=(name,f)=>{const m={};for(const x of rows){const k=f(x);(m[k]??=[]).push(x)};console.log(name);for(const[k,v]of Object.entries(m).sort())console.log('  ',k.padEnd(14),v.length,'avgR',(v.reduce((s,x)=>s+x.r,0)/v.length).toFixed(3),'target%',(100*v.filter(x=>x.how=='target').length/v.length).toFixed(0),'h1',h(v,'2000','2019'),'h2',h(v,'2019','2030'))};
const h=(v,a,b)=>{const w=v.filter(x=>x.d>=a&&x.d<b);return w.length?(w.reduce((s,x)=>s+x.r,0)/w.length).toFixed(3):'-'};
console.log(rows.length); show('all',()=>'all'); show('grade whole',x=>g(x.o)); show('grade same trend',x=>x.c.n>=150?g(x.c):'few'); show('trend',x=>x.tr); show('plan',x=>x.k);
show('predicted hit rate bucket 2/3',x=>x.k=='2/3'?'hit '+Math.floor(x.o.target/8)*8:'other');
