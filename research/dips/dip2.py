# Choose the checks on entries before Oct 2018 only (gap in lost share >=6 points), judge on later entries only.
import pandas as pd
x=pd.read_pickle('dip.pkl'); y=x[x[36].notna()].copy(); mid=pd.Period('2018-10','M')
e=y[y.m+36<mid]; l=y[y.m>=mid]  # no overlap between choosing and judging
fs=['biz','price','roc','sales','profit','margin','shares','debt','mild']
gap={f:(e[~e[f]][36]<0).mean()-(e[e[f]][36]<0).mean() for f in fs}; print({k:round(v*100,1) for k,v in gap.items()})
pick=[f for f in fs if gap[f]>=.06]; print('picked',pick)
for nm,d in(('choose',e),('JUDGE',l)):
    n=d[pick].sum(axis=1); print(nm,len(d),'lost',round((d[36]<0).mean()*100))
    for k,q in d.groupby(n): print(' ',k,len(q),q.t.nunique(),'co lost',round((q[36]<0).mean()*100),'med',round(q[36].median()*100),'b10',round(q[36].quantile(.1)*100),'halved',round((q[36]<-.5).mean()*100),'beat spy',round((q[36]>q.s36).mean()*100))
    yr=d.assign(n=n); top=yr[yr.n==len(pick)]; bot=yr[yr.n<=1]
    print('  by start year full vs <=1:',[(int(k),round((g[36]<0).mean()*100),round((bot[bot.m.map(lambda p:p.year)==k][36]<0).mean()*100)) for k,g in top.groupby(top.m.map(lambda p:p.year))])
