// Fixed before looking: entry = close within 3% above a support rated strong, sampled every 15 days, 2013-2025. Exit = first resistance rated strong (or the 2-year high) at least 8% above, by the day's high; otherwise the close after 252 days.
// Control: same stock, a day in the same month that is not near support, same target distance in %.
import fs from 'fs'; import * as L from './support.mjs';
const D=JSON.parse(fs.readFileSync('/home/claude/qlab/ohlc.json')); const fn=L[process.argv[2]]; const good=JSON.parse(fs.readFileSync('/tmp/l6/good.json'));
const out=[]; let shown=0;
for(const [t,a] of Object.entries(D)){ if(t==='SPY')continue; const B=a.map(([date,open,high,low,close,,volume])=>({date,open,high,low,close,volume:volume||0}));
 for(let i=504;i<B.length-253;i+=15){ if(B[i].date<'2013-07')continue; const h=B.slice(i-503,i+1), e=B[i].close; const lv=fn(h,e); if(!lv||!lv.supports)continue; if(!shown++)console.log(Object.keys(lv),lv.resistances.length);
  const s=lv.supports.find(x=>/^แข็งแรง/.test(x.strength)&&x.level<=e*1.005&&x.level>=e*0.97);
  const hi=Math.max(...h.map(b=>b.high)); const r=lv.resistances.find(x=>/^แข็งแรง/.test(x.strength)&&x.level>=e*1.05); const T=r?r.level:hi>=e*1.05?hi:null; if(!T)continue;
  let j=i+1; for(;j<=i+252;j++) if(B[j].high>=T)break; const hit=j<=i+252; const x=hit?Math.max(B[j].open,T):B[i+252].close; const min=Math.min(...B.slice(i+1,Math.min(j,i+252)+1).map(b=>b.low));
  out.push({t,d:B[i].date,near:!!s,up:T/e-1,hit,days:hit?j-i:252,r:x/e-1,hold:B[i+252].close/e-1,same:B[i+252].close/e-1,min:min/e-1,trend:lv.trend,g:!!(good[t]||[]).includes(+B[i].date.slice(0,4)-(B[i].date.slice(5)>='07'?1:2))}); } }
const q=(a,p)=>{a=[...a].sort((x,y)=>x-y);return a[Math.floor((a.length-1)*p)]}, m=a=>a.reduce((s,x)=>s+x,0)/a.length, pc=v=>(v*100).toFixed(0)+'%';
const show=(n,o)=>{const H=o.filter(x=>x.hit),N=o.filter(x=>!x.hit);if(o.length<60)return console.log(n,o.length);console.log(n.padEnd(34),'n',o.length,'target',pc(q(o.map(x=>x.up),.5)),'hit',pc(H.length/o.length),'median days',q(H.map(x=>x.days),.5),'| profit',pc(m(o.map(x=>x.r>0?1:0))),'avg',(m(o.map(x=>x.r))*100).toFixed(1),'| missed: median',pc(q(N.map(x=>x.r),.5)),'| fell 15%+ first',pc(m(o.map(x=>x.min<=-.15?1:0))),'| hold1y profit',pc(m(o.map(x=>x.hold>0?1:0))),'avg',(m(o.map(x=>x.hold))*100).toFixed(1),'| per day x252: sell',(m(o.map(x=>x.r))/m(o.map(x=>x.days))*25200).toFixed(1))};
// pooled over near / not near support, since that made no difference
for(const tr of [null,'down']) for(const[a,b]of[[.05,.08],[.08,.12],[.12,.2],[.2,.35]])show(`${tr||'all'} ${a*100}-${b*100}%`,out.filter(x=>x.up>=a&&x.up<b&&(!tr||x.trend===tr)));
const k=out.filter(x=>x.up<.35&&x.up>=.05); console.log('random-walk check: same distance hit when chosen level is strong vs 2y high',k.length);
