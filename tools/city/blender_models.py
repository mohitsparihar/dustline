"""Original poster-style models for Namma Bengaluru, modelled in Blender.

  blender -b -P tools/city/blender_models.py            # everything
  blender -b -P tools/city/blender_models.py -- auto    # only some (does not save the .blend)

Writes godot/assets/city/blender/<name>.glb and tools/city/blender-src/namma-models.blend.

In the .blend every model has two forms, side by side:
  "<name> parts"  the editable pieces, with their bevels, tubes, remesh and decimate modifiers still live
  "<name>"        what the game loads: one light mesh with the colours painted on its corners
Nothing is traced or copied from a photograph, a street picture or anybody else's model.

Everything below is written in the game's own axes (x right, y up, z to the front) and turned to Blender's at the end.
"""

import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "godot", "assets", "city", "blender")
SRC = os.path.join(HERE, "blender-src")
TAU = math.tau
TURN = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))  # game axes to Blender axes

# The game's palette. WHITE is special: the city shader swaps it for each copy's own paint.
# GLASS is special too: the shader looks for exactly this colour and gives it a shine.
WHITE, GLASS, CREAM, INK = "ffffff", "22304a", "f6f0e0", "2b2a3f"
BLUE, NAVY, SUN, RED, TEAL = "2f6fc0", "1d4f9e", "ffc52e", "e2452b", "2b8c96"
STEEL, DARK, TYRE, SKIN, HAIR = "8b93a3", "4b5160", "23222e", "8a5a3c", "1d1a26"
WOOD, WOOD2, KHAKI = "b98a52", "8a5f3a", "b59a5e"
LAMP, TAIL = 0.2, 0.25  # corner alpha under .3 glows at night
VIOLET = Vector((0.137, 0.125, 0.29))


def rgb(h):
	return Vector([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])


def mix(a, b, t):
	return a + (b - a) * max(0.0, min(1.0, t))


# ---- how it is shown in Blender: the game's coloured-ink shadows, in three tones with a halftone edge
def ink_material(name="Ink", attribute="Show", colour=None, lit=(1.04, 1.0, 0.93), dots=True):
	m = bpy.data.materials.new(name); m.use_nodes = True
	n, l = m.node_tree.nodes, m.node_tree.links
	n.clear()
	def node(kind, x, y, **kw):
		o = n.new(kind); o.location = (x, y)
		for k, v in kw.items(): setattr(o, k, v)
		return o
	def maths(op, x, y, a, b):
		o = node("ShaderNodeMath", x, y, operation=op)
		for i, v in enumerate((a, b)):
			if isinstance(v, (int, float)): o.inputs[i].default_value = v
			else: l.new(v, o.inputs[i])
		return o.outputs[0]
	if colour is None:
		a = node("ShaderNodeVertexColor", -900, 300, layer_name=attribute)
		g = node("ShaderNodeGamma", -700, 300); g.inputs[1].default_value = 2.2
		l.new(a.outputs[0], g.inputs[0]); base = g.outputs[0]
	else:
		c = node("ShaderNodeRGB", -700, 300); c.outputs[0].default_value = (*[v ** 2.2 for v in colour], 1); base = c.outputs[0]
	d = node("ShaderNodeBsdfDiffuse", -900, -100); d.inputs[0].default_value = (1, 1, 1, 1)
	s = node("ShaderNodeShaderToRGB", -700, -100); l.new(d.outputs[0], s.inputs[0])
	bw = node("ShaderNodeRGBToBW", -520, -100); l.new(s.outputs[0], bw.inputs[0]); fac = bw.outputs[0]
	if dots:  # a turned grid of dots, fixed to the picture, as in the game's shader
		t = node("ShaderNodeTexCoord", -1100, -350)
		mp = node("ShaderNodeMapping", -900, -350); mp.inputs["Rotation"].default_value[2] = math.pi / 4; mp.inputs["Scale"].default_value = (170, 96, 1)
		l.new(t.outputs["Window"], mp.inputs[0])
		v = node("ShaderNodeTexVoronoi", -700, -350, voronoi_dimensions="2D"); v.inputs["Randomness"].default_value = 0.0; v.inputs["Scale"].default_value = 1.0
		l.new(mp.outputs[0], v.inputs["Vector"])
		fac = maths("ADD", -350, -200, fac, maths("MULTIPLY", -500, -350, maths("SUBTRACT", -600, -350, v.outputs["Distance"], 0.38), 0.22))
	r = node("ShaderNodeValToRGB", -180, -100); e = r.color_ramp.elements
	e[0].position, e[0].color = 0.10, (0, 0, 0, 1); e[1].position, e[1].color = 0.62, (1, 1, 1, 1)
	for p, c in ((0.16, 0.5), (0.54, 0.5)): q = e.new(p); q.color = (c, c, c, 1)
	l.new(fac, r.inputs[0])
	def tint(y, k, add, t):
		q = node("ShaderNodeMix", -450, y, data_type="RGBA", blend_type="MULTIPLY"); q.inputs[0].default_value = 1; l.new(base, q.inputs[6]); q.inputs[7].default_value = (*k, 1)
		w = node("ShaderNodeMix", -250, y, data_type="RGBA"); w.inputs[0].default_value = t; l.new(q.outputs[2], w.inputs[6]); w.inputs[7].default_value = (*add, 1)
		return w.outputs[2]
	shade, light = tint(350, (0.30, 0.27, 0.50), (0.03, 0.02, 0.11), 0.16), tint(150, lit, lit, 0.0)
	f = node("ShaderNodeMix", 120, 200, data_type="RGBA"); l.new(r.outputs[0], f.inputs[0]); l.new(shade, f.inputs[6]); l.new(light, f.inputs[7])
	em = node("ShaderNodeEmission", 320, 200); l.new(f.outputs[2], em.inputs[0])
	o = node("ShaderNodeOutputMaterial", 500, 200); l.new(em.outputs[0], o.inputs[0])
	if colour: m.diffuse_color = (*[v ** 2.2 for v in colour], 1)
	return m


_mats = {}


def swatch(h):
	if h not in _mats:
		_mats[h] = ink_material("paint (each copy's own)" if h == WHITE else "#" + h, colour=rgb(h) if h != WHITE else rgb("2f8f4a"))
	return _mats[h]


