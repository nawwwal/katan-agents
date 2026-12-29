import bpy, glob, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from figure import pack

packs, out = sys.argv[sys.argv.index('--') + 1:][:2]
SIZE = .235
GALLOP, WALK = 4.4 / 12, 1.2 / 12
PAINT = {'Main': 'rust', 'Main_Light': 'fur', 'Black': 'dark', 'Eyes_White': 'fur', 'Eyes_Pupil': 'dark', 'Eyes_Black': 'dark'}
PAINTS = ['rust', 'fur', 'dark']

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 24
bpy.ops.import_scene.gltf(filepath=glob.glob(packs + '/animals/shiba-inu-*.glb')[0])
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.find_armature())
clips = {}
for action in bpy.data.actions: clips.setdefault(action.name.split('|')[-1].split('.')[0], action)
for track in list(rig.animation_data.nla_tracks): rig.animation_data.nla_tracks.remove(track)

AXES = np.array([[0, -1, 0, 0], [0, 0, 1, 0], [-1, 0, 0, 0], [0, 0, 0, 1 / SIZE]]) * SIZE
world = AXES @ np.array(rig.matrix_world)
home = np.linalg.inv(world)
names = [b.name for b in rig.data.bones]
index = {name: i for i, name in enumerate(names)}
rest = np.array([(world @ np.array([*b.head_local, 1]))[:3] for b in rig.data.bones])

raw = np.array([v.co for v in body.data.vertices])
spots, first, same = np.unique(raw.round(4), axis=0, return_index=True, return_inverse=True)
same = same.reshape(-1)
points = (np.c_[raw[first], np.ones(len(first))] @ (AXES @ np.array(body.matrix_world)).T)[:, :3]
held = np.zeros((len(first), len(names)))
groups = [index.get(g.name) for g in body.vertex_groups]
for row, i in enumerate(first):
    for g in body.data.vertices[i].groups: held[row, groups[g.group]] += g.weight
held /= held.sum(1, keepdims=True)
body.data.calc_loop_triangles()
sides = [(same[list(t.vertices)], PAINTS.index(PAINT[body.data.materials[t.material_index].name.split('.')[0]])) for t in body.data.loop_triangles]
sides = [(t, coat) for t, coat in sides if len(set(t)) == 3]
order, coats = np.array([t for t, _ in sides]), np.array([c for _, c in sides])

PAWS = {'fl': ('IKFrontLeg.L', 'FF.L'), 'fr': ('IKFrontLeg.R', 'FF.R'), 'hl': ('IKBackLeg.L', 'FFB.L'), 'hr': ('IKBackLeg.R', 'FFB.R')}
soles = {leg: held[:, [index[n] for n in pair]].sum(1) > .6 for leg, pair in PAWS.items()}
soles = {leg: own & (points[:, 1] < points[own, 1].min() + .02) for leg, own in soles.items()}

def sample(clip, t):
    action = clips[clip]
    for bone in rig.pose.bones: bone.matrix_basis.identity()
    rig.animation_data.action = action; rig.animation_data.action_slot = action.slots[0]
    start, end = action.frame_range
    frame = start + (end - start) * t
    bpy.context.scene.frame_set(int(frame), subframe=frame % 1)
    return np.array([world @ np.array(rig.pose.bones[n].matrix @ rig.data.bones[n].matrix_local.inverted()) @ home for n in names])

def skin(move):
    at = np.einsum('vb,bij,vj->vi', held, move, np.c_[points, np.ones(len(points))])[:, :3]
    face = np.cross(at[order[:, 1]] - at[order[:, 0]], at[order[:, 2]] - at[order[:, 0]])
    n = np.zeros_like(at)
    for k in range(3): np.add.at(n, order[:, k], face)
    return at, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)

