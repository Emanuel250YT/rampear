# Samples points on a 3D model's surface (area-weighted) for the landing's ASCII section grounds
# (src/scripts/glyph-logo.ts, data-model). Same format as scripts/logo-points.py.
#
# Run with Blender (tested on 5.2), headless:
#   blender --background --factory-startup --python scripts/model-points.py -- <source> <out.bin> [points] [tilt]
# tilt: degrees to lean the model sideways (about the view axis), so a round model shows its turn.
# <source> is a model file (.gltf, .glb, .fbx, .obj) or one of the models built here:
#   coin    a coin with a raised rim on both faces and a "$" cut through it
#   key     a standing key: ring bow on top, collar, shaft and a two-tooth bit
#   padlock a padlock: rounded body, shackle and a keyhole cut into the front
#   towers  a skyline: a row of towers with setbacks, floor ledges and a spire
# or a section's scene, <section>-scene (still scenery) or <section>-flow (what travels; the page
# moves it, see data-flow in src/scripts/glyph-logo.ts), for section in: ramp, quote, steps, why,
# business, faq, close. Scenes are not centred or resized: they keep their own units around the
# point the camera looks at (data-scene-cam sets how far), stored divided by SCENE_UNIT.
# Blender axes while building: x right, y away from the camera, z up; the floor is z < 0.
#
# Format: little-endian, 8 bytes per point: int16 x, y, z (normalised to [-1, 1], y up, +z toward
# the viewer), then int8 nx, ny (octahedral-encoded unit normal).
import math
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if len(args) < 2:
    sys.exit('usage: blender --background --factory-startup --python scripts/model-points.py -- <source> <out.bin> [points]')
source, out_path = args[0], args[1]
count = int(args[2]) if len(args) > 2 else 16000
tilt = math.radians(float(args[3])) if len(args) > 3 else 0.0

bpy.ops.wm.read_factory_settings(use_empty=True)
SCENE_UNIT = 32.0


