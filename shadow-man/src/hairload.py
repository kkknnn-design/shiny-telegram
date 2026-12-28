import os
import numpy as np
import blib as B

OUT = os.environ.get("OUT", "/tmp/shadow-man")


def load(grey=0.10, scalp=True):
    d = np.load(os.environ.get("HAIRNPZ", f"{OUT}/hair.npz"))
    blk = B.mat_scalp_hair("黑发")
    if scalp:
        B.hair("头发", d["hP"], d["hR"], blk)
        if "yP" in d:
            B.hair("碎发", d["yP"], d["yR"], blk)
    if "vP" in d:
        B.hair("绒毛", d["vP"], d["vR"], B.mat_hair("绒毛", 0.30, 0.25, 0.34, 0.45))
    fine = B.mat_black_hair("眉睫", (4.4, 4.8, 5.4), 0.35, 0.5)
    B.hair("眉", d["bP"], d["bR"], fine)
    B.hair("睫毛", d["lP"], d["lR"], B.mat_black_hair("睫毛", (4, 4.6, 5.4), 0.35, 0.5))
    if "sP" not in d:
        return
    g = d["sr"] < grey
    B.hair("胡茬", d["sP"][~g], d["sR"][~g], fine)
    if g.any():
        B.hair("胡茬灰", d["sP"][g], d["sR"][g], B.mat_hair("灰须", 0.22, 0.1, 0.35, 0.5))
