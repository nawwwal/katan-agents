import json,os,sys
import numpy as np
from PIL import Image, ImageFilter
OUT='public/paint'; os.makedirs(OUT,exist_ok=True)
SRC=sys.argv[1]
SHEETS={'trees':('tree',(1,4)),'pines':('pine',(1,5)),'forest':('forest',(1,1)),'hedges':('hedge',(3,1)),'bushes':('bush',(2,3)),'roses':('roses',(1,2)),'rider':('rider',(1,1)),'folk':('folk',(1,4)),'things':('thing',(1,4)),'goods':('goods',(1,8)),'cottages':('cottage',(2,2)),'truck':('truck',(1,1))}
FLAT=['wall-sun','wall-shade','thatch-sun','thatch-shade','stone','cliff','wheat','meadow','road','planks','sky']
def split(a,n):
    small=a[::4,::4]; seen=np.zeros(small.shape,int); k=0
    for y,x in zip(*np.nonzero(small)):
        if seen[y,x]: continue
        k+=1; stack=[(y,x)]; seen[y,x]=k
        while stack:
            i,j=stack.pop()
            for u in range(max(0,i-2),min(small.shape[0],i+3)):
                for v in range(max(0,j-2),min(small.shape[1],j+3)):
                    if small[u,v] and not seen[u,v]: seen[u,v]=k; stack.append((u,v))
    size=[(seen==i).sum() for i in range(1,k+1)]; big=sorted(np.argsort(size)[-n:]+1,key=lambda i:np.nonzero(seen==i)[1].mean())
    grown=[np.asarray(Image.fromarray(((seen==i)*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)))>0 for i in big]
    return [np.kron(m,np.ones((4,4),bool))[:a.shape[0],:a.shape[1]] for m in grown]
def runs(on,n):
    e=np.flatnonzero(np.diff(np.r_[0,on.astype(int),0])); r=[[a,b] for a,b in zip(e[::2],e[1::2])]
    while len(r)>n:
        i=min(range(len(r)-1),key=lambda k:r[k+1][0]-r[k][1]); r[i][1]=r[i+1][1]; r.pop(i+1)
    return r
def sky(im):
    row=np.flatnonzero(np.asarray(im).min((1,2))<225); return im.crop((0,int(row[0])+6,im.width,int(row[-1])-5))
NAMES={'goods':dict(enumerate(['sheaf','ore','fleece','die-high','logs','die-low','bell','brick'],1)),'cottages':dict(enumerate(['cottage-coral','cottage-blue','cottage-amber','cottage-ivory'],1)),'folk':dict(enumerate(['child','dog','gardener','sitter'],1)),'things':dict(enumerate(['pot','van','sofa','tractor'],1))}
book={}
for sheet,(name,(rows,cols)) in SHEETS.items():
    p=f'{SRC}/{sheet}.png'
    if not os.path.exists(p): continue
    im=Image.open(p).convert('RGBA'); a=np.asarray(im)[:,:,3]>120; k=0
    if sheet in ('folk','things','goods'):
        gap=40; parts=split(a,cols); wide=Image.new('RGBA',(sum(np.ptp(np.nonzero(m)[1])+1+gap for m in parts)+gap,im.height)); at=gap
        for m in parts:
            x=np.nonzero(m)[1]; one=im.copy(); one.putalpha(Image.fromarray(np.where(m,np.asarray(im)[:,:,3],0).astype('uint8'))); wide.paste(one.crop((x.min(),0,x.max()+1,im.height)),(int(at),0)); at+=np.ptp(x)+1+gap
        im=wide; a=np.asarray(im)[:,:,3]>120
    for y0,y1 in runs(a.sum(1)>3,rows):
        for x0,x1 in runs(a[y0:y1].sum(0)>3,cols):
            k+=1; col=a[y0:y1,x0:x1]; ys=np.flatnonzero(col.sum(1)>0); t=y0+ys[0]; b=y0+ys[-1]+1
            c=im.crop((x0-6,t-6,x1+6,b+2)); s=min(1,(1536 if sheet=='truck' else 1024)/max(c.size)); c=c.resize((round(c.width*s),round(c.height*s)),Image.LANCZOS)
            alpha=c.getchannel('A'); solid=np.asarray(alpha)>120
            rgb=c.convert('RGB'); base=Image.new('RGB',c.size); hard=Image.fromarray((solid*255).astype('uint8'))
            fill=np.zeros((c.height,c.width,3),float); w=np.zeros((c.height,c.width,1),float); arr=np.asarray(rgb).astype(float)
            for r in (2,6,20,60):
                m=np.asarray(hard.filter(ImageFilter.GaussianBlur(r))).astype(float)[...,None]/255
                pre=Image.fromarray((arr*solid[...,None]).astype('uint8')).filter(ImageFilter.GaussianBlur(r))
                v=np.asarray(pre).astype(float)/np.maximum(m,1e-3); take=(w<.5)&(m>.02); fill=np.where(take,np.clip(v,0,255),fill); w=np.where(take,1,w)
            out=np.where(solid[...,None],arr,fill).astype('uint8')
            res=Image.merge('RGBA',(*Image.fromarray(out).split(),alpha))
            f=NAMES.get(sheet,{}).get(k) or (f'{name}-{k}' if rows*cols>1 else name)
            res.save(f'{OUT}/{f}.webp',quality=88,alpha_quality=95,exact=True); book[f]={'aspect':round(c.width/c.height,4),'cut':True}
for n in FLAT:
    p=f'{SRC}/{n}.png'
    if os.path.exists(p):
        im=Image.open(p).convert('RGB'); im=sky(im) if n=='sky' else im.crop((256,0,1280,1024)); im.save(f'{OUT}/{n}.webp',quality=86); book[n]={'aspect':round(im.width/im.height,4),'cut':False}
json.dump(book,open(f'{OUT}/book.json','w'),indent=1)
print(len(book),{k:v['aspect'] for k,v in book.items()}, round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT))/1024),'kB')
