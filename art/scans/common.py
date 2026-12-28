import json,os,subprocess
import numpy as np
from PIL import Image

REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
OUT=os.path.join(REPO,'public','village')
WORK='/private/tmp/claude-502/s/807837126536/scratchpad/haven'

def linear(c):
    return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)

def srgb(c):
    c=np.clip(c,0,1)
    return np.where(c<=0.0031308,c*12.92,1.055*c**(1/2.4)-0.055)

def merge(section,value):
    p=os.path.join(OUT,'scans.json')
    d=json.load(open(p)) if os.path.exists(p) else {}
    d[section]=value
    json.dump(d,open(p,'w'),indent=1)

def webp(arr,name,q=85,extra=()):
    tmp=os.path.join(WORK,name+'.png')
    Image.fromarray(arr).save(tmp,compress_level=1)
    subprocess.run(['cwebp','-quiet','-q',str(q),'-alpha_q','100','-m','6','-sharp_yuv','-exact',*extra,tmp,'-o',os.path.join(OUT,name+'.webp')],check=True)

def bleed(rgb,alpha):
    have=alpha>0.02
    layers=[(rgb*have[...,None],have.astype(np.float32))]
    while layers[-1][1].shape[0]>1 and layers[-1][1].shape[1]>1:
        c,w=layers[-1]
        h,wd=w.shape[0]//2,w.shape[1]//2
        c=c[:h*2,:wd*2].reshape(h,2,wd,2,3).sum((1,3))
        w=w[:h*2,:wd*2].reshape(h,2,wd,2).sum((1,3))
        k=np.maximum(w,1)
        layers.append((c/k[...,None],w/k))
    c,w=layers[-1]
    fill=c/np.maximum(w,1e-6)[...,None]
    for c,w in reversed(layers[:-1]):
        fy,fx=c.shape[0]//fill.shape[0],c.shape[1]//fill.shape[1]
        up=np.repeat(np.repeat(fill,fy,0),fx,1)
        up=np.pad(up,((0,max(0,c.shape[0]-up.shape[0])),(0,max(0,c.shape[1]-up.shape[1])),(0,0)),mode='edge')[:c.shape[0],:c.shape[1]]
        fill=np.where(w[...,None]>0,c/np.maximum(w,1e-6)[...,None],up)
    return fill
