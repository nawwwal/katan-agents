import json,os,struct,subprocess
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import gltf
from common import *

HERE=os.path.dirname(os.path.abspath(__file__))
BLENDER='/Applications/Blender.app/Contents/MacOS/Blender'
TREES=[('island_tree_01','island_tree_01_LOD0',0),('tree_small_02','tree_small_02_LOD0',1),('fir_tree_01','fir_tree_01_a_LOD0',3)]
CELL=1024
MAXQUADS=5500
MAXWOOD=4990

textures={}
def texture(path,size=None):
    key=(path,size)
    if key not in textures:
        im=Image.open(path).convert('RGB')
        if size:
            im=im.resize((size,size),Image.LANCZOS)
        textures[key]=np.asarray(im)
    return textures[key]

def sample(tex,uv):
    h,w=tex.shape[:2]
    x=((uv[:,0]%1)*w).astype(int)%w
    y=((uv[:,1]%1)*h).astype(int)%h
    return tex[y,x]

def wood(mesh,ao,name):
    m=mesh.keep(~mesh.leafmask())
    _,first,inv=np.unique(np.rint(m.p*2000).astype(np.int64),axis=0,return_index=True,return_inverse=True)
    inv=inv.ravel()
    welded=gltf.Mesh(m.p[first],m.n[first],m.uv[first],inv[m.tri],m.mat,m.materials)
    ids=welded.islands()
    area=np.bincount(ids,welded.areas())
    order=np.argsort(area)[::-1]
    share=np.cumsum(area[order])/area.sum()
    count=max(1,min(int(np.searchsorted(share,0.9))+1,220))
    keep=np.zeros(len(area),bool)
    keep[order[:count]]=True
    big=welded.keep(keep[ids])
    src=os.path.join(WORK,name+'-wood.npz')
    dst=os.path.join(WORK,name+'-wood-low.npz')
    np.savez(src,p=big.p,tri=big.tri)
    limit=MAXWOOD
    while True:
        subprocess.run([BLENDER,'-b','-P',os.path.join(HERE,'decimate.py'),'--',src,dst,str(limit)],check=True,stdout=subprocess.DEVNULL)
        d=np.load(dst)
        if len(d['tri'])<=5000 or limit<2500:
            break
        limit=int(limit*0.85)
    col=np.zeros((len(m.p),3),np.float32)
    for i,info in enumerate(m.materials):
        verts=np.unique(m.tri[m.mat==i])
        if len(verts) and not info['leaf']:
            col[verts]=sample(texture(info['tex'],128),m.uv[verts])
    _,near=cKDTree(m.p).query(d['p'])
    occ=np.zeros(len(mesh.p),np.float32)
    leafless=mesh.keep(~mesh.leafmask())
    _,near2=cKDTree(leafless.p).query(d['p'])
    used=np.zeros(len(mesh.p),bool)
    used[mesh.tri[~mesh.leafmask()]]=True
    occ=ao[used][near2]
    return d['p'],d['n'],d['tri'],col[near],occ,count,len(area)

def cards(mesh,ao,rng):
    m=mesh.keep(mesh.leafmask())
    used=np.zeros(len(mesh.p),bool)
    used[mesh.tri[mesh.leafmask()]]=True
    a=ao[used]
    ids=m.islands()
    n=ids.max()+1
    vid=np.zeros(len(m.p),int)
    vid[m.tri.ravel()]=np.repeat(ids,3)
    count=np.bincount(vid,minlength=n)
    mean=lambda v:np.stack([np.bincount(vid,v[:,k],n) for k in range(v.shape[1])],1)/count[:,None]
    c=mean(m.p.astype(np.float64))
    uvc=mean(m.uv.astype(np.float64))
    normal=mean(m.n.astype(np.float64))
    occ=np.bincount(vid,a,n)/count
    area=np.bincount(ids,m.areas(),n)
    return m,vid,n,c,uvc,normal,occ,area,count

