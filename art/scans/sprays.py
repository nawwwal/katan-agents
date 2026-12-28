import json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import gltf,render

WORK='/private/tmp/claude-502/s/807837126536/scratchpad/haven'
rng=np.random.default_rng(7)
assets={}

def load(asset,node):
    if asset not in assets:
        assets[asset]=gltf.Asset(asset)
    return assets[asset].load(node)

def turn(mesh,angle,move=(0,0,0),scale=1.0):
    c,s=np.cos(angle),np.sin(angle)
    R=np.array([[c,-s,0],[s,c,0],[0,0,1]],np.float32)
    mesh.p=(mesh.p@R.T)*scale+np.array(move,np.float32)
    mesh.n=mesh.n@R.T
    return mesh

def join(meshes):
    base=0
    tris=[]
    for m in meshes:
        tris.append(m.tri+base)
        base+=len(m.p)
    cat=lambda k:np.concatenate([getattr(m,k) for m in meshes])
    return gltf.Mesh(cat('p'),cat('n'),cat('uv'),np.concatenate(tris),cat('mat'),meshes[0].materials)

def clump(asset,node,radius,pick):
    mesh=load(asset,node)
    ids=mesh.islands()
    cen=np.zeros((ids.max()+1,3))
    count=np.zeros(ids.max()+1)
    np.add.at(cen,ids,mesh.p[mesh.tri].mean(1))
    np.add.at(count,ids,1)
    cen/=count[:,None]
    leaf=np.zeros(len(cen),bool)
    leaf[ids]=mesh.leafmask()
    q=cen[leaf]
    lo,hi=q.min(0),q.max(0)
    target=lo+(hi-lo)*np.array(pick)
    near=q[np.linalg.norm(q-target,axis=1)<radius]
    for _ in range(4):
        target=near.mean(0)
        near=q[np.linalg.norm(q-target,axis=1)<radius]
    d=(cen-target)/radius
    d[:,1]*=0.8
    r=np.linalg.norm(d,axis=1)
    direction=d/np.maximum(r[:,None],1e-6)
    ragged=1.0+0.16*np.sin(direction@np.array([7.0,3.0,11.0]))+0.12*np.sin(direction@np.array([-5.0,13.0,6.0]))
    keep=r<ragged*(0.85+0.3*rng.random(len(r)))
    keep&=leaf|(r<0.6)
    return mesh.keep(keep[ids])

def dense(mesh,copies,spread,squash=1.0):
    mid=np.median(mesh.p[mesh.tri].mean(1),axis=0)
    out=[]
    for k in range(copies):
        a=6.283*k/copies+0.4*rng.random()
        c,s=np.cos(a if k else 0),np.sin(a if k else 0)
        R=np.array([[c,0,-s],[0,1,0],[s,0,c]],np.float32)
        move=np.array([np.cos(a),0.1,np.sin(a)*squash],np.float32)*spread*(1 if k else 0)
        part=mesh if k==0 else mesh.keep(mesh.leafmask())
        out.append(gltf.Mesh((part.p-mid)@R.T+move,part.n@R.T,part.uv,part.tri,part.mat,part.materials))
    return join(out)

def foliage(mesh):
    return mesh.keep(mesh.leafmask())

def unstick(mesh):
    import bpy
    im=bpy.data.images.load(next(m['tex'] for m in mesh.materials if m['tex']),check_existing=True)
    w,h=im.size
    px=np.empty(w*h*4,np.float32)
    im.pixels.foreach_get(px)
    px=px.reshape(h,w,4)
    uv=mesh.uv[mesh.tri].mean(1)%1
    c=px[((1-uv[:,1])*h).astype(int)%h,(uv[:,0]*w).astype(int)%w,:3]
    sat=(c.max(1)-c.min(1))/np.maximum(c.max(1),1e-3)
    ids=mesh.islands()
    mean=np.bincount(ids,sat)/np.bincount(ids)
    return mesh.keep(mean[ids]>0.42)

def fir_branch(height,azimuth):
    mesh=load('fir_tree_01','fir_tree_01_a_LOD0')
    cen=mesh.p[mesh.tri].mean(1)
    top=cen[:,2].max()
    radius=np.hypot(cen[:,0],cen[:,1])
    angle=np.arctan2(cen[:,1],cen[:,0])
    da=np.angle(np.exp(1j*(angle-azimuth)))
    band=(np.abs(cen[:,2]-height*top)<0.55)&(np.abs(da)<0.42)
    far=np.percentile(radius[band],99.5)
    keep=band&(radius>far-1.6)&(np.abs(da)*radius<0.55*np.clip((far-radius)/0.9+0.25,0,1))
    mesh=mesh.keep(keep)
    out=np.array([np.cos(azimuth),np.sin(azimuth),0],np.float32)
    side=np.array([np.sin(azimuth),-np.cos(azimuth),0],np.float32)
    R=np.stack([side,np.array([0,0,-1],np.float32),out])
    mesh.p=mesh.p@R.T
    mesh.n=mesh.n@R.T
    return mesh

def grass(parts):
    out=[]
    for name,dx,dy,a,s in parts:
        m=load('grass_medium_01','grass_medium_01_%s_LOD0'%name)
        out.append(turn(m,a,(dx,dy,0),s))
    return join(out)

