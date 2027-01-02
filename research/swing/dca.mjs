// Fixed before looking: buy 1 unit at the close; add 1 equal unit at the next support >=5% below (max 2 adds, each >=5% below the last buy; no support left = no add).
// Support rated at least medium, seen on the first day. Sell everything at the first strong resistance 5-35% above the first buy, else close after 252 days. Compared with the single buy, same exit.
import fs from 'fs'; import {computeLevels} from './support.mjs';
const D=JSON.parse(fs.readFileSync('/home/claude/qlab/ohlc.json')),good=JSON.parse(fs.readFileSync('good.json'));const out=[];
for(const [t,a] of Object.entries(D)){if(t==='SPY')continue;const B=a.map(([date,open,high,low,close,,volume])=>({date,open,high,low,close,volume:volume||0}));
for(let i=504;i<B.length-253;i+=15){if(B[i].date<'2013-07')continue;const h=B.slice(i-503,i+1),e=B[i].close,lv=computeLevels(h,e);if(!lv?.supports)continue;
const hi=Math.max(...h.map(b=>b.high)),r=lv.resistances.find(x=>/^แข็งแรง/.test(x.strength)&&x.level>=e*1.05),T=r?r.level:hi>=e*1.05?hi:null;if(!T||T/e>1.35)continue;
const adds=[];let last=e;for(const s of [...lv.supports].sort((x,y)=>y.level-x.level))if(s.strength!=='อ่อน'&&s.level<=last*.95&&adds.length<2){adds.push(s.level);last=s.level}
let buys=[e],hit=false,x=B[i+252].close,min=1,n=252;for(let j=i+1;j<=i+252;j++){const b=B[j];
 while(buys.length-1<adds.length&&b.low<=adds[buys.length-1])buys.push(Math.min(b.open,adds[buys.length-1]));
 const sh=buys.reduce((s,p)=>s+1/p,0);min=Math.min(min,b.low*sh/buys.length);
 if(b.high>=T){hit=true;x=Math.max(b.open,T);n=j-i;break}}
const val=buys.reduce((s,p)=>s+x/p,0);const y=+B[i].date.slice(0,4)-(B[i].date.slice(5)>='07'?1:2);
out.push({t,k:buys.length,has:adds.length,hit,one:x/e-1,dca:val/buys.length-1,usd1:x/e-1,usd:val-buys.length,min:min-1,g:good[t]?good[t].includes(y):false,n})}}
const m=a=>a.reduce((s,v)=>s+v,0)/a.length,q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)],P=v=>(v*100).toFixed(1);
const S=(l,o)=>o.length<40?console.log(l,o.length):console.log(l.padEnd(26),'n',o.length,'stocks',new Set(o.map(x=>x.t)).size,'| ONE profit',P(m(o.map(x=>+(x.one>0)))),'avg',P(m(o.map(x=>x.one))),'p10',P(q(o.map(x=>x.one),.1)),'| DCA profit',P(m(o.map(x=>+(x.dca>0)))),'avg',P(m(o.map(x=>x.dca))),'p10',P(q(o.map(x=>x.dca),.1)),'| per first $100: one',P(m(o.map(x=>x.usd1))),'dca',P(m(o.map(x=>x.usd))),'worst10',P(q(o.map(x=>x.usd1),.1)),P(q(o.map(x=>x.usd),.1)),'| avg units',m(o.map(x=>x.k)).toFixed(2));
for(const [l,f] of [['all',()=>1],['good',x=>x.g],['not good',x=>!x.g]]){const o=out.filter(f);S(l,o);S(l+' added 1+',o.filter(x=>x.k>1));S(l+' added 2',o.filter(x=>x.k>2))}