joint = lambda move, name: (move[index[name]] @ [*rest[index[name]], 1])[:3]
def shift(v): m = np.eye(4); m[:3, 3] = v; return m
def spin(angle, spot, axis='z'):
    c, s = math.cos(angle), math.sin(angle)
    m = np.eye(4); m[:3, :3] = [[c, -s, 0], [s, c, 0], [0, 0, 1]] if axis == 'z' else [[c, 0, s], [0, 1, 0], [-s, 0, c]]
    return shift(spot) @ m @ shift(-np.array(spot))
heading = lambda v: math.atan2(v[1], v[0])
def put(move, name, m): move[index[name]] = m @ move[index[name]]
short = []

def tread(move, leg, x=None, y=None, tip=0):
    side = leg[1].upper()
    paw = [n for n in PAWS[leg]]
    at = skin(move)[0][soles[leg]]
    old = joint(move, paw[0])
    if tip:
        for n in paw: put(move, n, spin(tip, old))
        at = skin(move)[0][soles[leg]]
    go = np.array([0 if x is None else x - at[:, 0].mean(), 0 if y is None else y - at[:, 1].min(), 0])
    for n in paw: put(move, n, shift(go))
    ankle = joint(move, paw[0])
    if leg[0] == 'f':
        chain, bend = [f'FrontUpperLeg.{side}', f'FrontLowerLeg.{side}'], None
        root = f'FrontShoulder.{side}'
        ends = [joint(move, chain[0]), joint(move, chain[1]), old]
    else:
        hock = joint(move, f'BackLowerLeg.{side}')
        turn = spin(tip * .6, old)
        lift = shift(go) @ turn
        put(move, f'BackLowerLeg.{side}', lift)
        ends = [joint(move, f'BackLeg.{side}'), joint(move, f'BackUpperLeg.{side}'), hock]
        ankle = (lift @ [*hock, 1])[:3]
        chain, root = [f'BackLeg.{side}', f'BackUpperLeg.{side}'], f'BackShoulder.{side}'
    top, knee, foot = ends
    a, b = np.linalg.norm((knee - top)[:2]), np.linalg.norm((foot - knee)[:2])
    way = -1 if leg[0] == 'f' else 1
    pull = np.array([np.clip((ankle - top)[0] * .3, -.06, .06) if leg[0] == 'f' else 0, 0, 0])
    far = np.linalg.norm((ankle - top - pull)[:2])
    if far < abs(a - b) + .004: short.append((leg, 'folded', round(float(far), 3)))
    if far > a + b - .001:
        extra = (ankle - top - pull) * (1 - (a + b - .001) / far); extra[2] = 0
        pull = pull + extra; short.append((leg, round(float(np.linalg.norm(extra)), 3)))
    if np.abs(pull).max() > 0:
        for n in (root, *chain): put(move, n, shift(pull))
    top, knee = top + pull, knee + pull
    foot = foot + pull
    span = ankle - top; far = min(np.linalg.norm(span[:2]), a + b - .001)
    corner = math.acos(np.clip((a * a + far * far - b * b) / (2 * a * far), -1, 1))
    first_turn = heading(span) + way * corner - heading(knee - top)
    new = top + np.array([math.cos(heading(span) + way * corner) * a, math.sin(heading(span) + way * corner) * a, knee[2] - top[2]])
    put(move, chain[0], spin(first_turn, top))
    put(move, chain[1], shift(new - knee) @ spin(heading(ankle - new) - heading(foot - knee), knee))

def sink(move, y):
    for n in names:
        if n.startswith(('IK', 'FF', 'Pole')): continue
        put(move, n, shift([0, y, 0]))
def wag(move, amount, late=0):
    tail = ['Tail1', 'Tail2', 'Tail3']
    for i, n in enumerate(tail):
        spot = joint(move, n)
        for later in tail[i:]: put(move, later, spin(math.radians(amount) * (.5, .3, .3)[i], spot, 'y'))