class Model:
	"""A heap of named parts, each an ordinary Blender object that can still be edited."""

	def __init__(self, name, at, paint="2f8f4a"):
		self.name, self.at, self.paint = name, Vector(at), rgb(paint)
		self.parts = []
		self.coll = bpy.data.collections.new(name + " parts"); bpy.context.scene.collection.children.link(self.coll)
		self.place = Matrix.Translation(self.at) @ TURN

	def add(self, name, data, col, at=(0, 0, 0), rot=(0, 0, 0), alpha=1.0, fn=None, normal=None, ao=1.0):
		o = bpy.data.objects.new("%s.%s" % (self.name, name), data); self.coll.objects.link(o)
		o.matrix_world = self.place @ Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
		data.materials.append(swatch(col))
		self.parts.append({"o": o, "col": col, "a": alpha, "fn": fn, "n": normal, "ao": ao})
		return o

	def mesh(self, name, verts, faces):
		m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in verts], [], faces)
		b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
		return m

	def soften(self, o, w, seg=1):
		if w > 0:
			b = o.modifiers.new("Bevel", "BEVEL"); b.width = w; b.segments = seg; b.limit_method = "ANGLE"; b.angle_limit = 0.6; b.use_clamp_overlap = True
		return o

	def box(self, name, size, at, col, bevel=0.0, rot=(0, 0, 0), taper=1.0, **kw):
		"""taper narrows the top."""
		w, h, d = [s / 2 for s in size]
		v = [(x * w * (taper if y > 0 else 1), y * h, z * d * (taper if y > 0 else 1)) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
		f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
		return self.soften(self.add(name, self.mesh(name, v, f), col, at, rot, **kw), bevel)

	def rod(self, name, pts, r, col, sides=6, caps=True, smooth=0, **kw):
		"""A bent tube: a Blender curve with a round bevel. r is one radius, or one for each point."""
		c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = 1.0; c.bevel_resolution = max(0, sides // 2 - 2); c.use_fill_caps = caps
		if smooth:
			s = c.splines.new("NURBS"); s.order_u = 3; s.use_endpoint_u = True; s.resolution_u = smooth
		else: s = c.splines.new("POLY")
		s.points.add(len(pts) - 1)
		for i, p in enumerate(pts): s.points[i].co = (*p, 1); s.points[i].radius = r[i] if isinstance(r, (list, tuple)) else r
		return self.add(name, c, col, **kw)

	def drum(self, name, r0, r1, h, at, col, sides=10, rot=(0, 0, 0), bevel=0.0, **kw):
		v = [(math.sin(TAU * k / sides) * r, y, math.cos(TAU * k / sides) * r) for y, r in ((-h / 2, r0), (h / 2, r1)) for k in range(sides)]
		f = [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)] + [tuple(range(sides)), tuple(range(sides, 2 * sides))]
		return self.soften(self.add(name, self.mesh(name, v, f), col, at, rot, **kw), bevel)

	def loft(self, name, rings, col, sides=8, at=(0, 0, 0), rot=(0, 0, 0), squeeze=None, **kw):
		"""Skin over flat oval rings: (height, half width, half depth, shift in x, shift in z)."""
		v, f = [], []
		for r in rings:
			y, a, b, dx, dz = (*r, 0, 0)[:5]
			for k in range(sides):
				t = TAU * (k + 0.5) / sides; q = squeeze(k, y) if squeeze else 1.0
				v.append((dx + math.sin(t) * a * q, y, dz + math.cos(t) * b * q))
		for i in range(len(rings) - 1):
			for k in range(sides): f.append((i * sides + k, i * sides + (k + 1) % sides, (i + 1) * sides + (k + 1) % sides, (i + 1) * sides + k))
		f += [tuple(range(sides)), tuple(range(len(v) - sides, len(v)))]
		return self.add(name, self.mesh(name, v, f), col, at, rot, **kw)

	def side(self, name, outline, width, col, x=0.0, bevel=0.0, narrow=None, **kw):
		"""A shape drawn from the side as (z, y) points and pulled out across x. narrow(z, y) pinches it."""
		n = len(outline); k = narrow or (lambda z, y: 1.0)
		v = [(s * width / 2 * k(z, y), y, z) for s in (-1, 1) for z, y in outline]
		f = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
		return self.soften(self.add(name, self.mesh(name, v, f), col, (x, 0, 0), **kw), bevel)

	def front(self, name, outline, depth, col, z=0.0, **kw):
		"""A flat shape seen from the front as (x, y) points, like cut paper."""
		n = len(outline)
		v = [(x, y, s * depth / 2) for s in (-1, 1) for x, y in outline]
		f = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
		return self.add(name, self.mesh(name, v, f), col, (0, 0, z), **kw)

	def ball(self, name, r, at, col, sub=1, rot=(0, 0, 0), **kw):
		b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1.0)
		r = r if isinstance(r, (list, tuple)) else (r, r, r)
		m = bpy.data.meshes.new(name)
		for v in b.verts: v.co = Vector((v.co.x * r[0], v.co.z * r[1], v.co.y * r[2]))
		bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free()
		return self.add(name, m, col, at, rot, **kw)

	def ring(self, name, r, t, at, col, rot=(0, 0, 0), sides=12, **kw):
		c = bpy.data.curves.new(name, "CURVE"); c.dimensions = "3D"; c.bevel_depth = t; c.bevel_resolution = 0
		s = c.splines.new("POLY"); s.points.add(sides - 1); s.use_cyclic_u = True
		for k in range(sides): s.points[k].co = (math.sin(TAU * k / sides) * r, 0, math.cos(TAU * k / sides) * r, 1)
		return self.add(name, c, col, at, rot, **kw)

	def crown(self, name, blobs, tris, col, colour, rough=0.3, grain=0.9, voxel=0.24, seed=0):
		"""Balls melted into one skin (Remesh), roughened (Displace), then cut to big flat planes (Decimate)."""
		b = bmesh.new()
		for x, y, z, rx, ry, rz in blobs:
			g = bmesh.ops.create_icosphere(b, subdivisions=3, radius=1.0)
			for v in g["verts"]: v.co = Vector((v.co.x * rx + x, v.co.z * ry + y, v.co.y * rz + z))
		bmesh.ops.recalc_face_normals(b, faces=b.faces)
		m = bpy.data.meshes.new(name); b.to_mesh(m); b.free()
		mid = Vector((0, sum(q[1] for q in blobs) / len(blobs) - 0.5, 0))
		def normal(p, n):  # round normals, so that a crown shades as a few big clumps and not as crumpled paper
			q = min(blobs, key=lambda q: sum(((p[i] - q[i]) / q[i + 3]) ** 2 for i in range(3)))
			c = Vector([(p[i] - q[i]) / q[i + 3] for i in range(3)])
			return (c.normalized() * 0.55 + (p - mid).normalized() * 0.3 + n * 0.3).normalized()
		o = self.add(name, m, col, fn=colour, normal=normal, alpha=0.55)
		r = o.modifiers.new("Melt together", "REMESH"); r.mode = "VOXEL"; r.voxel_size = voxel
		t = bpy.data.textures.new(name, "CLOUDS"); t.noise_scale = grain; t.noise_depth = 1
		d = o.modifiers.new("Leafy edge", "DISPLACE"); d.texture = t; d.strength = rough * 2; d.mid_level = 0.5; d.texture_coords = "GLOBAL"
		bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); n = len(e.to_mesh().loop_triangles); e.to_mesh_clear()
		k = o.modifiers.new("Cut to planes", "DECIMATE"); k.ratio = tris / n
		self.skin = o
		return o

	def surface(self):
		"""Points and normals on the finished crown, in game axes."""
		bpy.context.view_layer.update(); e = self.skin.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = e.to_mesh()
		r = [(p.center.copy(), p.normal.copy(), p.area) for p in m.polygons]; e.to_mesh_clear()
		return r

	# ---- to one mesh for the game
	def bake(self, export=True):
		bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
		back = self.place.inverted(); V, N, F, own = [], [], [], []
		for part in self.parts:
			e = part["o"].evaluated_get(dg); m = e.to_mesh(); b = bmesh.new(); b.from_mesh(m); e.to_mesh_clear()
			b.transform(back @ part["o"].matrix_world)
			bmesh.ops.remove_doubles(b, verts=b.verts, dist=0.0004)
			if not part.get("open") and part["n"] is None and all(x.is_manifold for x in b.edges): bmesh.ops.recalc_face_normals(b, faces=b.faces)
			b.normal_update(); bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.y < -0.98 and max(v.co.y for v in f.verts) < 0.02], context="FACES")  # nobody sees what lies on the ground
			bmesh.ops.triangulate(b, faces=b.faces); b.normal_update(); b.verts.index_update(); o = len(V)
			for v in b.verts: V.append(v.co.copy()); N.append(v.normal.copy()); own.append(part)
			for f in b.faces: F.append([o + v.index for v in f.verts])
			b.free()
		tree = BVHTree.FromPolygons(V, F); rng = random.Random(4); rays = []
		while len(rays) < 20:
			q = Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1)))
			if 0.1 < q.length < 1: rays.append(q.normalized())
		cols, show, norms = [], [], []
		for p, n, part in zip(V, N, own):
			hit = tot = 0
			for q in rays:
				d = (q + n * 1.02).normalized(); tot += 1
				h = tree.ray_cast(p + n * 0.02, d, 1.6)
				if h[0] is not None: hit += 1 - h[3] / 1.6
				elif p.y + d.y * 0.6 < 0: hit += 0.5
			ao = 1 - hit / tot; n2 = part["n"](p, n) if part["n"] else n
			if part["fn"]: c, a = part["fn"](p, n2, ao)
			else:
				c, a = rgb(part["col"]), part["a"]
				if part["col"] not in (WHITE, GLASS) and a > 0.3:  # shade gathers in the corners, tinted like the game's ink
					k = (1 - ao) * 0.75 * part["ao"]; c = mix(c, Vector([c[i] * (0.45 + VIOLET[i]) for i in range(3)]), k)
			cols.append((*c, a)); s = self.paint if part["col"] == WHITE and not part["fn"] else c; show.append((*s, 1)); norms.append(n2.normalized())
		m = bpy.data.meshes.new(self.name); m.from_pydata([tuple(v) for v in V], [], F); m.transform(TURN)
		for nm, cc in (("Col", cols), ("Show", show)):
			at = m.color_attributes.new(nm, "FLOAT_COLOR", "CORNER")
			for l in m.loops: at.data[l.index].color = cc[l.vertex_index]
		m.color_attributes.active_color = m.color_attributes["Col"]; m.color_attributes.render_color_index = 0
		for p in m.polygons: p.use_smooth = True
		leafy = any(p["n"] for p in self.parts)
		if leafy: m.normals_split_custom_set_from_vertices([tuple(TURN.to_3x3() @ n) for n in norms])
		o = bpy.data.objects.new(self.name, m); bpy.context.scene.collection.objects.link(o)
		if export: self._send(o, m)
		m.name = self.name
		if not leafy:
			for p in m.polygons: p.use_smooth = False
		if "Ink" not in bpy.data.materials: ink_material("Ink")
		m.materials.append(bpy.data.materials["Ink"]); m.color_attributes.active_color = m.color_attributes["Show"]
		o.location = self.at + Vector((0, 14, 0))
		print("MODEL %-8s %5d triangles %5d points %3d parts" % (self.name, len(F), len(V), len(self.parts)))
		return o

	def _send(self, o, m):
		"""Write the .glb from a copy that carries only the game's colours."""
		only = m.copy(); only.color_attributes.remove(only.color_attributes["Show"]); o.data = only
		self.export(o); o.data = m; bpy.data.meshes.remove(only)

	def export(self, o):
		bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
		bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, self.name + ".glb"), export_format="GLB", use_selection=True, export_normals=True, export_texcoords=False,
			export_materials="NONE", export_vertex_color="ACTIVE", export_active_vertex_color_when_no_material=True, export_yup=True, export_animations=False)


