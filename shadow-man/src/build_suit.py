"""从裁片、鞋楦、手部距离场生成全套战斗服；不重建头部。"""
import time,sys
from tailor import save,OUT
from jacket import shirt,sleeve
from trousers import trousers
from arm import arm
from boots import boot

def build():
    start=time.monotonic()
    for name,func in [('coat',lambda:(shirt(),sleeve(-1),sleeve(1))),('pants',trousers),
                      ('boots',lambda:(boot(-1),boot(1))),('hardware',arm)]:
        if len(sys.argv)>1 and name not in sys.argv[1:]:continue
        func()
        save(name)
        print(name,round(time.monotonic()-start,2),'s',OUT,flush=True)

if __name__=='__main__':build()
