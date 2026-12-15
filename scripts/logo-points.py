# Samples points on the 3D logo's surface (area-weighted) for the hero's ASCII renderer
# (src/scripts/glyph-logo.ts reads public/models/logo-points.bin).
#
# Run with Blender (tested on 5.2), headless:
#   blender --background --factory-startup --python scripts/logo-points.py -- <logo.fbx> [out.bin] [points]
# Defaults: out = public/models/logo-points.bin, points = 20000.
#
# Format: little-endian, 8 bytes per point: int16 x, y, z (normalised to [-1, 1], y up, +z toward
# the viewer), then int8 nx, ny (octahedral-encoded unit normal).
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
if not args:
    sys.exit('usage: blender --background --factory-startup --python scripts/logo-points.py -- <logo.fbx> [out.bin] [points]')
fbx_path = args[0]
out_path = args[1] if len(args) > 1 else 'public/models/logo-points.bin'
count = int(args[2]) if len(args) > 2 else 20000

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=fbx_path)
obj = [o for o in bpy.data.objects if o.type == 'MESH'][0]
mesh = obj.data
mesh.transform(obj.matrix_world)
mesh.calc_loop_triangles()

nv = len(mesh.vertices)
nt = len(mesh.loop_triangles)
co = np.empty(nv * 3, np.float32)
mesh.vertices.foreach_get('co', co)
co = co.reshape(-1, 3)
tri = np.empty(nt * 3, np.int32)
mesh.loop_triangles.foreach_get('vertices', tri)
tri = tri.reshape(-1, 3)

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

# Blender (x right, y away from the front camera, z up) -> GL (x right, y up, z toward the viewer).
points = np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1)
n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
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
print('points', count, 'extent', points.min(0).round(3), points.max(0).round(3), 'bytes', rec.nbytes, '->', out_path)