# ---- trees. Corner alpha is how far a point sways: nothing at the trunk, most at the leaf tips.
def bark(c0, c1, top):
	a, b = rgb(c0), rgb(c1)
	def fn(p, n, ao):
		t = p.y / top + noise.noise(p * 3.1) * 0.25
		return mix(a, b, t) * (0.72 + 0.28 * ao), 0.0
	return fn


def foliage(deep, mid, pale, low, high, speck=0.1):
	d, m, h = rgb(deep), rgb(mid), rgb(pale)
	def fn(p, n, ao):
		u = 0.42 * (p.y - low) / (high - low) + 0.3 * (n.y * 0.5 + 0.5) + 0.34 * ao + noise.noise(p * 2.7) * speck - 0.05
		c = mix(d, m, u * 2) if u < 0.5 else mix(m, h, u * 2 - 1)
		return c, 0.3 + 0.5 * max(0.0, min(1.0, u))
	return fn


def scatter(model, count, seed, low=-0.35, high=2.0):
	"""Evenly spread spots over a crown, by always taking the one farthest from the rest."""
	rng = random.Random(seed); s = [q for q in model.surface() if low < q[1].y < high]; rng.shuffle(s); got = [s[0]]
	while len(got) < min(count, len(s)): got.append(max(s, key=lambda q: min((q[0] - g[0]).length for g in got)))
	return got


def pink(M):
	"""Tabebuia rosea in full flower: a bare leaning trunk that forks twice, loose clouds of blossom, big trumpet flowers."""
	wood = bark("54392f", "7d5a48", 5.0)
	M.rod("trunk", [(0, -0.1, 0), (0.05, 0.35, 0.02), (0.14, 1.6, 0.03), (0.02, 3.1, -0.04)], [0.34, 0.21, 0.17, 0.14], "6a4a3a", 6, fn=wood)
	tips = [(1.55, 5.1, 0.5), (0.35, 5.5, 1.5), (-1.5, 4.9, 0.75), (-0.95, 5.5, -1.1), (0.85, 5.2, -1.4)]
	for i, (x, y, z) in enumerate(tips): M.rod("limb %d" % i, [(0.02, 2.75 + 0.09 * i, -0.04), (x * 0.42, 4.05, z * 0.42), (x, y, z)], [0.1, 0.075, 0.03], "6a4a3a", 4, caps=False, fn=wood)
	blobs = [(0.1, 6.75, 0.0, 1.35, 0.95, 1.3), (1.75, 5.85, 0.55, 1.2, 0.78, 1.1), (0.45, 6.0, 1.75, 1.15, 0.75, 1.0), (-1.7, 5.6, 0.9, 1.2, 0.75, 1.05), (-1.15, 6.2, -1.15, 1.15, 0.8, 1.05), (1.0, 5.75, -1.6, 1.15, 0.72, 1.0)]
	M.crown("blossom", blobs, 230, "f08dba", foliage("c25a96", "f283b5", "ffcbe0", 4.9, 7.5, 0.3), 0.42, 0.7, 0.2)
	rng = random.Random(8); v, f, c = [], [], {}
	tone = [rgb("ffe0ec"), rgb("ffc0da"), rgb("fff2f6")]
	for i, (p, n, _) in enumerate(scatter(M, 14, 5, -0.5, 0.6)):  # five pointed petals round a dark throat
		t = n.to_track_quat("Z", "Y").to_matrix(); a = rng.random() * TAU; r = rng.uniform(0.27, 0.42); o = len(v); v.append(p + n * 0.05)
		for k in range(10): q = r if k % 2 == 0 else r * 0.52; v.append(p + n * (0.19 if k % 2 == 0 else 0.1) + t @ Vector((math.cos(a + k * TAU / 10) * q, math.sin(a + k * TAU / 10) * q, 0)))
		for k in range(10): f.append((o, o + 1 + k, o + 1 + (k + 1) % 10))
		c[o] = i
	m = bpy.data.meshes.new("flowers"); m.from_pydata([tuple(q) for q in v], [], f)
	where = [(Vector(v[o]), o) for o in c]
	def petal(p, n, ao):
		d, o = min(((p - q).length, o) for q, o in where)
		return (rgb("d2478f") if d < 0.02 else tone[c[o] % 3]), 0.85
	def up(p, n):
		return ((p - Vector((0, 5.4, 0))).normalized() + Vector((0, 0.3, 0))).normalized()
	M.add("flowers", m, "ffd6e6", fn=petal, normal=up)


def tufts(M, count, seed, size, colour):
	"""Single leaf sprays that break the outline of a crown."""
	rng = random.Random(seed); v, f = [], []
	for p, n, _ in scatter(M, count, seed, -0.2):
		t = n.to_track_quat("Z", "Y").to_matrix(); a = rng.random() * TAU; s = size * rng.uniform(0.8, 1.3); o = len(v)
		for q in ((-0.2, 0, 0.0), (0.2, 0, 0.0), (0.38, 0.42, 0.34), (-0.2, 0.1, 0.0), (0.15, 0.12, 0.0), (-0.42, 0.45, 0.42)):  # two pointed leaves, splayed
			w = Vector((q[0] * math.cos(a) - q[1] * math.sin(a), q[0] * math.sin(a) + q[1] * math.cos(a), q[2] - 0.12)) * s; v.append(p + t @ w)
		f += [(o, o + 1, o + 2), (o + 3, o + 4, o + 5)]
	m = bpy.data.meshes.new("sprays"); m.from_pydata([tuple(q) for q in v], [], f)
	M.add("sprays", m, "4f8f3c", fn=colour, normal=lambda p, n: (p.normalized() + Vector((0, 0.4, 0))).normalized())


def rain(M):
	"""The rain trees that roof the old avenues: a short stout trunk and a wide, flat-bottomed parasol in two layers."""
	wood = bark("4b352e", "7a5c49", 6.0)
	M.rod("trunk", [(0, -0.1, 0), (0.02, 0.5, 0), (-0.06, 1.7, 0.05), (0.02, 3.3, 0)], [0.72, 0.44, 0.34, 0.33], "66493d", 8, fn=wood)
	for k in range(5):
		a = TAU * k / 5 + 0.4; r = 3.0 + 0.35 * (k % 2)
		M.rod("limb %d" % k, [(0, 2.9 + 0.1 * (k % 3), 0), (math.sin(a) * r * 0.42, 4.5, math.cos(a) * r * 0.42), (math.sin(a) * r, 5.9, math.cos(a) * r)], [0.22, 0.15, 0.06], "66493d", 4, caps=False, fn=wood)
	blobs = [(0.2, 7.5, 0.1, 2.5, 0.95, 2.4)]
	for k in range(6):
		a = TAU * k / 6 + 0.2; r = 3.3 + 0.45 * (k % 2); blobs.append((math.sin(a) * r, 6.35 + 0.28 * (k % 3), math.cos(a) * r, 1.95, 0.82, 1.85))
	green = foliage("1f5234", "45893b", "a2cb55", 5.5, 8.4, 0.25)
	M.crown("leaves", blobs, 360, "4f8f3c", green, 0.5, 1.0, 0.28); tufts(M, 26, 3, 1.1, green)


