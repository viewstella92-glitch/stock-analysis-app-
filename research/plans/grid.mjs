// pooled odds for any stop/target distance, in normal daily ranges
import fs from 'fs'; import * as P from './plan.mjs';
const D=JSON.parse(fs.readFileSync('ohlc.json')); const S=[1,1.5,2,3,4,6,8],G=[1,1.5,2,3,4,6,8,12]; const acc=S.map(()=>G.map(()=>({n:0,t:0,s:0,sumR:0,h:[0,0],hn:[0,0]})));
for(const a of Object.values(D)){const bars=a.map(([date,open,high,low,close])=>({date,open,high,low,close}));const atr=P.atrSeries(bars);
 for(let i=20;i<bars.length-61;i+=7){const e=bars[i].close;S.forEach((s,x)=>G.forEach((g,y)=>{const st=e-s*atr[i];if(st<=0)return;const o=P.tradeFrom(bars,i,st,e+g*atr[i]);if(!o)return;const c=acc[x][y];c.n++;if(o.how=='target')c.t++;if(o.how=='stop')c.s++;const k=bars[i].date<'2016-07'?0:1;c.hn[k]++;if(o.how=='target')c.h[k]++}))}}
console.log('n',acc[0][0].n);console.log('target%',JSON.stringify(acc.map(r=>r.map(c=>Math.round(100*c.t/c.n)))));console.log('stop%',JSON.stringify(acc.map(r=>r.map(c=>Math.round(100*c.s/c.n)))));
console.log('halves',JSON.stringify(acc.map(r=>r.map(c=>Math.round(100*c.h[0]/c.hn[0])+'/'+Math.round(100*c.h[1]/c.hn[1])))));
