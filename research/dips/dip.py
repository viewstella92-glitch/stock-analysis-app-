import json,pandas as pd,numpy as np
exec(open('timing.py').read().split("def run(flag)")[0])
a=pd.read_pickle('annual.pkl').sort_values('rev').drop_duplicates(['cik','y'],keep='last').set_index(['cik','y'])
num=['rev','ni','op','ocf','capex','sh','eq','cash','near','debt']; a=a[num].apply(pd.to_numeric,errors='coerce').astype(float); K=a.to_dict('index')
sv=spy.values; spos={p:i for i,p in enumerate(spy.index)}
z=lambda v:0 if v!=v else v
R=[]
for r in sig[sig.px.astype(bool)].itertuples():
    n=K.get((r.cik,r.y)); p=K.get((r.cik,r.y-1))
    if not n or not p or not p['rev']>0: continue
    fcf=n['ocf']-z(n['capex']); net=z(n['debt'])-z(n['cash'])-z(n['near'])
    F=dict(biz=bool(r.A),roc=bool(r.roc>=.15),sales=n['rev']/p['rev']>=1.05,profit=n['ni']>p['ni'] and n['ni']>0,margin=(n['op']/n['rev'])>=(p['op']/p['rev']) if p['op']==p['op'] else False,shares=bool(r.sg<=0),debt=net<=0 or (fcf>0 and net<=2*fcf))
    if r.t not in C: C[r.t]=load(r.t)
    s=C[r.t]; pos={q:i for i,q in enumerate(s.index)}; m0=pd.Period(f'{r.y+1}-07','M')
    if m0 not in pos: continue
    c0=s.c.values[pos[m0]]; A=s.a.values
    for k in range(12):
        i=pos.get(m0+k)
        if i is None or i<24: continue
        dd=A[i]/A[i-24:i+1].max()-1
        if dd>-.2: continue
        pe=r.pe*s.c.values[i]/c0 if r.pe==r.pe else np.nan
        need=(pe*1.1**5/20)**.2-1 if pe==pe else np.nan
        j=spos.get(s.index[i])
        d=dict(F,t=r.t,m=s.index[i],dd=dd,price=bool(r.eg==r.eg and need<=r.eg),mild=dd>-.4,market=j is not None and j>=24 and sv[j]/sv[j-24:j+1].max()-1<=-.10)
        for h in(12,36):
            if i+h<len(A): d[h]=A[i+h]/A[i]-1; d[f's{h}']=sv[j+h]/sv[j]-1 if j is not None and j+h<len(sv) else np.nan
        R.append(d)
x=pd.DataFrame(R); x.to_pickle('dip.pkl'); fs=['biz','price','roc','sales','profit','margin','shares','debt','mild','market']
y=x[x[36].notna()].copy(); ms=sorted(y.m.unique()); mid=ms[len(ms)//2]; print(len(y),y.t.nunique(),'mid',mid,'lost',round((y[36]<0).mean(),3),'med',round(y[36].median(),2))
L=lambda q:f"{len(q):5d} {q.t.nunique():4d}co lost {(q[36]<0).mean()*100:3.0f}% med {q[36].median()*100:+4.0f}% b10 {q[36].quantile(.1)*100:4.0f}% spy+ {(q[36]>q.s36).mean()*100:3.0f}%"
H=lambda q:f"| h1 {(q[q.m<mid][36]<0).mean()*100:3.0f}% h2 {(q[q.m>=mid][36]<0).mean()*100:3.0f}%"
for f in fs: print(f'{f:7s} yes {L(y[y[f]])} {H(y[y[f]])}\n        no  {L(y[~y[f]])} {H(y[~y[f]])}')
y['n']=y[fs].sum(axis=1)
for n,q in y.groupby('n'): print(n,L(q),H(q))
fs2=[f for f in fs if f not in('mild','market')]; y['b']=y[fs2].sum(axis=1)
print('company checks only'); 
for n,q in y.groupby('b'): print(n,L(q),H(q))
print('biz only + deep'); q=y[y.biz]; 
for n,w in q.groupby('n'): print(n,L(w),H(w))