def round_(M):
	"""A street tree with a full head, somewhere between a mango and a honge."""
	wood = bark("54392f", "7d5f4b", 4.0)
	M.rod("trunk", [(0, -0.1, 0), (0, 0.3, 0), (0.08, 1.5, 0.04), (0, 3.0, 0)], [0.36, 0.23, 0.18, 0.15], "66493d", 6, fn=wood)
	for k in range(3):
		a = TAU * k / 3 + 0.7; M.rod("limb %d" % k, [(0, 2.3, 0), (math.sin(a) * 1.0, 3.9, math.cos(a) * 1.0)], [0.12, 0.05], "66493d", 4, caps=False, fn=wood)
	blobs = [(0.05, 5.5, 0, 1.55, 1.25, 1.5), (1.25, 4.45, 0.4, 1.25, 1.0, 1.2), (-0.75, 4.3, 1.1, 1.3, 1.0, 1.2), (-0.65, 4.6, -1.1, 1.3, 1.05, 1.2), (0.75, 4.2, -1.0, 1.1, 0.9, 1.05)]
	green = foliage("1c5537", "3b8a43", "a8cf58", 3.2, 6.7, 0.25)
	M.crown("leaves", blobs, 290, "4f8f3c", green, 0.42, 0.8, 0.24); tufts(M, 20, 9, 0.95, green)


def palm(M):
	"""A coconut palm: a swaying ringed trunk, and arching fronds cut into separate leaflets."""
	pts = [(0.05 * k * k * 0.42, 8.3 * k / 6, 0.03 * k) for k in range(7)]; top = Vector(pts[-1])
	ring = [rgb("8d7863"), rgb("6d5a4c")]
	M.rod("trunk", pts, [0.3, 0.19, 0.175, 0.165, 0.15, 0.14, 0.17], "80705c", 6, fn=lambda p, n, ao: (ring[int(round(p.y / 1.38)) % 2] * (0.8 + 0.2 * ao), 0.2 * (p.y / 8.3) ** 2))
	v, f = [], []; root = {}
	for k in range(10):
		a = TAU * k / 10 + 0.2 * (k % 2); rise = [0.95, 0.35, 0.65][k % 3]; L = 3.3 - 0.3 * (k % 3); out = Vector((math.sin(a), 0, math.cos(a))); wide = Vector((math.cos(a), 0, -math.sin(a)))
		def spine(t): return top + out * (L * t * (1 - 0.12 * t)) + Vector((0, 0.15 + rise * L * t * 0.75 - 2.5 * t * t, 0))
		for q in range(7):
			t0, t1 = 0.04 + q / 7.6, 0.04 + (q + 1.25) / 7.6; w = 0.72 * math.sin(math.pi * (0.16 + 0.8 * (q + 0.5) / 7)) + 0.06
			for s in (-1, 1):
				o = len(v); v += [spine(t0), spine(t1), spine(min(1.12, t1 + 0.1)) + wide * s * w - Vector((0, 0.34 * w, 0))]; f.append((o, o + 1, o + 2) if s > 0 else (o + 1, o, o + 2))
	m = bpy.data.meshes.new("fronds"); m.from_pydata([tuple(q) for q in v], [], f)
	d, g, h = rgb("2f6b35"), rgb("58983f"), rgb("b4cf5c")
	def frond(p, n, ao):
		r = Vector((p.x - top.x, 0, p.z - top.z)).length / 3.2; u = r * 0.75 + (p.y - top.y) * 0.22 + 0.12
		return (mix(d, g, u * 2) if u < 0.5 else mix(g, h, u * 2 - 1)), min(1.0, 0.25 + 0.7 * r)
	M.add("fronds", m, "5a9440", fn=frond, normal=lambda p, n: ((p - top).normalized() * 0.5 + Vector((0, 0.9, 0))).normalized())
	for k in range(4): M.ball("coconut %d" % k, (0.17, 0.2, 0.17), (top.x + math.sin(k * 1.6) * 0.26, top.y - 0.12 - 0.05 * (k % 2), top.z + math.cos(k * 1.6) * 0.26), "9fb046", 1, fn=lambda p, n, ao: (rgb("a7b548") * (0.6 + 0.4 * ao), 0.2))


# ---- street furniture
def bus_sign(M, at, r, z=1):
	"""A yellow roundel with the front of a bus on it."""
	x, y, zz = at; q = (math.pi / 2, 0, 0)
	M.drum("roundel rim", r, r, 0.05, at, NAVY, 14, q); M.drum("roundel", r * 0.86, r * 0.86, 0.07, at, SUN, 14, q)
	for s in (1, -1) if z == 2 else (1,):
		M.box("bus", (r * 0.95, r * 0.9, 0.012), (x, y + r * 0.04, zz + s * 0.04), INK, ao=0); M.box("bus windscreen", (r * 0.72, r * 0.36, 0.012), (x, y + r * 0.16, zz + s * 0.048), CREAM, ao=0)
		for k in (-1, 1): M.box("bus lamp", (r * 0.15, r * 0.12, 0.012), (x + k * r * 0.28, y - r * 0.22, zz + s * 0.048), SUN, ao=0); M.box("bus wheel", (r * 0.2, r * 0.16, 0.012), (x + k * r * 0.28, y - r * 0.46, zz + s * 0.04), INK, ao=0)


def gleam(M, x, y, h, w, z, lean=0.35):
	"""The slanting streak a poster uses for glass."""
	M.front("gleam", [(x, y), (x + w, y), (x + w + h * lean, y + h), (x + h * lean, y + h)], 0.012, "f4fafa", z, ao=0)


