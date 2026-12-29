import bpy, glob, math, os, sys
import numpy as np
from mathutils import Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import pack

packs, out = sys.argv[sys.argv.index('--') + 1:][:2]
AXES = np.array([[0, -1, 0], [0, 0, 1], [-1, 0, 0]], float)
FINGERS = ('Index', 'Middle', 'Ring', 'Pinky', 'Thumb')
unit = lambda v: np.asarray(v, float) / max(np.linalg.norm(v), 1e-9)
def about(axis, angle): return np.array(Matrix.Rotation(angle, 3, unit(axis).tolist()))
def frame(along, hinge):
    along = unit(along); hinge = unit(np.asarray(hinge, float) - along * (along @ np.asarray(hinge, float)))
    return np.stack([along, hinge, np.cross(along, hinge)], 1)

def person(file, height, paint, triangles, head=1.1, drop=()):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glob.glob(f'{packs}/women/{file}*.glb')[0])
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    names = [b.name for b in rig.data.bones]
    index = {n: i for i, n in enumerate(names)}
    world = AXES @ np.array(rig.matrix_world)[:3, :3]
    rest = np.array([world @ np.array(b.head_local) for b in rig.data.bones])
    paints = list(dict.fromkeys(paint.values()))
    points, held, order, coats = [], [], [], []
    base, eyes = 0, []
    for obj in [o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature()]:
        for mod in list(obj.modifiers): obj.modifiers.remove(mod)
        for o in bpy.data.objects: o.select_set(False)
        obj.select_set(True); bpy.context.view_layer.objects.active = obj
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0003 / obj.matrix_world.to_scale()[0]); bpy.ops.object.mode_set(mode='OBJECT')
        share = triangles[next(k for k in triangles if k in obj.name)]
        for kind, wants in (('TRIANGULATE', {}), ('DECIMATE', {'ratio': share})):
            mod = obj.modifiers.new(kind, kind)
            for k, v in wants.items(): setattr(mod, k, v)
            bpy.ops.object.modifier_apply(modifier=mod.name)
        at = np.array([AXES @ np.array(obj.matrix_world @ v.co) for v in obj.data.vertices])
        w = np.zeros((len(at), len(names)))
        groups = [index.get(g.name) for g in obj.vertex_groups]
        for v in obj.data.vertices:
            for g in v.groups:
                if groups[g.group] is not None: w[v.index, groups[g.group]] += g.weight
        w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
        obj.data.calc_loop_triangles()
        for t in obj.data.loop_triangles:
            if obj.data.materials[t.material_index].name.startswith('Brown'): eyes += [at[i] for i in t.vertices]
            order.append([base + i for i in t.vertices]); coats.append(paints.index(paint['Boots'] if 'Boots' in paint and 'Feet' in obj.name else paint[obj.data.materials[t.material_index].name.split('.')[0]]))
        points.append(at); held.append(w); base += len(at)
    points, held = np.concatenate(points), np.concatenate(held)
    size = height / points[:, 1].max()
    points, rest = points * size, rest * size
    skull = held[:, index['Head']][:, None]
    points = points + skull * (points - rest[index['Head']]) * (head - 1)
    eyes = np.array(eyes) * size; eyes = eyes + (eyes - rest[index['Head']]) * (head - 1)
    order, coats = np.array(order), np.array(coats)
    for i, n in enumerate(names):
        if n.startswith('Foot'):
            side = 1 if n.endswith('R') else -1
            ankle = points[(points[:, 1] > .06 * size) & (points[:, 1] < .15 * size) & (points[:, 2] * side > 0)].mean(0)
            rest[i] = [ankle[0], .085 * size, ankle[2]]
    parent = [index[b.parent.name] if b.parent else -1 for b in rig.data.bones]
    for s in 'LR': parent[index[f'Foot.{s}']] = index[f'LowerLeg.{s}']; parent[index[f'UpperLeg.{s}']] = index['Hips']
    return dict(names=names, index=index, rest=rest, parent=parent, points=points, held=held, order=order, coats=coats, paints=paints, size=size, eyes=(float(np.abs(eyes[:, 2]).mean()), float(eyes[:, 1].mean())))

