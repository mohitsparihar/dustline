"""Original low-poly poster models and a 2D title drawing for Namma Bengaluru.

Run:
  blender --background --python tools/city/blender_draft.py

Writes godot/assets/city/blender/{pink,shelter,gym}.glb, title-poster.png, and namma-draft.blend.
No photographs or Street View are used.
"""

import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "godot", "assets", "city", "blender")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(ROOT, "tools", "city", "blender-src"), exist_ok=True)


def hex_rgb(h, a=1.0):
	h = h.lstrip("#")
	return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0, a)


def reset():
	bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
	bpy.context.scene.collection.objects.link(obj)
	return obj


def paint(mesh, cols):
	"""cols: one RGBA per vertex. Stored on corners so glTF keeps the colour."""
	attr = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
	for poly in mesh.polygons:
		for li in poly.loop_indices:
			vi = mesh.loops[li].vertex_index
			attr.data[li].color = cols[vi]
	mesh.color_attributes.active_color = attr


class Builder:
	def __init__(self):
		self.bm = bmesh.new()
		self.cols = []

	def _add_col(self, n, col):
		self.cols.extend([col] * n)

	def box(self, sx, sy, sz, loc, col, rot=(0.0, 0.0, 0.0)):
		geom = bmesh.ops.create_cube(self.bm, size=1.0)
		mat = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((sx, sy, sz, 1.0))
		bmesh.ops.transform(self.bm, matrix=mat, verts=geom["verts"])
		self._add_col(len(geom["verts"]), col)
		return self

	def cyl(self, r0, r1, depth, loc, col, segs=7, rot=(0.0, 0.0, 0.0)):
		geom = bmesh.ops.create_cone(
			self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=depth
		)
		# Blender cone is Z-up. Godot/glTF will convert on export; model in Blender Z-up.
		mat = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4()
		bmesh.ops.transform(self.bm, matrix=mat, verts=geom["verts"])
		self._add_col(len(geom["verts"]), col)
		return self

	def limb(self, p0, p1, r0, r1, col, segs=5):
		"""Cylinder from p0 to p1. Built along Z, then aimed."""
		a, b = Vector(p0), Vector(p1)
		d = b - a
		depth = d.length
		geom = bmesh.ops.create_cone(
			self.bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r0, radius2=r1, depth=depth
		)
		quat = d.to_track_quat("Z", "Y")
		mat = Matrix.Translation((a + b) * 0.5) @ quat.to_matrix().to_4x4()
		bmesh.ops.transform(self.bm, matrix=mat, verts=geom["verts"])
		self._add_col(len(geom["verts"]), col)
		return self

	def ball(self, rx, ry, rz, loc, col, segs=7, rings=4):
		geom = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=rings, radius=1.0)
		mat = Matrix.Translation(loc) @ Matrix.Diagonal((rx, ry, rz, 1.0))
		bmesh.ops.transform(self.bm, matrix=mat, verts=geom["verts"])
		self._add_col(len(geom["verts"]), col)
		return self

	def finish(self, name):
		mesh = bpy.data.meshes.new(name)
		self.bm.to_mesh(mesh)
		self.bm.free()
		# create_* adds verts in order; colour list matches that order.
		if len(self.cols) != len(mesh.vertices):
			raise RuntimeError("%s colours %d verts %d" % (name, len(self.cols), len(mesh.vertices)))
		paint(mesh, self.cols)
		for p in mesh.polygons:
			p.use_smooth = False
		obj = bpy.data.objects.new(name, mesh)
		link(obj)
		return obj