def perk(move, amount):
    for side in 'LR':
        spot = joint(move, f'Ear1.{side}')
        for k in range(1, 5): put(move, f'Ear{k}.{side}', spin(math.radians(amount), spot))

swing = lambda k, of, amount, late=0: amount * math.sin((k + late) / of * math.tau)

def gallop(k):
    move = sample('Gallop', (3 + 4 * k) / 24)
    at = skin(move)[0]
    seen = {leg: at[own] for leg, own in soles.items()}
    sink(move, [-.035, -.035, -.03, -.02, -.01, 0][k])
    for leg, start, middle, own, s in (('fl', 0, .27, .25, 1.25), ('fr', 1, .27, .28, 1.2), ('hl', 2, -.09, .04, .85), ('hr', 3, -.09, .04, .85)):
        i = (k - start) % 6
        if i < 2: tread(move, leg, middle + (GALLOP / 2 if i == 0 else -GALLOP / 2), 0)
        else: tread(move, leg, middle + (seen[leg][:, 0].mean() - own) * s, max(.02, seen[leg][:, 1].min() * 1.15))
    perk(move, [30, 42, 26, 14, 24, 40][k]); wag(move, swing(k, 6, 14))
    return move

def walk(k):
    move = sample('Walk', k / 8)
    sink(move, -.012)
    for leg, mid, middle in (('fl', 2, .30), ('fr', 6, .30), ('hl', 0, -.17), ('hr', 4, -.17)):
        i = (k - mid + 4) % 8 - 4
        if abs(i) <= 2: tread(move, leg, middle - WALK * i, 0)
        else:
            on, high, tip = {'f': {3: (-.10, .055, -.5), -4: (.03, .075, -.45), -3: (.17, .045, .1)}, 'h': {3: (-.14, .03, -.15), -4: (-.02, .02, 0), -3: (.13, .02, .1)}}[leg[0]][i]
            tread(move, leg, middle + on, high, tip)
    wag(move, swing(k, 8, 22))
    return move

def still(clip, t, tail=0, ears=0):
    move = sample(clip, t)
    wag(move, tail); perk(move, ears)
    return move

plan = [gallop(k) for k in range(6)] + [walk(k) for k in range(8)]
plan += [still('Jump_ToIdle', t / 16, 0, 20) for t in (12, 13)]
plan += [still('Idle', k / 6, swing(k, 6, 60), swing(k, 6, 8)) for k in range(6)]
hops = [(5, -.20, 20), (6, -.09, 10), (7, -.08, 0), (8, -.08, -10), (9, -.10, 0), (10, -.13, 25), (11, -.17, 35), (12, -.134, 20), (13, -.092, 10)]
ready = len(plan)
plan += [None, *(shift([x, 0, 0]) @ still('Jump_ToIdle', t / 16, 0, e) for t, x, e in hops), None]
plan += [still('Eating', t, tail) for t, tail in ((.05, 10), (.09, 20))]
plan += [still('Eating', .22 + k * .08, swing(k, 6, 34), swing(k, 3, 6)) for k in range(6)]
poses = [move is not None and skin(move) for move in plan]
def between(a, b, t):
    n = a[1] * (1 - t) + b[1] * t
    return a[0] * (1 - t) + b[0] * t, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
stood = skin(still('Idle', 0))
poses[ready] = between(stood, poses[ready + 1], .5)
poses[ready + 10] = between(poses[ready + 9], stood, .55)
print('reach', short)
for k, (at, _) in enumerate(poses): print(k, 'low', round(float(at[:, 1].min()), 3), {leg: (round(float(at[own, 0].mean()), 3), round(float(at[own, 1].min()), 3)) for leg, own in soles.items()})
grid = np.stack([points[:, 0] + points[:, 2] * .6, points[:, 1] + points[:, 2] * .25], 1)
print('points', len(points), 'triangles', len(order))
pack(out, grid, order.reshape(-1), coats, poses, PAINTS, tall=float(points[:, 1].max()))