def box(x, y, z, w, d, h):
    """An axis-aligned box from its base centre (x, y, z), width (x), depth (y) and height (z)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + h / 2))
    bpy.context.object.scale = (w, d, h)


def cutter_from_text(body, size, depth, offset):
    """A mesh object shaped like the text, standing `depth` deep around z = 0, to cut with."""
    curve = bpy.data.curves.new('text', 'FONT')
    curve.body = body
    curve.size = size
    curve.extrude = depth / 2
    curve.offset = offset
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    obj = bpy.data.objects.new('text', curve)
    bpy.context.scene.collection.objects.link(obj)
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj, do_unlink=True)
    cutter = bpy.data.objects.new('cutter', mesh)
    bpy.context.scene.collection.objects.link(cutter)
    # Glyph outlines overlap themselves; a voxel remesh makes the cutter one clean solid.
    remesh = cutter.modifiers.new('solid', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = 0.008
    return cutter


def cut(target, cutter):
    """Boolean difference, evaluated when the meshes are read; the cutter itself is not sampled."""
    mod = target.modifiers.new('cut', 'BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.object = cutter
    cutter['cutter'] = True


def build_coin():
    bpy.ops.mesh.primitive_cylinder_add(vertices=160, radius=1, depth=0.14)
    coin = bpy.context.object
    for side in (1, -1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.92, minor_radius=0.05, major_segments=160, minor_segments=12, location=(0, 0, 0.07 * side))
    cut(coin, cutter_from_text('$', 1.25, 0.6, 0.035))
    # Built lying flat; it is stood up to face the viewer after sampling (see STAND_UP).


def build_key():
    """Standing up, bow on top, so a turn about the vertical axis turns it as in a lock."""
    bpy.ops.mesh.primitive_torus_add(major_radius=0.42, minor_radius=0.1, major_segments=96, minor_segments=16, location=(0, 0, 1.0), rotation=(math.pi / 2, 0, 0))
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.16, depth=0.14, location=(0, 0, 0.52))
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.085, depth=1.55, location=(0, 0, -0.2))
    box(0.13, 0, -1.0, 0.14, 0.12, 0.42)
    box(0.3, 0, -0.74, 0.24, 0.12, 0.12)
    box(0.27, 0, -0.98, 0.18, 0.12, 0.16)


def tower(x, y, w, d, stages, spire=0.0):
    """Stacked blocks ([width scale, height], ...) with a ledge ring every floor band."""
    z = 0.0
    for scale, h in stages:
        bw, bd = w * scale, d * scale
        box(x, y, z, bw, bd, h)
        band = 0.26
        level = z + band
        while level < z + h - 0.05:
            t = 0.014
            box(x, y + bd / 2 + t / 2, level, bw + 2 * t, t, t)
            box(x, y - bd / 2 - t / 2, level, bw + 2 * t, t, t)
            box(x + bw / 2 + t / 2, y, level, t, bd, t)
            box(x - bw / 2 - t / 2, y, level, t, bd, t)
            level += band
        z += h
    if spire:
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.02, depth=spire, location=(x, y, z + spire / 2))


def build_towers():
    # A row, low to high to low, some set back, with clear gaps so each tower reads.
    tower(-1.55, 0.2, 0.42, 0.4, [(1, 1.1)])
    tower(-1.0, -0.1, 0.46, 0.46, [(1, 1.75), (0.7, 0.3)])
    tower(-0.38, 0.25, 0.5, 0.42, [(1, 1.35)])
    tower(0.2, -0.05, 0.56, 0.5, [(1, 2.2), (0.74, 0.45), (0.5, 0.25)], spire=0.45)
    tower(0.86, 0.2, 0.46, 0.44, [(1, 1.55), (0.66, 0.3)])
    tower(1.45, -0.12, 0.4, 0.4, [(1, 0.95)])


def build_padlock():
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.5))
    body = bpy.context.object
    body.scale = (1.3, 0.52, 1.0)
    bevel = body.modifiers.new('round', 'BEVEL')
    bevel.width = 0.1
    bevel.segments = 4
    # The shackle: two legs into the body and the top half of a ring.
    for x in (-0.4, 0.4):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.085, depth=0.5, location=(x, 0, 1.15))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.4, minor_radius=0.085, major_segments=64, minor_segments=12, location=(0, 0, 1.4), rotation=(math.pi / 2, 0, 0))
    ring = bpy.context.object
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(ring.data)
    # Local y becomes world z after the quarter turn: drop the lower half.
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.001], context='VERTS')
    bm.to_mesh(ring.data)
    bm.free()
    # The keyhole: a round hole over a slot, cut right through so it reads as a gap in the dots.
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.14, depth=0.8, location=(0, 0, 0.6), rotation=(math.pi / 2, 0, 0))
    cut(body, bpy.context.object)
    box(0, 0, 0.22, 0.12, 0.8, 0.36)
    cut(body, bpy.context.object)


# Line points: scenes are mostly lines, sampled straight along their centre (not as tubes) so every
# cell they cross gets a point, at a spacing that grows with the distance from the camera (a far line
# needs fewer points per unit for the same cells). Each point's normal sets its brightness: the
# renderer lights normals facing its light fully and those facing away dimly (glyph-logo.ts).
LINE_POINTS = []
LINE_NORMALS = []
# The renderer's light, and a direction square to it, in Blender axes.
LIGHT = np.array([-0.395, -0.741, 0.543])
SIDE = np.array([0.809, 0.0, 0.588])


def shade(w):
    """The normal that draws at brightness w: 0 dim (faces away from the light), 1 full."""
    a = (1 - w) * math.pi
    return LIGHT * math.cos(a) + SIDE * math.sin(a)


class Lines:
    """Line segments of a scene seen by a camera `distance` units in front of its origin."""

    def __init__(self, distance, density=1.0):
        self.cam = np.array([0.0, -distance, 0.0])
        self.k = 0.0035 / density
        self.rng = np.random.default_rng(len(LINE_POINTS) + 1)

    def seg(self, a, b, w=0.5):
        a = np.array(a, float)
        b = np.array(b, float)
        d = b - a
        length = np.linalg.norm(d)
        if length < 1e-6:
            return
        d /= length
        n = shade(w)
        t = self.rng.random() * self.k * np.linalg.norm(a - self.cam)
        while t < length:
            p = a + d * t
            step = self.k * max(1.0, np.linalg.norm(p - self.cam))
            LINE_POINTS.append(a + d * min(length, t + (self.rng.random() - 0.5) * step))
            LINE_NORMALS.append(n)
            t += step

    def box(self, x0, y0, z0, x1, y1, z1, w=0.5):
        """The twelve edges of an axis-aligned box."""
        for y in (y0, y1):
            for z in (z0, z1):
                self.seg((x0, y, z), (x1, y, z), w)
        for x in (x0, x1):
            for z in (z0, z1):
                self.seg((x, y0, z), (x, y1, z), w)
        for x in (x0, x1):
            for y in (y0, y1):
                self.seg((x, y, z0), (x, y, z1), w)

    def grid(self, x0, x1, y0, y1, z, step, w=0.15, along_x=True, along_y=True):
        """A floor of lines: along x at every step of y, along y at every step of x."""
        if along_x:
            for y in np.arange(y0, y1 + 1e-6, step):
                self.seg((x0, y, z), (x1, y, z), w)
        if along_y:
            for x in np.arange(x0, x1 + 1e-6, step):
                self.seg((x, y0, z), (x, y1, z), w)


def disc(x, y, z, r, depth, turn=0.0):
    """A coin standing up, facing the camera, turned `turn` radians about the vertical."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=r, depth=depth, location=(x, y, z), rotation=(math.pi / 2, 0, turn))