def build_pink():
	"""Tabebuia rosea: bare trunk, a few limbs, readable trumpet-flower clouds."""
	b = Builder()
	bark = hex_rgb("6a4a3a", 0.0)
	bark2 = hex_rgb("5a3d32", 0.0)
	# Blender is Z-up. Trunk stands on Z.
	b.cyl(0.22, 0.13, 3.4, (0, 0, 1.7), bark, 6)
	for k in range(5):
		a = math.tau * k / 5.0 + 0.35
		tip = (math.sin(a) * 1.55, math.cos(a) * 1.55, 5.55)
		b.limb((0, 0, 3.15), tip, 0.09, 0.03, bark2, 5)
	pale = hex_rgb("ffc4dc", 0.62)
	mid = hex_rgb("f08dba", 0.55)
	deep = hex_rgb("c9568f", 0.48)
	# Loose flower clouds, taller and more uneven than the old spheres.
	clouds = [
		(0.0, 0.0, 6.55, 1.55, 1.05, 1.55, mid),
		(1.35, 0.45, 6.15, 1.25, 0.85, 1.2, pale),
		(-1.2, 0.7, 6.05, 1.15, 0.8, 1.25, deep),
		(0.55, -1.35, 6.25, 1.2, 0.78, 1.15, mid),
		(-0.7, -1.15, 5.85, 1.05, 0.72, 1.1, pale),
		(1.7, -0.55, 5.55, 0.85, 0.62, 0.9, deep),
		(-1.65, -0.35, 5.45, 0.8, 0.58, 0.85, mid),
		(0.15, 1.55, 5.7, 0.9, 0.64, 0.95, pale),
		(0.2, 0.1, 7.35, 0.95, 0.7, 0.9, pale),
	]
	for x, y, z, rx, rz, ry, col in clouds:
		b.ball(rx, ry, rz, (x, y, z), col, 6, 3)
	# A few hanging trumpet bells so the tree reads as flowers, not a pink bush.
	for i, (x, y, z) in enumerate(
		[(1.1, 0.2, 5.35), (-0.9, 0.85, 5.25), (0.3, -1.2, 5.4), (-1.3, -0.2, 5.15), (0.8, 1.1, 5.2), (-0.2, 0.4, 5.55)]
	):
		col = pale if i % 2 == 0 else mid
		b.cyl(0.16, 0.05, 0.38, (x, y, z), col, 5)
	return b.finish("pink")


def build_shelter():
	"""Blue BMTC-style shelter. Name board stays near local +Z so the game's labels still sit on it."""
	b = Builder()
	blue = hex_rgb("2f6fc0")
	navy = hex_rgb("1d4f9e")
	yellow = hex_rgb("ffc52e")
	glass = hex_rgb("bcd3dc")
	steel = hex_rgb("4b5160")
	bench = hex_rgb("b9bcc0")
	cream = hex_rgb("f6f0e0")
	ad = hex_rgb("f5c22e")
	# Roof, slightly thicker, with a yellow lip.
	b.box(7.1, 2.35, 0.18, (0, 0, 2.78), blue)
	b.box(7.2, 2.45, 0.06, (0, 0, 2.9), yellow)
	# Back glass on Blender +Y. glTF maps Blender +Y to Godot -Z, so the open front and name board face Godot +Z.
	b.box(6.7, 0.08, 1.85, (0, 0.95, 1.55), glass)
	b.box(0.08, 1.7, 1.7, (3.35, -0.05, 1.5), glass)
	b.box(0.08, 1.7, 1.7, (-3.35, -0.05, 1.5), glass)
	# Bench with legs.
	b.box(5.1, 0.48, 0.1, (0, 0.45, 0.58), bench)
	for x in (-2.1, 0.0, 2.1):
		b.box(0.12, 0.4, 0.5, (x, 0.45, 0.28), steel)
	# Posts.
	for x in (3.3, -3.3):
		b.box(0.14, 0.14, 2.7, (x, 0.95, 1.35), steel)
		b.box(0.14, 0.14, 2.7, (x, -0.95, 1.35), steel)
	# Name board on the road side (Blender -Y, Godot +Z), where the game writes the stop name.
	b.box(7.0, 0.12, 0.72, (0, -1.05, 3.28), navy)
	b.box(7.15, 0.14, 0.08, (0, -1.05, 3.68), yellow)
	# Small route plate and a yellow advert panel, still original shapes.
	b.box(1.35, 0.06, 0.42, (2.3, -1.12, 2.15), yellow)
	b.box(1.15, 0.05, 1.35, (-2.35, 0.88, 1.55), ad)
	b.box(0.95, 0.05, 0.85, (-2.35, 0.84, 1.6), cream)
	return b.finish("shelter")


