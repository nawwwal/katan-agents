import json,random,math
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from scipy import ndimage as nd
S=1536/900
def lab(f):
    a=np.asarray(Image.open(f).convert('RGB').resize((1536,1024))).astype(int)
    b=a>128; b[b.all(2)]=False; return (b[...,0]*1+b[...,1]*2+b[...,2]*4)
A,B=lab('big/m-a.png'),lab('big/m-b.png')
pair=np.where((A>0)&(B>0),A*8+B,0); comps=[]
for p in np.unique(pair):
    if p==0: continue
    l,n=nd.label(nd.binary_opening(pair==p,iterations=2))
    for i in range(1,n+1):
        m=l==i
        if m.sum()>2500: y,x=nd.center_of_mass(m); comps.append((x/S,y/S,int(m.sum()),m))
seeds=[(315,95),(485,95),(595,108),(262,155),(385,160),(530,165),(655,158),(178,215),(325,222),(465,222),(605,222),(738,218),(238,290),(375,285),(540,285),(695,290),(295,365),(455,340),(625,365)]
F=[np.zeros(A.shape,bool) for _ in seeds]
for x,y,n,m in comps:
    d=[math.hypot(x-a,(y-b)*1.4) for a,b in seeds]; k=int(np.argmin(d)); ok=d[k]<62 and y<405
    print(round(x),round(y),n,'->',k if ok else 'rim',round(d[k]))
    if ok: F[k]|=m
seed_l=np.zeros(A.shape,int)
for k,m in enumerate(F): seed_l[m]=k+1
print('empty fields',[k for k,m in enumerate(F) if m.sum()==0])
idx=nd.distance_transform_edt(seed_l==0,return_distances=True,return_indices=True)
union=(A>0)|(B>0); lbl=np.where((idx[0]<7)&union,seed_l[tuple(idx[1])],seed_l)
lbl=np.asarray(Image.fromarray(lbl.astype(np.uint8)).resize((3072,2048),0)); np.save('big/fields.npy',lbl)
P={t:np.asarray(Image.open(f'big/{t}.png').convert('RGB').resize((3072,2048))).astype(float) for t in('forest','wheat','pasture','clay','ore')}
base=np.asarray(Image.open('big/n1.png').convert('RGB')).astype(float); P['giant']=base
cen=[]
for k in range(19):
    ys,xs=np.where(lbl==k+1); cen.append((np.median(xs),np.median(ys)))
nb=[(i,j) for i in range(19) for j in range(i) if math.hypot(cen[i][0]-cen[j][0],(cen[i][1]-cen[j][1])*1.6)<540]
S=3072/900
w=Image.open('w-a.png').resize((3072,2048),3).convert('RGB'); box=[int(v*S) for v in(418,186,494,246)]; g=np.asarray(w.crop(box)).astype(float)
bg=np.asarray(w.crop(box).filter(ImageFilter.GaussianBlur(18))).astype(float); ga=np.clip(((g-bg).mean(2)-14)/40,0,1)
gi=Image.fromarray((ga*255).astype('uint8'))
def board(seed):
    r=random.Random(seed); T=['forest']*4+['wheat']*4+['pasture']*4+['clay']*3+['ore']*3+['giant']; N=[2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12]
    while True:
        r.shuffle(T); r.shuffle(N); it=iter(N); n=[None if t=='giant' else next(it) for t in T]
        if all(not(n[i] and n[j] and (n[i]==n[j] or {n[i],n[j]}<={6,8})) for i,j in nb): break
    o=base.copy()
    for k in range(19):
        a=nd.gaussian_filter((lbl==k+1).astype(float),2.2)[...,None]; o=o*(1-a)+P[T[k]]*a
    im=Image.fromarray(o.clip(0,255).astype('uint8')); d=ImageDraw.Draw(im)
    for k in range(19):
        x,y=cen[k]
        if T[k]=='giant': im.paste((250,236,205),(int(x-gi.width/2),int(y-gi.height/2)),gi); continue
        z=int(72+(y/S-95)*.23); d.text((x,y),str(n[k]),font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Georgia Bold Italic.ttf',z),fill=(255,243,216),anchor='mm')
    return im
ims=[board(s) for s in(3,11,29)]; ims[0].save('big/shuffle.png')
v=np.zeros((*lbl.shape,3)); rng=np.random.RandomState(4); c=rng.randint(60,255,(20,3)); c[0]=0; v=Image.blend(Image.fromarray(base.astype('uint8')),Image.fromarray(c[lbl].astype('uint8')),.5)
s=Image.new('RGB',(1812,1212),'white')
for i,x in enumerate([v]+ims): s.paste(x.resize((900,600)),(912*(i%2),612*(i//2)))
s.save('big/shuffle.jpg',quality=90)
