import os, sys, time
import numpy as np
import sculpt
OUT = os.environ["OUT"]
t = time.time()
c = sculpt.load("cowl")
v, n, q = c.mesh((-250, -300, -190), (250, -100, 150), float(sys.argv[1]) if len(sys.argv) > 1 else 1.6, 2)
np.savez(f"{OUT}/cowl.npz", v=v, q=q)
print("cowl", len(v), round(time.time() - t, 1), "s")
