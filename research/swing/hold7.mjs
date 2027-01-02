import fs from 'fs';const D=JSON.parse(fs.readFileSync('/home/claude/qlab/ohlc.json')),good=JSON.parse(fs.readFileSync('good.json')),Z=JSON.parse(fs.readFileSync('/home/claude/lab/biz.json')),out=[];
const yOf=d=>+d.slice(0,4)-(d.slice(5)>='07'?1:2);
for(const [t,a] of Object.entries(D)){if(t==='SPY'||!good[t]||!Z[t])continue;const B=a.map(([date,open,high,low,close])=>({date,open,high,low,close})),z=Z[t];const ma=[];let s=0;B.forEach((b,i)=>{s+=b.close;if(i>=200)s-=B[i-200].close;ma.push(i>=199?s/200:null)});
let run=0;const below=B.map((b,i)=>(run=ma[i]&&b.close<ma[i]?run+1:0));
for(const H of [1512])for(let i=504;i+H<B.length;i+=15){const y0=yOf(B[i].date);if(B[i].date<'2013-07'||!good[t].includes(y0)||!z[y0])continue;const e=B[i].close;
const G=y=>z[y]&&z[y-1]?z[y][0]/z[y-1][0]-1:null,thin=y=>z[y][1]<z[y0][1]-.03,fell=y=>G(y)<0;
const W={A:y=>fell(y)||thin(y),B:y=>fell(y)||(thin(y)&&G(y)<.15),C:y=>G(y)<-.05||(thin(y)&&G(y)<.15),D:y=>thin(y)&&!fell(y)&&G(y)>=.15};const F=k=>y=>!!(z[y]&&z[y-1]&&y>y0&&W[k](y));
const ex={};let top=e;const set=(k,j,x)=>{if(!ex[k])ex[k]=[j-i,x/e-1]};
for(let j=i+1;j<=i+H;j++){const b=B[j];if(b.high>=e*1.3)set('1 sell at +30%',j,Math.max(b.open,e*1.3));if(j-i<126){top=Math.max(top,b.close);continue}
const y=yOf(b.date),st=below[j]>=10&&top>=e*1.1;for(const k of['A','B','C']){const w=F(k)(y),w2=w&&F(k)(y-1);if((st&&w)||w2)set(k+' rule',j,b.close)}if(F('D')(y)&&!ex.D0){ex.D0=1;ex.D=[H-(j-i),B[i+H].close/b.close-1]}if(F('A')(y)&&!F('D')(y)&&!ex.E0){ex.E0=1;ex.E=[H-(j-i),B[i+H].close/b.close-1]}if(j===i+H)for(const k of['A rule','B rule','C rule','hold 6y'])set(k,j,b.close);top=Math.max(top,b.close)}
out.push({t,y:B[i].date,ex,low:Math.min(...B.slice(i+1,i+H).map(b=>b.low))/e-1})}}
const m=a=>a.reduce((s,v)=>s+v,0)/a.length,q=(a,p)=>[...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)],P=v=>(v*100).toFixed(0).padStart(5);
const show=(l,o)=>{if(!o.length)return;console.log('\n'+l,'n',o.length,'stocks',new Set(o.map(x=>x.t)).size);for(const k of ['A rule','B rule','C rule','hold 6y']){const r=o.map(x=>x.ex[k][1]),d=o.map(x=>x.ex[k][0]),by={};o.forEach(x=>(by[x.t]??=[]).push(x.ex[k][1]));console.log(k.padEnd(22),'profit',P(m(r.map(x=>+(x>0)))),'>=10%',P(m(r.map(x=>+(x>=.1)))),'median',P(q(r,.5)),'mean',P(m(r)),'w10',P(q(r,.1)),'yrs',(q(d,.5)/252).toFixed(1),'median stock avg',P(q(Object.values(by).map(m),.5)),'per yr(median)',P(q(r.map((x,i)=>(1+x)**(252/d[i])-1),.5)))}};
show('all',out);show('early',out.filter(x=>x.y<'2017'));show('late',out.filter(x=>x.y>='2017'));
for(const k of['D','E']){const r=out.filter(x=>x.ex[k]);const pa=r.map(x=>(1+x.ex[k][1])**(252/Math.max(60,x.ex[k][0]))-1);console.log(k==='D'?'first thin margin while sales +15%':'first other weakness','n',r.length,'stocks',new Set(r.map(x=>x.t)).size,'after that, per yr median',P(q(pa,.5)),'profit',P(m(r.map(x=>+(x.ex[k][1]>0)))))}
