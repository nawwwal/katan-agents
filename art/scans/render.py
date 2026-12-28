import os
import numpy as np
import bpy
from mathutils import Matrix,Vector
import gltf

def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene
    s.render.engine='CYCLES'
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use=True
    c=s.cycles
    c.device='GPU'
    c.samples=48
    c.use_adaptive_sampling=False
    c.use_denoising=False
    c.transparent_max_bounces=512
    c.max_bounces=1
    s.render.film_transparent=True
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGBA'
    s.render.image_settings.color_depth='8'
    s.render.dither_intensity=0
    s.render.use_persistent_data=True
    s.view_settings.look='None'
    cam=bpy.data.cameras.new('cam')
    cam.type='ORTHO'
    ob=bpy.data.objects.new('cam',cam)
    s.collection.objects.link(ob)
    s.camera=ob
    return s

def image(path,data):
    im=bpy.data.images.load(path,check_existing=True)
    if data:
        im.colorspace_settings.name='Non-Color'
    return im

def material(info,kind,basis):
    m=bpy.data.materials.new(info['name']+kind)
    m.use_nodes=True
    t=m.node_tree
    t.nodes.clear()
    N=t.nodes.new
    out=N('ShaderNodeOutputMaterial')
    em=N('ShaderNodeEmission')
    def tex(path,data):
        n=N('ShaderNodeTexImage')
        n.image=image(path,data)
        return n
    if kind=='albedo':
        t.links.new(tex(info['tex'],False).outputs['Color'],em.inputs['Color'])
    else:
        def attr(name):
            a=N('ShaderNodeAttribute')
            a.attribute_name=name
            return a
        def vec(op,a,b=None,scale=None):
            n=N('ShaderNodeVectorMath')
            n.operation=op
            for i,v in enumerate((a,b)):
                if v is None:
                    continue
                if isinstance(v,(tuple,list)):
                    n.inputs[i].default_value=v
                else:
                    t.links.new(v,n.inputs[i])
            if scale is not None:
                if isinstance(scale,(int,float)):
                    n.inputs['Scale'].default_value=scale
                else:
                    t.links.new(scale,n.inputs['Scale'])
            return n
        def math(op,a,b):
            n=N('ShaderNodeMath')
            n.operation=op
            for i,v in enumerate((a,b)):
                if isinstance(v,(int,float)):
                    n.inputs[i].default_value=v
                else:
                    t.links.new(v,n.inputs[i])
            return n.outputs[0]
        nor=attr('nor').outputs['Vector']
        facing=vec('DOT_PRODUCT',nor,basis['back']).outputs['Value']
        sign=math('SUBTRACT',math('MULTIPLY',math('GREATER_THAN',facing,0.0),2.0),1.0)
        n=vec('SCALE',nor,scale=sign).outputs[0]
        if info['leaf']:
            a=vec('SCALE',n,scale=0.4).outputs[0]
            b=vec('SCALE',attr('out').outputs['Vector'],scale=0.6).outputs[0]
            n=vec('NORMALIZE',vec('ADD',a,b).outputs[0]).outputs[0]
        x=math('ADD',math('MULTIPLY',vec('DOT_PRODUCT',n,basis['right']).outputs['Value'],0.5),0.5)
        y=math('ADD',math('MULTIPLY',vec('DOT_PRODUCT',n,basis['up']).outputs['Value'],0.5),0.5)
        comb=N('ShaderNodeCombineXYZ')
        t.links.new(x,comb.inputs[0])
        t.links.new(y,comb.inputs[1])
        t.links.new(attr('ao').outputs['Fac'],comb.inputs[2])
        t.links.new(comb.outputs[0],em.inputs['Color'])
    if info['alpha']:
        mix=N('ShaderNodeMixShader')
        tr=N('ShaderNodeBsdfTransparent')
        a=tex(info['alpha'],True)
        t.links.new(a.outputs['Color'],mix.inputs['Fac'])
        t.links.new(tr.outputs[0],mix.inputs[1])
        t.links.new(em.outputs[0],mix.inputs[2])
        t.links.new(mix.outputs[0],out.inputs['Surface'])
    else:
        t.links.new(em.outputs[0],out.inputs['Surface'])
    return m

def build(name,mesh,ao,out):
    me=bpy.data.meshes.new(name)
    nv,nt=len(mesh.p),len(mesh.tri)
    me.vertices.add(nv)
    me.vertices.foreach_set('co',mesh.p.astype(np.float32).ravel())
    me.loops.add(nt*3)
    me.loops.foreach_set('vertex_index',mesh.tri.astype(np.int32).ravel())
    me.polygons.add(nt)
    me.polygons.foreach_set('loop_start',np.arange(0,nt*3,3,dtype=np.int32))
    used=np.unique(mesh.mat)
    for i in used:
        me.materials.append(None)
    me.polygons.foreach_set('material_index',np.searchsorted(used,mesh.mat).astype(np.int32))
    uv=mesh.uv[mesh.tri.ravel()].copy()
    uv[:,1]=1-uv[:,1]
    layer=me.uv_layers.new(name='uv')
    layer.data.foreach_set('uv',uv.astype(np.float32).ravel())
    for an,kind,key,val in (('nor','FLOAT_VECTOR','vector',mesh.n),('out','FLOAT_VECTOR','vector',out),('ao','FLOAT','value',ao)):
        a=me.attributes.new(an,kind,'POINT')
        a.data.foreach_set(key,np.ascontiguousarray(val,np.float32).ravel())
    me.update()
    ob=bpy.data.objects.new(name,me)
    bpy.context.scene.collection.objects.link(ob)
    return ob,[mesh.materials[i] for i in used]

cache={}

def shoot(scene,obs,center,right,up,size,px,path):
    right,up=np.array(right,float),np.array(up,float)
    back=np.cross(right,up)
    cam=scene.camera
    m=Matrix(((right[0],up[0],back[0],0),(right[1],up[1],back[1],0),(right[2],up[2],back[2],0),(0,0,0,1)))
    m.translation=Vector(np.array(center)+back*200)
    cam.matrix_world=m
    cam.data.ortho_scale=size
    cam.data.clip_end=1000
    scene.render.resolution_x=scene.render.resolution_y=px
    basis={'right':tuple(right),'up':tuple(up),'back':tuple(back)}
    for kind,view,suffix in (('albedo','Standard','a'),('data','Raw','n')):
        for ob,infos in obs:
            for i,info in enumerate(infos):
                key=(ob.name,info['name'],kind,tuple(np.round(back,3)) if kind=='data' else None)
                if key not in cache:
                    cache[key]=material(info,kind,basis)
                ob.data.materials[i]=cache[key]
        scene.view_settings.view_transform=view
        scene.render.filepath=path+'_'+suffix+'.png'
        bpy.ops.render.render(write_still=True)