def shelter(M):
	"""A bus shelter: a curved blue wing on bent tubes, glass with painted gleams, slatted bench, a route map and a little poster.
	The name board stands clear of the roof, front face at z 1.08, because the game writes the stop's name and routes on it."""
	M.box("plinth", (7.3, 0.06, 2.3), (0, 0.03, -0.05), "b7b1a6", 0.02, ao=0.4); M.box("tactile strip", (7.0, 0.03, 0.26), (0, 0.065, 0.86), "e9b53a")
	# The game stands all this 0.12 up on the footpath and writes at 3.34 and 2.93, so the board runs from 2.76 to 3.6.
	wing = [(1.16, 2.5), (1.18, 2.62), (0.55, 2.7), (-0.15, 2.71), (-0.85, 2.63), (-1.35, 2.48), (-1.33, 2.39), (-0.8, 2.52), (-0.1, 2.59), (0.55, 2.58)]
	M.side("roof wing", wing, 7.3, BLUE, bevel=0.0)
	M.box("roof lip", (7.36, 0.13, 0.05), (0, 2.565, 1.19), SUN, 0.0)
	for x in (-2.45, 0.0, 2.45): M.side("roof rib %.1f" % x, [(1.05, 2.42), (1.08, 2.52), (0.5, 2.6), (-0.15, 2.6), (-0.85, 2.52), (-1.25, 2.4), (-1.15, 2.32), (-0.8, 2.4), (-0.1, 2.48), (0.5, 2.47)], 0.09, CREAM, x)
	M.box("name board", (7.0, 0.84, 0.1), (0, 3.18, 1.03), NAVY, 0.03, ao=0.3); M.box("board back", (6.7, 0.6, 0.06), (0, 3.16, 0.95), DARK)
	M.box("board top edge", (7.1, 0.07, 0.17), (0, 3.63, 1.02), SUN, 0.02); M.box("board foot edge", (7.1, 0.04, 0.13), (0, 2.745, 1.02), CREAM, 0.0)
	for x in (-3.3, 3.3):
		M.rod("front post", [(x, 0, 0.92), (x, 2.12, 0.92), (x, 2.48, 0.8), (x, 2.6, 0.45)], 0.065, DARK, 6); M.drum("post foot", 0.13, 0.1, 0.1, (x, 0.1, 0.92), SUN, 8)
		M.rod("board strut", [(x * 0.93, 2.58, 0.7), (x * 0.93, 3.4, 0.95)], 0.035, DARK, 4)
		M.rod("back post", [(x, 0, -1.0), (x, 2.56, -1.0)], 0.06, DARK, 6)
		M.box("side glass", (0.05, 1.25, 1.35), (x, 1.5, -0.25), "a9d3dc", 0.0); M.box("side rail", (0.07, 0.07, 1.45), (x, 0.84, -0.25), BLUE); M.box("side rail top", (0.07, 0.07, 1.45), (x, 2.14, -0.25), BLUE)
	# the back: glass above, a blue pressed-steel apron below
	for x in (-1.1, 1.1): M.rod("mullion", [(x, 0, -1.0), (x, 2.52, -1.0)], 0.04, DARK, 4)
	M.box("back glass", (6.5, 1.4, 0.05), (0, 1.75, -1.02), "a9d3dc"); M.box("apron", (6.5, 0.6, 0.05), (0, 0.72, -1.02), BLUE)
	for k in range(13): M.box("apron rib", (0.07, 0.5, 0.05), (-3.0 + k * 0.5, 0.72, -0.985), NAVY)
	M.box("back rail", (6.6, 0.07, 0.1), (0, 1.05, -1.0), CREAM); M.box("back rail top", (6.6, 0.07, 0.1), (0, 2.45, -1.0), CREAM)
	for x, w in ((-0.75, 0.3), (-0.3, 0.1), (1.3, 0.22)): gleam(M, x, 1.1, 1.3, w, -0.985)
	# bench
	for z, y in ((-0.34, 0.5), (-0.5, 0.5), (-0.66, 0.5), (-0.84, 0.82)): M.box("bench slat", (4.6, 0.045, 0.12) if y < 0.6 else (4.6, 0.13, 0.04), (0.45, y, z), "d99a4e" if y < 0.6 else "c98538", 0.012)
	for x in (-1.5, 0.45, 2.4): M.rod("bench leg", [(x, 0.06, -0.38), (x, 0.46, -0.28), (x, 0.47, -0.8), (x, 0.9, -0.88)], 0.032, INK, 4)
	# an invented poster: sun, hills and a pink tree
	X = -2.35; z = -0.93
	M.box("poster case", (1.34, 1.72, 0.1), (X, 1.5, -0.98), INK, 0.02); M.box("poster paper", (1.18, 1.56, 0.02), (X, 1.5, z + 0.01), "ffd98a", ao=0)
	M.drum("poster sun", 0.33, 0.33, 0.012, (X + 0.12, 1.72, z + 0.025), RED, 14, (math.pi / 2, 0, 0), ao=0)
	M.front("poster hill", [(X - 0.59, 0.72), (X + 0.59, 0.72), (X + 0.59, 1.2), (X + 0.25, 1.38), (X - 0.15, 1.18), (X - 0.59, 1.34)], 0.012, TEAL, z + 0.035, ao=0)
	M.front("poster ground", [(X - 0.59, 0.72), (X + 0.59, 0.72), (X + 0.59, 0.98), (X, 0.9), (X - 0.59, 1.06)], 0.012, INK, z + 0.045, ao=0)
	M.front("poster trunk", [(X - 0.31, 0.95), (X - 0.24, 0.95), (X - 0.255, 1.5), (X - 0.295, 1.5)], 0.012, INK, z + 0.05, ao=0)
	for dx, y, r in ((-0.28, 1.66, 0.21), (-0.43, 1.5, 0.15), (-0.1, 1.5, 0.16)): M.drum("poster blossom", r, r, 0.012, (X + dx, y, z + 0.058 + r * 0.03), "f283b5", 9, (math.pi / 2, 0, 0), ao=0)
	# an invented route map
	M.box("map case", (0.95, 1.1, 0.06), (2.55, 1.78, -0.97), INK, 0.02); M.box("map paper", (0.85, 1.0, 0.02), (2.55, 1.78, -0.935), CREAM, ao=0)
	for pts, c in (([(2.2, 1.4), (2.45, 1.65), (2.45, 2.0), (2.7, 2.2)], "7a3f9a"), ([(2.2, 2.05), (2.55, 1.85), (2.9, 1.85)], "2c8a4a"), ([(2.9, 1.42), (2.68, 1.6), (2.68, 2.0), (2.9, 2.15)], RED)):
		M.rod("map line", [(x, y, -0.92) for x, y in pts], 0.02, c, 4, ao=0)
	M.rod("sign hanger", [(2.72, 2.56, 0.98), (2.72, 2.4, 0.98)], 0.02, DARK, 4); bus_sign(M, (2.72, 2.16, 0.98), 0.26, 2)


def flag(M):
	"""A stop with just a post. Two-sided: the game writes the name on both faces of the board."""
	M.drum("foot", 0.2, 0.14, 0.16, (0, 0.08, 0), "b7b1a6", 8); M.rod("post", [(0, 0.1, 0), (0, 3.2, 0)], 0.045, DARK, 6, ao=0.4)
	for k in range(3): M.drum("post band %d" % k, 0.056, 0.056, 0.14, (0, 0.5 + 0.28 * k, 0), SUN, 6)
	M.box("board", (1.94, 0.6, 0.06), (0, 2.77, 0), NAVY, 0.02, ao=0.3); M.box("board edge", (2.0, 0.06, 0.09), (0, 3.09, 0), SUN); M.box("board foot", (2.0, 0.035, 0.08), (0, 2.46, 0), CREAM)
	bus_sign(M, (0, 3.42, 0), 0.27, 2)
	M.box("timetable", (0.5, 0.64, 0.05), (0, 1.75, 0), BLUE, 0.015)
	for s in (1, -1):
		M.box("timetable paper", (0.42, 0.54, 0.012), (0, 1.75, s * 0.03), CREAM, ao=0)
		for k in range(4): M.box("timetable line", (0.32, 0.03, 0.01), (0, 1.94 - 0.11 * k, s * 0.038), RED if k == 0 else "8b93a3", ao=0)


def stall(M):
	"""A fruit seller's push cart with a scalloped awning. The pale stripes take the awning's colour from each copy."""
	for x in (-0.78, 0.78):
		for z in (-0.5, 0.5):
			q = (0, 0, math.pi / 2); M.ring("wheel", 0.29, 0.03, (x, 0.32, z), TYRE, q, 10); M.drum("hub", 0.07, 0.07, 0.1, (x, 0.32, z), SUN, 6, q)
			for a in (0, TAU / 6, TAU / 3): M.box("spoke", (0.02, 0.56, 0.025), (x, 0.32, z), STEEL, rot=(a, 0, 0))
	M.box("axle beam", (2.0, 0.08, 0.9), (0, 0.55, 0), WOOD2); M.box("tray", (2.4, 0.1, 1.3), (0, 0.66, 0), WOOD, 0.02)
	for z in (-0.62, 0.62):
		for k in range(2): M.box("side plank", (2.44, 0.13, 0.05), (0, 0.78 + 0.15 * k, z), [TEAL, "35a0a4"][k], 0.01)
	for x in (-1.2, 1.2): M.box("end board", (0.05, 0.3, 1.26), (x, 0.84, 0), TEAL, 0.01)
	for z in (-0.35, 0.35): M.rod("push handle", [(1.2, 0.72, z), (1.62, 0.95, z)], 0.028, WOOD2, 4)
	M.rod("push bar", [(1.62, 0.95, -0.42), (1.62, 0.95, 0.42)], 0.03, WOOD2, 4)
	M.box("bed", (2.3, 0.04, 1.2), (0, 0.9, 0), "d9b98a")
	rng = random.Random(3); fruit = [("ff8a2e", 0.105), ("57a845", 0.115), ("e2452b", 0.095), (SUN, 0.1)]
	for b in range(4):  # a heap of each, like stacked cannonballs
		x0 = -0.87 + b * 0.58; col, r = fruit[b]; M.box("crate", (0.54, 0.16, 1.02), (x0, 0.95, 0.03), "c9a26b" if b % 2 else "a9783f", 0.015)
		for lay, (nx, nz) in enumerate(((2, 4), (2, 3), (1, 2))):
			for i in range(nx):
				for j in range(nz): M.ball("fruit", r, (x0 + (i - (nx - 1) / 2) * r * 2.0, 1.07 + lay * r * 1.35, 0.03 + (j - (nz - 1) / 2) * r * 2.1), col, 1, rot=(rng.random() * 3, rng.random() * 3, 0))
	for x in (-1.12, 1.12):
		for z in (-0.56, 0.56): M.rod("pole", [(x, 0.7, z), (x, 2.38 + (0.12 if z < 0 else 0), z)], 0.03, WOOD2, 4)
	n = 7; w = 2.9 / n  # awning: one strip of cloth after another, each ending in a round tongue
	for k in range(n):
		x = -1.45 + w * (k + 0.5); col = WHITE if k % 2 == 0 else CREAM
		M.side("awning strip", [(0.98, 2.24), (0.98, 2.28), (0.35, 2.55), (-0.3, 2.68), (-0.92, 2.5), (-0.92, 2.45), (-0.3, 2.63), (0.35, 2.5)], w, col, x, ao=0.6)
		M.front("awning tongue", [(x - w / 2, 2.27), (x - w / 2, 2.12), (x - w * 0.28, 2.02), (x + w * 0.28, 2.02), (x + w / 2, 2.12), (x + w / 2, 2.27)], 0.03, col, 0.99, ao=0.3)
	M.rod("string", [(-1.12, 2.3, 0.56), (1.12, 2.3, 0.56)], 0.012, INK, 4)
	for i, x in enumerate((-0.75, 0.15, 0.8)):  # bananas on a string
		for k in range(4): a = k * 1.5; M.rod("banana", [(x, 2.16, 0.56), (x + math.sin(a) * 0.1, 2.02, 0.56 + math.cos(a) * 0.1), (x + math.sin(a) * 0.09, 1.86, 0.56 + math.cos(a) * 0.09)], [0.02, 0.042, 0.012], "f2c230" if i != 1 else "a9b93a", 4)


