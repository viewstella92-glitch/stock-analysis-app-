import json,urllib.request,os,time,concurrent.futures as cf
os.makedirs('px',exist_ok=True)
def one(t):
    p=f'px/{t}.json'
    if os.path.exists(p): return 1
    u=f'https://query1.finance.yahoo.com/v8/finance/chart/{t.replace(".","-")}?period1=1262304000&period2=1799000000&interval=1mo&events=split'
    for k in range(3):
        try:
            d=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=30))['chart']['result'][0]
            json.dump({'ts':d['timestamp'],'c':d['indicators']['quote'][0]['close'],'a':d['indicators']['adjclose'][0]['adjclose'],'s':(d.get('events') or {}).get('splits',{})},open(p,'w')); return 1
        except urllib.error.HTTPError as e:
            if e.code in(404,400,422): return 0
            time.sleep(5*(k+1))
        except Exception: time.sleep(2)
    return 0
ts=open('tickers.txt').read().split()+['SPY']
with cf.ThreadPoolExecutor(4) as ex: r=list(ex.map(one,ts))
print(sum(r),len(r))