def build_gym():
	"""Open-air gym on the same 14 x 10 m pad, with thicker painted machines."""
	b = Builder()
	floor = hex_rgb("b5654a")
	cream = hex_rgb("f6f0e0")
	blue = hex_rgb("2f6fc0")
	yellow = hex_rgb("f5b81e")
	red = hex_rgb("e2452b")
	ink = hex_rgb("2b2a3f")
	b.box(14.0, 10.0, 0.1, (0, 0, 0.05), floor)
	b.box(14.3, 0.22, 0.12, (0, 5.05, 0.08), cream)
	b.box(14.3, 0.22, 0.12, (0, -5.05, 0.08), cream)
	b.box(0.22, 10.2, 0.12, (7.05, 0, 0.08), cream)
	b.box(0.22, 10.2, 0.12, (-7.05, 0, 0.08), cream)
	# Pull-up bars.
	for x, h in ((-6.0, 2.5), (-4.4, 2.5), (-2.8, 2.0)):
		b.cyl(0.08, 0.08, h, (x, -3.2, h * 0.5), blue, 6)
	b.box(1.7, 0.1, 0.1, (-5.2, -3.2, 2.5), yellow)
	b.box(1.7, 0.1, 0.1, (-3.6, -3.2, 2.0), yellow)
	# Air walker.
	for x in (0.2, 2.2):
		b.cyl(0.09, 0.09, 1.55, (x, -3.2, 0.78), yellow, 6)
	b.box(2.2, 0.1, 0.1, (1.2, -3.2, 1.55), yellow)
	for s in (-1.0, 1.0):
		b.box(0.1, 0.1, 1.2, (1.2 + s * 0.3, -3.2 + s * 0.15, 0.95), blue, (s * 0.4, 0, 0))
		b.box(0.28, 0.55, 0.08, (1.2 + s * 0.3, -2.7, 0.4), ink)
	# Twister.
	b.cyl(0.1, 0.1, 1.45, (5.0, -2.8, 0.75), blue, 6)
	b.cyl(0.4, 0.4, 0.08, (5.0, -2.8, 1.35), yellow, 8)
	for k in range(3):
		a = k * 2.094
		b.cyl(0.28, 0.28, 0.1, (5.0 + math.sin(a) * 0.78, -2.8 + math.cos(a) * 0.78, 0.22), red, 8)
	# Chest press, two seats.
	b.cyl(0.11, 0.11, 2.05, (-4.2, 2.2, 1.05), yellow, 6)
	for s in (-1.0, 1.0):
		b.box(0.5, 0.46, 0.1, (-4.2 + s * 0.8, 2.2, 0.58), blue)
		b.box(0.1, 0.46, 0.7, (-4.2 + s * 0.48, 2.2, 1.0), blue)
		b.box(0.08, 0.08, 0.55, (-4.2 + s * 0.8, 2.2, 0.32), ink)
		for y in (-0.42, 0.42):
			b.box(1.05, 0.08, 0.08, (-4.2 + s * 0.65, 2.2 + y, 1.7), red)
	# Leg press and cycle.
	b.cyl(0.1, 0.1, 1.35, (0.2, 2.2, 0.7), blue, 6)
	b.box(0.5, 0.5, 0.1, (-0.7, 2.2, 0.58), yellow)
	b.box(0.1, 0.5, 0.7, (-1.0, 2.2, 0.95), yellow)
	b.box(0.9, 0.08, 0.08, (-0.25, 2.2, 0.42), blue)
	b.box(0.1, 0.1, 1.0, (4.0, 2.4, 0.5), red)
	b.box(0.4, 0.32, 0.1, (4.0, 2.4, 0.98), ink)
	b.box(0.1, 0.1, 1.2, (4.75, 2.4, 0.62), red)
	b.box(0.08, 0.65, 0.08, (4.75, 2.4, 1.2), ink)
	b.cyl(0.26, 0.26, 0.08, (4.5, 2.4, 0.42), yellow, 8, (math.pi / 2, 0, 0))
	return b.finish("gym")


def export_glb(obj, path):
	bpy.ops.object.select_all(action="DESELECT")
	obj.select_set(True)
	bpy.context.view_layer.objects.active = obj
	bpy.ops.export_scene.gltf(
		filepath=path,
		export_format="GLB",
		use_selection=True,
		export_attributes=True,
		export_normals=True,
		export_texcoords=False,
		export_materials="NONE",
		export_yup=True,
	)


def gp_material(name, stroke, fill=None):
	mat = bpy.data.materials.new(name)
	bpy.data.materials.create_gpencil_data(mat)
	gp = mat.grease_pencil
	gp.color = stroke
	gp.show_stroke = True
	if fill is None:
		gp.show_fill = False
	else:
		gp.show_fill = True
		gp.fill_color = fill
	return mat


def add_stroke(drawing, points, material_index, radius=0.035, cyclic=False, fill=False):
	drawing.add_strokes([len(points)])
	stroke = drawing.strokes[-1]
	stroke.material_index = material_index
	stroke.cyclic = cyclic
	stroke.fill_opacity = 1.0 if fill else 0.0
	for i, p in enumerate(points):
		stroke.points[i].position = p
		stroke.points[i].radius = radius
		stroke.points[i].opacity = 1.0
	return stroke


