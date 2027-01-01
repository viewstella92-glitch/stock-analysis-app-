import pandas as pd,numpy as np
a=pd.read_pickle('annual.pkl').sort_values('rev').drop_duplicates(['cik','y'],keep='last')
for c in['rev','ni','op']: a[c]=pd.to_numeric(a[c],errors='coerce')
k=a.set_index(['cik','y'])[['rev','ni','op']]
def sh(y): x=k.reset_index(); x['y']=x.y-y; return x.set_index(['cik','y'])
j=k.join(sh(-3).add_suffix('_p')).join(sh(5).add_suffix('_f'))
j=j[(j.rev>=1e9)&(j.rev_p>0)&(j.ni>.03*j.rev)]
base=j; print('start',len(j),'no data 5y later (started<=2020)',round(j[j.index.get_level_values(1)<=2020].ni_f.isna().mean(),2))
j=j[j.ni_f.notna()].copy(); j['g']=(j.rev/j.rev_p)**(1/3)-1
j['f']=np.where(j.ni_f>0,(j.ni_f.clip(lower=1)/j.ni)**.2-1,-1); j['rf']=(j.rev_f/j.rev)**.2-1
j['b']=pd.cut(j.g,[-9,0,.05,.1,.2,9])
q=lambda s:[round(s.quantile(x)*100,1) for x in(.25,.5,.75,.9)]
for b,z in j.groupby('b',observed=True): print(b,len(z),'NI growth q25/50/75/90',q(z.f),'loss',round((z.f==-1).mean(),2),'rev',q(z.rf))
print('all',q(j.f),q(j.rf))
g=j[(j.op/j.rev>.1)&(j.g>.05)]; print('good margin+growth',len(g),q(g.f))
d=pd.read_pickle('sig.pkl'); d=d[d.pe>0]; m=d[['cik','y','pe']]; f=m.copy(); f['y']-=5; z=m.merge(f,on=['cik','y'],suffixes=('','_f'))
z['b']=pd.cut(z.pe,[0,12,18,25,40,1e9]); print(z.groupby('b',observed=True).pe_f.quantile([.25,.5,.75]).unstack().round(1))