def bermuda():
    names=['medium_a','medium_b','medium_c','medium_d','medium_e','medium_f','seedling_a','seedling_b','seedling_c','seedling_d','small_e','small_f','single_a','single_b']
    out=[]
    for i in range(46):
        m=load('grass_bermuda_01','grass_bermuda_01_'+names[i%len(names)])
        r=0.07*np.sqrt(rng.random())
        a=rng.random()*6.283
        out.append(turn(m,rng.random()*6.283,(r*np.cos(a),r*np.sin(a),0),0.75+0.5*rng.random()))
    return join(out)

def group(asset,parts):
    return join([turn(load(asset,n),a,(dx,dy,0),s) for n,dx,dy,a,s in parts])

CELLS=[
 lambda:dense(clump('tree_small_02','tree_small_02_LOD0',0.52,(0.78,0.3,0.55)),3,0.17),
 lambda:clump('island_tree_01','island_tree_01_LOD0',0.55,(0.8,0.35,0.6)),
 lambda:dense(clump('searsia_lucida','searsia_lucida_a_LOD0',0.56,(0.5,0.45,0.72)),5,0.2),
 lambda:dense(unstick(foliage(clump('didelta_spinosa','didelta_spinosa_large_LOD0',0.6,(0.5,0.45,0.68)))),5,0.22),
 lambda:fir_branch(0.68,-2.2),
 lambda:fir_branch(0.68,0.4),
 lambda:group('othonna_cerarioides',[('othonna_cerarioides_c',0,0,0,1),('othonna_cerarioides_d',-0.4,-0.1,2,1),('othonna_cerarioides_e',0.42,-0.15,1,1),('othonna_cerarioides_g',0.15,-0.45,3,1.2),('othonna_cerarioides_f',-0.2,-0.4,4,1.1)]),
 lambda:load('nettle_plant','nettle_plant_tall_a_LOD0'),
 lambda:grass([('large_a',0,0,0,1),('mid_a',0.08,-0.04,2,1),('tall_a',0,0.02,1,0.9),('mid_b',-0.09,-0.02,4,1)]),
 lambda:grass([('tall_a',-0.04,0,0.5,1),('tall_b',0.05,0.01,2,1),('tall_c',0,-0.04,4,1.1),('mid_c',0.03,-0.06,1,1),('small_a',-0.08,-0.05,0,1)]),
 lambda:grass([('large_c',0,0,0,1),('large_b',0.07,0.04,2.5,0.9),('tall_c',-0.05,0,1,1),('mid_a',-0.1,-0.03,5,1)]),
 lambda:grass([('large_b',0,0,1,1),('tall_b',0.03,0,3,0.9),('mid_a',0.09,-0.03,0,1),('mid_b',-0.09,-0.03,2,1),('tall_a',-0.03,0.03,4,0.75)]),
 bermuda,
 lambda:group('celandine_01',[('celandine_01_c_LOD0',0,0,0,1),('celandine_01_d_LOD0',0.13,-0.03,1,1),('celandine_01_b_LOD0',-0.14,-0.03,2,0.8),('celandine_01_c_LOD0',0.07,-0.1,2.6,1.15),('celandine_01_d_LOD0',-0.06,-0.08,4,1.1),('celandine_01_a_LOD0',0.02,-0.14,1.3,0.9),('celandine_01_e_LOD0',-0.16,-0.1,5,0.9)]),
 lambda:load('dandelion_01','dandelion_01_a_LOD0'),
 lambda:group('periwinkle_plant',[('periwinkle_plant_01_LOD0',0,0,0,1),('periwinkle_plant_03_LOD0',0.12,-0.05,1,0.9),('periwinkle_plant_04_LOD0',-0.13,-0.04,2,1)]),
]

def main():
    only=[int(a) for a in sys.argv[sys.argv.index('--')+1:]] or list(range(16))
    scene=render.setup()
    os.makedirs(os.path.join(WORK,'cells'),exist_ok=True)
    for i,make in enumerate(CELLS):
        if i not in only:
            continue
        rng.bit_generator.state=np.random.default_rng(100+i).bit_generator.state
        mesh=make()
        p=mesh.p
        right=np.array([1,0,0],np.float32)
        up=np.array([0,0,1],np.float32)
        x,z=p@right,p@up
        x0,x1=float(x.min()),float(x.max())
        z0,z1=float(z.min()),float(z.max())
        if i>=8 or i==7:
            z0=max(z0,0.0)
        size=max(x1-x0,z1-z0)*512/(512-2*13)
        cx=(x0+x1)/2
        cz=z0+size*(0.5-13/512) if i>=8 else (z0+z1)/2
        cy=float(p[:,1].mean())
        ao=gltf.occlusion(mesh,size/70)
        out,_=gltf.outward(mesh)
        ob=render.build('s%d'%i,mesh,ao,out)
        render.shoot(scene,[ob],np.array([cx,cy,cz]),right,up,size,512,os.path.join(WORK,'cells','spray%d'%i))
        ob[0].hide_render=True
        json.dump({'cell':i,'size':round(float(size),3)},open(os.path.join(WORK,'cells','spray%d.json'%i),'w'))
        print('CELL',i,len(mesh.tri),size,flush=True)

main()
