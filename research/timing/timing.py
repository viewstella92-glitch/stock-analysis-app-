# Fixed before looking: good businesses (rule A, results known from July Y+1 to June Y+2), every month an entry.
# State uses month-end closes up to the entry. Compare with the average good business bought the SAME month.
import json,os,pandas as pd,numpy as np
sig=pd.read_pickle('sig.pkl')
def load(t):
    d=json.load(open(f'px/{t}.json')); i=pd.to_datetime(d['ts'],unit='s').to_period('M')
    s=pd.DataFrame({'c':np.array(d['c'],float),'a':np.array(d['a'],float)},index=i); s=s[~s.index.duplicated()].dropna(); return s[(s.a>0)&(s.c>0)]
spy=load('SPY').a; C={}
def run(flag):
    R=[]
    for _,r in sig[sig[flag]&sig.px.astype(bool)].iterrows() if flag!='all' else sig[sig.px.astype(bool)&(sig.index%3==0)].iterrows():
        if r.t not in C:
            C[r.t]=load(r.t)
        s=C[r.t]; m0=pd.Period(f'{r.y+1}-07','M'); pos={p:i for i,p in enumerate(s.index)}
        for k in range(12):
            i=pos.get(m0+k)
            if i is None or i<24: continue
            a=s.a.values; now=a[i]; top=a[i-24:i+1].max(); avg=a[i-9:i+1].mean(); pavg=a[i-10:i].mean()
            d=dict(t=r.t,m=s.index[i],dd=now/top-1,up=now>avg,cross=now>avg and a[i-1]<=pavg,mo=now/a[i-12]-1)
            for h in(12,36):
                if i+h<len(a): d[h]=a[i+h]/now-1; d[f's{h}']=spy[s.index[i]+h]/spy[s.index[i]]-1 if s.index[i]+h in spy.index else np.nan
            R.append(d)
    return pd.DataFrame(R)
for flag in('A','all'):
    x=run(flag); print('=====',flag,len(x),x.t.nunique(),'companies')
    S={'any':x.dd<=0,'near high (<5% off)':x.dd>-.05,'off 5-20%':(x.dd<=-.05)&(x.dd>-.2),'off 20-40%':(x.dd<=-.2)&(x.dd>-.4),'off 40%+':x.dd<=-.4,
       'off 20%+ still below avg':(x.dd<=-.2)&~x.up,'off 20%+ back above avg':(x.dd<=-.2)&x.up,'off 20%+ just crossed up':(x.dd<=-.2)&x.cross,'above avg':x.up,'below avg':~x.up}
    for h in(12,36):
        y=x[x[h].notna()]; base=y.groupby('m')[h].mean(); mid=sorted(y.m.unique())[y.m.nunique()//2]
        for n,c in S.items():
            z=y[c.loc[y.index]]; e=z[h]-z.m.map(base)
            by=e.groupby(z.m).mean(); 
            # overlapping holds: judge on non-overlapping-ish yearly blocks
            bl=e.groupby(z.m.map(lambda p:p.year)).mean(); t=bl.mean()/(bl.std()/(len(bl)/(h/12))**.5)
            print(f'{h}m {n:26s} n {len(z):5d} med {z[h].median()*100:5.0f}% lost {(z[h]<0).mean()*100:3.0f}% bad10 {z[h].quantile(.1)*100:4.0f}% vs same-month {e.mean()*100:+5.1f} med {(z[h]-z.m.map(y.groupby("m")[h].median())).median()*100:+5.1f} halves {e[z.m<mid].mean()*100:+5.1f}/{e[z.m>=mid].mean()*100:+5.1f} t~{t:+.1f} beatSPY {(z[h]>z[f"s{h}"]).mean()*100:.0f}%')
