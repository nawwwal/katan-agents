import bpy, glob, json, math, struct, sys
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

packs, out = sys.argv[sys.argv.index('--') + 1:][:2]
DRAWINGS = 12
FILM = 24

SIZES = {
    'pelvis': (0.62, 0.50), 'spine_01': (0.62, 0.50), 'spine_02': (0.62, 0.47), 'spine_03': (0.60, 0.45), 'neck_01': (0.40, 0.46), 'Head': (0.90, 0.92),
    'clavicle': (0.58, 0.50), 'upperarm': (0.60, 0.44), 'lowerarm': (0.60, 0.48), 'hand': (0.62, 0.62), 'finger': (0.60, 0.66),
    'thigh': (0.56, 0.47), 'calf': (0.55, 0.46), 'foot': (0.62, 0.62), 'ball': (0.62, 0.62),
}
FINGERS = ('index', 'middle', 'ring', 'pinky', 'thumb')
key = lambda name: 'finger' if name.startswith(FINGERS) else name if name in SIZES else name.split('_')[0]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FILM
bpy.ops.import_scene.gltf(filepath=glob.glob(packs + '/bodies/*/Base Characters/Godot - UE/Superhero_Male_FullBody.gltf')[0])
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = bpy.data.objects['SuperHero_Male']
known = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=glob.glob(packs + '/animations/*/Unreal-Godot/UAL1_Standard.glb')[0])
actor = next(o for o in bpy.data.objects if o.type == 'ARMATURE' and o not in known)

bones = [b.name for b in rig.data.bones if b.name in actor.data.bones]
index = {name: i for i, name in enumerate(bones)}
parent = [index.get(rig.data.bones[name].parent.name, -1) if rig.data.bones[name].parent else -1 for name in bones]
heads = np.array([rig.data.bones[name].head_local for name in bones])
tails = np.array([rig.data.bones[name].tail_local for name in bones])
grown = np.zeros_like(heads)
sizes = [SIZES.get(key(name), (0.6, 0.5)) for name in bones]
for i, name in enumerate(bones):
    if parent[i] < 0: grown[i] = heads[i] * 0.565; continue
    p = parent[i]
    offset = heads[i] - heads[p]
    along = (tails[p] - heads[p]) / (np.linalg.norm(tails[p] - heads[p]) or 1)
    lead = along * (offset @ along)
    long, wide = sizes[p]
    if name.startswith('thigh'): wide = 0.60
    if name.startswith('clavicle'): wide = 0.6
    if name == 'pelvis': grown[i] = heads[i] * 0.575; continue
    grown[i] = grown[p] + lead * long + (offset - lead) * wide

warps = []
for i, name in enumerate(bones):
    along = (tails[i] - heads[i]); along /= np.linalg.norm(along) or 1
    long, wide = sizes[i]
    warps.append(wide * np.eye(3) + (long - wide) * np.outer(along, along))
warps = np.array(warps)

scene = bpy.context.scene
view = bpy.context.view_layer
def pick(obj):
    for o in bpy.data.objects: o.select_set(False)
    obj.select_set(True); view.objects.active = obj
def bake(obj, *mods):
    pick(obj)
    for kind, wants in mods:
        mod = obj.modifiers.new(kind, kind)
        for k, v in wants.items(): setattr(mod, k, v)
        bpy.ops.object.modifier_apply(modifier=mod.name)

for mod in list(body.modifiers): body.modifiers.remove(mod)
body.parent = None
body.matrix_world = Matrix.Identity(4)
pick(body)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0004); bpy.ops.object.mode_set(mode='OBJECT')

def weights(mesh_obj):
    table = np.zeros((len(mesh_obj.data.vertices), len(bones)))
    lookup = {g.index: index.get(g.name) for g in mesh_obj.vertex_groups}
    for v in mesh_obj.data.vertices:
        for g in v.groups:
            if lookup.get(g.group) is not None: table[v.index, lookup[g.group]] += g.weight
    table /= np.maximum(table.sum(1, keepdims=True), 1e-9)
    return table
