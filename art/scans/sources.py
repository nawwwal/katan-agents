import json,os
from common import *

d=json.load(open(os.path.join(OUT,'scans.json')))
models=['island_tree_01','tree_small_02','jacaranda_tree','fir_tree_01','fir_sapling_medium','othonna_cerarioides','searsia_lucida','didelta_spinosa',
        'nettle_plant','grass_medium_01','grass_bermuda_01','celandine_01','dandelion_01','periwinkle_plant']
link=lambda a:'- [%s](https://polyhaven.com/a/%s) CC0'%(a,a)
text=['# Sources','','All scanned assets come from [Poly Haven](https://polyhaven.com) under CC0. Bake scripts are in `art/scans/`.','',
      '## Models (trees, near meshes, leaf sprays)','']+[link(a) for a in models]+['','## Textures (surfaces)','']
text+=[link(v['asset'])+' (surface-%s)'%k for k,v in d['surfaces'].items()]
open(os.path.join(OUT,'SOURCES.md'),'w').write('\n'.join(text)+'\n')