def wear(who, heap, bone):
    base = len(who['points'])
    who['points'] = np.concatenate([who['points'], np.array(heap.at)])
    who['held'] = np.concatenate([who['held'], np.eye(len(who['names']))[[who['index'][bone]] * len(heap.at)]])
    who['order'] = np.concatenate([who['order'], np.array(heap.order) + base])
    for c in heap.coats:
        if c not in who['paints']: who['paints'].append(c)
    who['coats'] = np.concatenate([who['coats'], [who['paints'].index(c) for c in heap.coats]])

def face(who, smile=-.074):
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    skin_ = np.array([c == who['paints'].index('skin') for c in who['coats']])
    head = who['held'][who['order'][:, 0], who['index']['Head']] > .5
    tree = BVHTree.FromPolygons(who['points'].tolist(), who['order'][skin_ & head].tolist())
    apart, level = who['eyes']; print('eyes', who['eyes'])
    heap = Heap()
    def dab(z, y, wide, high, deep=.005):
        spot, normal, _, _ = tree.ray_cast(Vector((1, y, z)), Vector((-1, 0, 0)))
        if normal is None: print('  missed', z, y); return
        turn = np.array(Vector((1, 0, 0)).rotation_difference(normal).to_matrix())
        before = len(heap.at); heap.bead(np.zeros(3), np.array([deep, high, wide]), 'dark')
        for i in range(before, len(heap.at)): heap.at[i] = turn @ heap.at[i] + np.array(spot)
    for s in (1, -1): dab(s * apart, level, .0095, .0150)
    for z in np.linspace(-.020, .020, 6): dab(z, level + smile + z * z * 14, .0058, .0034, .004)
    wear(who, heap, 'Head')

def chain(who, turn, hips, joints=None):
    joints = joints or {}
    at = np.zeros_like(who['rest'])
    done = set()
    def go(i):
        if i in done: return
        p = who['parent'][i]
        if who['names'][i] in ('Root', 'Body', 'Hips'): at[i] = hips + (who['rest'][i] - who['rest'][who['index']['Hips']])
        elif who['names'][i] in joints: at[i] = joints[who['names'][i]]
        else:
            go(p); at[i] = at[p] + turn[p] @ (who['rest'][i] - who['rest'][p])
        done.add(i)
    for i in range(len(at)): go(i)
    return at

def skin(who, turn, at):
    p = np.einsum('vb,vbi->vi', who['held'], np.einsum('bij,vbj->vbi', turn, who['points'][:, None] - who['rest'][None]) + at[None])
    o = who['order']; face = np.cross(p[o[:, 1]] - p[o[:, 0]], p[o[:, 2]] - p[o[:, 0]])
    n = np.zeros_like(p)
    for k in range(3): np.add.at(n, o[:, k], face)
    spots, same = np.unique(who['points'].round(4), axis=0, return_inverse=True)
    pool = np.zeros_like(spots); np.add.at(pool, same.reshape(-1), n); n = pool[same.reshape(-1)]
    return p, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

def reach(top, goal, a, b, pole):
    span = np.asarray(goal, float) - top; far = np.linalg.norm(span)
    if far > (a + b) * .998: print('  stretched', round(float(far - a - b), 3)); goal = top + span * (a + b) * .998 / far; far = (a + b) * .998
    way = unit(goal - top)
    side = unit(np.asarray(pole, float) - way * (way @ np.asarray(pole, float)))
    c = (a * a + far * far - b * b) / (2 * a * far)
    return top + way * a * c + side * a * math.sqrt(max(0, 1 - c * c)), goal