def auto(M):
	"""The green and yellow auto-rickshaw, about 2.7 m long, with its driver in khaki."""
	q = (0, 0, math.pi / 2)
	for x, z in ((0.56, -0.88), (-0.56, -0.88), (0.0, 1.02)): M.drum("tyre", 0.25, 0.25, 0.14, (x, 0.25, z), TYRE, 10, q); M.drum("hub cap", 0.13, 0.13, 0.17, (x, 0.25, z), "d9d6cc", 6, q)
	# the tub, cut away over the back wheels, and a nose that narrows to the front wheel
	M.side("tub", [(-1.3, 0.42), (-1.36, 0.92), (-0.22, 0.92), (-0.1, 0.52), (0.62, 0.48), (0.62, 0.34), (-0.5, 0.34), (-0.6, 0.52), (-0.78, 0.6), (-0.98, 0.6), (-1.16, 0.5), (-1.2, 0.4)], 1.28, WHITE, bevel=0.035)
	M.side("nose", [(0.5, 0.36), (0.52, 1.02), (0.74, 1.06), (1.12, 0.86), (1.26, 0.62), (1.22, 0.5), (0.9, 0.44)], 1.16, WHITE, bevel=0.05, narrow=lambda z, y: 1.0 - 0.52 * max(0, (z - 0.5) / 0.76) ** 1.4)
	M.side("mudguard", [(0.72, 0.42), (0.84, 0.54), (1.04, 0.57), (1.24, 0.5), (1.34, 0.32), (1.28, 0.32), (1.18, 0.44), (1.04, 0.5), (0.86, 0.47)], 0.24, TYRE)
	M.box("waist stripe", (1.3, 0.07, 1.08), (0, 0.86, -0.8), SUN); M.box("sill", (1.3, 0.06, 1.1), (0, 0.36, 0.1), TYRE)
	M.box("nose badge", (0.34, 0.06, 0.03), (0, 1.0, 0.91), SUN, rot=(-0.95, 0, 0))
	# canvas hood over a steel hoop, open at the sides
	M.side("hood", [(0.52, 1.66), (0.56, 1.74), (-0.1, 1.86), (-0.85, 1.83), (-1.26, 1.66), (-1.4, 1.3), (-1.37, 0.93), (-1.22, 0.93), (-1.25, 1.28), (-1.14, 1.55), (-0.8, 1.72), (-0.1, 1.75)], 1.32, "f7bd26", bevel=0.03)
	for s in (-1, 1):
		M.side("hood cheek", [(-0.55, 1.79), (-0.85, 1.78), (-1.24, 1.62), (-1.36, 1.3), (-1.34, 0.93), (-0.98, 0.93), (-0.9, 1.35)], 0.05, "f7bd26", s * 0.62)
		M.rod("pillar", [(s * 0.57, 0.98, 0.6), (s * 0.58, 1.7, 0.45)], 0.03, TYRE, 4); M.rod("grab rail", [(s * 0.6, 0.9, -0.2), (s * 0.6, 1.28, -0.24), (s * 0.6, 1.76, -0.3)], 0.022, STEEL, 4)
		M.rod("mirror arm", [(s * 0.56, 1.2, 0.58), (s * 0.72, 1.26, 0.66)], 0.014, TYRE, 4); M.box("mirror", (0.11, 0.14, 0.03), (s * 0.76, 1.3, 0.66), TYRE)
		M.box("tail lamp", (0.13, 0.1, 0.05), (s * 0.5, 0.72, -1.35), "e8392c", alpha=TAIL); M.box("side lamp", (0.1, 0.07, 0.05), (s * 0.36, 0.74, 1.02), "ffb347", alpha=TAIL)
	M.side("windscreen", [(0.6, 1.04), (0.64, 1.05), (0.49, 1.66), (0.45, 1.66)], 1.08, GLASS); M.rod("wiper", [(0.05, 1.07, 0.66), (0.24, 1.42, 0.575)], 0.012, TYRE, 4)
	M.box("back window", (0.62, 0.24, 0.04), (0, 1.37, -1.385), GLASS, rot=(0.06, 0, 0)); M.box("number plate", (0.4, 0.13, 0.03), (0, 0.58, -1.36), SUN)
	M.drum("headlamp", 0.11, 0.095, 0.06, (0, 0.78, 1.2), "fff2b8", 10, (math.pi / 2 - 0.25, 0, 0), alpha=LAMP); M.drum("headlamp rim", 0.135, 0.13, 0.05, (0, 0.775, 1.175), "d9d6cc", 10, (math.pi / 2 - 0.25, 0, 0))
	M.box("floor", (1.1, 0.04, 1.6), (0, 0.5, -0.1), "55505f"); M.box("seat", (1.08, 0.18, 0.5), (0, 0.82, -0.82), "9c2f33", 0.03); M.box("seat back", (1.08, 0.5, 0.12), (0, 1.14, -1.1), "9c2f33", 0.03, rot=(-0.15, 0, 0))
	M.box("driver's seat", (0.5, 0.12, 0.34), (0, 0.84, 0.02), "9c2f33", 0.02)
	# driver
	M.loft("shirt", [(0.88, 0.17, 0.12), (1.1, 0.19, 0.12, 0, 0.02), (1.3, 0.2, 0.1, 0, 0.05), (1.38, 0.08, 0.07, 0, 0.05)], KHAKI, 6, (0, 0, 0.0))
	M.ball("head", (0.105, 0.125, 0.115), (0, 1.5, 0.08), SKIN); M.loft("hair", [(0, 0.118, 0.125), (0.075, 0.1, 0.1), (0.12, 0.03, 0.03)], HAIR, 6, (0, 1.52, 0.055))
	for s in (-1, 1): M.rod("arm", [(s * 0.2, 1.31, 0.05), (s * 0.27, 1.1, 0.2), (s * 0.22, 1.1, 0.45)], [0.055, 0.048, 0.04], KHAKI, 4); M.rod("leg", [(s * 0.1, 0.9, 0.08), (s * 0.14, 0.88, 0.36), (s * 0.14, 0.54, 0.4)], [0.08, 0.07, 0.05], "5b5140", 4)
	M.rod("handlebar", [(-0.3, 1.1, 0.46), (0, 1.02, 0.52), (0.3, 1.1, 0.46)], 0.02, TYRE, 4)


def tank(M):
	"""What stands on nearly every roof: the stair head, and two black water tanks on plinths. Kept very light, as a view holds over a thousand."""
	M.box("stair head", (2.9, 2.5, 3.2), (1.6, 1.25, 0.4), "d9cdb8", ao=0.5); M.box("stair roof", (3.3, 0.2, 3.6), (1.6, 2.6, 0.4), "b5533c", taper=0.93)
	for i, z in enumerate((0.0, 1.5)):
		M.box("plinth %d" % i, (1.3, 0.7, 1.3), (-1.6, 0.35, z), "a89c8b"); M.loft("water tank %d" % i, [(0.68, 0.6, 0.6), (1.72, 0.6, 0.6), (1.95, 0.24, 0.24), (2.08, 0.2, 0.2)], "1f1e28" if i else "2f6fc0", 6, (-1.6, 0, z))


