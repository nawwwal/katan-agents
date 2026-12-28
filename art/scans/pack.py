import json,os,sys
import numpy as np
from PIL import Image
from common import *

CELLS=os.path.join(WORK,'cells')

def cell(tag):
    a=np.asarray(Image.open(os.path.join(CELLS,tag+'_a.png')).convert('RGBA'),np.float32)/255
    n=np.asarray(Image.open(os.path.join(CELLS,tag+'_n.png')).convert('RGBA'),np.float32)/255
    alpha=np.where(a[...,3]<0.015,0,a[...,3])
    albedo=bleed(a[...,:3],alpha)
    data=bleed(n[...,:3],alpha)
    return albedo,data,alpha

def sheet(tags,cols,rows,px,name):
    color=np.zeros((rows*px,cols*px,4),np.uint8)
    normal=np.zeros((rows*px,cols*px,3),np.uint8)
    normal[:]=(128,128,255)
    means={}
    for (col,row),tag in tags.items():
        if not os.path.exists(os.path.join(CELLS,tag+'_n.png')):
            continue
        albedo,data,alpha=cell(tag)
        y,x=row*px,col*px
        color[y:y+px,x:x+px,:3]=np.rint(albedo*255)
        color[y:y+px,x:x+px,3]=np.rint(alpha*255)
        normal[y:y+px,x:x+px]=np.rint(data*255)
        means.setdefault(row,{}).setdefault(col,((linear(albedo)*alpha[...,None]).sum((0,1)),alpha.sum()))
    webp(color,name,84)
    webp(normal,name+'-n',84)
    return color,normal,means

def preview(color,path,scale):
    im=Image.fromarray(color,'RGBA')
    bg=Image.new('RGBA',im.size,(128,128,128,255))
    bg.alpha_composite(im)
    bg.convert('RGB').resize((int(im.width*scale),int(im.height*scale)),Image.LANCZOS).save(path)

def trees():
    color,normal,means=sheet({(k,r):'tree%d_%d'%(r,k) for r in range(8) for k in range(8)},8,8,384,'trees')
    rows=[]
    for r in range(8):
        p=os.path.join(CELLS,'tree%d.json'%r)
        if not os.path.exists(p) or r not in means:
            continue
        d=json.load(open(p))
        total=sum(v[0] for v in means[r].values())/sum(v[1] for v in means[r].values())
        rows.append({'row':r,'name':d['name'],'node':d['node'],'cellHeight':d['cellHeight'],'cellWidth':d['cellWidth'],'plantHeight':d['plantHeight'],
                     'trunkOffsetXZ':d['trunkOffset'],'meanAlbedoLinear':[round(float(v),4) for v in total],
                     'meanAlbedoSRGB':[int(round(float(v)*255)) for v in srgb(total)]})
    merge('trees',{'cols':8,'rows':8,'cellPx':384,'azimuthStepDeg':45,'elevationDeg':12,'baseFromCellBottom':0.04,'aoWhiteIsOpen':True,'list':rows})
    preview(color,os.path.join(WORK,'trees_preview.jpg'),0.5)
    preview(np.dstack([normal,color[...,3]]),os.path.join(WORK,'trees_n_preview.jpg'),0.5)

def sprays():
    color,normal,means=sheet({(i%4,i//4):'spray%d'%i for i in range(16)},4,4,512,'sprays')
    names=['tree_small_02 spray','island_tree_01 spray','searsia_lucida spray','didelta_spinosa spray','fir branch a','fir branch b','othonna clump','nettle',
           'grass tuft a','grass tuft b','grass tuft c','grass tuft d','bermuda tuft','celandine clump','dandelion','periwinkle']
    cells=[]
    for i,n in enumerate(names):
        p=os.path.join(CELLS,'spray%d.json'%i)
        if not os.path.exists(p) or i%4 not in means.get(i//4,{}):
            continue
        v=means[i//4][i%4]
        m=v[0]/v[1]
        cells.append({'cell':i,'row':i//4,'col':i%4,'name':n,'sizeMetres':json.load(open(p))['size'],'meanAlbedoLinear':[round(float(c),4) for c in m]})
    merge('sprays',{'cols':4,'rows':4,'cellPx':512,'marginPx':12,'aoWhiteIsOpen':True,'list':cells})
    preview(color,os.path.join(WORK,'sprays_preview.jpg'),0.625)
    preview(np.dstack([normal,color[...,3]]),os.path.join(WORK,'sprays_n_preview.jpg'),0.625)

if __name__=='__main__':
    {'trees':trees,'sprays':sprays}[sys.argv[1]]()