def limb(who, turn, at, upper, lower, end, goal, pole, hinge):
    i, j, k = (who['index'][n] for n in (upper, lower, end)); r = who['rest']
    knee, goal = reach(at[i], goal, np.linalg.norm(r[j] - r[i]), np.linalg.norm(r[k] - r[j]), pole)
    bend = np.cross(knee - at[i], goal - knee)
    turn[i] = frame(knee - at[i], bend) @ frame(r[j] - r[i], hinge).T
    turn[j] = frame(goal - knee, bend) @ frame(r[k] - r[j], hinge).T
    at[j], at[k] = knee, goal

def hold(who, turn, at, side, grip=1.0):
    wrist = who['index'][f'Wrist.{side}']
    out_ = 1 if side == 'R' else -1
    for i, n in enumerate(who['names']):
        if not n.endswith(f'.{side}') or not n.startswith(FINGERS): continue
        digit = int(n[-3])
        curl = {1: .55, 2: 1.35, 3: 2.1, 4: 2.5}[digit] * grip * (.5 if n.startswith('Thumb') else 1)
        turn[i] = turn[wrist] @ about([1, 0, 0], curl * out_)
    for i, n in enumerate(who['names']):
        if n.endswith(f'.{side}') and n.startswith(FINGERS):
            p = who['parent'][i]; at[i] = at[p] + turn[p] @ (who['rest'][i] - who['rest'][p])

def blank(who): return np.repeat(np.eye(3)[None], len(who['names']), 0)
def ride_along(who, turn, tops):
    for n in who['names']:
        i = who['index'][n]
        for top, own in tops:
            if n in own or (own and any(n.startswith(o) for o in own)): turn[i] = top
def cloth(who): return np.stack([who['points'][:, 0] + who['points'][:, 2] * .6, who['points'][:, 1] + who['points'][:, 2] * .25], 1)
def sheet(who): return dict(grid=cloth(who), order=who['order'].reshape(-1), coats=who['coats'])
def report(name, who, poses): print(name, 'points', len(who['points']), 'triangles', len(who['order']), 'poses', len(poses), 'low', [round(float(p[:, 1].min()), 3) for p, _ in poses])
def between(a, b, t):
    n = a[1] * (1 - t) + b[1] * t
    return a[0] * (1 - t) + b[0] * t, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

BIKE = .86
HUB = {'back': (-.545, -.28), 'front': (.565, -.28), 'crank': (-.062, -.283)}
FLOOR = .675
place = lambda x, y, z=0: np.array([x, y + FLOOR, z]) * BIKE
CRANK = .17

def bicycle():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{packs}/bicycle/city-commuter-bicycle.glb')
    obj = next(o for o in bpy.data.objects if o.type == 'MESH')
    picture = next(i for i in bpy.data.images if i.name.startswith('diffuse'))
    wide, high = picture.size
    dye = np.array(picture.pixels[:]).reshape(high, wide, -1)[:, :, :3]
    bpy.context.view_layer.objects.active = obj; obj.select_set(True)
    for kind, wants in (('TRIANGULATE', {}),):
        mod = obj.modifiers.new(kind, kind); bpy.ops.object.modifier_apply(modifier=mod.name)
    raw = np.array([v.co for v in obj.data.vertices])
    seat = np.array([[raw[v] for v in p.vertices] for p in obj.data.polygons]).mean(1)
    x, y, z = seat[:, 1], seat[:, 2], seat[:, 0]
    gone = np.zeros(len(seat), bool)
    for hub in ('back', 'front'):
        r = np.hypot(x - HUB[hub][0], y - HUB[hub][1])
        gone |= (r < .402) & (r > .04) & (np.abs(z) < .042)
        gone |= (r < .325) & (r > .29) & (np.abs(z) < .06)
    gone |= (y < -.43) & (x > -.14) & (x < .03)
    gone |= (y < -.262) & (x > -.14) & (x < .02) & (np.abs(z) > .058)
    gone |= (np.abs(z) > .10) & (y > -.26) & (y < .12)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    for p in obj.data.polygons: p.select = bool(gone[p.index])
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
    mod = obj.modifiers.new('d', 'DECIMATE'); mod.ratio = 3000 / len(obj.data.polygons); bpy.ops.object.modifier_apply(modifier=mod.name)
    uv = obj.data.uv_layers.active.data
    at = np.array([[v.co[1], v.co[2] + FLOOR, v.co[0]] for v in obj.data.vertices]) * BIKE
    n = np.array([[v.normal[1], v.normal[2], v.normal[0]] for v in obj.data.vertices])
    order, coats = [], []
    for p in obj.data.polygons:
        mid = np.mean([uv[i].uv[:] for i in p.loop_indices], 0) % 1
        c = dye[min(high - 1, int(mid[1] * high)), min(wide - 1, int(mid[0] * wide))]
        spot = at[list(p.vertices)].mean(0) / BIKE; h = spot[1] - FLOOR
        if spot[0] < -.41 and h > .165: coat = 'tan'
        elif h > .4 and -.46 < spot[0] < -.05: coat = 'trunk'
        elif c[0] > c[2] * 1.5 and h > .5: coat = 'trunk'
        elif spot[0] < -.88 and -.06 < h < .02: coat = 'red'
        elif c.mean() > .3: coat = 'stone'
        else: coat = 'mint'
        order.append(list(p.vertices)); coats.append(coat)
    used, again = np.unique(np.array(order), return_inverse=True)
    return at[used], n[used], again.reshape(-1, 3).tolist(), coats

