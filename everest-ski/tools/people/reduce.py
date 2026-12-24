"""Vectorised independent edge contractions, per-component LOD and link tests."""
from mesh import *
def compact(v,f):
    flag=np.zeros(len(v),bool);flag[f]=1
    return v[flag],(np.cumsum(flag,dtype=np.int32)-1)[f]
def cross(a,b):
    return np.column_stack((a[:,1]*b[:,2]-a[:,2]*b[:,1],a[:,2]*b[:,0]-a[:,0]*b[:,2],a[:,0]*b[:,1]-a[:,1]*b[:,0]))
def dots(a,b):return np.einsum('ij,ij->i',a,b)
def fn(p,f):return cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
def quadric(v,f):
    p=v[:,:3]
    face=fn(p,f)
    area=np.maximum(1e-18,np.linalg.norm(face,axis=1))
    nn=face/area[:,None]
    plane=np.column_stack([nn,-dots(nn,p[f[:,0]])])
    q=plane[:,:,None]*plane[:,None,:]*area[:,None,None]**.42
    q=q.reshape(-1,16)
    return np.column_stack([np.bincount(f.ravel(),weights=np.repeat(col,3),minlength=len(v)) for col in q.T]).reshape(len(v),4,4)
def qform(q,d):
    return np.einsum('ij,ijk,ik->i',d,q,d)