def solid(x0, y0, z0, x1, y1, z1):
    """A solid box between two corners, sampled on its faces (lit by their own normals)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    bpy.context.object.scale = (x1 - x0, y1 - y0, z1 - z0)
    bpy.ops.object.transform_apply(scale=True)


def glyph(char, x, y, z, size, turn=0.0, extrude=0.05):
    """A character standing up, facing the camera, turned `turn` radians about the vertical."""
    curve = bpy.data.curves.new('glyph', 'FONT')
    curve.body = char
    curve.size = size
    curve.extrude = extrude
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    obj = bpy.data.objects.new('glyph', curve)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = (x, y, z)
    obj.rotation_euler = (math.pi / 2, 0, turn)


# Every section scene is seen by a camera about 12 units away, looking slightly down; it is drawn
# fixed behind the window (data-scene-fixed), so its parts are spread over the whole view: whatever
# the section's content leaves open shows some of it.

# The ramp: four inclined ramps at different depths across the view, coins rolling up two of them
# and down the other two (data-lane alternates by depth).
RAMP_D = 12
RAMP_SLOPE = 0.36
RAMP_LANES = ((0.0, -3.4), (4.0, 0.6), (8.0, -1.6), (12.0, 2.9))


def scene_ramp():
    L = Lines(RAMP_D)
    for y, z0 in RAMP_LANES:
        for dy in (-0.55, 0.55):
            L.seg((-16, y + dy, z0 - 16 * RAMP_SLOPE), (16, y + dy, z0 + 16 * RAMP_SLOPE), 0.5)
        for x in np.arange(-16, 16.01, 1.0):
            L.seg((x, y - 0.55, z0 + x * RAMP_SLOPE), (x, y + 0.55, z0 + x * RAMP_SLOPE), 0.16)


RAMP_SPAN = 32 * math.hypot(1, RAMP_SLOPE)


def flow_ramp():
    rng = np.random.default_rng(6)
    gap = RAMP_SPAN / 9
    for y, z0 in RAMP_LANES:
        start = rng.random() * gap
        for i in range(9):
            x = -16 + (start + i * gap) / math.hypot(1, RAMP_SLOPE)
            disc(x, y, z0 + x * RAMP_SLOPE + 0.5, 0.5, 0.1, rng.uniform(-0.6, 0.6))


# The quote: a live price over graph paper, scrolling left.
QUOTE_D = 12


def price(x, phase=0.0):
    k = 2 * math.pi / 32
    return 0.9 * math.sin(k * x + phase) + 0.5 * math.sin(3 * k * x + 1 + phase) + 0.3 * math.sin(7 * k * x + 2) + 0.12 * math.sin(15 * k * x + 0.5)


def scene_quote():
    L = Lines(QUOTE_D)
    for z in np.arange(-6, 7.01, 1.0):
        L.seg((-16, 9, z), (16, 9, z), 0.2)
    for x in np.arange(-16, 16.01, 1.0):
        L.seg((x, 9, -6), (x, 9, 7), 0.2)


def flow_quote():
    L = Lines(QUOTE_D)
    for y, phase, amp, base, w in ((1.5, 0.0, 2.2, 0.4, 0.95), (5.5, 2.1, 1.8, -0.8, 0.5)):
        xs = np.arange(-16, 16.001, 0.1)
        for x0, x1 in zip(xs[:-1], xs[1:]):
            for dz in (0.0, 0.08):
                L.seg((x0, y, price(x0, phase) * amp + base + dz), (x1, y, price(x1, phase) * amp + base + dz), w)
        for x in np.arange(-16, 16, 0.5):
            L.seg((x, y, -6), (x, y, price(x, phase) * amp + base), w * 0.3)


# The steps: a giant staircase of three solid steps rising across the view, numbered; the floor
# keeps coming towards the viewer.
STEPS_D = 13


def scene_steps():
    L = Lines(STEPS_D)
    L.grid(-20, 20, -2, 24, -4, 2.0, 0.14, along_x=False)
    for i in range(3):
        x0, x1 = -9 + 6 * i, -3 + 6 * i
        top = -4 + 2.6 * (i + 1)
        solid(x0, 1, -4, x1, 7, top)
        glyph(str(i + 1), (x0 + x1) / 2, 0.96, (-4 + top) / 2 if i else -2.7, 1.8, 0.0, 0.12)


def flow_steps():
    L = Lines(STEPS_D)
    L.grid(-20, 20, -2, 22, -4, 2.0, 0.24, along_y=False)


# Why: two accounts at the edges of the view, transfers running straight between them.
WHY_D = 12


def scene_why():
    L = Lines(WHY_D)
    L.grid(-18, 18, -2, 18, -5, 2.5, 0.12, along_y=False)
    for x0, x1 in ((-7.4, -5.6), (5.6, 7.4)):
        solid(x0, 2, -5, x1, 3.8, 6)
        inner = x1 if x0 < 0 else x0
        for z in np.arange(-4.6, 5.8, 0.5):
            L.seg((inner, 2.1, z), (inner, 3.7, z), 0.75)


def flow_why():
    L = Lines(WHY_D, density=1.6)
    rng = np.random.default_rng(11)
    for z in (-4, -2, 0, 2, 4):
        x = -5.5 + rng.random()
        while x < 5.5:
            L.seg((x, 2.9, z), (min(5.5, x + 0.7), 2.9, z), 0.95)
            x += 0.7 + 1.4 + rng.random() * 1.6


# Business: a city seen from above, traffic both ways along its streets.
BUSINESS_D = 16
STREETS = [-2 + 3 * k for k in range(9)]


def scene_business():
    # Many small boxes: a little sparser than the default, to keep the file light.
    L = Lines(BUSINESS_D, density=0.7)
    rng = np.random.default_rng(5)
    for y in STREETS:
        L.seg((-20, y, -4), (20, y, -4), 0.24)
    for y in STREETS[:-1]:
        for x in np.arange(-18, 18.1, 2.0):
            if rng.random() < 0.25:
                continue
            w, d = 1.1 + rng.random() * 0.4, 1.5 + rng.random() * 0.5
            h = 0.8 + rng.random() * (1.5 + 3.5 * (1 - abs(x) / 19))
            L.box(x - w / 2, y + 1.5 - d / 2, -4, x + w / 2, y + 1.5 + d / 2, -4 + h, 0.45)


def flow_business():
    L = Lines(BUSINESS_D, density=1.6)
    rng = np.random.default_rng(9)
    for y in STREETS:
        x = -20 + rng.random()
        while x < 20:
            L.seg((x, y, -3.95), (x + 0.4, y, -3.95), 0.95)
            x += 0.9 + rng.random() * 1.8


# FAQ: questions rising like ideas, at every depth.
FAQ_D = 12


def scene_faq():
    L = Lines(FAQ_D)
    L.grid(-18, 18, -2, 18, -6, 2.5, 0.12, along_y=False)


def flow_faq():
    rng = np.random.default_rng(3)
    # Big enough to read as question marks in glyph cells, spread over the view in two columns of
    # depth, clear of the middle where the answers are.
    for i in range(12):
        x = rng.uniform(4.5, 9.5) * (1 if i % 2 else -1)
        glyph('?', x, rng.uniform(0, 9), -6 + i, rng.uniform(2.2, 3.2), rng.uniform(-0.7, 0.7), 0.3)
    for _ in range(90):
        bpy.ops.mesh.primitive_cube_add(size=0.08, location=(rng.uniform(-9, 9), rng.uniform(-2, 10), rng.uniform(-6, 6)))


# Close: a corridor of open doors, the floor running in.
CLOSE_D = 10


def scene_close():
    L = Lines(CLOSE_D)
    a = math.radians(70)
    for k in range(9):
        y = 2.2 * k
        L.box(-2.2, y, -2.5, 2.2, y + 0.3, 2.5, 0.6)
        # The door, opened about 70 degrees on its left hinge, towards the camera.
        hx, hy = -2.1, y
        ex, ey = hx + 4.2 * math.cos(a), hy - 4.2 * math.sin(a)
        for z in (-2.45, 2.4):
            L.seg((hx, hy, z), (ex, ey, z), 0.35)
        L.seg((ex, ey, -2.45), (ex, ey, 2.4), 0.35)
    for x in np.arange(-2.2, 2.21, 0.55):
        L.seg((x, -4, -2.5), (x, 19, -2.5), 0.2)


def flow_close():
    L = Lines(CLOSE_D)
    for y in np.arange(-4, 19.4, 1.1):
        L.seg((-2.2, y, -2.5), (2.2, y, -2.5), 0.3)
    rng = np.random.default_rng(4)
    for _ in range(120):
        x, y, z = rng.uniform(-2, 2), rng.uniform(-4, 19), rng.uniform(-2.3, 2.3)
        L.seg((x, y, z), (x, y + 0.12, z), 0.85)


SCENES = {
    'ramp-scene': scene_ramp, 'ramp-flow': flow_ramp,
    'quote-scene': scene_quote, 'quote-flow': flow_quote,
    'steps-scene': scene_steps, 'steps-flow': flow_steps,
    'why-scene': scene_why, 'why-flow': flow_why,
    'business-scene': scene_business, 'business-flow': flow_business,
    'faq-scene': scene_faq, 'faq-flow': flow_faq,
    'close-scene': scene_close, 'close-flow': flow_close,
}

builders = {'coin': build_coin, 'key': build_key, 'padlock': build_padlock, 'towers': build_towers, **SCENES}
# Models built lying down, turned a quarter about x after sampling so they face the viewer.
STAND_UP = {'coin'}
if source in builders:
    builders[source]()
elif source.lower().endswith(('.gltf', '.glb')):
    bpy.ops.import_scene.gltf(filepath=source)
elif source.lower().endswith('.fbx'):
    bpy.ops.import_scene.fbx(filepath=source)
elif source.lower().endswith('.obj'):
    bpy.ops.wm.obj_import(filepath=source)
else:
    sys.exit(f'unknown source: {source}')

# Every mesh (text included, evaluated with its modifiers), in world space.
depsgraph = bpy.context.evaluated_depsgraph_get()
cos, tris, offset = [], [], 0
for obj in bpy.context.scene.objects:
    if obj.type not in {'MESH', 'FONT', 'CURVE'} or obj.get('cutter'):
        continue
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    mesh.transform(obj.matrix_world)
    mesh.calc_loop_triangles()
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get('co', co)
    tri = np.empty(len(mesh.loop_triangles) * 3, np.int32)
    mesh.loop_triangles.foreach_get('vertices', tri)
    cos.append(co.reshape(-1, 3))
    tris.append(tri.reshape(-1, 3) + offset)
    offset += len(mesh.vertices)
points = np.zeros((0, 3))
n = np.zeros((0, 3))
if cos:
    co = np.concatenate(cos)
    tri = np.concatenate(tris)
    nt = len(tri)

    # Area-weighted triangle pick, then a uniform point inside each picked triangle.
    a, b, c = co[tri[:, 0]], co[tri[:, 1]], co[tri[:, 2]]
    cross = np.cross(b - a, c - a)
    area = np.linalg.norm(cross, axis=1)
    normals = cross / np.maximum(area[:, None], 1e-12)
    rng = np.random.default_rng(7)
    pick = rng.choice(nt, count, p=area / area.sum())
    u = rng.random(count)
    v = rng.random(count)
    flip = u + v > 1
    u[flip] = 1 - u[flip]
    v[flip] = 1 - v[flip]
    points = a[pick] + (b[pick] - a[pick]) * u[:, None] + (c[pick] - a[pick]) * v[:, None]
    n = normals[pick]
# A scene's lines, sampled as they were drawn.
if LINE_POINTS:
    points = np.concatenate([points, np.array(LINE_POINTS)])
    n = np.concatenate([n, np.array(LINE_NORMALS)])
count = len(points)

if source in STAND_UP:
    points = np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1)
    n = np.stack([n[:, 0], -n[:, 2], n[:, 1]], 1)

# Blender (x right, y away from the front camera, z up) -> GL (x right, y up, z toward the viewer).
points = np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1)
n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
if tilt:
    c, s_ = math.cos(tilt), math.sin(tilt)
    turn = np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]], np.float32)
    points = points @ turn.T
    n = n @ turn.T
if source in SCENES:
    # A scene keeps its units and its origin (the point the camera looks at).
    if np.abs(points).max() > SCENE_UNIT:
        sys.exit(f'{source} reaches past {SCENE_UNIT} units')
    points /= SCENE_UNIT
else:
    points -= (points.max(0) + points.min(0)) / 2
    points /= np.abs(points).max()

# Octahedral normal encoding.
s = np.abs(n).sum(1, keepdims=True)
enc = n[:, :2] / s
neg = n[:, 2] < 0
enc[neg] = (1 - np.abs(enc[neg][:, ::-1])) * np.where(enc[neg] >= 0, 1, -1)

rec = np.zeros(count, dtype=[('p', '<i2', 3), ('n', 'i1', 2)])
rec['p'] = np.round(points * 32767).astype(np.int16)
rec['n'] = np.round(np.clip(enc, -1, 1) * 127).astype(np.int8)
rec.tofile(out_path)
print('points', count, 'from', source, 'extent', points.min(0).round(3), points.max(0).round(3), 'bytes', rec.nbytes, '->', out_path)