class Heap:
    def __init__(self): self.at, self.n, self.order, self.coats = [], [], [], []
    def add(self, at, n, order, coat):
        base = len(self.at); self.at += list(at); self.n += list(n); self.order += [[base + i for i in t] for t in order]; self.coats += [coat] * len(order) if isinstance(coat, str) else coat
    def tube(self, path, r, coat, sides=5, ring=False):
        path = np.array(path, float); many = len(path); at, n, order = [], [], []
        for i, p in enumerate(path):
            along = unit(path[(i + 1) % many if ring else min(many - 1, i + 1)] - path[(i - 1) % many if ring else max(0, i - 1)])
            a = unit(np.cross(along, [0, 0, 1] if abs(along[2]) < .9 else [1, 0, 0])); b = np.cross(along, a)
            for s in range(sides):
                d = a * math.cos(s / sides * math.tau) + b * math.sin(s / sides * math.tau)
                at.append(p + d * r); n.append(d)
        for i in range(many if ring else many - 1):
            for s in range(sides):
                p, q = i * sides + s, i * sides + (s + 1) % sides
                u, v = (p + sides) % (many * sides), ((i + 1) % many) * sides + (s + 1) % sides
                order += [[p, u, q], [q, u, v]]
        self.add(at, n, order, coat)
    def lathe(self, rings, coat, sides=14, spot=(0, 0, 0)):
        at, n, order = [], [], []
        for k, (r, y) in enumerate(rings):
            (r0, y0), (r1, y1) = rings[max(0, k - 1)], rings[min(len(rings) - 1, k + 1)]
            slope = unit([y1 - y0, r0 - r1, 0]) if (r0, y0) != (r1, y1) else np.array([0, 1, 0])
            for s in range(sides):
                a = s / sides * math.tau; c, d = math.cos(a), math.sin(a)
                at.append([r * c + spot[0], y + spot[1], r * d + spot[2]]); n.append([slope[0] * c, slope[1], slope[0] * d])
        for k in range(len(rings) - 1):
            for s in range(sides):
                p, q = k * sides + s, k * sides + (s + 1) % sides
                order += [[p, p + sides, q], [q, p + sides, q + sides]]
        self.add(at, n, order, coat)
    def bead(self, spot, size, coat, turn=0):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); o = bpy.context.view_layer.objects.active
        p = np.array([v.co for v in o.data.vertices]) @ about([.3, 1, .2], turn).T
        self.add(p * size + spot, p, [list(f.vertices) for f in o.data.polygons], coat); bpy.data.objects.remove(o)
    def write(self, name):
        at, n, order = np.array(self.at), np.array(self.n), np.array(self.order)
        paints = list(dict.fromkeys(self.coats))
        n = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        pack(f'{out}/{name}.bin', np.stack([at[:, 0] + at[:, 2] * .6, at[:, 1] + at[:, 2] * .3], 1), order.reshape(-1), np.array([paints.index(c) for c in self.coats]), [(at, n)], paints)
        print(name, 'points', len(at), 'triangles', len(order))