def broadleaf(mesh,ao,rng):
    m,vid,n,c,uvc,normal,occ,area,count=cards(mesh,ao,rng)
    du=m.uv-uvc[vid]
    dp=m.p-c[vid]
    S=np.zeros((n,2,2))
    B=np.zeros((n,3,2))
    for i in range(2):
        for j in range(2):
            S[:,i,j]=np.bincount(vid,du[:,i]*du[:,j],n)
        for k in range(3):
            B[:,k,i]=np.bincount(vid,dp[:,k]*du[:,i],n)
    ridge=(S[:,0,0]+S[:,1,1])*1e-4+1e-12
    S[:,0,0]+=ridge
    S[:,1,1]+=ridge
    A=B@np.linalg.inv(S)
    lo=np.full((n,2),1e9)
    hi=-lo
    for k in range(2):
        np.minimum.at(lo[:,k],vid,m.uv[:,k])
        np.maximum.at(hi[:,k],vid,m.uv[:,k])
    wrap=np.floor((lo+hi)/2)
    corners=np.stack([np.stack([lo[:,0],lo[:,1]],1),np.stack([hi[:,0],lo[:,1]],1),np.stack([hi[:,0],hi[:,1]],1),np.stack([lo[:,0],hi[:,1]],1)],1)
    pos=c[:,None]+np.einsum('nij,nkj->nki',A,corners-uvc[:,None])
    e1,e2=pos[:,1]-pos[:,0],pos[:,3]-pos[:,0]
    qa=np.linalg.norm(np.cross(e1,e2),axis=1)
    side=np.maximum(np.linalg.norm(e1,axis=1),np.linalg.norm(e2,axis=1))
    ext=np.zeros((n,3))
    np.maximum.at(ext,vid,np.abs(dp))
    diag=np.linalg.norm(ext,axis=1)*2
    good=np.flatnonzero((qa>1e-6)&(side<diag*2.2))
    chosen=rng.choice(good,min(MAXQUADS,len(good)),replace=False)
    s=np.sqrt(qa[good].sum()/qa[chosen].sum())
    quads=c[chosen][:,None]+(pos[chosen]-c[chosen][:,None])*s
    uv=np.clip(corners[chosen]-wrap[chosen][:,None],0,1)
    return quads,uv,c[chosen],normal[chosen],occ[chosen],s,n

def sprites(alpha):
    small=np.asarray(Image.open(alpha).convert('L').resize((CELL,CELL),Image.LANCZOS))
    lab,k=ndimage.label(ndimage.binary_dilation(small>100,iterations=3))
    out=[]
    for i,s in enumerate(ndimage.find_objects(lab)):
        y,x=s
        w,h=x.stop-x.start,y.stop-y.start
        if x.start>CELL*0.2 and y.stop<CELL*0.86 and 70<w<CELL*0.4 and 90<h<CELL*0.5:
            fill=(small[s][lab[s]==i+1]>127).sum()/(w*h)
            out.append((x.start/CELL,y.start/CELL,x.stop/CELL,y.stop/CELL,fill,w/h))
    return out

def fir(mesh,ao,rng,alpha):
    m,vid,n,c,uvc,normal,occ,area,count=cards(mesh,ao,rng)
    sp=sprites(alpha)
    a=np.asarray(Image.open(alpha).convert('L'))
    needle=(sample(np.repeat(a[...,None],3,2),uvc)[:,0]/255).mean()
    cover=area.sum()*needle
    chosen=rng.choice(n,MAXQUADS,replace=False)
    which=rng.integers(len(sp),size=MAXQUADS)
    rect=np.array(sp)[which]
    size=rng.uniform(0.8,1.2,MAXQUADS)
    unit=(size**2*rect[:,5]*rect[:,4]).sum()
    h=min(np.sqrt(cover/unit),0.95)
    hs=h*size
    ws=hs*rect[:,5]
    cen=c[chosen]
    trunk=c[:,:2].mean(0)
    radial=np.zeros((MAXQUADS,3))
    radial[:,:2]=cen[:,:2]-trunk
    radial/=np.maximum(np.linalg.norm(radial,axis=1,keepdims=True),1e-6)
    yaw=rng.uniform(-0.6,0.6,MAXQUADS)
    cy,sy=np.cos(yaw),np.sin(yaw)
    axis=np.stack([radial[:,0]*cy-radial[:,1]*sy,radial[:,0]*sy+radial[:,1]*cy,-rng.uniform(0,0.45,MAXQUADS)],1)
    axis/=np.linalg.norm(axis,axis=1,keepdims=True)
    side=np.cross(axis,np.array([0,0,1.0]))
    side/=np.linalg.norm(side,axis=1,keepdims=True)
    lift=np.cross(side,axis)
    roll=rng.uniform(-0.9,0.9,MAXQUADS)
    side=side*np.cos(roll)[:,None]+lift*np.sin(roll)[:,None]
    X=side*(ws/2)[:,None]
    Y=axis*(hs/2)[:,None]
    quads=np.stack([cen-X+Y,cen+X+Y,cen+X-Y,cen-X-Y],1)
    r=rect
    uv=np.stack([r[:,[0,1]],r[:,[2,1]],r[:,[2,3]],r[:,[0,3]]],1)
    nor=np.cross(side,axis)
    return quads,uv,cen,nor,occ[chosen],h,len(sp)