# ---- people. Nobody in particular: two plain figures, painted a different colour each time.
def walker(M):
	for s in (-1, 1):
		M.rod("trouser", [(s * 0.1, 0.84, 0), (s * 0.1, 0.45, 0.02), (s * 0.105, 0.07, -0.01)], [0.095, 0.075, 0.062], "3a3654", 4); M.side("shoe", [(-0.08, 0), (-0.08, 0.08), (0.04, 0.09), (0.17, 0.04), (0.17, 0)], 0.1, "6b4634", s * 0.105)
		M.rod("sleeve", [(s * 0.2, 1.36, 0), (s * 0.27, 1.12, -0.01), (s * 0.265, 0.93, 0.04)], [0.066, 0.056, 0.05], WHITE, 4); M.box("hand", (0.07, 0.13, 0.085), (s * 0.265, 0.89, 0.045), SKIN)
	M.loft("shirt", [(0.7, 0.2, 0.135), (0.95, 0.17, 0.115), (1.3, 0.225, 0.13), (1.43, 0.09, 0.08)], WHITE, 7)
	M.box("collar", (0.15, 0.05, 0.14), (0, 1.43, 0.005), CREAM); M.drum("neck", 0.05, 0.05, 0.1, (0, 1.46, 0), SKIN, 5)
	M.ball("head", (0.115, 0.145, 0.125), (0, 1.58, 0.01), SKIN); M.loft("hair", [(0, 0.123, 0.118, 0, -0.03), (0.08, 0.122, 0.122, 0, -0.02), (0.15, 0.04, 0.04)], HAIR, 6, (0, 1.6, 0))


def sari(M):
	fold = lambda k, y: 1.0 + (0.1 if k % 2 else -0.08) * max(0, 0.95 - y)
	M.loft("skirt", [(0.02, 0.27, 0.24), (0.5, 0.205, 0.175), (0.9, 0.185, 0.145), (1.02, 0.15, 0.115)], WHITE, 8, squeeze=fold); M.loft("gold hem", [(0.015, 0.285, 0.255), (0.09, 0.275, 0.243)], SUN, 8, squeeze=fold)
	M.loft("blouse", [(1.0, 0.145, 0.11), (1.28, 0.185, 0.12), (1.41, 0.07, 0.07)], "8e2c5a", 6)
	# the pallu, over one shoulder and down the back
	M.side("pallu", [(0.16, 1.0), (0.17, 1.27), (0.06, 1.44), (-0.06, 1.44), (-0.17, 1.25), (-0.23, 0.55), (-0.17, 0.55), (-0.12, 1.2), (0.0, 1.38), (0.11, 1.22), (0.12, 1.0)], 0.17, WHITE, 0.1); M.side("pallu edge", [(-0.14, 0.52), (-0.25, 0.52), (-0.24, 0.66), (-0.14, 0.66)], 0.19, SUN, 0.1)
	for s in (-1, 1): M.rod("arm", [(s * 0.17, 1.34, 0), (s * 0.235, 1.12, -0.01), (s * 0.23, 0.9, 0.05)], [0.055, 0.045, 0.036], SKIN, 4)
	M.drum("neck", 0.045, 0.045, 0.1, (0, 1.44, 0), SKIN, 5); M.ball("head", (0.108, 0.138, 0.118), (0, 1.56, 0.01), SKIN)
	M.loft("hair", [(-0.02, 0.118, 0.112, 0, -0.035), (0.07, 0.116, 0.115, 0, -0.02), (0.135, 0.04, 0.04)], HAIR, 6, (0, 1.58, 0)); M.ball("bun", 0.06, (0, 1.57, -0.14), HAIR); M.drum("jasmine", 0.07, 0.07, 0.03, (0, 1.57, -0.12), CREAM, 6, (math.pi / 2, 0, 0))


# ---- parks. The machines stand where the game has posts to bump into, so their places must not move.
def pad(M, w, d, col, edge):
	M.box("floor", (w, 0.08, d), (0, 0.04, 0), col, ao=0)
	for s in (-1, 1): M.box("kerb", (w + 0.34, 0.14, 0.2), (0, 0.07, s * (d / 2 + 0.05)), edge, 0.03); M.box("kerb", (0.2, 0.14, d), (s * (w / 2 + 0.05), 0.07, 0), edge, 0.03)


def foot(M, x, z, col=INK, r=0.15):
	M.drum("foot plate", r, r * 0.8, 0.07, (x, 0.11, z), col, 8)


def seat(M, x, z, turn, col):
	"""A padded seat with a rounded back; turn 1 looks to +x, -1 to -x."""
	M.box("seat pad", (0.46, 0.09, 0.44), (x, 0.58, z), col, 0.03); M.box("seat back", (0.09, 0.62, 0.42), (x - turn * 0.26, 0.98, z), col, 0.035, rot=(0, 0, turn * 0.12)); M.rod("seat post", [(x, 0.1, z), (x, 0.55, z)], 0.05, INK, 6)


