import json,glob,re,os,sys,numpy as np,pandas as pd
out='qdata'; os.makedirs(f'{out}/calendars',exist_ok=True); os.makedirs(f'{out}/instruments',exist_ok=True)
D='/tmp/claude-tool-results/18e74b47-c0e9-5125-bd0f-b801785dfcda/'
uni=set(open('universe.txt').read().split())|{'SPY'}
fr={}
for f in glob.glob(D+'toolu_*.txt'):
    if os.path.getsize(f)<5e6: continue
    txt=json.load(open(f))['result']
    rows=json.loads(re.search(r'<untrusted-data-[^>]+>\n(\[.*\])\n</untrusted-data',txt,re.S).group(1))
    for r in rows:
        x=json.loads(r['content'])['chart']['result'][0]; s=x['meta']['symbol'].replace('-','.')
        if s not in uni or len(x['timestamp'])<300: continue
        q=x['indicators']['quote'][0]
        d=pd.DataFrame({k:q[k] for k in('open','high','low','close','volume')},index=pd.to_datetime(x['timestamp'],unit='s').normalize()).astype(float)
        d['adj']=np.array(x['indicators']['adjclose'][0]['adjclose'],float)
        fr[s]=d[~d.index.duplicated(keep='last')]
spy=fr['SPY'].dropna(subset=['close']); cal=spy.index
print(len(fr),'loaded; missing',uni-set(fr),cal[0].date(),cal[-1].date(),len(cal))
open(f'{out}/calendars/day.txt','w').write('\n'.join(c.strftime('%Y-%m-%d') for c in cal)+'\n')
ins=[]
adj={}
for s,d in fr.items():
    d=d.reindex(cal); d=d.loc[d.close.first_valid_index():d.close.last_valid_index()]
    # adjusted and plain returns may differ only by a dividend; a bigger gap is a data error, so trust the plain price
    rc=d.close.pct_change(fill_method=None); ra=d.adj.pct_change(fill_method=None); err=((ra-rc).abs()>.15)&(rc.abs()<ra.abs())
    if err.any():
        print('repaired',s,[i.date().isoformat() for i in d.index[err]])
        for i in d.index[err]: d.loc[:i-pd.Timedelta(days=1),'adj']*=(1+ra[i])/(1+rc[i])
    k=d.adj/d.close
    o=pd.DataFrame({'open':d.open*k,'high':d.high*k,'low':d.low*k,'close':d.adj,'volume':d.volume/k,'factor':k}); o['vwap']=(o.high+o.low+o.close)/3; o['change']=o.close.pct_change()
    bad=o.change.abs()>.45
    if bad.any(): print('big move',s,[(i.date().isoformat(),round(v,2)) for i,v in o.change[bad].items()])
    adj[s]=o.close
    p=f'{out}/features/{s.lower()}'; os.makedirs(p,exist_ok=True); st=cal.get_loc(d.index[0])
    for c in o: np.hstack([[st],o[c].values]).astype('<f').tofile(f'{p}/{c}.day.bin')
    if s!='SPY': ins.append(f'{s}\t{d.index[0].date()}\t{d.index[-1].date()}')
open(f'{out}/instruments/all.txt','w').write('\n'.join(ins)+'\n')
pd.DataFrame(adj).to_pickle('adj.pkl')