def main():
    atlas=np.zeros((CELL,CELL*3,4),np.uint8)
    meta=[]
    for slot,(asset,node,row) in enumerate(TREES):
        rng=np.random.default_rng(11+slot)
        info=json.load(open(os.path.join(WORK,'cells','tree%d.json'%row)))
        mesh=gltf.Asset(asset).load(node)
        axis=np.array(info['axis'],np.float32)
        mesh.p=mesh.p-axis
        mesh=mesh.keep(mesh.p[mesh.tri,2].max(1)>-0.005)
        leafmat=mesh.materials[int(np.bincount(mesh.mat[mesh.leafmask()]).argmax())]
        if asset=='fir_tree_01':
            z=mesh.p[mesh.tri][:,:,2].max(1)
            mesh=mesh.keep(mesh.leafmask()|(z>0.5)|(np.linalg.norm(mesh.p[mesh.tri].mean(1)[:,:2]+axis[:2],axis=1)<0.4))
        ao=gltf.occlusion(mesh,float(mesh.p[:,2].max())/90)
        out,_=gltf.outward(mesh)
        used=np.zeros(len(mesh.p),bool)
        used[mesh.tri[mesh.leafmask()]]=True
        lp=mesh.p[used]
        lo,hi=np.percentile(lp,[2,98],axis=0)
        centre=(lo+hi)/2
        wp,wn,wt,wc,wa,kept,total=wood(mesh,ao,asset)
        if asset=='fir_tree_01':
            quads,uv,qc,qn,qa,scale,extra=fir(mesh,ao,rng,leafmat['alpha'])
        else:
            quads,uv,qc,qn,qa,scale,extra=broadleaf(mesh,ao,rng)
        nq=len(quads)
        outdir=qc-centre
        outdir/=np.maximum(np.linalg.norm(outdir,axis=1,keepdims=True),1e-9)
        real=qn/np.maximum(np.linalg.norm(qn,axis=1,keepdims=True),1e-9)
        real*=np.where((real*outdir).sum(1)<0,-1,1)[:,None]
        vout=quads-centre
        vout/=np.maximum(np.linalg.norm(vout,axis=2,keepdims=True),1e-9)
        ln=0.6*vout+0.4*real[:,None]
        ln/=np.maximum(np.linalg.norm(ln,axis=2,keepdims=True),1e-9)
        face=np.cross(quads[:,1]-quads[:,0],quads[:,3]-quads[:,0])
        flip=(face*real).sum(1)<0
        order=np.where(flip[:,None],np.array([0,2,1,0,3,2]),np.array([0,1,2,0,2,3]))
        nw=len(wp)
        qidx=(order+np.arange(nq)[:,None]*4+nw).ravel()
        idx=np.concatenate([wt.ravel(),qidx]).astype(np.uint32)
        pos=np.concatenate([wp,quads.reshape(-1,3)])
        nor=np.concatenate([wn,ln.reshape(-1,3)])
        occl=np.concatenate([wa,np.repeat(qa,4)])
        uva=uv.reshape(-1,2).copy()
        uva[:,0]=(slot+uva[:,0])/3
        v=np.zeros(len(pos),np.dtype([('p','<i2',3),('part','<i2'),('n','i1',3),('ao','u1'),('uv','<u2',2),('c','u1',4)]))
        yup=lambda q:np.stack([q[:,0],q[:,2],-q[:,1]],1)
        scalem=float(np.abs(pos).max())
        v['p']=np.rint(yup(pos)/scalem*32767)
        v['part'][nw:]=1
        v['n']=np.rint(np.clip(yup(nor),-1,1)*127)
        v['ao']=np.rint(np.clip(occl,0,1)*255)
        v['uv'][nw:]=np.rint(np.clip(uva,0,1)*65535)
        v['c']=255
        v['c'][:nw,:3]=np.clip(np.rint(wc),0,255)
        with open(os.path.join(OUT,'near-%s.bin'%asset),'wb') as f:
            f.write(struct.pack('<4If',0x4b41544e,len(v),len(idx),0,scalem))
            f.write(v.tobytes())
            f.write(idx.astype('<u4').tobytes())
        rgb=texture(leafmat['tex'],CELL).astype(np.float32)/255
        al=np.asarray(Image.open(leafmat['alpha']).convert('L').resize((CELL,CELL),Image.LANCZOS),np.float32)/255
        al[(al<0.02)|(rgb.max(2)<0.07)]=0
        cell=atlas[:,slot*CELL:(slot+1)*CELL]
        cell[...,:3]=np.rint(bleed(rgb,al)*255)
        cell[...,3]=np.rint(al*255)
        meta.append({'name':asset,'file':'near-%s.bin'%asset,'slot':slot,'woodTriangles':len(wt),'leafQuads':nq,'vertices':len(v),
                     'positionScale':round(scalem,4),'height':round(float(pos[:,2].max()),3)})
        print(meta[-1],'wood islands',kept,total,'leaf scale',scale,extra,flush=True)
    webp(atlas,'near',84)
    Image.alpha_composite(Image.new('RGBA',(CELL*3,CELL),(128,128,128,255)),Image.fromarray(atlas)).convert('RGB').resize((1536,512)).save(os.path.join(WORK,'near_preview.jpg'))
    merge('near',{'atlas':'near.webp','cells':3,'cellPx':CELL,'vTop':0,'aoWhiteIsOpen':True,'list':meta})

main()