def places(mesh_obj):
    at = np.zeros(len(mesh_obj.data.vertices) * 3); mesh_obj.data.vertices.foreach_get('co', at); return at.reshape(-1, 3)
def settle(mesh_obj, at): mesh_obj.data.vertices.foreach_set('co', at.ravel()); mesh_obj.data.update()
def shaped(at, table):
    moved = np.einsum('bij,vbj->vbi', warps, at[:, None, :] - heads[None]) + grown[None]
    return np.einsum('vb,vbi->vi', table, moved)

def share(table, *names): return sum(table[:, i] for i, name in enumerate(bones) if name.startswith(names))
def soften(obj, amount, turns, keep=None):
    group = obj.vertex_groups.new(name='soft')
    table = weights(obj)
    ease = 1 - np.clip(share(table, *keep), 0, 1) if keep else np.ones(len(table))
    for i, e in enumerate(ease): group.add([i], float(e), 'REPLACE')
    bake(obj, ('SMOOTH', {'factor': amount, 'iterations': turns, 'vertex_group': 'soft'}))
    obj.vertex_groups.remove(obj.vertex_groups['soft'])

soften(body, 0.5, 10, ('hand', *FINGERS, 'Head'))
soften(body, 0.5, 26, ('hand', *FINGERS, 'Head', 'neck', 'upperarm', 'lowerarm', 'calf', 'foot', 'ball', 'thigh', 'clavicle'))
settle(body, shaped(places(body), weights(body)))
tall = places(body)[:, 2].max()

def along(at, name):
    i = index[name]
    child = next(j for j, p in enumerate(parent) if p == i and not bones[j].startswith('thigh_r'))
    axis = grown[child] - grown[i]
    return (at - grown[i]) @ axis / (axis @ axis)

def garment(name, wanted, puff, soft=8, faces=500, cuts=(), trim=None):
    obj = body.copy(); obj.data = body.data.copy(); obj.name = name; scene.collection.objects.link(obj)
    table, at = weights(obj), places(obj)
    keep = wanted(at, table)
    pick(obj)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='VERT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for v in obj.data.vertices: v.select = bool(~keep[v.index])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='VERT'); bpy.ops.object.mode_set(mode='OBJECT')
    for spot, facing in cuts:
        pick(obj); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.bisect(plane_co=spot, plane_no=facing, clear_outer=True); bpy.ops.object.mode_set(mode='OBJECT')
    if soft: bake(obj, ('SMOOTH', {'factor': 0.5, 'iterations': soft}))
    if trim: settle(obj, trim(places(obj), weights(obj)))
    at, table = places(obj), weights(obj)
    normal = np.zeros(len(at) * 3); obj.data.vertices.foreach_get('normal', normal)
    settle(obj, at + normal.reshape(-1, 3) * puff(at, table)[:, None])
    count = len(obj.data.polygons) * 2
    if count > faces: bake(obj, ('TRIANGULATE', {}), ('DECIMATE', {'ratio': faces / count}))
    return obj

arms = lambda at, table: np.where(at[:, 0] > 0, along(at, 'upperarm_l'), along(at, 'upperarm_r'))
legs = lambda at, table: np.where(at[:, 0] > 0, along(at, 'thigh_l'), along(at, 'thigh_r'))
shins = lambda at, table: np.where(at[:, 0] > 0, along(at, 'calf_l'), along(at, 'calf_r'))
hip = grown[index['pelvis']][2]
trunk = lambda table: share(table, 'spine', 'clavicle', 'pelvis', 'neck')
arm = lambda table: share(table, 'upperarm', 'lowerarm', 'hand', *FINGERS)
leg = lambda table: share(table, 'thigh', 'calf', 'foot', 'ball')
foot = lambda table: share(table, 'foot', 'ball')
head = lambda table: share(table, 'Head')
collar = grown[index['neck_01']][2] + 0.012
clip = lambda v, a, b: np.clip((v - a) / (b - a), 0, 1)