def simplify(v,f,budget,lod):
    v,f=compact(v,f[v[f[:,0],12]>=lod])
    p=v[:,:3];groups=v[:,13].astype(np.int32)
    Q=quadric(v,f)
    p4=np.column_stack([p,np.ones(len(p))])
    nv=len(v);indices=np.arange(nv,dtype=np.int32)
    banned=np.zeros(nv,bool)
    while len(f)>budget:
        # oriented manifold edges appear twice
        a=f.ravel();b=f[:,[1,2,0]].ravel()
        mask=(a<b)&~banned[a]&~banned[b]
        counts=np.bincount(groups[a],minlength=groups.max()+1)
        mask&=(counts[groups[a]]>24)
        a,b=a[mask],b[mask]
        if len(a)==0:raise ValueError(('too many components',budget,len(f)))
        q=Q[a]+Q[b]
        A=p4[a];B=p4[b];d=B-A
        fa=qform(q,A);fb=qform(q,B);den=qform(q,d)
        t=clip(.5+.5*(fa-fb)/(den+1e-24),0,1)
        t=np.where(den<1e-18,.5,t)
        # small length regularizer discourages long slivers on flat sheets
        cost=(np.maximum(0,(1-t)*fa+t*fb-den*t*(1-t))+.00018*dots(d,d))*v[a,11]
        cost*=1+.18*(1-dots(v[a,3:6],v[b,3:6]))
        dc=v[a,6:9]-v[b,6:9]
        cost+=.010*dots(dc,dc)*dots(d,d)
        cost+=np.arange(len(cost))*1.e-26
        best=np.full(nv,np.inf)
        np.minimum.at(best,a,cost);np.minimum.at(best,b,cost)
        idx=np.flatnonzero((best[a]==cost)&(best[b]==cost))
        # avoid ties, as with perfectly planar caps
        order=np.full(nv,len(cost),np.int32)
        np.minimum.at(order,a[idx],idx);np.minimum.at(order,b[idx],idx)
        idx=idx[(order[a[idx]]==idx)&(order[b[idx]]==idx)]
        need=(len(f)-budget)//2
        if not len(idx):raise ValueError('no independent edges')
        limit=min(need,max(6,int(len(f)*.051)))
        if len(idx)>limit:idx=idx[np.argpartition(cost[idx],limit)[:limit]]
        a,b,t=a[idx],b[idx],t[idx,None]
        # reserve a minimum of eight triangles per closed component
        if lod or counts.min()<72:
            grp=groups[a]
            order=np.argsort(grp,kind='stable')
            ranks=np.arange(len(a))
            ranks[order]=np.arange(len(a))-np.repeat(np.cumsum(np.bincount(grp))-np.bincount(grp),np.bincount(grp))
            allowed=(counts[grp]//3-8)//2
            mask=ranks<allowed
            a,b,t=a[mask],b[mask],t[mask]
        # reject local orientation loss, degenerate remnants, duplicate links
        target=mix(p[a],p[b],t)
        clash=np.zeros(nv,bool)
        old=fn(p,f)
        for rep in range(8):
            active=~clash[a]&~clash[b]
            aa,bb=a[active],b[active]
            dest=indices.copy();dest[bb]=aa
            changed=np.zeros(nv,bool);changed[aa]=1
            g=dest[f]
            keep=(g[:,0]!=g[:,1])&(g[:,1]!=g[:,2])&(g[:,2]!=g[:,0])
            hit=keep&changed[g].any(axis=1)
            h=g[hit]
            test=p.copy();test[aa]=target[active]
            new=fn(test,h);prev=old[hit]
            bad=dots(new,prev)<=.03*np.sqrt(dots(new,new)*dots(prev,prev))+1.e-25
            before=clash.sum()
            clash[h[bad]]=True
            # every oriented edge involving a replacement must still be unique
            x=h.ravel();y=h[:,[1,2,0]].ravel()
            sel=changed[x]|changed[y]
            keys=x[sel].astype(np.int64)*nv+y[sel]
            keys.sort()
            err=keys[1:][keys[1:]==keys[:-1]]
            if len(err):
                clash[err//nv]=1;clash[err%nv]=1
            if before==clash.sum():break
        else:raise ValueError('collapse conflict')
        if not len(aa):
            banned[a]=True;continue
        if len(aa)<len(a)*.35:banned[a[~active]]=True
        p[aa]=target[active];p4[aa,:3]=p[aa]
        v[aa,3:9]=mix(v[aa,3:9],v[bb,3:9],t[active])
        v[aa,3:6]=unit(v[aa,3:6]);Q[aa]+=Q[bb]
        f=g[keep]
    return compact(v,f)
def finalize(v,f,model=None):
    if model is not None:
        v=v.copy()
        groups=v[:,13].astype(int)
        for group in ('boots','boots1','boots-1'):
            ids=np.array([part[-1]==group for part in model.parts])[groups]
            if ids.any():
                y=v[ids,1]
                v[ids,1]=y-y.min()*clip((.071-y)/max(.001,.071-y.min()),0,1)
    return finish_normals(v,f,model)
def finish_normals(v,f,model):
    p=v[:,:3].astype('f')
    n=unit(v[:,3:6])
    ref=normal(p.astype(float),f)
    n=unit(n*.74+ref*.26)
    # constrain interpolated high detail normals at tight bevels
    face=unit(fn(p,f))
    for j in range(18):
        avg=n[f].sum(1)
        bad=dots(avg,face)<.016
        if not bad.any():break
        bump=face[bad]*((.026-dots(avg[bad],face[bad]))/2.5)[:,None]
        for ids in f[bad].T:np.add.at(n,ids,bump)
        n=unit(n)
    if model is not None:
        # A tiny convex proxy is preferable to a folded strap under heavy reduction.
        groups=v[:,13].astype(int)
        g=groups[f[:,0]]
        center=np.array([part[0].mean(0) for part in model.parts])
        volume=np.bincount(g,weights=dots(fn(p,f),p[f[:,0]]-center[g]))
        bad=(dots(n[f].sum(1),face)<=0)|(dots(face,face)<.5)|(volume[g]<=1.e-16)
        if bad.any():
            vs=[];fs=[];off=0
            for j in np.unique(g[bad]):
                mask=g==j
                q=model.parts[j][0]
                local=q-q.mean(0)
                axes=np.linalg.eigh(local.T@local)[1][:,::-1]
                if np.linalg.det(axes)<0:axes[:,-1]*=-1
                block=local@axes
                c=(block.max(0)+block.min(0))/2
                r=np.maximum(np.ptp(block,0)/2,1.e-5)
                if mask.sum()>=12:
                    # two triangular sections with bevelled ends
                    u=np.array([[a,b,d] for a in [-1,1] for b,d in [(-1,-1),(1,-1),(1,1),(-1,1)]])
                    hull=arr([[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]).astype('i')
                else:
                    u=np.vstack((np.eye(3),-np.eye(3)))
                    hull=np.array([[0,1,2],[0,2,4],[0,4,5],[0,5,1],[3,2,1],[3,4,2],[3,5,4],[3,1,5]])
                b=np.repeat(v[f[mask][0,0]][None,:],len(u),axis=0)
                b[:,:3]=q.mean(0)+(c+u*r)@axes.T
                b[:,3:6]=unit(u@axes.T)
                vs.append(b);fs.append(hull+off);off+=len(u)
            v2,f2=compact(v,f[~np.isin(g,g[bad])])
            return finish_normals(np.vstack([v2,*vs]),np.vstack([f2,np.vstack(fs)+len(v2)]),None)
    return dict(P=p,N=n.astype('f'),C=clip(v[:,6:9],0,1).astype('f'),T=v[:,9].astype('B'),K=v[:,10].astype('B'),I=f.astype('I'))

