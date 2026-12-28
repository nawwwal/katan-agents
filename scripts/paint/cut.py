import json,os,sys
import numpy as np
from PIL import Image, ImageFilter
OUT='public/paint'; os.makedirs(OUT,exist_ok=True)
SRC=sys.argv[1]
SHEETS={'trees':('tree',(1,4)),'pines':('pine',(1,5)),'forest':('forest',(1,1)),'hedges':('hedge',(3,1)),'bushes':('bush',(2,3)),'roses':('roses',(1,2)),'rider':('rider',(1,1)),'folk':('folk',(1,4)),'things':('thing',(1,4))}
FLAT=['wall-sun','wall-shade','thatch-sun','thatch-shade','stone','cliff','wheat','meadow','road','planks','sky']
def runs(on,n):
    e=np.flatnonzero(np.diff(np.r_[0,on.astype(int),0])); r=[[a,b] for a,b in zip(e[::2],e[1::2])]
    while len(r)>n:
        i=min(range(len(r)-1),key=lambda k:r[k+1][0]-r[k][1]); r[i][1]=r[i+1][1]; r.pop(i+1)
    return r
book={}
for sheet,(name,(rows,cols)) in SHEETS.items():
    p=f'{SRC}/{sheet}.png'
    if not os.path.exists(p): continue
    im=Image.open(p).convert('RGBA'); a=np.asarray(im)[:,:,3]>120; k=0
    for y0,y1 in runs(a.sum(1)>3,rows):
        for x0,x1 in runs(a[y0:y1].sum(0)>3,cols):
            k+=1; col=a[y0:y1,x0:x1]; ys=np.flatnonzero(col.sum(1)>0); t=y0+ys[0]; b=y0+ys[-1]+1
            c=im.crop((x0-6,t-6,x1+6,b+2)); s=min(1,1024/max(c.size)); c=c.resize((round(c.width*s),round(c.height*s)),Image.LANCZOS)
            alpha=c.getchannel('A'); solid=np.asarray(alpha)>120
            rgb=c.convert('RGB'); base=Image.new('RGB',c.size); hard=Image.fromarray((solid*255).astype('uint8'))
            fill=np.zeros((c.height,c.width,3),float); w=np.zeros((c.height,c.width,1),float); arr=np.asarray(rgb).astype(float)
            for r in (2,6,20,60):
                m=np.asarray(hard.filter(ImageFilter.GaussianBlur(r))).astype(float)[...,None]/255
                pre=Image.fromarray((arr*solid[...,None]).astype('uint8')).filter(ImageFilter.GaussianBlur(r))
                v=np.asarray(pre).astype(float)/np.maximum(m,1e-3); take=(w<.5)&(m>.02); fill=np.where(take,np.clip(v,0,255),fill); w=np.where(take,1,w)
            out=np.where(solid[...,None],arr,fill).astype('uint8')
            res=Image.merge('RGBA',(*Image.fromarray(out).split(),alpha))
            f=f'{name}-{k}' if rows*cols>1 else name
            res.save(f'{OUT}/{f}.webp',quality=88,alpha_quality=95,exact=True); book[f]={'aspect':round(c.width/c.height,4),'cut':True}
for n in FLAT:
    p=f'{SRC}/{n}.png'
    if os.path.exists(p):
        im=Image.open(p).convert('RGB'); im=im if n=='sky' else im.crop((256,0,1280,1024)); im.save(f'{OUT}/{n}.webp',quality=86); book[n]={'aspect':round(im.width/im.height,4),'cut':False}
json.dump(book,open(f'{OUT}/book.json','w'),indent=1)
print(len(book),{k:v['aspect'] for k,v in book.items()}, round(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT))/1024),'kB')
