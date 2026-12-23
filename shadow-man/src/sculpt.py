"""编译并调用 C++ 雕刻内核。"""
import ctypes, hashlib, os, subprocess
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get("SCULPT_CACHE", "/tmp/sculpt-cache")


def load(name, defines=()):
    os.makedirs(CACHE, exist_ok=True)
    src = os.path.join(HERE, name + ".cpp")
    h = hashlib.sha1()
    for f in sorted(os.listdir(HERE)):
        if f.endswith((".h",)) or f == name + ".cpp":
            h.update(open(os.path.join(HERE, f), "rb").read())
    h.update(repr(defines).encode())
    so = os.path.join(CACHE, f"{name}-{h.hexdigest()[:12]}.so")
    if not os.path.exists(so):
        cmd = ["g++", "-O3", "-march=native", "-ffast-math", "-fno-finite-math-only", "-fopenmp", "-std=c++17", "-shared", "-fPIC",
               *[f"-D{d}" for d in defines], src, "-o", so]
        subprocess.run(cmd, check=True)
    lib = ctypes.CDLL(so)
    lib.s_init()
    return Sculpt(lib)


class Sculpt:
    def __init__(self, lib):
        self.lib = lib

    @staticmethod
    def _fp(a):
        return a.ctypes.data_as(ctypes.POINTER(ctypes.c_float))

    def eval(self, p):
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty(len(p), np.float32)
        self.lib.s_eval(self._fp(p), ctypes.c_long(len(p)), self._fp(o))
        return o

    def grad(self, p, e=0.2):
        p = np.ascontiguousarray(p, np.float32).reshape(-1, 3)
        o = np.empty_like(p)
        self.lib.s_grad(self._fp(p), ctypes.c_long(len(p)), ctypes.c_float(e), self._fp(o))
        return o

    def mesh(self, lo, hi, h, relax=3):
        b = np.array([*lo, *hi], np.float32)
        nv, nq = ctypes.c_long(), ctypes.c_long()
        self.lib.s_extract(self._fp(b), ctypes.c_float(h), ctypes.c_int(relax), ctypes.byref(nv), ctypes.byref(nq))
        v = np.empty((nv.value, 3), np.float32)
        n = np.empty((nv.value, 3), np.float32)
        q = np.empty((nq.value, 4), np.int32)
        self.lib.s_copy(self._fp(v), self._fp(n), q.ctypes.data_as(ctypes.POINTER(ctypes.c_int)))
        return v, n, q

    def project(self, p, steps=6, e=0.2, maxstep=2.0):
        p = np.array(p, np.float32).reshape(-1, 3)
        for _ in range(steps):
            d = self.eval(p)
            g = self.grad(p, e)
            g2 = np.maximum((g * g).sum(1), 0.05)
            s = g * (d / g2)[:, None]
            l = np.linalg.norm(s, axis=1)
            s *= np.minimum(1, maxstep / np.maximum(l, 1e-9))[:, None]
            p -= s
        return p

    def ray(self, o, d, tmax=400.0, steps=200, eps=0.01):
        """从 o 沿 d 步进到曲面，返回命中点与命中标记。"""
        o = np.array(o, np.float32).reshape(-1, 3)
        d = np.broadcast_to(np.array(d, np.float32), o.shape).copy()
        t = np.zeros(len(o), np.float32)
        hit = np.zeros(len(o), bool)
        for _ in range(steps):
            f = self.eval(o + d * t[:, None])
            hit |= np.abs(f) < eps
            t = np.where(hit, t, t + np.clip(f * 0.6, -2, 8))
            if (hit | (t > tmax)).all():
                break
        return o + d * t[:, None], hit & (t < tmax)