def gym(M):
	"""The painted steel machines of Bengaluru's parks, on a rubber floor with a running figure of eight."""
	pad(M, 14, 10, "b5553f", CREAM)
	for x, r, c in ((-4.3, 1.9, "c96a4a"), (1.2, 1.9, "c96a4a"), (5.0, 1.3, "d98a4a")):
		z = -3.0 if x > 0 else 2.2
		M.drum("floor disc", r, r, 0.02, (x, 0.085, z), c, 20, ao=0.3)
	M.drum("floor disc", 1.9, 1.9, 0.02, (1.6, 0.085, 2.3), "c96a4a", 20, ao=0.3); M.box("floor lane", (13.4, 0.02, 0.12), (0, 0.088, -0.35), SUN, ao=0.3); M.box("floor lane", (13.4, 0.02, 0.12), (0, 0.088, 0.1), SUN, ao=0.3)
	# pull-up bars, two heights from one run of bent tube
	for a, b, h, c in ((-6.0, -4.4, 2.5, BLUE), (-4.4, -2.8, 2.0, BLUE)):
		M.rod("pull-up frame", [(a, 0.08, -3.2), (a, h - 0.2, -3.2), (a + 0.06, h - 0.06, -3.2), (a + 0.2, h, -3.2), (b - 0.2, h, -3.2), (b - 0.06, h - 0.06, -3.2), (b, h - 0.2, -3.2), (b, 0.08, -3.2)], 0.065, c, 6)
		for s in (0.35, 1.25): M.drum("grip", 0.08, 0.08, 0.24, (a + s, h, -3.2), SUN, 6, (0, 0, math.pi / 2))
	for x in (-6.0, -4.4, -2.8): foot(M, x, -3.2)
	# air walker
	M.rod("walker hoop", [(0.2, 0.08, -3.2), (0.2, 1.35, -3.2), (0.32, 1.52, -3.2), (2.08, 1.52, -3.2), (2.2, 1.35, -3.2), (2.2, 0.08, -3.2)], 0.075, SUN, 6)
	M.rod("walker handle", [(0.5, 1.5, -3.2), (0.55, 1.62, -2.78), (1.85, 1.62, -2.78), (1.9, 1.5, -3.2)], 0.035, INK, 6)
	for s in (-1, 1):
		x = 1.2 + s * 0.3; M.drum("walker bearing", 0.12, 0.12, 0.14, (x, 1.52, -3.2), RED, 8, (0, 0, math.pi / 2)); M.rod("walker leg", [(x, 1.5, -3.2), (x, 0.42, -3.2 + s * 0.5)], 0.045, BLUE, 6)
		M.box("walker step", (0.26, 0.07, 0.54), (x, 0.38, -3.2 + s * 0.52), INK, 0.02, rot=(s * 0.2, 0, 0))
	foot(M, 0.2, -3.2); foot(M, 2.2, -3.2)
	# twister
	M.rod("twister post", [(5.0, 0.08, -2.8), (5.0, 1.45, -2.8)], 0.08, BLUE, 8); M.ring("twister wheel", 0.4, 0.035, (5.0, 1.36, -2.8), SUN, sides=14); M.ball("twister cap", 0.1, (5.0, 1.5, -2.8), RED); foot(M, 5.0, -2.8, r=0.2)
	for k in range(3):
		a = k * 2.094; x, z = 5.0 + math.sin(a) * 0.78, -2.8 + math.cos(a) * 0.78
		M.rod("twister spoke", [(5.0, 1.36, -2.8), (5.0 + math.sin(a) * 0.4, 1.36, -2.8 + math.cos(a) * 0.4)], 0.022, SUN, 4); M.rod("twister arm", [(5.0, 0.2, -2.8), (x, 0.16, z)], 0.045, BLUE, 4); M.drum("twister plate", 0.28, 0.26, 0.07, (x, 0.24, z), RED, 12, bevel=0.0); M.drum("twister tread", 0.18, 0.18, 0.02, (x, 0.28, z), INK, 10)
	# chest press, two seats back to back under one mast
	M.rod("press mast", [(-4.2, 0.08, 2.2), (-4.2, 2.1, 2.2)], 0.085, SUN, 8); M.ball("press cap", 0.11, (-4.2, 2.13, 2.2), RED); foot(M, -4.2, 2.2, r=0.22)
	for s in (-1, 1):
		seat(M, -4.2 + s * 0.8, 2.2, s, BLUE)
		for z in (-0.42, 0.42): M.rod("press arm", [(-4.2, 1.86, 2.2 + z * 0.25), (-4.2 + s * 0.55, 1.82, 2.2 + z), (-4.2 + s * 1.12, 1.72, 2.2 + z), (-4.2 + s * 1.2, 1.55, 2.2 + z), (-4.2 + s * 1.18, 1.1, 2.2 + z)], 0.038, RED, 6); M.drum("press grip", 0.055, 0.055, 0.18, (-4.2 + s * 1.18, 1.12, 2.2 + z), INK, 6)
	# leg press
	seat(M, -0.72, 2.2, 1, SUN); M.rod("leg press rail", [(-0.72, 0.3, 2.2), (0.1, 0.24, 2.2), (0.3, 0.4, 2.2), (0.3, 1.25, 2.2)], 0.06, BLUE, 6); M.box("leg press plate", (0.07, 0.44, 0.56), (0.2, 0.78, 2.2), INK, 0.02, rot=(0, 0, -0.18)); foot(M, 0.2, 2.2); foot(M, -0.72, 2.2)
	for z in (-0.3, 0.3): M.rod("leg press handle", [(-0.6, 0.52, 2.2 + z), (-0.42, 0.8, 2.2 + z)], 0.028, BLUE, 4)
	# exercise cycle
	M.rod("cycle frame", [(3.9, 0.1, 2.4), (4.02, 0.5, 2.4), (4.5, 0.42, 2.4), (4.72, 0.6, 2.4), (4.78, 1.12, 2.4)], 0.055, RED, 6); M.rod("cycle seat post", [(4.02, 0.45, 2.4), (3.98, 0.92, 2.4)], 0.045, RED, 6)
	M.side("cycle saddle", [(2.24, 0.0), (2.56, 0.0), (2.5, 0.09), (2.3, 0.09)], 0.4, INK, 3.98, 0.02).matrix_world = M.place @ Matrix.Translation((3.98, 0.9, 0))
	M.rod("cycle bars", [(4.62, 1.2, 2.06), (4.78, 1.14, 2.2), (4.78, 1.14, 2.6), (4.62, 1.2, 2.74)], 0.03, INK, 6)
	M.ring("cycle wheel", 0.26, 0.04, (4.5, 0.42, 2.4), SUN, (math.pi / 2, 0, 0), 14); M.drum("cycle hub", 0.12, 0.12, 0.14, (4.5, 0.42, 2.4), BLUE, 8, (math.pi / 2, 0, 0))
	for s in (-1, 1): M.rod("pedal crank", [(4.5, 0.42, 2.4 + s * 0.1), (4.5 + s * 0.1, 0.42 - s * 0.13, 2.4 + s * 0.14)], 0.022, INK, 4); M.box("pedal", (0.14, 0.035, 0.13), (4.5 + s * 0.1, 0.42 - s * 0.13, 2.4 + s * 0.2), INK)
	M.rod("cycle foot", [(3.9, 0.11, 2.05), (3.9, 0.11, 2.75)], 0.05, INK, 6); M.rod("cycle foot", [(4.75, 0.11, 2.05), (4.75, 0.11, 2.75)], 0.05, INK, 6); M.rod("cycle stay", [(4.72, 0.62, 2.4), (4.75, 0.1, 2.4)], 0.045, RED, 6)


def play(M):
	"""A playground: a tower with a pointed roof and a curving slide, and a pair of swings."""
	pad(M, 10, 8, "dcbd8c", CREAM)
	for x in (-3.6, -2.6):
		for z in (-1.6, -0.6): M.rod("tower post", [(x, 0.08, z), (x, 2.45, z)], 0.06, BLUE, 6); foot(M, x, z, SUN, 0.12)
	M.box("tower deck", (1.16, 0.1, 1.16), (-3.1, 1.5, -1.1), SUN, 0.02)
	M.loft("tower roof", [(2.38, 1.02, 1.02), (2.44, 1.02, 1.02), (2.78, 0.46, 0.46), (3.12, 0.05, 0.05)], RED, 4, (-3.1, 0, -1.1)); M.ball("roof ball", 0.09, (-3.1, 3.16, -1.1), SUN)
	for x in (-3.6, -2.6):
		M.rod("tower rail", [(x, 2.0, -1.6), (x, 2.0, -0.6)], 0.035, RED, 6)
		for z in (-1.35, -1.1, -0.85): M.rod("tower bar", [(x, 1.52, z), (x, 2.0, z)], 0.022, SUN, 4)
	run = [(-0.52, 1.56), (-0.2, 1.5), (0.35, 1.12), (0.95, 0.66), (1.5, 0.36), (1.95, 0.28), (2.35, 0.3)]
	M.side("slide bed", run + [(z, y - 0.06) for z, y in reversed(run)], 0.72, SUN, -3.1)
	for s in (-0.38, 0.38): M.side("slide side", [(z, y + 0.18) for z, y in run] + [(z, y - 0.08) for z, y in reversed(run)], 0.06, RED, -3.1 + s)
	M.rod("slide leg", [(-3.1, 0.08, 2.1), (-3.1, 0.26, 2.1)], 0.05, BLUE, 6)
	for s in (-0.34, 0.34): M.rod("ladder side", [(-3.1 + s, 0.08, -2.3), (-3.1 + s, 1.52, -1.66), (-3.1 + s, 2.0, -1.6)], 0.035, BLUE, 6)
	for k in range(5): M.rod("ladder rung", [(-3.44, 0.34 + 0.25 * k, -2.18 + 0.11 * k), (-2.76, 0.34 + 0.25 * k, -2.18 + 0.11 * k)], 0.026, SUN, 4)
	for x in (0.6, 4.0): M.rod("swing frame", [(x, 0.08, -1.1), (x, 2.3, -0.12), (x, 2.42, 0), (x, 2.3, 0.12), (x, 0.08, 1.1)], 0.06, RED, 6); M.rod("swing brace", [(x, 1.1, -0.66), (x, 1.1, 0.66)], 0.035, RED, 4)
	M.rod("swing beam", [(0.45, 2.42, 0), (4.15, 2.42, 0)], 0.07, SUN, 8)
	for x, a in ((1.6, 0.16), (3.0, -0.1)):
		z = math.sin(a) * 1.8; y = 2.4 - math.cos(a) * 1.8
		for s in (-0.22, 0.22): M.rod("swing chain", [(x + s, 2.4, 0), (x + s, y, z)], 0.016, INK, 4)
		M.box("swing seat", (0.54, 0.06, 0.24), (x, y, z), BLUE, 0.02, rot=(-a, 0, 0))


# name: how it is built, where it stands in the .blend, the paint it is shown in
MODELS = {
	"pink": (pink, -24, None), "rain": (rain, -14, None), "round": (round_, -5, None), "palm": (palm, 2, None),
	"shelter": (shelter, 11, None), "flag": (flag, 18, None), "stall": (stall, 22, RED), "auto": (auto, 26, "2f8f4a"),
	"walker": (walker, 29, TEAL), "sari": (sari, 31, "d8437f"), "gym": (gym, 42, None), "play": (play, 57, None), "tank": (tank, 66, None),
}


def main():
	want = [a for a in (sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []) if a in MODELS] or list(MODELS)
	os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
	bpy.ops.wm.read_factory_settings(use_empty=True)
	for k in want:
		fn, x, paint = MODELS[k]; M = Model(k, (x, 0, 0), paint or "ffffff"); fn(M); M.bake()
	if len(want) == len(MODELS): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SRC, "namma-models.blend"), compress=True)


if __name__ == "__main__": main()