chest = grown[index['spine_03']][2] + 0.03
def loose(at, t):
    at = at.copy()
    body = (arm(t) < 0.35)
    down = clip(-at[:, 2], -chest, -(hip - 0.03)) * body
    side = np.abs(at[:, 0]); want = 0.099 + 0 * down
    edge = np.sqrt(np.clip(1 - ((at[:, 1] - 0.012) / 0.085) ** 2, 0, 1))
    grow = np.maximum(1, want * np.maximum(edge, 0.35) / np.maximum(side, 0.03))
    at[:, 0] *= 1 + (np.minimum(grow, 1.55) - 1) * down
    at[:, 1] = 0.012 + (at[:, 1] - 0.012) * (1 + 0.10 * down)
    return at
hem = hip - 0.052
shirt = garment('shirt', lambda at, t: (at[:, 2] > hip - 0.11) & (at[:, 2] < collar + 0.004) & (head(t) < 0.4) & ((arm(t) < 0.5) | (arms(at, t) < 0.60)),
    lambda at, t: 0.017 + 0.003 * clip(-at[:, 2], -(hip + 0.13), -(hip - 0.04)) + 0.016 * clip(arms(at, t), 0.1, 0.6) * (arm(t) > 0.4), 14, 620, [((0, 0, hem), (0, 0, -1))], loose)

shorts = garment('shorts', lambda at, t: (at[:, 2] < hip + 0.03) & (arm(t) < 0.2) & (legs(at, t) < 0.84) & (foot(t) < 0.1),
    lambda at, t: 0.004 + 0.026 * clip(legs(at, t), 0.15, 0.84), 10, 520)
shoes = garment('shoes', lambda at, t: (foot(t) > 0.45), lambda at, t: 0.011 + 0 * at[:, 0], 5, 320)
socks = garment('socks', lambda at, t: (shins(at, t) > 0.72) & (foot(t) < 0.75) & (leg(t) > 0.8), lambda at, t: 0.006 + 0 * at[:, 0], 2, 160)
skin = garment('skin', lambda at, t: ((arm(t) > 0.4) & (arms(at, t) > 0.48)) | ((legs(at, t) > 0.70) & (shins(at, t) < 0.80) & (leg(t) > 0.5) & (foot(t) < 0.3)), lambda at, t: 0 * at[:, 0], 0, 900)
face = garment('face', lambda at, t: (share(t, 'Head', 'neck') > 0.35), lambda at, t: 0 * at[:, 0], 9, 620)

skull = grown[index['Head']]
top = places(face)
crown = np.array([0, (top[:, 1].max() + top[:, 1].min()) / 2 + 0.012, top[:, 2].max() - 0.105])
rng = np.random.default_rng(4)
def bead(at, size, turn):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1)
    o = view.objects.active
    p = places(o) * (1 + rng.uniform(-0.16, 0.16, (len(o.data.vertices), 1)))
    spin = np.array(Matrix.Rotation(turn, 3, Vector(rng.normal(size=3)).normalized()))
    settle(o, (p * size) @ spin.T + at)
    return o
curls = []
golden = math.pi * (3 - math.sqrt(5))
for i in range(58):
    y = 1 - (i + 0.5) / 58 * 1.42
    r = math.sqrt(max(0, 1 - y * y)); a = i * golden
    d = np.array([math.cos(a) * r, math.sin(a) * r, y])
    if d[1] < -0.30 and d[2] < 0.62 + 0.10 * math.sin(i * 2.1): continue
    if abs(d[0]) > 0.72 and d[2] < -0.12: continue
    reach = np.array([0.098, 0.112, 0.112]) * (1 + rng.uniform(-0.05, 0.12))
    curls.append(bead(crown + d * reach, np.array([0.040, 0.040, 0.030]) * rng.uniform(0.8, 1.25), rng.uniform(0, 6)))
