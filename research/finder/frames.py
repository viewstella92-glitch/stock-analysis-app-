import json,urllib.request,time,os
UA={'User-Agent':'StockAnalysisApp contact@example.com'}
DUR=['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenueFromContractWithCustomerIncludingAssessedTax','SalesRevenueNet','NetIncomeLoss','ProfitLoss','OperatingIncomeLoss','GrossProfit','NetCashProvidedByUsedInOperatingActivities','PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets']
INS=['Assets','StockholdersEquity','CashAndCashEquivalentsAtCarryingValue','MarketableSecuritiesCurrent','ShortTermInvestments','LongTermDebt','LongTermDebtNoncurrent','LongTermDebtCurrent']
def get(tag,unit,per):
    p=f'fr/{tag}_{per}.json'
    if os.path.exists(p): return
    u=f'https://data.sec.gov/api/xbrl/frames/us-gaap/{tag}/{unit}/{per}.json'
    for k in range(3):
        try:
            d=urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read(); open(p,'wb').write(d); break
        except urllib.error.HTTPError as e:
            if e.code==404: open(p,'w').write('{"data":[]}'); break
            time.sleep(3)
        except Exception as e: time.sleep(3)
    time.sleep(.15)
for y in range(2009,2026):
    for t in DUR: get(t,'USD',f'CY{y}')
    get('WeightedAverageNumberOfDilutedSharesOutstanding','shares',f'CY{y}')
    for t in INS: get(t,'USD',f'CY{y}Q4I')
print('done',len(os.listdir('fr')))
