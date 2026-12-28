from PIL import Image
import numpy as np
from scipy.ndimage import label, find_objects
k=1536/900; P=Image.open('../film/out/d-lane.png').convert('RGB').resize((1536,1024))
L=lambda i: Image.open(f'l{i}.png').convert('RGBA').resize((1536,1024))
base=L(1)
h=L(3); s=.605; hh=h.resize((int(1536*s),int(1024*s)),Image.LANCZOS); lay=Image.new('RGBA',(1536,1024)); lay.paste(hh,(int(418*k-423*k*s),int(165*k-217*k*s))); base.alpha_composite(lay)
for i in (4,5,7,6): base.alpha_composite(L(i))
people=L(8); a=np.asarray(people)[...,3]>40; lb,n=label(a); ob=find_objects(lb); sz=[(lb[o]==j+1).sum() for j,o in enumerate(ob)]
big=sorted(sorted(range(n),key=lambda j:-sz[j])[:5],key=lambda j:ob[j][1].start)
T=[(243,294,351,536),(355,326,421,376),(478,362,526,473),(532,402,577,476),(675,306,722,404)]
base.alpha_composite(L(9)); print(len(big),[ (ob[j][1].start,ob[j][1].stop) for j in big])
for j,t in zip(big,T):
    o=ob[j]; c=people.crop((o[1].start,o[0].start,o[1].stop,o[0].stop)); t=[int(v*k) for v in t]
    base.alpha_composite(c.resize((t[2]-t[0],t[3]-t[1]),Image.LANCZOS),(t[0],t[1]))
R=base.convert('RGB'); R.save('stack2.png')
d=np.abs(np.asarray(R).astype(int)-np.asarray(P).astype(int)).mean(2); print('mean diff',round(d.mean(),1),'share within 24:',round((d<24).mean(),2))
s=Image.new('RGB',(1812,600),'white'); s.paste(P.resize((900,600),Image.LANCZOS),(0,0)); s.paste(R.resize((900,600),Image.LANCZOS),(912,0)); s.save('stack2.jpg',quality=92)