circle = lambda r, many, z=0: [[math.cos(i / many * math.tau) * r, math.sin(i / many * math.tau) * r, z] for i in range(many)]
def rolling():
    wheel = Heap()
    wheel.tube(circle(.372 * BIKE, 22), .024 * BIKE, 'iron', 6, True)
    wheel.tube(circle(.335 * BIKE, 22), .012 * BIKE, 'stone', 4, True)
    wheel.tube([[0, 0, -.045 * BIKE], [0, 0, .045 * BIKE]], .02 * BIKE, 'stone', 6)
    for i in range(12):
        a = i / 12 * math.tau; z = .03 * BIKE * (1 if i % 2 else -1)
        wheel.tube([[math.cos(a + .25) * .015, math.sin(a + .25) * .015, z], [math.cos(a) * .33 * BIKE, math.sin(a) * .33 * BIKE, 0]], .0035, 'stone', 3)
    wheel.write('wheel')
    crank = Heap()
    for s in (1, -1): crank.tube([[0, 0, s * .055], [0, 0, s * .075], [CRANK * s, 0, s * .085]], .012, 'stone', 5)
    crank.tube(circle(.075, 14, .05), .006, 'stone', 4, True)
    crank.write('crank')
    pedal = Heap()
    pedal.tube([[-.045, 0, 0], [.045, 0, 0]], .018, 'iron', 4); pedal.tube([[-.045, 0, .06], [.045, 0, .06]], .018, 'iron', 4); pedal.tube([[0, 0, -.03], [0, 0, .08]], .01, 'iron', 4)
    pedal.write('pedal')
    bike = Heap(); bike.add(*bicycle())
    rng = np.random.default_rng(3)
    for i in range(16):
        spot = place(-.63 + rng.uniform(-.12, .12), .47 + rng.uniform(0, .08), rng.uniform(-.1, .1))
        bike.bead(spot, .038 * rng.uniform(.8, 1.3), ['may', 'may', 'gold', 'heath', 'green'][i % 5], i)
    bike.tube([place(-.74, .36, .06), place(-.7, .66, .1)], .028, 'thatch', 6); bike.tube([place(-.5, .36, -.05), place(-.56, .62, -.1)], .026, 'thatch', 6)
    bike.write('bike')