def oval(cx, cy, rx, ry, n=18):
	return [(cx + math.cos(math.tau * i / n) * rx, cy + math.sin(math.tau * i / n) * ry, 0.0) for i in range(n)]


def flat_mat(name, col):
	mat = bpy.data.materials.new(name)
	mat.use_nodes = True
	bsdf = mat.node_tree.nodes.get("Principled BSDF")
	bsdf.inputs["Base Color"].default_value = col
	bsdf.inputs["Roughness"].default_value = 1.0
	if "Emission Color" in bsdf.inputs:
		bsdf.inputs["Emission Color"].default_value = col
		bsdf.inputs["Emission Strength"].default_value = 1.0
	return mat


def add_flat(name, mesh_builder, mat):
	obj = mesh_builder
	obj.data.materials.append(mat)
	return obj


def disc(name, cx, cy, rx, ry, col, n=20, z=0.0):
	bm = bmesh.new()
	verts = [bm.verts.new((cx + math.cos(math.tau * i / n) * rx, cy + math.sin(math.tau * i / n) * ry, z)) for i in range(n)]
	bm.faces.new(verts)
	mesh = bpy.data.meshes.new(name)
	bm.to_mesh(mesh)
	bm.free()
	obj = bpy.data.objects.new(name, mesh)
	link(obj)
	obj.data.materials.append(flat_mat(name, col))
	return obj


def poly(name, pts, col, z=0.0):
	bm = bmesh.new()
	verts = [bm.verts.new((p[0], p[1], z)) for p in pts]
	bm.faces.new(verts)
	mesh = bpy.data.meshes.new(name)
	bm.to_mesh(mesh)
	bm.free()
	obj = bpy.data.objects.new(name, mesh)
	link(obj)
	obj.data.materials.append(flat_mat(name, col))
	return obj


