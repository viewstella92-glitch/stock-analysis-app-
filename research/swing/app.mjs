// The rule exactly as the app shows it: sell = first resistance rated medium or better at least 6% above, else the 2-year high; one add at the first medium+ support >=5% below.
import fs from 'fs'; import {computeLevels} from './supall.mjs';
const D=JSON.parse(fs.readFileSync('/home/claude/qlab/ohlc.json'));const out=[];
for(const [t,a] of Object.entries(D)){if(t==='SPY')continue;const B=a.map(([date,open,high,low,close,,volume])=>({date,open,high,low,close,volume:volume||0}));
for(let i=504;i<B.length-253;i+=15){if(B[i].date<'2013-07')continue;const h=B.slice(i-503,i+1),e=B[i].close,lv=computeLevels(h,e);if(!lv)continue;
const r=lv.resistances.find(x=>x.strength!=='อ่อน'&&x.level>=e*1.06),T=r?r.level:lv.high2y>=e*1.06?lv.high2y:null;if(!T)continue;
const s=lv.supports.find(x=>x.strength!=='อ่อน'&&x.level<=e*.95),A=s&&s.level;
const z=lv.zone,near=!!(z&&e>=z.low&&e<=z.level*1.03);
let hit=false,x=B[i+252].close,min=9e9,n=252,b2=null;for(let j=i+1;j<=i+252;j++){const b=B[j];min=Math.min(min,b.low);if(A&&!b2&&b.low<=A)b2=Math.min(b.open,A);if(b.high>=T){hit=true;x=Math.max(b.open,T);n=j-i;break}}
const d2=b2?(x/e+x/b2)/2-1:x/e-1;out.push({near,up:T/e-1,hit,n,one:x/e-1,dca:d2,added:!!b2,fell:min/e-1<=-.15,down:lv.trend==='down',y:B[i].date<'2019-07'})}}
const m=a=>a.reduce((s,v)=>s+v,0)/a.length,md=a=>[...a].sort((x,y)=>x-y)[a.length>>1],P=v=>(v*100).toFixed(0);
const S=(l,o)=>o.length>50&&console.log(l.padEnd(20),'n',o.length,'hit',P(m(o.map(x=>+x.hit))),'days',md(o.filter(x=>x.hit).map(x=>x.n)),'fell15',P(m(o.map(x=>+x.fell))),'one',P(m(o.map(x=>+(x.one>0)))),(m(o.map(x=>x.one))*100).toFixed(1),'dca',P(m(o.map(x=>+(x.dca>0)))),(m(o.map(x=>x.dca))*100).toFixed(1));
for(const [l,f] of [['all',()=>1],['near',x=>x.near],['near down',x=>x.near&&x.down],['near early',x=>x.near&&x.y],['near late',x=>x.near&&!x.y]])for(const[a,b]of[[.06,.08],[.08,.12],[.12,.2],[.2,.35],[.35,9]])S(l+' '+a*100+'-'+b*100,out.filter(x=>f(x)&&x.up>=a&&x.up<b));
S('added once',out.filter(x=>x.added));S('added near',out.filter(x=>x.added&&x.near));