def rider():
    who = person('animated-woman-qJ2gsTUBHL', 1.64, {'White': 'white', 'Skin': 'skin', 'Hair_Blond': 'curl', 'Hair_Brown': 'curl', 'Brown': 'skin', 'Orange': 'heath', 'Grey': 'white'}, {'Body': .30, 'Feet': .5, 'Head': .36, 'Legs': .75}, 1.14)
    face(who)
    ix, r = who['index'], who['rest']
    saddle = place(-.235, .505)
    def sit(theta, wave=None, grounded=None, look=0, sway=0):
        turn = blank(who); lean = -.20
        hips = saddle + [0, .075, 0]
        if grounded is not None: hips = hips + np.array([.02, -.045, -.02])
        sit_ = about([0, 0, 1], lean) @ about([1, 0, 0], sway)
        back = about([0, 0, 1], lean - .14) @ about([1, 0, 0], -sway * .6)
        head = about([0, 1, 0], look) @ about([0, 0, 1], -.02)
        for n in who['names']:
            turn[ix[n]] = sit_ if n in ('Root', 'Body', 'Hips', 'Abdomen') else head if n == 'Head' else (about([0, 1, 0], look * .3) @ back)
        at = chain(who, turn, hips)
        for s, side, start in (('R', 1, 0), ('L', -1, math.pi)):
            a = theta + start
            pedal = place(*HUB['crank']) + [math.cos(a) * CRANK, math.sin(a) * CRANK, side * .13]
            tip = -.22 + .16 * math.sin(a) - .1 * math.cos(a)
            foot = about([0, 0, 1], tip) @ about([0, 1, 0], -side * .06)
            i = ix[f'Foot.{s}']
            sole = np.array([.105, -r[i][1] + .004, 0]) * [1, 1, 1]
            ankle = pedal + [0, .02, 0] - foot @ sole
            if grounded is not None and s == 'L':
                foot = about([0, 0, 1], -.34) @ about([0, 1, 0], .22)
                ankle = np.array(grounded) - foot @ np.array([.12, -r[i][1], 0])
            limb(who, turn, at, f'UpperLeg.{s}', f'LowerLeg.{s}', f'Foot.{s}', ankle, [1, .35, side * (.10 if grounded is None or s == 'R' else .5)], [0, 0, -1])
            turn[i] = foot
            grip = place(.245, .62, side * .318)
            if s == 'L' and wave is not None:
                top = at[ix['UpperArm.L']]
                goal = top + np.array([.12, .33, -.19 - .09 * math.sin(wave)])
                limb(who, turn, at, 'UpperArm.L', 'LowerArm.L', 'Wrist.L', goal, [-.15, -.5, -1], [0, -1, 0])
                turn[ix['Wrist.L']] = frame([0, 1, -.30 - .32 * math.sin(wave + .5)], [1, 0, 0]) @ frame([0, 0, -1], [0, -1, 0]).T
                hold(who, turn, at, 'L', .08)
            else:
                hand = frame(unit([.86, -.38, -side * .12]), unit([-.25, -.75, -side * .65])) @ frame([0, 0, side], [0, -1, 0]).T
                wrist = grip - hand @ np.array([0, -.035, side * .06])
                limb(who, turn, at, f'UpperArm.{s}', f'LowerArm.{s}', f'Wrist.{s}', wrist, [-.35, -.8, side * .55], [0, side, 0])
                turn[ix[f'Wrist.{s}']] = hand
                hold(who, turn, at, s)
        return skin(who, turn, at)
    spin = lambda k: -k / 12 * math.tau
    sway = lambda k: .035 * math.sin(spin(k))
    ground = [place(*HUB['crank'])[0] + .06, 0, -.27]
    tilt = .12
    down = np.array([ground[0], math.sin(tilt) * abs(ground[2]) / 1, ground[2]])
    LEVEL = -.35
    poses = [sit(spin(k), sway=sway(k)) for k in range(12)]
    poses += [sit(spin(k), wave=k / 6 * math.tau, look=.42, sway=sway(k)) for k in range(12)]
    poses += [sit(LEVEL + 0, wave=k / 6 * math.tau, grounded=down, look=.5) for k in range(6)]
    poses += [sit(LEVEL, grounded=down, look=.5 + .05 * math.sin(k / 4 * math.tau), sway=.012 * math.sin(k / 4 * math.tau)) for k in range(4)]
    poses += [between(poses[0], poses[12], .5), between(poses[28], sit(LEVEL), .5)]
    report('rider', who, poses)
    s = sheet(who); pack(f'{out}/rider.bin', s['grid'], s['order'], s['coats'], poses, who['paints'], tall=1.64)

NAMES = {'pelvis': ('Root', 'Body', 'Hips'), 'spine_01': ('Abdomen',), 'spine_02': ('Torso',), 'spine_03': ('Chest',), 'neck_01': ('Neck',), 'Head': ('Head',)}
for s, t in (('l', 'L'), ('r', 'R')):
    NAMES |= {f'clavicle_{s}': (f'Shoulder.{t}',), f'upperarm_{s}': (f'UpperArm.{t}',), f'lowerarm_{s}': (f'LowerArm.{t}',), f'hand_{s}': (f'Wrist.{t}',), f'thigh_{s}': (f'UpperLeg.{t}',), f'calf_{s}': (f'LowerLeg.{t}',), f'foot_{s}': (f'Foot.{t}',)}
    for f in FINGERS: NAMES |= {f'{f.lower()}_0{k}_{s}': tuple(f'{f}{j}.{t}' for j in ((k,) if k < 3 else (3, 4))) for k in (1, 2, 3)}

