import json,os,subprocess
import numpy as np
from PIL import Image
from common import *

PICK={'turf':'leafy_grass','path':'grass_path_2','chalk':'marble_cliff_04','soil':'farm_soil',
      'shore':'ganges_river_pebbles','thatch':'reed_roof_04','plaster':'white_plaster_02','flint':'coral_stone_wall'}

def curl(url,path=None):
    a=['curl','-sSfL','-A','asset-baker/1.0',url]
    if path:
        if not os.path.exists(path):
            subprocess.run(a+['-o',path],check=True)
        return path
    return subprocess.check_output(a)

def unband(img,top=80,lap=64):
    crop=img[top:].astype(np.float32)
    out=crop[:-lap].copy()
    t=np.linspace(0,1,lap)[:,None,None]
    out[:lap]=crop[-lap:]*(1-t)+crop[:lap]*t
    return np.asarray(Image.fromarray(np.rint(out).astype(np.uint8)).resize((1024,1024),Image.LANCZOS))

meta={}
src=os.path.join(WORK,'textures')
os.makedirs(src,exist_ok=True)
for name,asset in PICK.items():
    files=json.loads(curl('https://api.polyhaven.com/files/'+asset))
    info=json.loads(curl('https://api.polyhaven.com/info/'+asset))
    maps={}
    for k,key in (('diff','Diffuse'),('nor','nor_gl'),('disp','Displacement')):
        url=files[key]['1k']['png' if k!='diff' else 'jpg']['url']
        maps[k]=curl(url,os.path.join(src,asset+'_'+k+url[-4:]))
    diff=np.asarray(Image.open(maps['diff']).convert('RGB').resize((1024,1024),Image.LANCZOS))
    nor=np.asarray(Image.open(maps['nor']))
    nor=(nor[...,:3]/(65535 if nor.dtype!=np.uint8 else 255)*255).astype(np.uint8)
    h=Image.open(maps['disp'])
    h=np.asarray(h).astype(np.float32)
    if h.ndim==3:
        h=h[...,0]
    lo,hi=np.percentile(h,[0.5,99.5])
    h=np.clip((h-lo)/max(hi-lo,1e-6),0,1)
    nor=np.asarray(Image.fromarray(nor).resize((1024,1024),Image.LANCZOS)).copy()
    nor[...,2]=np.asarray(Image.fromarray((h*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS))
    if name=='thatch':
        diff,nor=unband(diff),unband(nor)
    webp(diff,'surface-'+name,83)
    webp(nor,'surface-'+name+'-n',84)
    meta[name]={'asset':asset,'sizeMetres':round(info['dimensions'][0]/1000,3),
                'meanAlbedoLinear':[round(float(v),4) for v in linear(diff/255.0).reshape(-1,3).mean(0)]}
    print(name,meta[name],flush=True)
merge('surfaces',meta)
