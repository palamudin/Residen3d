#!/usr/bin/env python3
"""Fair the original painted rollover without changing welded boundaries."""
import sys, json, numpy as np
from scipy.sparse import csr_matrix, diags, eye
from scipy.sparse.linalg import spsolve
from collections import defaultdict,Counter
d=json.load(open(sys.argv[1]));out={}
for group,(A,B) in d.items():
 v=[];p=[];idx={};F=[]
 for f,g in zip(A,B):
  row=[]
  for x,y in zip(f,g):
   k=tuple(round(i*10000) for i in x[:3])
   if k not in idx:idx[k]=len(v);v.append(x[:3]);p.append(y[:3])
   row.append(idx[k])
  F.append(row)
 v=np.array(v);p=np.array(p);F=np.array(F);diff=p-v
 normal=lambda p:np.cross(p[F[:,1]]-p[F[:,0]],p[F[:,2]]-p[F[:,0]])
 N=normal(v);uni=N/np.maximum(1e-14,np.linalg.norm(N,axis=1)[:,None])
 E=defaultdict(list)
 for i,f in enumerate(F):
  for u,w in zip(f,np.roll(f,-1)):
   if u!=w:E[tuple(sorted((u,w)))].append(i)
 locked=set()
 G=np.zeros((len(v),len(v)))
 for (u,w),ii in E.items():
  if len(ii)!=2 or len(ii)==2 and np.dot(*uni[ii])<.72:locked.update([u,w])
  if len(ii)==2:
   # Only spread along connected painted faces, never across the hard ridge.
   G[u,w]=G[w,u]=1/max(.012,np.linalg.norm(v[u]-v[w]))
 eligible=np.where((np.linalg.norm(diff,axis=1)>.001)&(v[:,1]>1.035)&(v[:,1]<1.38))[0]
 free=np.array(sorted(set(eligible)-locked))
 L=np.eye(len(v))-G/np.maximum(1,G.sum(axis=1)[:,None])
 C=L.T@L
 vdelta=diff.copy(); fixed=np.array(sorted(set(range(len(v)))-set(free)))
 force=.10
 vdelta[free]=np.linalg.solve(C[np.ix_(free,free)]+force*np.eye(len(free)), force*diff[free]-C[np.ix_(free,fixed)]@diff[fixed])
 corr=vdelta-diff
 # Guard small authored features and leave the door-side ridge, paint/glass seam
 # and adjacent panels alone. No blanket decimation of an assembled car.
 cl=np.linalg.norm(corr,axis=1)
 corr*=np.minimum(1,.012/np.maximum(cl,1e-9))[:,None]
 Q=p+corr
 orig=normal(v); origArea=np.linalg.norm(orig,axis=1); unit=orig/np.maximum(origArea[:,None],1e-14)
 movable=np.ones(len(v));movable[list(locked)]=0
 for it in range(200):
  dn=(normal(Q)*unit).sum(1)
  bad=np.where((origArea>1e-8)&(dn<origArea*.19))[0]
  if not len(bad):break
  for j in bad:
   ids=F[j];x,y,z=Q[ids]
   a,b=y-x,z-x;n=unit[j]
   now=np.dot(np.cross(a,b),n)
   if now>=origArea[j]*.21:continue
   d1=np.cross(b,n);d2=np.cross(n,a)
   g=np.array([-d1-d2,d1,d2])*movable[ids,None]
   den=np.sum(g*g)
   if den<1e-19:continue
   Q[ids]+=g*((origArea[j]*.24-now)/den)
 corr=Q-p
 pn,qn=normal(p),normal(Q)
 bad=np.where(((orig*qn).sum(1)<=0)&(origArea>1e-8))[0]
 assert not len(bad),(group,bad)
 assert not np.max(np.linalg.norm(corr[list(locked)],axis=1))
 def aggregate(nn):
  n=np.zeros_like(v)
  for i in range(3):np.add.at(n,F[:,i],nn)
  return n/np.maximum(1e-9,np.linalg.norm(n,axis=1)[:,None])
 pn,qn=aggregate(pn),aggregate(qn)
 for k,i in idx.items():
  if np.linalg.norm(corr[i])<.000001:continue
  out[','.join(map(str,k))]=[round(x,7) for x in [*corr[i],*(qn[i]-pn[i])]]
 print(group,'vertices',len(v),'free',len(free),'moved',sum(np.linalg.norm(corr,axis=1)>.00005),'variation L2',np.linalg.norm(L@diff),'=>',np.linalg.norm(L@(Q-v)),'maximum correction mm',max(np.linalg.norm(corr,axis=1))*1000)
json.dump(out,open(sys.argv[2],'w'),separators=(',',':'))
