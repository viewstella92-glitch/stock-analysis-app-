import json,pandas as pd,numpy as np,os,sys
a=pd.read_pickle('annual.pkl'); a=a.sort_values('rev').drop_duplicates(['cik','y'],keep='last').set_index(['cik','y']); num=['rev','ni','op','gp','ocf','capex','sh','assets','eq','cash','near','debt']; a[num]=a[num].apply(pd.to_numeric,errors='coerce').astype(float)
def load(t):
    p=f'px/{t}.json'
    if not os.path.exists(p): return None
    d=json.load(open(p)); i=pd.to_datetime(d['ts'],unit='s').to_period('M')
    s=pd.DataFrame({'c':np.array(d['c'],float),'a':np.array(d['a'],float)},index=i); s=s[~s.index.duplicated(keep='first')].dropna()
    s=s[(s.a>0)&(s.c>0)]
    sp=[(pd.to_datetime(int(v['date']),unit='s'),v['numerator']/v['denominator']) for v in d['s'].values()]
    return s,sp
P={t:load(t) for t in open('tickers.txt').read().split()+['SPY']}; P={k:v for k,v in P.items() if v and len(v[0])>12}
SPY=P['SPY'][0].a
def fac(sp,y):
    d=pd.Timestamp(y+3,3,1); k=1.
    for dt,r in sp:
        if dt>d: k*=r
    return k
rec=[]; miss=[]
G=lambda c,y: a.loc[(c,y)] if (c,y) in a.index else None
for (c,y),r in a[a.rev>=1e9].iterrows():
    if y<2012: continue
    o=G(c,y-3);p=G(c,y-1);q=G(c,y-2)
    if o is None or p is None or q is None or not r.op==r.op or not o.op==o.op or not r.assets>0: continue
    if o.rev<=0: continue
    sp=P[r.t][1] if r.t in P else []
    fcf=[x.ocf-(0 if np.isnan(x.capex) else x.capex) for x in (q,p,r)]
    ni3=q.ni+p.ni+r.ni
    g=(r.rev/o.rev)**(1/3)-1; m=r.op/r.rev; m0=o.op/o.rev
    sg=np.nan
    if r.sh>0 and o.sh>0: sg=(r.sh*fac(sp,y)/(o.sh*fac(sp,y-3)))**(1/3)-1
    cash=np.nansum([r.cash,r.near]); debt=0 if np.isnan(r.debt) else r.debt
    spare=min(fcf[-1],1.5*r.ni) if r.ni>0 else fcf[-1]
    A=bool(g>=.05 and r.rev>=p.rev and m>=.10 and m-m0>-.03 and min(fcf)>0 and sum(fcf)>=.8*ni3 and debt-cash<=3*spare and sg<=.01)
    cap=(0 if np.isnan(r['eq']) else r['eq'])+debt-cash; roc=99 if cap<=0 else r.op/cap
    d=dict(cik=c,t=r.t,y=y,A=A,B=A and roc>=.15,prof=r.op/r.assets,g=g,m=m,sg=sg,roc=roc)
    buy=pd.Period(f'{y+1}-07','M')
    if r.t not in P or buy not in P[r.t][0].index:
        d['px']=False; miss.append(d); rec.append(d); continue
    s,_=P[r.t]; d['px']=True
    mc=s.c[buy]*r.sh*fac(sp,y) if r.sh>0 else np.nan; pe=mc/r.ni if r.ni>0 else np.nan; d['pe']=pe
    eg=((r.ni/(r.sh*fac(sp,y)))/(o.ni/(o.sh*fac(sp,y-3))))**(1/3)-1 if r.ni>0 and o.ni>0 and r.sh>0 and o.sh>0 else np.nan
    need=(pe*1.1**5/20)**.2-1 if pe==pe else np.nan; d['C']=bool(A and need<=eg); d['eg']=eg
    for h in(1,3,5):
        e=buy+12*h
        if e in s.index and e in SPY.index: d[f'r{h}']=s.a[e]/s.a[buy]-1; d[f'm{h}']=SPY[e]/SPY[buy]-1
    rec.append(d)
d=pd.DataFrame(rec); d['C']=d.C.fillna(False).astype(bool)
d['D']=d.groupby('y').prof.rank(pct=True)>=.8
d.to_pickle('sig.pkl')
print('scored',len(d),'per year',d.groupby('y').size().to_dict()); 
for k in 'ABCD': print(k,'passes/yr',d[d[k]].groupby('y').size().to_dict())
old=d[d.y<=2018]; print('no price: pass A',round(1-old[old.A].px.mean(),3),'fail A',round(1-old[~old.A].px.mean(),3))
# disappear = not listed today: d.t nan
for h in(5,3,1):
    x=d[d[f'r{h}'].notna()].copy(); x['u']=x.groupby('y')[f'r{h}'].transform('mean'); x['um']=x.groupby('y')[f'r{h}'].transform('median')
    print(f'--- hold {h}y; universe avg {x[f"r{h}"].mean():.2f} median {x[f"r{h}"].median():.2f} beat SPY {(x[f"r{h}"]>x[f"m{h}"]).mean():.2f} lost {(x[f"r{h}"]<0).mean():.2f}')
    ys=sorted(x.y.unique()); mid=ys[len(ys)//2]
    for k in 'ABCD':
        z=x[x[k]]; f=lambda z:(z.groupby('y')[f'r{h}'].mean()-x.groupby('y')[f'r{h}'].mean()).dropna()
        e=f(z); md=(z.groupby('y')[f'r{h}'].median()-x.groupby('y')[f'r{h}'].median()).mean()
        print(k,f'n {len(z)} avg {z[f"r{h}"].mean():.2f} med {z[f"r{h}"].median():.2f} | vs uni avg {e.mean():+.3f} med {md:+.3f} halves {e[e.index<mid].mean():+.3f}/{e[e.index>=mid].mean():+.3f} yrs+ {(e>0).sum()}/{len(e)} | beat SPY {(z[f"r{h}"]>z[f"m{h}"]).mean():.2f} lost {(z[f"r{h}"]<0).mean():.2f} worst10% {z[f"r{h}"].quantile(.1):.2f} uni {x[f"r{h}"].quantile(.1):.2f}' + (f' t {e.mean()/(e.std()/len(e)**.5):.2f} vsSPY {(z.groupby("y").r1.mean()-z.groupby("y").m1.mean()).mean():+.3f}' if h==1 else ''))
