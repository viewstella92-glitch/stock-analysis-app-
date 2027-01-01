import json,pandas as pd,numpy as np,os
cik=json.load(open('cik.json')); inv={}
for t,c in cik.items():
    if c not in inv: inv[c]=t      # first listed = main share class
def fr(tags,y,inst=False,mode='first'):
    out={}
    for t in tags:
        d=json.load(open(f"fr/{t}_CY{y}{'Q4I' if inst else ''}.json"))['data']
        for e in d:
            if not inst and e['end']>f'{y+1}-03-31': continue
            if mode=='max': out[e['cik']]=max(out.get(e['cik'],-1e18),e['val'])
            else: out.setdefault(e['cik'],e['val'])
    return out
rows=[]
for y in range(2009,2026):
    c={'rev':fr(['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenueFromContractWithCustomerIncludingAssessedTax','SalesRevenueNet'],y,mode='max'),
    'ni':fr(['NetIncomeLoss','ProfitLoss'],y),'op':fr(['OperatingIncomeLoss'],y),'gp':fr(['GrossProfit'],y),'ocf':fr(['NetCashProvidedByUsedInOperatingActivities'],y),
    'capex':fr(['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets'],y),'sh':fr(['WeightedAverageNumberOfDilutedSharesOutstanding'],y),
    'assets':fr(['Assets'],y,1),'eq':fr(['StockholdersEquity'],y,1),'cash':fr(['CashAndCashEquivalentsAtCarryingValue'],y,1),'near':fr(['MarketableSecuritiesCurrent','ShortTermInvestments'],y,1),'debt':fr(['LongTermDebt','LongTermDebtNoncurrent'],y,1,'max')}
    d=pd.DataFrame(c); d['y']=y; d=d[d.rev.notna()]; d.index.name='cik'; rows.append(d.reset_index())
a=pd.concat(rows); a['t']=a.cik.map(inv); a.to_pickle('annual.pkl')
b=a[a.rev>=1e9]; print(b.groupby('y').agg(n=('cik','size'),listed=('t','count')).T.to_string()); 
ts=sorted(b.t.dropna().unique()); print(len(ts)); open('tickers.txt','w').write('\n'.join(ts))
