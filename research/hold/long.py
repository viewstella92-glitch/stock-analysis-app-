import pandas as pd,numpy as np
A=pd.read_pickle('adj.pkl');spy=A['SPY'];P=A.drop(columns='SPY');Y=252;n=len(P);V=P.values
def rep(name,a,b):
    d=(a/b-1)*100;print(f'  {name:34s} vs all-in-now: median {np.nanmedian(d):+.1f}% better in {100*np.nanmean(d>0):.0f}% worst5% {np.nanpercentile(d,5):+.0f}%')
for H in(3,5):
    L=[];T3=[];T6=[];W=[];got=[];dd=[];loss=[];beat=[];st=[]
    for i in range(0,n-H*Y-1,21):
        e=i+H*Y
        for c in range(V.shape[1]):
            p=V[i:e+1,c]
            if np.isnan(p[0]) or np.isnan(p[-1]):continue
            f=p[-1];L.append(f/p[0]);T3.append(np.mean([f/p[k] for k in(0,21,42)]));T6.append(np.mean([f/p[k] for k in(0,63,126)]))
            w=np.where(p[:Y]<=p[0]*.9)[0];k=w[0] if len(w) else Y;got.append(len(w)>0);W.append(f/p[k])
            dd.append((p/p[0]).min()-1);loss.append(f/p[0]-1);beat.append(f/p[0]>spy.values[e]/spy.values[i]);st.append(i)
    L,T3,T6,W,dd,loss,beat,st=map(np.array,(L,T3,T6,W,dd,loss,beat,st))
    print(H,'years n',len(L),'median ann %.1f%%'%((np.median(L)**(1/H)-1)*100),'lose money %.0f%%'%(100*np.mean(loss<0)),'beat SPY %.0f%%'%(100*beat.mean()))
    rep('3 buys, monthly',T3,L);rep('3 buys, quarterly',T6,L);rep('wait for -10% (max 1y)',W,L);print('   dip came',round(100*np.mean(got)),'%')
    print('   fell below cost by 10/20/30/50%% at some point: %s'%[round(100*np.mean(dd<=-x)) for x in(.1,.2,.3,.5)],'of those down>=30%%, ended positive %.0f%%'%(100*np.mean(loss[dd<=-.3]>0)))
    for nm,m in(('first half',st<n//2-600),('second half',st>=n//2-600)): print('  ',nm,'lose',round(100*np.mean(loss[m]<0)),'dd30',round(100*np.mean(dd[m]<=-.3)),'T3 better',round(100*np.mean((T3/L)[m]>1)),'W better',round(100*np.mean((W/L)[m]>1)))
# depth of fall from the 52-week high, future vs the group
hi=P.rolling(Y).max();off=P/hi-1
for H in(1,3,5):
    f=P.shift(-H*Y)/P-1;rel=(1+f).div((1+f).mean(axis=1),axis=0)-1
    idx=np.arange(Y,n-H*Y,21);o=off.values[idx].ravel();r=rel.values[idx].ravel();ab=f.values[idx].ravel();ok=~(np.isnan(o)|np.isnan(r))
    print(H,'y after',[(nm,int((ok&m).sum()),'mean rel %+.0f%%'%(100*r[ok&m].mean()),'median rel %+.0f%%'%(100*np.median(r[ok&m])),'lose %.0f%%'%(100*(ab[ok&m]<0).mean())) for nm,m in(('near high <10%',o>-.1),('10-30%',(o<=-.1)&(o>-.3)),('30-50%',(o<=-.3)&(o>-.5)),('>50%',o<=-.5))])
