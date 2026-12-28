import sys
import numpy as np
import bpy,bmesh

src,dst,limit=sys.argv[sys.argv.index('--')+1:]
limit=int(limit)
d=np.load(src)
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('wood')
me.from_pydata(d['p'].tolist(),[],d['tri'].tolist())
ob=bpy.data.objects.new('wood',me)
bpy.context.scene.collection.objects.link(ob)
m=ob.modifiers.new('d','DECIMATE')
m.ratio=min(1.0,limit/len(d['tri']))
m.use_collapse_triangulate=True
dg=bpy.context.evaluated_depsgraph_get()
out=ob.evaluated_get(dg).to_mesh()
out.calc_loop_triangles()
p=np.array([v.co[:] for v in out.vertices],np.float32)
n=np.array([v.normal[:] for v in out.vertices],np.float32)
t=np.array([t.vertices[:] for t in out.loop_triangles],np.int64)
np.savez(dst,p=p,n=n,tri=t)
