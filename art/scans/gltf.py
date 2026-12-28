import json,os
import numpy as np

MODELS='/private/tmp/claude-502/s/807837126536/scratchpad/haven/models'
DT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
LEAF=('leaves','twig','grass','celandine','dandelion','periwinkle','nettle','didelta')

class Asset:
    def __init__(self,name):
        self.name=name
        self.dir=os.path.join(MODELS,name)
        self.g=json.load(open(os.path.join(self.dir,name+'.gltf')))
        self.bin=np.memmap(os.path.join(self.dir,self.g['buffers'][0]['uri']),np.uint8,'r')
        alphas=[f for f in os.listdir(self.dir) if f.startswith('alpha_')]
        self.alpha=os.path.join(self.dir,alphas[0]) if alphas else None
        self.materials=[]
        for m in self.g['materials']:
            t=m.get('pbrMetallicRoughness',{}).get('baseColorTexture')
            tex=os.path.join(self.dir,self.g['images'][self.g['textures'][t['index']]['source']]['uri']) if t else None
            n=m['name']
            leaf=any(k in n for k in LEAF) and 'dead' not in n
            if name=='searsia_lucida':
                leaf=n.endswith('leaves') or n.endswith('twigs')
            if name=='othonna_cerarioides':
                leaf=n.endswith('leaves')
            cut=leaf or (name=='searsia_lucida' or name=='othonna_cerarioides') and m.get('alphaMode') is not None
            self.materials.append({'name':n,'tex':tex,'alpha':self.alpha if cut else None,'leaf':leaf,'info':t})

    def node_names(self):
        return [n['name'] for n in self.g['nodes'] if 'mesh' in n]

    def accessor(self,i):
        a=self.g['accessors'][i]
        v=self.g['bufferViews'][a['bufferView']]
        dt=DT[a['componentType']]
        nc=NC[a['type']]
        start=v.get('byteOffset',0)+a.get('byteOffset',0)
        size=np.dtype(dt).itemsize*nc
        stride=v.get('byteStride',size)
        if stride==size:
            return np.frombuffer(self.bin,dt,a['count']*nc,start).reshape(a['count'],nc)
        raw=np.frombuffer(self.bin,np.uint8,(a['count']-1)*stride+size,start)
        idx=np.arange(a['count'])[:,None]*stride+np.arange(size)
        return raw[idx].view(dt).reshape(a['count'],nc)

    def load(self,node):
        n=next(n for n in self.g['nodes'] if n.get('name')==node)
        P,N,U,T,M=[],[],[],[],[]
        base=0
        for p in self.g['meshes'][n['mesh']]['primitives']:
            mat=self.materials[p['material']]
            at=p['attributes']
            pos=self.accessor(at['POSITION']).astype(np.float32)
            nor=self.accessor(at['NORMAL']).astype(np.float32)
            info=mat['info'] or {}
            tr=info.get('extensions',{}).get('KHR_texture_transform',{})
            key='TEXCOORD_%d'%tr.get('texCoord',info.get('texCoord',0))
            uv=self.accessor(at[key if key in at else 'TEXCOORD_0']).astype(np.float32)
            uv=uv*np.array(tr.get('scale',[1,1]),np.float32)+np.array(tr.get('offset',[0,0]),np.float32)
            tri=self.accessor(p['indices']).astype(np.int64).reshape(-1,3)
            P.append(pos);N.append(nor);U.append(uv);T.append(tri+base)
            M.append(np.full(len(tri),p['material'],np.int32))
            base+=len(pos)
        swap=lambda a:np.stack([a[:,0],-a[:,2],a[:,1]],1)
        return Mesh(swap(np.concatenate(P)),swap(np.concatenate(N)),np.concatenate(U),np.concatenate(T),np.concatenate(M),self.materials)

