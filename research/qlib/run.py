import warnings,os,sys,logging,numpy as np,pandas as pd
warnings.filterwarnings('ignore'); os.environ['MLFLOW_DISABLE_AGENT_HINT']='1'
import qlib; from qlib.contrib.data.handler import Alpha158
from qlib.data.dataset import DatasetH; from qlib.contrib.model.gbdt import LGBModel; from qlib.contrib.model.linear import LinearModel
from qlib.data.dataset.handler import DataHandlerLP
class NoRec:  # no experiment server needed
    pass
LAB=(['Ref($close,-22)/Ref($close,-1)-1'],['LABEL0'])
class A158M(Alpha158):
    def get_feature_config(self):
        f,n=super().get_feature_config(); return f+['Ref($close,21)/Ref($close,252)-1'],n+['MOM12']
LGB=dict(loss='mse',colsample_bytree=0.8879,learning_rate=0.2,subsample=0.8789,lambda_l1=205.6999,lambda_l2=580.9768,max_depth=8,num_leaves=210,num_threads=2,verbosity=-1)
def main():
    qlib.init(provider_uri=os.path.abspath('qdata'),region='us',kernels=2,logging_level=logging.ERROR)
    import qlib.contrib.model.gbdt as G
    class R0:
        @staticmethod
        def log_metrics(**k): pass
    G.R=R0
    cal=pd.read_csv('qdata/calendars/day.txt',header=None)[0]; cal=pd.to_datetime(cal)
    common=dict(instruments='all',start_time='2006-01-01',end_time='2026-12-31',fit_start_time='2006-01-01',fit_end_time='2012-11-30',label=LAB)
    LP=[{'class':'DropnaLabel'},{'class':'CSZScoreNorm','kwargs':{'fields_group':'label'}}]
    RK=[{'class':'CSRankNorm','kwargs':{'fields_group':'feature'}},{'class':'Fillna','kwargs':{'fields_group':'feature'}}]
    jobs={'lgb_mom':(A158M(**common,infer_processors=[],learn_processors=LP),lambda:LGBModel(**LGB)),
          'lgb':(Alpha158(**common,infer_processors=[],learn_processors=LP),lambda:LGBModel(**LGB)),
          'linear':(A158M(**common,infer_processors=RK,learn_processors=LP),lambda:LinearModel(estimator='ridge',alpha=100.0))}
    res={}
    for name,(h,mk) in jobs.items():
        ps=[]
        for y in range(2013,2027):
            first=cal[cal>=f'{y}-01-01'].index[0]
            tr_end=cal[first-1-23]            # label reaches 22 days ahead: leave a gap so nothing overlaps
            va0=tr_end-pd.Timedelta(days=365); va_tr=cal[cal<=va0].index[-1]-23
            seg=dict(train=('2006-01-01',str(cal[va_tr].date())),valid=(str(va0.date()),str(tr_end.date())),test=(f'{y}-01-01',f'{y}-12-31'))
            m=mk(); ds=DatasetH(h,seg)
            if name.startswith('lgb'): m.fit(ds,num_boost_round=1000,early_stopping_rounds=50,verbose_eval=0)
            else: m.fit(ds)
            p=m.predict(ds,segment='test'); ps.append(p)
            print(name,y,seg['train'][1],len(p),getattr(getattr(m,'model',None),'best_iteration',''),flush=True)
        res[name]=pd.concat(ps).unstack('instrument')
    pd.to_pickle(res,'pred.pkl')
if __name__=='__main__': main()