cheek = BVHTree.FromObject(face, bpy.context.evaluated_depsgraph_get())
def feature(x, z, wide, high, deep=0.004):
    spot, normal, _, _ = cheek.ray_cast(Vector((x, -1, z)), Vector((0, 1, 0)))
    o = bead(np.zeros(3), np.array([wide, deep, high]), 0)
    turn = np.array(Vector((0, -1, 0)).rotation_difference(normal).to_matrix())
    settle(o, places(o) @ turn.T + np.array(spot))
    return o
level = skull[2] + 0.082
eyes = [feature(s * 0.031, level, 0.0105, 0.0165) for s in (1, -1)]
smile = [feature(x, level - 0.056 + x * x * 9, 0.0062, 0.0036) for x in np.linspace(-0.022, 0.022, 7)]

def join(items, name):
    for o in bpy.data.objects: o.select_set(False)
    for o in items: o.select_set(True)
    view.objects.active = items[0]; bpy.ops.object.join(); view.objects.active.name = name
    return view.objects.active
hair, marks = join(curls, 'hair'), join(eyes + smile, 'marks')

points, normals, coats, table, order = [], [], [], [], []
PAINT = ['skin', 'navy', 'tan', 'blue', 'white', 'curl', 'dark']
base = 0
for obj, coat in ((skin, 0), (face, 0), (shirt, 1), (shorts, 2), (shoes, 3), (socks, 4), (hair, 5), (marks, 6)):
    bake(obj, ('TRIANGULATE', {}))
    at = places(obj)
    w = weights(obj) if obj not in (hair, marks) else np.eye(len(bones))[[index['Head']] * len(at)]
    if obj is shirt:
        for side in 'lr':
            w[:, index['pelvis']] += w[:, index[f'thigh_{side}']] * 0.8; w[:, index[f'thigh_{side}']] *= 0.2
    n = np.zeros(len(at) * 3); obj.data.vertices.foreach_get('normal', n)
    tris = np.zeros(len(obj.data.polygons) * 3, int); obj.data.polygons.foreach_get('vertices', tris)
    c = np.full(len(tris) // 3, coat)
    if obj is shoes: c[at[tris.reshape(-1, 3)][:, :, 2].mean(1) < at[:, 2].min() + 0.017] = 4
    points.append(at); normals.append(n.reshape(-1, 3)); coats.append(c); table.append(w); order.append(tris + base); base += len(at)
points, normals, coats, table, order = map(np.concatenate, (points, normals, coats, table, order))
points[:, 2] -= points[:, 2].min(); floor = places(shoes)[:, 2].min(); grown[:, 2] -= floor

def sample(action, frame, extra=None):
    actor.animation_data_create(); actor.animation_data.action = bpy.data.actions[action]
    if hasattr(actor.animation_data, 'action_slot') and bpy.data.actions[action].slots: actor.animation_data.action_slot = bpy.data.actions[action].slots[0]
    scene.frame_set(int(frame), subframe=frame - int(frame)); view.update()
    turn = np.zeros((len(bones), 3, 3))
    for i, name in enumerate(bones):
        now, rest = actor.pose.bones[name].matrix, actor.data.bones[name].matrix_local
        turn[i] = np.array(now.to_3x3().normalized() @ rest.to_3x3().normalized().inverted())
        if name == 'pelvis': sway = np.array(now.translation - rest.translation) * 0.57
    return (extra(turn) if extra else turn), sway
def between(a, b, t):
    turn = np.array([np.array(Matrix(p).to_quaternion().slerp(Matrix(q).to_quaternion(), t).to_matrix()) for p, q in zip(a[0], b[0])])
    return turn, a[1] * (1 - t) + b[1] * t
def pose(action, frame, extra=None): return stand(*sample(action, frame, extra))
def stand(turn, sway):
    home = np.zeros((len(bones), 3))
    for i, name in enumerate(bones):
        if parent[i] < 0 or name == 'pelvis': home[i] = grown[i] + (sway if name == 'pelvis' else 0)
        else: home[i] = home[parent[i]] + turn[parent[i]] @ (grown[i] - grown[parent[i]])
    at = np.einsum('vb,vbi->vi', table, np.einsum('bij,vbj->vbi', turn, points[:, None] - grown[None]) + home[None])
    n = np.einsum('vb,bij,vj->vi', table, turn, normals)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    return at, n, home

spin = lambda axis, angle: np.array(Matrix.Rotation(angle, 3, Vector(axis)))
def wave(k):
    def bend(turn):
        turn = turn.copy()
        shoulder, elbow = spin((0, 1, 0), 0.42) @ spin((0, 0, 1), 0.2), spin((0, 1, 0), 1.42 + 0.40 * math.sin(k / 6 * math.tau)) @ spin((1, 0, 0), 1.2)
        for i, name in enumerate(bones):
            if name == 'upperarm_r': turn[i] = shoulder
            if name in ('lowerarm_r', 'hand_r') or (name.endswith('_r') and name.startswith(FINGERS)): turn[i] = elbow
        return turn
    return bend

poses = [pose('Sprint_Loop', k * FILM / DRAWINGS) for k in range(8)]
poses += [pose('Idle_Loop', k * 7.5) for k in range(8)]
poses += [pose('Idle_Loop', k * 3, wave(k)) for k in range(6)]
running, resting, waving = sample('Sprint_Loop', 2), sample('Idle_Loop', 0), sample('Idle_Loop', 0, wave(0))
poses += [stand(*between(running, resting, 0.4)), stand(*between(running, resting, 0.75)), stand(*between(resting, waving, 0.55))]
lowest = [at[:, 2].min() for at, _, _ in poses]
print('lowest', [round(v, 3) for v in lowest], 'tall', round(float(points[:, 2].max()), 3), 'points', len(points), 'triangles', len(order) // 3)

fine = [pose('Sprint_Loop', k * 0.5) for k in range(33)]
soles = {side: np.array([p[2][index[f'ball_{side}']] for p in fine]) for side in 'lr'}
pace = []
for track in soles.values():
    low = track[:, 2] < track[:, 2].min() + 0.02
    speed = np.diff(track[:, 1]) * FILM * 2
    pace += [s for s, a, b in zip(speed, low, low[1:]) if a and b]
print('pace', np.median(pace), [round(float(s), 2) for s in pace])

lift = -min(lowest[:8])
packed = [(np.stack([at[:, 1] * -1, at[:, 2] + (lift if i < 8 else -lowest[i]), at[:, 0] * -1], 1), np.stack([n[:, 1] * -1, n[:, 2], n[:, 0] * -1], 1)) for i, (at, n, _) in enumerate(poses)]
span = max(np.abs(at).max() for at, _ in packed) * 1.001
grid = np.stack([(points[:, 0] + points[:, 1] * 0.6), points[:, 2]], 1)
meta = {'points': len(points), 'order': len(order), 'poses': len(packed), 'span': float(span), 'paints': PAINT, 'pace': float(np.median(pace)), 'tall': float(points[:, 2].max())}
text = json.dumps(meta).encode(); text += b' ' * (-(len(text) + 4) % 4)
with open(out, 'wb') as f:
    f.write(struct.pack('<I', len(text))); f.write(text)
    f.write((grid * 8000).round().astype('<i2').tobytes())
    f.write(order.astype('<u2').tobytes()); f.write(b'\0' * (-(len(order) * 2) % 4))
    for at, _ in packed: f.write((at / span * 32767).round().astype('<i2').tobytes()); f.write(b'\0' * (-(len(points) * 6) % 4))
    f.write(coats.astype('u1').tobytes())
    for _, n in packed: f.write((n * 127).round().astype('i1').tobytes())
if '--look' in sys.argv: np.savez(out + '.npz', points=np.array([at for at, _ in packed]), normals=np.array([n for _, n in packed]), order=order, coats=coats)