def moves(who, files):
    clips = {}
    for file in files:
        known, acts = set(bpy.data.objects), set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=glob.glob(f'{packs}/{file}')[0])
        rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE' and o not in known)
        for track in list(rig.animation_data.nla_tracks): rig.animation_data.nla_tracks.remove(track)
        for a in bpy.data.actions:
            if a not in acts: clips[a.name.split('|')[-1]] = (rig, a)
    rise = who['rest'][who['index']['Hips']][1] / .917
    def sample(clip, t, bend=None):
        rig, action = clips[clip]
        for bone in rig.pose.bones: bone.matrix_basis.identity()
        rig.animation_data.action = action; rig.animation_data.action_slot = action.slots[0]
        start, end = action.frame_range; frame_ = start + (end - start) * t
        bpy.context.scene.frame_set(int(frame_), subframe=frame_ % 1)
        turn = blank(who); hips = who['rest'][who['index']['Hips']].copy()
        for name, mine in NAMES.items():
            if name not in rig.pose.bones: continue
            now, was = rig.pose.bones[name].matrix, rig.data.bones[name].matrix_local
            delta = AXES @ np.array(now.to_3x3().normalized() @ was.to_3x3().normalized().inverted()) @ AXES.T
            for n in mine:
                if n in who['index']: turn[who['index'][n]] = delta
            if name == 'pelvis': hips = hips + AXES @ np.array(now.translation - was.translation) * rise
        if bend: bend(turn)
        at = chain(who, turn, hips)
        return turn, at
    return sample

def can():
    heap = Heap()
    heap.lathe([(.001, -.36), (.105, -.36), (.112, -.34), (.100, -.14), (.092, -.13), (.06, -.115)], 'stone', 12)
    heap.lathe([(.112, -.335), (.117, -.33), (.115, -.31)], 'mint', 12)
    heap.tube([[.09, -.31, 0], [.20, -.22, 0], [.31, -.10, 0]], .017, 'stone', 6)
    heap.tube([[.30, -.105, 0], [.345, -.07, 0]], .036, 'mint', 7)
    heap.tube([[-.095, -.16, 0], [-.075, -.05, 0], [0, 0, 0], [.07, -.05, 0], [.085, -.135, 0]], .013, 'mint', 5)
    return heap

