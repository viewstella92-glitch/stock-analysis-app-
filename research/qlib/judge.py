import pandas as pd,numpy as np,json
adj=pd.read_pickle('adj.pkl'); cal=adj.index; res=pd.read_pickle('pred.pkl'); spy=adj['SPY']; P=adj.drop(columns='SPY')
mom=P.shift(21)/P.shift(252)-1
start=cal.get_loc(cal[cal>='2013-01-01'][0]); COST=.001
def top(sig):  # weights of the top fifth; stocks tied at the edge share the remaining room
    s=sig.dropna(); k=len(s)*.2; w=pd.Series(0.,index=s.index); left=k
    for v,g in sorted(s.groupby(s),key=lambda x:-x[0]):
        t=min(len(g),left); w[g.index]=t/len(g); left-=t
        if left<=1e-9: break
    return w[w>0]/k
names={'momentum':mom,**res}; R={n:[] for n in names}; G=[];M=[];T={n:[] for n in names}; prev={n:None for n in names}; dates=[]
for i in range(start,len(cal)-23,21):
    t=cal[i]; r=P.iloc[i+22]/P.iloc[i+1]-1
    ok=mom.loc[t].dropna().index.intersection(r.dropna().index)
    for s in res.values(): ok=ok.intersection(s.columns)
    dates.append(t); G.append(r[ok].mean()); M.append(spy.iloc[i+22]/spy.iloc[i+1]-1)
    for n,s in names.items():
        w=top(s.loc[t].reindex(ok)); p=prev[n]; turn=1. if p is None else w.sub(p,fill_value=0).clip(lower=0).sum(); prev[n]=w
        T[n].append(turn); R[n].append((w*r[w.index]).sum()-2*turn*COST)
R=pd.DataFrame(R,index=dates); G=pd.Series(G,dates); M=pd.Series(M,dates); h=len(R)//2
yr=lambda x:(np.exp(np.log1p(x).mean()*12)-1)*100
ts=lambda d:d.mean()/(d.std()/len(d)**.5)
print(len(R),'months',dates[0].date(),dates[-1].date(),'group %.1f market %.1f'%(yr(G),yr(M)))
ic={n:np.mean([s.loc[d].reindex(P.columns).corr(P.iloc[cal.get_loc(d)+22]/P.iloc[cal.get_loc(d)+1]-1,method='spearman') for d in dates]) for n,s in names.items()}
for n in R:
    d=R[n]-R['momentum']; g=R[n]-G
    print('%-9s yearly %.1f vs group %+.1f (t %.1f; halves %+.1f %+.1f) | vs momentum %+.1f (t %.1f; halves %+.1f %+.1f) turnover %.0f%% IC %.3f'%(n,yr(R[n]),yr(R[n])-yr(G),ts(g),yr(R[n][:h])-yr(G[:h]),yr(R[n][h:])-yr(G[h:]),yr(R[n])-yr(R.momentum),ts(d) if n!='momentum' else 0,yr(R[n][:h])-yr(R.momentum[:h]),yr(R[n][h:])-yr(R.momentum[h:]),100*np.mean(T[n]),ic[n]))