def build_poster():
	"""2D poster built as flat shapes in Blender, then drawn again with grease-pencil ink lines."""
	scene = bpy.context.scene
	paper = hex_rgb("f3ead4")
	ink = hex_rgb("2a2430")
	poly("paper", [(-4.1, -3.1), (4.1, -3.1), (4.1, 3.1), (-4.1, 3.1)], paper, -0.02)
	poly("ground", [(-3.7, -2.55), (3.7, -2.55), (3.7, -1.7), (-3.7, -1.7)], hex_rgb("d7c4a4"), 0.0)
	poly("lawn", [(-3.7, -1.7), (-1.4, -1.7), (-1.4, -1.35), (-3.7, -1.35)], hex_rgb("7eaa62"), 0.01)

	# Trumpet tree.
	poly("trunk", [(-2.55, -1.55), (-2.28, -1.55), (-2.18, 0.55), (-2.42, 0.55)], hex_rgb("6a4a3a"), 0.02)
	disc("bloom", -2.35, 1.15, 1.15, 0.78, hex_rgb("f08dba"), 16, 0.03)
	disc("bloom2", -1.55, 0.82, 0.72, 0.5, hex_rgb("ffc4dc"), 14, 0.04)
	disc("bloom3", -3.05, 0.78, 0.64, 0.46, hex_rgb("c9568f"), 14, 0.04)
	disc("bloom4", -2.15, 1.72, 0.62, 0.42, hex_rgb("ffc4dc"), 14, 0.05)

	# Bus shelter.
	poly("glass", [(1.2, -1.5), (3.3, -1.5), (3.3, -0.05), (1.2, -0.05)], hex_rgb("bcd3dc"), 0.02)
	poly("roof", [(1.05, -0.08), (3.45, -0.08), (3.45, 0.22), (1.05, 0.22)], hex_rgb("2f6fc0"), 0.03)
	poly("board", [(1.25, 0.28), (3.25, 0.28), (3.25, 0.82), (1.25, 0.82)], hex_rgb("1d4f9e"), 0.04)
	poly("lip", [(1.25, 0.82), (3.25, 0.82), (3.25, 0.96), (1.25, 0.96)], hex_rgb("ffc52e"), 0.05)
	poly("bench", [(1.4, -1.28), (3.1, -1.28), (3.1, -1.08), (1.4, -1.08)], hex_rgb("b9bcc0"), 0.04)
	poly("postl", [(1.18, -1.5), (1.32, -1.5), (1.32, -0.05), (1.18, -0.05)], hex_rgb("4b5160"), 0.03)
	poly("postr", [(3.18, -1.5), (3.32, -1.5), (3.32, -0.05), (3.18, -0.05)], hex_rgb("4b5160"), 0.03)

	# Street dog, sitting, facing right. Original drawing, not a portrait of a real animal photo.
	disc("body", -0.1, -1.05, 0.82, 0.58, hex_rgb("cf8a4c"), 18, 0.06)
	disc("chest", 0.05, -1.12, 0.4, 0.36, hex_rgb("f8ead2"), 16, 0.07)
	disc("haunch", -0.72, -1.35, 0.32, 0.34, hex_rgb("cf8a4c"), 14, 0.06)
	disc("head", 0.7, -0.32, 0.46, 0.4, hex_rgb("cf8a4c"), 16, 0.08)
	disc("muzzle", 1.12, -0.46, 0.28, 0.16, hex_rgb("f8ead2"), 12, 0.09)
	disc("nose", 1.36, -0.46, 0.07, 0.055, ink, 10, 0.1)
	disc("eye", 0.78, -0.22, 0.06, 0.08, ink, 10, 0.1)
	poly("ear1", [(0.42, -0.02), (0.34, 0.52), (0.68, 0.02)], hex_rgb("cf8a4c"), 0.08)
	poly("ear2", [(0.78, 0.02), (0.98, 0.46), (1.08, 0.0)], hex_rgb("cf8a4c"), 0.08)
	disc("paw1", -0.42, -1.78, 0.15, 0.26, hex_rgb("f8ead2"), 12, 0.07)
	disc("paw2", 0.12, -1.82, 0.15, 0.24, hex_rgb("f8ead2"), 12, 0.07)
	poly("tail", [(-0.85, -0.85), (-1.35, -0.55), (-1.22, -0.38), (-0.78, -0.7)], hex_rgb("cf8a4c"), 0.06)
	disc("collar", 0.38, -0.7, 0.28, 0.09, hex_rgb("e2452b"), 14, 0.09)
	disc("bell", 0.52, -0.86, 0.08, 0.08, hex_rgb("f5c22e"), 10, 0.1)

	# Grease-pencil ink lines over the flat shapes, so the poster is both modelled and drawn.
	gp = bpy.data.grease_pencils.new("inklines")
	ink_obj = bpy.data.objects.new("inklines", gp)
	link(ink_obj)
	ink_obj.location.z = 0.12
	line = gp_material("ink", (0.16, 0.12, 0.16, 1.0))
	line.grease_pencil.show_fill = False
	gp.materials.append(line)
	layer = gp.layers.new("ink")
	frame = layer.frames.new(1)
	d = frame.drawing
	add_stroke(d, oval(-0.1, -1.05, 0.82, 0.58), 0, 0.02, True, False)
	add_stroke(d, oval(0.7, -0.32, 0.46, 0.4), 0, 0.02, True, False)
	add_stroke(d, oval(-2.35, 1.15, 1.15, 0.78), 0, 0.018, True, False)
	add_stroke(d, [(1.05, -0.08, 0), (3.45, -0.08, 0), (3.45, 0.96, 0), (1.05, 0.96, 0), (1.05, -0.08, 0)], 0, 0.016, False, False)

	cam_data = bpy.data.cameras.new("cam")
	cam_data.type = "ORTHO"
	cam_data.ortho_scale = 8.2
	cam = bpy.data.objects.new("cam", cam_data)
	link(cam)
	cam.location = (0, 0, 6)
	scene.camera = cam

	scene.render.engine = "BLENDER_EEVEE"
	scene.render.resolution_x = 1024
	scene.render.resolution_y = 768
	scene.render.film_transparent = False
	scene.render.filepath = os.path.join(OUT, "title-poster.png")
	scene.render.image_settings.file_format = "PNG"
	world = bpy.data.worlds.new("paper")
	world.color = (0.93, 0.89, 0.8)
	scene.world = world
	bpy.ops.render.render(write_still=True)


def main():
	reset()
	pink = build_pink()
	shelter = build_shelter()
	gym = build_gym()
	export_glb(pink, os.path.join(OUT, "pink.glb"))
	export_glb(shelter, os.path.join(OUT, "shelter.glb"))
	export_glb(gym, os.path.join(OUT, "gym.glb"))
	# Keep the 3D source, then draw the 2D poster in a clean file so the render is only the drawing.
	bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "tools", "city", "blender-src", "namma-draft.blend"))
	reset()
	build_poster()
	bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "tools", "city", "blender-src", "namma-poster.blend"))
	print("wrote", OUT)


if __name__ == "__main__":
	main()
	sys.exit(0)
