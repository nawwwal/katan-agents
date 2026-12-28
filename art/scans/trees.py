import json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import gltf,render

WORK='/private/tmp/claude-502/s/807837126536/scratchpad/haven'
ROWS=[('island_tree_01','island_tree_01_LOD0'),('tree_small_02','tree_small_02_LOD0'),('jacaranda_tree','jacaranda_tree_LOD0'),
      ('fir_tree_01','fir_tree_01_a_LOD0'),('fir_tree_01','fir_tree_01_b_LOD0'),('fir_sapling_medium','fir_sapling_medium_a_LOD0'),
      ('othonna_cerarioides','othonna_cerarioides_a'),('searsia_lucida','searsia_lucida_a_LOD0')]

def view(az,el):
    a,e=np.radians(az),np.radians(el)
    right=np.array([np.cos(a),np.sin(a),0])
    up=np.array([-np.sin(a)*np.sin(e),np.cos(a)*np.sin(e),np.cos(e)])
    return right,up

def trim(mesh,asset):
    leaf=mesh.leafmask()
    wood=mesh.p[mesh.tri[~leaf]] if (~leaf).any() else None
    if wood is None:
        return mesh
    height=mesh.p[:,2].max()
    ids=mesh.islands()
    drop=np.zeros(ids.max()+1,bool)
    z=mesh.p[mesh.tri][:,:,2]
    top=np.full(len(drop),-1e9)
    np.maximum.at(top,ids,z.max(1))
    low={'fir_tree_01':0.035,'fir_sapling_medium':0.03,'island_tree_01':0.07}.get(asset,0.0)
    drop=top<height*low
    return mesh.keep(~drop[ids])

def main():
    only=[int(a) for a in sys.argv[sys.argv.index('--')+1:]]
    os.makedirs(os.path.join(WORK,'cells'),exist_ok=True)
    for row,(asset,node) in enumerate(ROWS):
        if row not in only:
            continue
        scene=render.setup()
        render.cache.clear()
        mesh=trim(gltf.Asset(asset).load(node),asset)
        p=mesh.p
        used=p
        axis=(used.min(0)+used.max(0))/2
        axis[2]=0
        q=(p-axis).astype(np.float32)
        wood=mesh.tri[~mesh.leafmask()]
        ground=float(np.percentile(q[wood.ravel(),2],0.5))
        q[:,2]-=max(ground,0.0)
        mesh.p=q
        mesh=mesh.keep(q[mesh.tri,2].max(1)>-0.005)
        q=mesh.p
        height=float(q[:,2].max())
        ao=gltf.occlusion(mesh,height/90)
        out,_=gltf.outward(mesh)
        size=0
        low=0
        for k in range(8):
            r,u=view(k*45,12)
            x,y=q@r.astype(np.float32),q@u.astype(np.float32)
            size=max(size,2*np.abs(x).max()/0.96,y.max()/0.95)
            low=min(low,float(np.percentile(y,0.05)))
        print('fit',size,-low/0.038,ground,flush=True)
        size=min(max(size,-low/0.038),size*1.15)
        size=float(size)
        ob=render.build('t%d'%row,mesh,ao,out)
        for k in range(8):
            r,u=view(k*45,12)
            render.shoot(scene,[ob],u*size*0.46,r,u,size,384,os.path.join(WORK,'cells','tree%d_%d'%(row,k)))
        trunk=mesh.p[mesh.tri[~mesh.leafmask()]].reshape(-1,3)
        trunk=trunk[trunk[:,2]<height*0.08]
        off=trunk.mean(0) if len(trunk) else np.zeros(3)
        json.dump({'name':asset,'node':node,'cellHeight':round(size,3),'cellWidth':round(size,3),'plantHeight':round(height,3),
                   'trunkOffset':[round(float(off[0]),3),round(float(-off[1]),3)],'axis':[float(axis[0]),float(axis[1]),max(ground,0.0)]},
                  open(os.path.join(WORK,'cells','tree%d.json'%row),'w'))
        print('ROW',row,asset,len(mesh.tri),size,height,flush=True)

main()