class Mesh:
    def __init__(self,p,n,uv,tri,mat,materials):
        self.p,self.n,self.uv,self.tri,self.mat,self.materials=p,n,uv,tri,mat,materials

    def keep(self,mask):
        tri=self.tri[mask]
        used=np.zeros(len(self.p),bool)
        used[tri]=True
        remap=np.cumsum(used)-1
        return Mesh(self.p[used],self.n[used],self.uv[used],remap[tri],self.mat[mask],self.materials)

    def leafmask(self):
        return np.array([m['leaf'] for m in self.materials])[self.mat]

    def islands(self):
        from_=np.arange(len(self.p))
        t=self.tri
        while True:
            low=from_[t].min(1)
            new=from_.copy()
            for k in range(3):
                np.minimum.at(new,from_[t[:,k]],low)
            while True:
                nxt=new[new]
                if np.array_equal(nxt,new):
                    break
                new=nxt
            if np.array_equal(new,from_):
                break
            from_=new
        return np.unique(from_[t[:,0]],return_inverse=True)[1]

    def areas(self):
        a,b,c=(self.p[self.tri[:,k]] for k in range(3))
        return np.linalg.norm(np.cross(b-a,c-a),axis=1)*0.5

def occlusion(mesh,cell):
    p=mesh.p
    lo=p.min(0)-cell*2
    dim=np.ceil((p.max(0)+cell*2-lo)/cell).astype(int)+1
    cen=p[mesh.tri].mean(1)
    idx=np.floor((cen-lo)/cell).astype(int)
    d=np.zeros(dim,np.float32)
    np.add.at(d,(idx[:,0],idx[:,1],idx[:,2]),mesh.areas()*(0.5/cell**2))
    d=np.minimum(d,1.5)
    dirs=[(0,0,1,2.0)]
    for el,count,w in ((55,6,1.0),(15,8,0.6)):
        for k in range(count):
            a=2*np.pi*k/count
            e=np.radians(el)
            dirs.append((np.cos(a)*np.cos(e),np.sin(a)*np.cos(e),np.sin(e),w))
    total=np.zeros(dim,np.float32)
    weight=0
    grid=np.stack(np.meshgrid(*[np.arange(s) for s in dim],indexing='ij'),-1)
    occupied=np.argwhere(d>0)
    reach=int(dim.max())
    for x,y,z,w in dirs:
        tau=np.zeros(len(occupied),np.float32)
        for s in range(1,reach):
            q=np.rint(occupied+np.array([x,y,z])*(s+0.5)).astype(int)
            ok=np.all((q>=0)&(q<dim),1)
            if not ok.any():
                break
            tau[ok]+=d[q[ok,0],q[ok,1],q[ok,2]]
        total[occupied[:,0],occupied[:,1],occupied[:,2]]+=np.exp(-0.35*tau)*w
        weight+=w
    total/=weight
    filled=(d>0).astype(np.float32)
    f=(p-lo)/cell-0.5
    i=np.floor(f).astype(int)
    fr=f-i
    val=np.zeros(len(p),np.float32)
    ws=np.zeros(len(p),np.float32)
    for c in range(8):
        o=np.array([(c>>k)&1 for k in range(3)])
        j=np.clip(i+o,0,dim-1)
        w=np.prod(np.where(o,fr,1-fr),1)*filled[j[:,0],j[:,1],j[:,2]]
        val+=w*total[j[:,0],j[:,1],j[:,2]]
        ws+=w
    ao=val/np.maximum(ws,1e-6)
    ao[ws<1e-6]=1
    hi=np.percentile(ao,97)
    return np.clip(0.2+0.8*ao/hi,0,1).astype(np.float32)

def outward(mesh):
    leaf=np.zeros(len(mesh.p),bool)
    leaf[mesh.tri[mesh.leafmask()]]=True
    q=mesh.p[leaf] if leaf.any() else mesh.p
    lo,hi=np.percentile(q,[2,98],axis=0)
    c=(lo+hi)/2
    r=np.maximum((hi-lo)/2,1e-3)
    v=(mesh.p-c)/r**2
    return (v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-9)).astype(np.float32),leaf
