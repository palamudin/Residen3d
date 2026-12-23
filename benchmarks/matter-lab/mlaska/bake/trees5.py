"""Render 64 full-sphere views per species from the exact 96^3 bough field.
Run python bake/canopy.py first. Assets are concatenated in WebGPU x-fastest order.
"""
from pathlib import Path
import numpy as np
from scipy import ndimage as nd
ROOT=Path(__file__).resolve().parents[1]
SIDE=128
SPAN=1.43
SUPER=2
def unit(v):
    return v/np.maximum(1e-8,np.linalg.norm(v,axis=-1,keepdims=True))
def frame(i,j):
    x,z=(2*np.array([i,j])+1)/8-1
    y=1-abs(x)-abs(z)
    if y<0:
        x,z=np.copysign(1-abs(z),x),np.copysign(1-abs(x),z)
    ray=unit(np.array([x,y,z]))
    right=unit(np.array([z,0.,-x]))
    top=np.cross(ray,right)
    return np.array([right,top,ray],np.float32)
def reduce(a):
    return .25*(a[...,::2,::2,:]+a[...,1::2,::2,:]+a[...,::2,1::2,:]+a[...,1::2,1::2,:])
def render(points,normals,basis):
    # Orthographic depth from the frontmost projected microcell. At 2x, a voxel
    # spans 1.86 subpixels. A cross splat fills the spaces between their centres.
    N=SIDE*SUPER
    xyz=np.einsum('ij,kj->ki',basis,points)
    xy=np.clip(np.floor((xyz[:,:2]/SPAN+.5)*N),0,N-1).astype(np.int32)
    ix=xy[:,0]+N*xy[:,1]
    depth=np.full((N*N,),-1.,np.float32)
    np.maximum.at(depth,ix,xyz[:,2])
    depth=nd.maximum_filter(depth.reshape(N,N),footprint=nd.generate_binary_structure(2,1))
    valid=depth>-.95
    y,x=np.where(valid)
    dz=depth[y,x]
    uvz=np.column_stack([((x+.5)/N-.5)*SPAN,((y+.5)/N-.5)*SPAN,dz]).astype(np.float32)
    loc=np.einsum('ji,kj->ki',basis,uvz)*96+47.5
    ids=np.clip(np.rint(loc),0,95).astype(np.int32)
    n=normals[ids[:,2],ids[:,1],ids[:,0]]
    flat=np.einsum('ij,kj->ki',basis,n)
    # 2-channel tangent normal faces the observer. Vertex axes restore it.
    flat[:,2]=abs(flat[:,2])+.12
    dst=np.zeros((N,N,4),np.float32)
    dst[y,x,:2]=.5+.5*unit(flat)[:,:2]
    dst[y,x,2]=.5+dz/SPAN
    dst[y,x,3]=1.
    return reduce(dst)
def bake():
    field=np.fromfile(ROOT/'work/sprays',np.uint8).reshape(4,96,96,96)
    views=[]
    with open(ROOT/'assets/arbor','wb') as output:
        for species,raw in enumerate(field):
            dist=(raw.astype(np.float32)-128)*.125
            occupied=dist<0
            # The GI volume stores a flared support around each growing shoot.
            # Open sub-gaps in that hull and carry through the actual terminal
            # needles and leaf tips. Preserve a connected woody core.
            rng=np.random.default_rng(1000+species)
            hull=nd.gaussian_filter(occupied.astype('f'),.96)
            lamina=nd.gaussian_filter(rng.standard_normal(hull.shape).astype('f'),(.39,.62,.41))
            occupied &= (dist<-.84) | (hull<.194) | (lamina>.67)
            dist=nd.distance_transform_edt(~occupied)-nd.distance_transform_edt(occupied)
            dist-=np.sign(dist)*.5
            raw=np.clip(np.rint(128+8*dist),0,255).astype(np.uint8)
            local=np.argwhere(occupied)[:,::-1]
            points=(local.astype(np.float32)+.5)/96-.5
            assert np.max(np.linalg.norm(points,axis=1))<SPAN*.5
            density=nd.gaussian_filter(occupied.astype('f'),2.8)
            shape=nd.gaussian_filter(dist,1.03)-density*8.
            # Prefer leaf normals within the tuft and a coarser wrap at the rim.
            fine=unit(np.stack(np.gradient(shape),-1)[...,::-1])
            coarse=unit(np.stack(np.gradient(-nd.gaussian_filter(density,2.77)),-1)[...,::-1])
            # Variance on the local leaf normal remains attached to the moving
            # volume and the same normal field is projected into every view.
            rake=rng.standard_normal(fine.shape).astype('f')
            norm=unit(fine+.44*coarse+.886*rake)
            norm=np.rint(31*(norm*.5+.5))/31*2-1
            vox=np.zeros((96,96,96,4),np.uint8)
            vox[...,0]=raw
            near=dist<2.75
            vox[near,1:]=np.rint(127.5+127.5*norm[near]).astype(np.uint8)
            vox.tofile(output)
            frames=np.stack([render(points,norm,frame(x,y)) for y in range(8) for x in range(8)])
            views.append(frames)
            cover=frames[...,3].mean(axis=(1,2))
            print('species',species,'views',len(frames),'cover',float(min(cover)),float(max(cover)))
            assert min(cover)>.102 and max(cover)<.52
            assert len(set(f.tobytes() for f in frames))==64
    # Premultiplied coverage protects depth and normals at sparse silhouettes.
    out=np.concatenate(views)
    with open(ROOT/'assets/boughs','wb') as fp:
        while True:
            np.clip(np.rint(out*255),0,255).astype(np.uint8).tofile(fp)
            if out.shape[1]==1:break
            out=reduce(out)
    assert (ROOT/'assets/boughs').stat().st_size==4*256*sum((128>>i)**2 for i in range(8))
if __name__=='__main__':bake()
