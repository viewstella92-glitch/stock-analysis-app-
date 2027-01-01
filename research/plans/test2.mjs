import fs from 'fs'; import * as P from './plan.mjs'; import {computeLevels} from './support.mjs'; import {readReversal} from './reversal.mjs';
const D=JSON.parse(fs.readFileSync('ohlc.json')); const rows=[]; let seed=5; const R=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const after=(bars,i,e,stop,target)=>{const risk=e-stop,cost=e*.002/risk;for(let j=i+1;j<=i+60&&j<bars.length;j++){const b=bars[j];if(b.open<=stop)return{how:'stop',x:b.open,j};if(b.low<=stop)return{how:'stop',x:stop,j};if(b.high>=target)return{how:'target',x:Math.max(b.open,target),j}}return i+60<bars.length?{how:'time',x:bars[i+60].close,j:i+60}:null};
for(const [t,a] of Object.entries(D)){const bars=a.map(([date,open,high,low,close])=>({date,open,high,low,close,volume:1}));const atr=P.atrSeries(bars),trend=P.trendSeries(bars);
 for(let i=520;i<bars.length-82;i+=42){const w=bars.slice(i-503,i+1),price=bars[i].close,lv=computeLevels(w,price);if(!lv)continue;const rev=readReversal(w,{trend:lv.trend,ma50:lv.ma50});
  for(const p of P.makePlans({price,atr:atr[i],levels:lv,pattern:rev&&rev.pattern})){
   let f=null;if(p.now)f={i,e:p.entry};else for(let j=i+1;j<=i+20;j++){const b=bars[j];if(p.key==='dip'){if(b.open<=p.stop)break;if(b.low<=p.entry){f={i:j,e:Math.min(b.open,p.entry),same:b.low<=p.stop};break}}else if(b.close>p.entry&&b.close<p.target){f={i:j,e:b.close};break}}
   const base={t,d:bars[i].date,key:p.key,pat:p.why.target.includes('รูปแบบ'),rr:P.riskReward(p),s:(p.entry-p.stop)/atr[i],g:(p.target-p.entry)/atr[i],tr:lv.trend};
   if(!f){rows.push({...base,fill:0});continue}
   const o=f.same?{how:'stop',x:p.stop,j:f.i}:after(bars,f.i,f.e,p.stop,p.target);if(!o)continue;
   const r=(o.x-f.e)/(f.e-p.stop)-f.e*.002/(f.e-p.stop),pc=(o.x/f.e-1)*100-.2,hold=f.i+60<bars.length?(bars[f.i+60].close/f.e-1)*100-.2:null;
   // control: the same distances on a random nearby day
   let c=null;for(let k=0;k<5&&!c;k++){const q=Math.floor(f.i+30+R()*220);if(q<20||q>=bars.length-61)continue;const e=bars[q].close,S=e-(f.e-p.stop)/atr[f.i]*atr[q],G=e+(p.target-f.e)/atr[f.i]*atr[q];if(S<=0||G<=e)continue;const z=after(bars,q,e,S,G);if(z)c={r:(z.x-e)/(e-S)-e*.002/(e-S),pc:(z.x/e-1)*100-.2,how:z.how}}
   rows.push({...base,fill:1,r,pc,hold,how:o.how,days:o.j-f.i,c});}}}
fs.writeFileSync('plans.json',JSON.stringify(rows));
const m=(v,f)=>{const a=v.map(f).filter(x=>x!=null&&isFinite(x));return a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN};
const show=(n,f)=>{const g={};for(const x of rows)(g[f(x)]??=[]).push(x);console.log(n);for(const[k,all]of Object.entries(g).sort()){const v=all.filter(x=>x.fill&&x.c);const d=v.map(x=>x.pc-x.c.pc),md=m(d,x=>x),sd=Math.sqrt(m(d,x=>(x-md)**2));const H=(a,b)=>m(v.filter(x=>x.d>=a&&x.d<b),x=>x.pc-x.c.pc).toFixed(2);
 console.log('  '+k.padEnd(20),'plans',all.length,'fill%',(100*m(all,x=>x.fill)).toFixed(0),'hit%',(100*m(v,x=>x.how=='target'?1:0)).toFixed(0),'stop%',(100*m(v,x=>x.how=='stop'?1:0)).toFixed(0),'avg%',m(v,x=>x.pc).toFixed(2),'R',m(v,x=>Math.max(-5,Math.min(10,x.r))).toFixed(2),'| random',m(v,x=>x.c.pc).toFixed(2),'diff',md.toFixed(2),'t~',(md/sd*Math.sqrt(v.length)).toFixed(1),'halves',H('2000','2017'),H('2017','2030'),'| hold60',m(v,x=>x.hold).toFixed(2),'days',m(v,x=>x.days).toFixed(0))}};
show('type',x=>x.key);show('type x trend',x=>x.key+' '+x.tr);show('pattern',x=>x.key+(x.pat?' pattern':''));show('RR',x=>x.key+' rr '+(x.rr<1?'<1':x.rr<1.5?'1-1.5':x.rr<2.5?'1.5-2.5':'>2.5'));show('stop width',x=>'s '+(x.s<1.5?'a <1.5':x.s<3?'b 1.5-3':x.s<5?'c 3-5':'d >5'));