def gardener():
    who = person('animated-woman-nIItLV9nxS', 1.60, {'Skin': 'skin', 'LimeGreen': 'heath', 'Gold': 'gold', 'Red': 'curl', 'Brown': 'skin', 'Boots': 'gold'}, {'Body': .30, 'Feet': .5, 'Head': .30, 'Legs': .9}, 1.14)
    face(who)
    ix, r = who['index'], who['rest']
    top = who['points'][:, 1].max()
    hat = Heap(); mid = [r[ix['Head']][0] - .012, top - .072, 0]
    hat.lathe([(.232, -.040), (.228, -.027), (.17, 0), (.128, .012), (.124, .05), (.108, .092), (.06, .115), (.001, .12)], 'tan', 16, mid)
    hat.lathe([(.232, -.042), (.17, -.006), (.12, .006)], 'thatch', 16, mid)
    hat.lathe([(.131, .012), (.129, .04)], 'mint', 16, mid)
    back = about([0, 0, 1], .24)
    hat.at = [back @ (np.array(p) - mid) + mid for p in hat.at]; hat.n = [back @ np.array(n) for n in hat.n]
    wear(who, hat, 'Head')
    sample = moves(who, ['moves2/*/Unreal-Godot/UAL2_Standard.glb'])
    tin = can(); many = 18
    drop = Heap()
    for i in range(many): drop.bead(np.zeros(3), np.array([.013, .034, .013]), 'glint')
    body = len(who['points'])
    for heap in (tin, drop): wear(who, heap, 'Root')
    tins = slice(body, body + len(tin.at)); drops = slice(body + len(tin.at), None); each = len(drop.at) // many
    ease = lambda a, b, t: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, (t - a) / (b - a))))
    def pour(t): return max(ease(.20, .33, t) * (1 - ease(.52, .62, t)), ease(.68, .76, t) * (1 - ease(.86, .95, t)))
    def carry(turn, at, tip, yaw, flow):
        p, n = skin(who, turn, at)
        palm = at[ix['Wrist.R']] + turn[ix['Wrist.R']] @ np.array([0, -.03, .075])
        pose = about([0, 1, 0], yaw) @ about([0, 0, 1], -tip)
        p[tins] = np.array(tin.at) @ pose.T + palm; n[tins] = np.array(tin.n) @ pose.T
        rose = palm + pose @ np.array([.36, -.06, 0]); way = about([0, 1, 0], yaw) @ np.array([1, 0, 0])
        for i in range(many):
            u = ((i / many) + flow[1]) % 1
            wet = flow[0](u)
            here = drops.start + i * each
            fall = u * .52; side = math.sin(i * 2.4) * .06 * (.4 + u)
            spot = rose + way * (.02 + .55 * fall) + [0, .15 * fall - 4.9 * fall * fall, 0] + np.cross(way, [0, 1, 0]) * side
            p[here:here + each] = np.array(drop.at[i * each:(i + 1) * each]) * (1 if wet and spot[1] > .02 else 0) + (spot if wet and spot[1] > .02 else palm)
        return p, n
    LOOP = 23
    poses = []
    for k in range(LOOP):
        t = k / LOOP
        turn, at = sample('Farm_Watering', t)
        poses.append(carry(turn, at, pour(t) * .95, 0, (lambda u, t=t: pour(t - u * .14) > .75, k * .37)))
    def greet(wave, much, sway=0):
        turn, at = sample('Farm_Watering', .02)
        hips = at[ix['Hips']]
        for i, n in enumerate(who['names']):
            if n in ('Abdomen', 'Torso', 'Chest', 'Neck') or n.startswith(('Shoulder', 'UpperArm', 'LowerArm', 'Wrist', *FINGERS)): turn[i] = about([0, 1, 0], much * {'Abdomen': .15, 'Torso': .35}.get(n, .6)) @ about([1, 0, 0], sway) @ turn[i]
            if n == 'Head': turn[i] = about([0, 1, 0], much * 1.15) @ about([0, 0, 1], .10)
        at = chain(who, turn, hips)
        if wave is not None:
            shoulder = at[ix['UpperArm.L']]; spun = about([0, 1, 0], much * .8)
            goal = shoulder + spun @ np.array([.12, .32, -.19 - .09 * math.sin(wave)])
            limb(who, turn, at, 'UpperArm.L', 'LowerArm.L', 'Wrist.L', goal, spun @ np.array([-.15, -.5, -1]), [0, -1, 0])
            turn[ix['Wrist.L']] = frame(spun @ np.array([0, 1, -.30 - .32 * math.sin(wave + .5)]), spun @ np.array([1, 0, 0])) @ frame([0, 0, -1], [0, -1, 0]).T
            hold(who, turn, at, 'L', .08)
        return carry(turn, at, 0, much * .4, (lambda u: False, 0))
    poses += [greet(None, .45), greet(None, .95)]
    poses += [greet(k / 6 * math.tau, 1.25) for k in range(6)]
    poses += [greet(None, 1.2, .012 * math.sin(k / 4 * math.tau)) for k in range(4)]
    report('gardener', who, poses)
    s = sheet(who); pack(f'{out}/gardener.bin', s['grid'], s['order'], s['coats'], poses, who['paints'], tall=1.7)

if 'rider' in sys.argv: rider()
if 'gardener' in sys.argv: gardener()
if 'bike' in sys.argv: rolling()
