import json,os,pandas as pd,numpy as np
a=pd.read_pickle('annual.pkl');a=a[a.t.notna()];a['rev']=pd.to_numeric(a.rev);a=a.sort_values('rev').drop_duplicates(['t','y'],keep='last')
D=json.load(open('/home/claude/qlab/ohlc.json'));o={}
for t in D:
    p=f'px/{t}.json'
    if not os.path.exists(p):continue
    sp=[(pd.to_datetime(int(v['date']),unit='s'),v['numerator']/v['denominator']) for v in json.load(open(p))['s'].values()]
    for r in a[a.t==t].itertuples():
        k=np.prod([x for d,x in sp if d>pd.Timestamp(int(r.y)+1,3,1)] or [1.])
        try:
            e=float(r.ni)/(float(r.sh)*k)
            if e==e:o.setdefault(t,{})[int(r.y)]=round(e,4)
        except Exception:pass
json.dump(o,open('eps.json','w'));print(len(o),{k:v for k,v in list(o['AAPL'].items())[-4:]},o.get('NFLX'))
