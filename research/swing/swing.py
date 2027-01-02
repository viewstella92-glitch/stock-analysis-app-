import json,urllib.request,os,time,concurrent.futures as cf,pandas as pd,numpy as np
os.makedirs('d',exist_ok=True); os.makedirs('e',exist_ok=True)
a=pd.read_pickle('annual.pkl'); top=a[(a.y==2025)&a.t.notna()].copy(); top['rev']=pd.to_numeric(top.rev); top=list(dict.fromkeys(top.sort_values('rev',ascending=False).t))[:400]
old=open('/home/claude/qlab/universe.txt').read().split(); T=list(dict.fromkeys(top+old))+['SPY']; cik=json.load(open('cik.json'))
def px(t):
    p=f'd/{t}.json'
    if os.path.exists(p): return
    for k in range(3):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(f'https://query1.finance.yahoo.com/v8/finance/chart/{t.replace(".","-")}?period1=1325376000&period2=1799000000&interval=1d',headers={'User-Agent':'Mozilla/5.0'}),timeout=30))['chart']['result'][0]
            json.dump([d['timestamp'],d['indicators']['adjclose'][0]['adjclose']],open(p,'w')); return
        except urllib.error.HTTPError as e:
            if e.code in(400,404,422): return
            time.sleep(4*(k+1))
        except Exception: time.sleep(2)
UA={'User-Agent':'StockAnalysisApp contact@example.com'}
def ed(t):
    p=f'e/{t}.json'
    if os.path.exists(p) or t not in cik: return
    g=lambda u:json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=40))
    try:
        d=g(f'https://data.sec.gov/submissions/CIK{cik[t]:010d}.json')['filings']; L=[d['recent']]
        for f in d['files']:
            if f['filingTo']>='2012-06': time.sleep(.3); L.append(g('https://data.sec.gov/submissions/'+f['name']))
        json.dump(sorted({r['filingDate'][i] for r in L for i in range(len(r['form'])) if r['form'][i]=='8-K' and '2.02' in r['items'][i]}),open(p,'w'))
    except Exception as e: print(t,e)
    time.sleep(.3)
with cf.ThreadPoolExecutor(5) as x: list(x.map(px,T))
with cf.ThreadPoolExecutor(3) as x: list(x.map(ed,T[:-1]))
S={}
for t in T:
    if os.path.exists(f'd/{t}.json'):
        ts,c=json.load(open(f'd/{t}.json')); s=pd.Series(c,index=pd.to_datetime(ts,unit='s').normalize(),dtype=float); S[t]=s[~s.index.duplicated()]
P=pd.DataFrame(S).sort_index(); P=P[P.SPY.notna()]; P=P.where(P>0).ffill(limit=3); spy=P.pop('SPY'); print(P.shape,'earnings files',len(os.listdir('e')))
r1=P.pct_change(fill_method=None); P=P.mask(r1.abs()>1.5)
mom=P.shift(21)/P.shift(252)-1; h63=P.rolling(63).max(); h252=P.rolling(252,min_periods=200).max(); m50=P.rolling(50).mean(); m200=P.rolling(200).mean()
rank=mom.rank(axis=1,pct=True); lead=rank>=.8; dd=P/h252-1
me=P.index.to_series().groupby(P.index.to_period('M')).last(); me=me[(me>=P.index[260])]
ST={'any':P.notna()&mom.notna(),'leader':lead,'leader pullback':lead&(P/h63-1<=-.05)&(P/h63-1>=-.15)&(P>m200),'new high':dd>=-.02,'rebound':(dd<=-.3)&(P>m50),'deep fall':(dd<=-.3)&(P<=m50)}
idx=P.index; rows=[]
for t in P.columns:
    if not os.path.exists(f'e/{t}.json'): continue
    last=-99
    for x in json.load(open(f'e/{t}.json')):
        i=idx.searchsorted(pd.Timestamp(x)); 
        if i<260 or i+1>=len(idx) or i-last<40: continue
        mv=P[t].iloc[i+1]/P[t].iloc[i-1]-spy.iloc[i+1]/spy.iloc[i-1]; last=i
        if mv==mv: rows.append((t,i+1,mv,bool(lead[t].iloc[i-1])))
E=pd.DataFrame(rows,columns=['t','i','mv','lead']); print('reports',len(E))
def show(n,q,h):
    q=q.dropna(); m=q.groupby('m').x.mean(); k=max(1,h/21); half=m.index[len(m)//2]; t=m.mean()/(m.std()/(len(m)/k)**.5)
    print(f'{h:3d}d {n:22s} n {len(q):6d} profit {(q.r>0).mean()*100:3.0f}% median {q.r.median()*100:+5.1f}% avg {q.r.mean()*100:+5.1f}% | vs avg stock {m.mean()*100:+5.2f} halves {m[m.index<half].mean()*100:+.2f}/{m[m.index>=half].mean()*100:+.2f} t {t:+.1f} | beat SPY {(q.r>q.s).mean()*100:3.0f}% | lost>10% {(q.r<-.1).mean()*100:3.0f}% gain>10% {(q.r>.1).mean()*100:3.0f}%')
for h in(21,63,126):
    F=P.shift(-h)/P-1; fs=spy.shift(-h)/spy-1; base=F.mean(axis=1); print()
    for n,M in ST.items():
        v=F.loc[me].where(M.loc[me]).stack(); d=v.index.get_level_values(0); show(n,pd.DataFrame({'r':v.values,'s':fs[d].values,'x':v.values-base[d].values,'m':d.to_period('M')}),h)
    D=idx[E.i]; q=pd.DataFrame({'r':[F[t].iloc[i] for t,i in zip(E.t,E.i)],'s':fs.values[E.i],'x':0.,'m':D.to_period('M')}); q['x']=q.r-base.values[E.i]
    for n,c in {'report good':E.mv>=.05,'report flat':E.mv.abs()<.05,'report bad':E.mv<=-.05,'report good + leader':(E.mv>=.05)&E.lead,'report very good 10%':E.mv>=.10}.items(): show(n,q[c.values],h)
