import fs from 'fs'; import {computeLevels} from './supall.mjs';
const D=JSON.parse(fs.readFileSync('/home/claude/qlab/ohlc.json')),good=JSON.parse(fs.readFileSync('good.json')),E=JSON.parse(fs.readFileSync('/home/claude/lab/eps.json'));
const yOf=d=>+d.slice(0,4)-(d.slice(5)>='07'?1:2),H=756,out=[];
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
for(const [t,a] of Object.entries(D)){if(t==='SPY'||!good[t]||!E[t])continue;const B=a.map(([date,open,high,low,close,,volume])=>({date,open,high,low,close,volume:volume||0}));
const ok=B.map(b=>good[t].includes(yOf(b.date))),pe=B.map(b=>{const e=E[t][yOf(b.date)];return e>0?b.close/e:null});
const last25=yOf(B.at(-1).date);
const fairC={};const fair=i=>{const k=i-i%21;if(fairC[k]!==undefined)return fairC[k];const e=E[t][yOf(B[i].date)],h=pe.slice(Math.max(0,k-756),k+1).filter(x=>x);return fairC[k]=e>0&&h.length>250?e*Math.min(25,med(h)):null};
const P={};const plan=i=>{if(P[i]!==undefined)return P[i];const e=B[i].close,lv=computeLevels(B.slice(i-503,i+1),e);if(!lv)return P[i]=null;const r=lv.resistances.find(x=>x.strength!=='อ่อน'&&x.level>=e*1.06);return P[i]={T:r?r.level:lv.high2y>=e*1.06?lv.high2y:null,near:!!(lv.zone&&e>=lv.zone.low&&e<=lv.zone.level*1.03)}};
for(let i=504;i+H<B.length;i+=15){if(B[i].date<'2013-07'||!ok[i])continue;const p=plan(i);if(!p||!p.T)continue;const e=B[i].close,F=fair(i);if(!F)continue;
 const end=i+H;const first=(f,from=i+1)=>{for(let j=from;j<=end;j++){const v=f(j);if(v)return[j,v]}return[end,B[end].close]};
 const atR=j=>B[j].high>=p.T&&Math.max(B[j].open,p.T),brk=j=>!ok[j]&&B[j].open,atF=j=>{const f=fair(j);return f&&f>e&&B[j].high>=f&&Math.max(B[j].open,f)};
 const R=first(atR),K=first(brk),FK=first(j=>brk(j)||atF(j));const hit=R[1]!==B[end].close||R[0]<end;
 const v=x=>x[1]/e-1;
 // half at R: if broken comes before R, all is sold when broken
 const RB=first(j=>atR(j)||brk(j));const gotR=RB[0]<end&&ok[RB[0]];const after=f=>gotR?first(f,RB[0]):RB;
 const s2b=F<=p.T?RB:after(j=>brk(j)||atF(j)),s3b=after(brk);
 // 1r
 let c=1,pos=i,T=p.T,sh=1/e,inn=true,inDays=0;for(let j=i+1;j<=end;j++){if(inn){inDays++;if(B[j].high>=T||!ok[j]){c=sh*(!ok[j]?B[j].open:Math.max(B[j].open,T));inn=false}}else if((j-504)%15===0&&ok[j]){const q=plan(j);if(q&&q.near&&q.T){sh=c/B[j].close;T=q.T;inn=true}}}if(inn)c=sh*B[end].close;
 out.push({t,y:B[i].date,up:F/e-1,near:p.near,s:{'1 all at R':v(R),'1r roll':c-1,'2 half R, rest fair/broken':(v(RB)+v(s2b))/2,'3 half R, rest broken':(v(RB)+v(s3b))/2,'4 fair/broken':v(FK),'5 until broken':v(K),'6 hold 3y':B[end].close/e-1},d:{'1 all at R':R[0]-i,'1r roll':inDays,'2 half R, rest fair/broken':(RB[0]+s2b[0])/2-i,'3 half R, rest broken':(RB[0]+s3b[0])/2-i,'4 fair/broken':FK[0]-i,'5 until broken':K[0]-i,'6 hold 3y':H}})}}
const m=a=>a.reduce((s,v)=>s+v,0)/a.length,q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)],P=v=>(v*100).toFixed(1).padStart(6);
const show=(l,o)=>{if(o.length<40)return console.log(l,o.length);console.log('\n'+l,'n',o.length,'stocks',new Set(o.map(x=>x.t)).size);for(const k of Object.keys(o[0].s)){const r=o.map(x=>x.s[k]),by={};o.forEach(x=>(by[x.t]??=[]).push(x.s[k]));console.log(k.padEnd(28),'profit',P(m(r.map(x=>+(x>0)))),'mean',P(m(r)),'median',P(q(r,.5)),'worst10',P(q(r,.1)),'best10',P(q(r,.9)),'stock-avg',P(m(Object.values(by).map(m))),'days',m(o.map(x=>x.d[k])).toFixed(0))}};
show('ALL good',out);show('near support',out.filter(x=>x.near));show('7 fair>=15% above',out.filter(x=>x.up>=.15));show('fair 0-15% above',out.filter(x=>x.up>=0&&x.up<.15));show('fair below price',out.filter(x=>x.up<0));show('early <2018-07',out.filter(x=>x.y<'2018-07'));show('late',out.filter(x=>x.y>='2018-07'));
