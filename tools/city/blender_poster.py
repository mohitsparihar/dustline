"""The title picture of Namma Bengaluru: a little stage built from the game's own models, lit and printed in Blender.

  blender -b tools/city/blender-src/namma-models.blend -P tools/city/blender_poster.py -- [width] [folder for the picture]

Writes godot/assets/city/blender/title-poster.png and tools/city/blender-src/namma-poster.blend. The dog is modelled here,
after the one in the game: balls melted into one skin. The skyline is made up. Nothing is drawn from a photograph.
"""
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_models as B
import blender_shots as S


def flat(c, name, pts, y, col):
	"""Cut paper, standing up at distance y and never shaded."""
	m = bpy.data.meshes.new(name); m.from_pydata([(x, y, z) for x, z in pts], [], [tuple(range(len(pts)))])
	k = bpy.data.materials.new(name); k.use_nodes = True; n = k.node_tree; n.nodes.clear(); e = n.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*[v ** 2.2 for v in B.rgb(col)], 1)
	n.links.new(e.outputs[0], n.nodes.new("ShaderNodeOutputMaterial").inputs[0]); m.materials.append(k); k.diffuse_color = e.inputs[0].default_value
	o = bpy.data.objects.new(name, m); o.visible_shadow = False; c.objects.link(o)
	return o


def disc(c, name, x, z, r, y, col, n=64): return flat(c, name, [(x + math.sin(B.TAU * k / n) * r, z + math.cos(B.TAU * k / n) * r) for k in range(n)], y, col)


def outline(o, width):
	"""An ink line: a second skin, a little larger, turned inside out."""
	if "Line" not in bpy.data.materials:
		k = bpy.data.materials.new("Line"); k.use_nodes = True; n = k.node_tree; n.nodes.clear(); k.use_backface_culling = True; k.use_backface_culling_shadow = True
		e = n.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (0.017, 0.014, 0.05, 1); n.links.new(e.outputs[0], n.nodes.new("ShaderNodeOutputMaterial").inputs[0])
	o.data = o.data.copy(); o.data.materials.append(bpy.data.materials["Line"])
	s = o.modifiers.new("Ink line", "SOLIDIFY"); s.thickness = width; s.offset = 1; s.use_flip_normals = True; s.material_offset = 1; s.use_rim = False


def dog():
	"""The street dog, sitting, looking a little to one side."""
	M = B.Model("dog", (76, 0, 0), "ffffff"); coat, pale = B.rgb("d18a48"), B.rgb("fbeed8")
	balls = [(0, .18, -.14, .165, .17, .19), (0, .28, -.05, .15, .18, .16), (0, .39, .04, .135, .17, .13), (0, .54, .085, .09, .12, .09), (0, .695, .12, .13, .118, .125), (0, .655, .25, .068, .056, .1), (.05, .655, .17, .07, .06, .07), (-.05, .655, .17, .07, .06, .07)]
	for s in (-1, 1):
		balls += [(s * .13, .15, -.05, .075, .125, .15), (s * .15, .032, .1, .046, .032, .08), (s * .078, .03, .19, .047, .032, .066)]
		balls += [(s * (.085 - .007 * k / 5), .32 - .053 * k, .105 + .012 * k, .05 - .002 * k, .05, .05 - .002 * k) for k in range(6)]
	b = bmesh.new()
	for x, y, z, rx, ry, rz in balls:
		for v in bmesh.ops.create_icosphere(b, subdivisions=3, radius=1.0)["verts"]: v.co = Vector((v.co.x * rx + x, v.co.z * ry + y, v.co.y * rz + z))
	bmesh.ops.recalc_face_normals(b, faces=b.faces); m = bpy.data.meshes.new("skin"); b.to_mesh(m); b.free()
	def fur(p, n, ao):
		bib = abs(p.x) < 0.085 - 0.05 * abs(p.y - 0.36) / 0.2 and 0.16 < p.y < 0.55 and n.z > 0.25
		face = p.z > 0.2 and p.y < 0.69 and p.y > 0.58 or (p.y > 0.58 and p.y < 0.66 and p.z > 0.13)
		brow = min((p - Vector((s * 0.055, 0.772, 0.215))).length for s in (-1, 1)) < 0.019
		return (pale if bib or face or brow or p.y < 0.13 and p.z > 0.0 else coat), 1.0
	o = M.add("skin", m, "d18a48", fn=fur); r = o.modifiers.new("Melt together", "REMESH"); r.voxel_size = 0.009; k = o.modifiers.new("Smooth", "SMOOTH"); k.iterations = 5; k.factor = 0.5
	for s in (-1, 1):
		M.loft("ear", [(0, .058, .032), (.07, .047, .026, s * .012, -.006), (.14, .026, .016, s * .028, -.01), (.185, .006, .006, s * .04, -.004)], "d18a48", 14, (s * .078, .775, .09), (0, 0, -s * .1), ao=.3)
		M.loft("ear inside", [(0, .036, .012), (.06, .03, .01, s * .011, -.004), (.125, .008, .005, s * .026, -.006)], "eda48f", 10, (s * .078, .785, .118), (0, 0, -s * .1), ao=.2)
		M.ball("eye", (.021, .027, .013), (s * .056, .728, .229), B.INK, 3, ao=0); M.ball("eye light", (.008, .009, .005), (s * .056 + .007, .738, .24), "fffdf4", 2, ao=0)
	M.ball("nose", (.033, .025, .024), (0, .682, .344), B.INK, 3, ao=0); M.ball("nose light", (.01, .005, .006), (.008, .7, .36), "8a86a0", 2, ao=0)
	M.ball("tongue", (.028, .05, .012), (0, .578, .295), "f07a8c", 3, ao=0); M.ball("mouth", (.045, .012, .05), (0, .612, .28), B.INK, 3, ao=0)
	M.ring("red thread", .098, .016, (0, .56, .09), B.RED, (.3, 0, 0), 28, ao=.4); M.ball("bell", .027, (0, .505, .195), "f5c22e", 3, ao=.3)
	M.rod("tail", [(0, .1, -.3), (.1, .09, -.4), (.24, .14, -.4), (.3, .27, -.34), (.25, .35, -.3)], [.04, .042, .04, .034, .012], "d18a48", 10, smooth=6, fn=lambda p, n, ao: (pale if p.y > .24 else coat, 1.0))
	o = M.bake(export=False)
	for p in o.data.polygons: p.use_smooth = True
	return o


def main():
	a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []; w = int(a[0]) if a else 900; to = a[1] if len(a) > 1 else B.OUT
	dog(); s = S.setup(w, w * 4 // 3); c = S.stage("ffd58a", "e9c98f"); c.name = "poster"; bpy.data.objects["sun"].rotation_euler = (math.radians(50), 0, math.radians(50))
	# sky and a made-up skyline, in flat layers
	bpy.data.objects["sky"].hide_render = True; flat(c, "sky top", [(-90, -5), (90, -5), (90, 120), (-90, 120)], 88, "f9a65a"); flat(c, "sky low", [(-90, -5), (90, -5), (90, 30), (-90, 30)], 87.5, "ffc777")
	disc(c, "sun halo", 9, 35, 23, 87, "ffdf94"); disc(c, "sun disc", 9, 35, 17.5, 86.5, "f0532f")
	rng = random.Random(12)
	for y, col, lo, hi in ((84, "d87a63", 11, 25), (78, "a8567a", 7, 15)):
		x = -60
		while x < 60:
			q = rng.uniform(4, 8); h = rng.uniform(lo, hi); flat(c, "tower", [(x, -2), (x + q, -2), (x + q, h), (x, h)], y, col)
			if rng.random() < 0.6: flat(c, "tank", [(x + q * .2, h), (x + q * .5, h), (x + q * .5, h + 1.2), (x + q * .2, h + 1.2)], y, col)
			x += q * rng.uniform(0.9, 1.15)
	flat(c, "hedge", [(-60, -1)] + [(x, 4.4 + 1.3 * math.sin(x * 0.9) * math.cos(x * 0.37)) for x in range(-60, 61)] + [(60, -1)], 70, "4f3a6e")
	def ground(name, pts, col, z): m = bpy.data.meshes.new(name); m.from_pydata([(x, y, z) for x, y in pts], [], [tuple(range(len(pts)))]); m.materials.append(B.ink_material(name, colour=B.rgb(col))); c.objects.link(bpy.data.objects.new(name, m))
	ground("road", [(-80, 5.6), (80, 5.6), (80, 12.6), (-80, 12.6)], "6b6584", 0.01); ground("far path", [(-80, 12.6), (80, 12.6), (80, 17), (-80, 17)], "e6cfa6", 0.02)
	for k in range(-6, 7): ground("dash", [(k * 4, 9.0), (k * 4 + 1.9, 9.0), (k * 4 + 1.9, 9.2), (k * 4, 9.2)], "fff3d6", 0.02)
	for k in range(-22, 23): ground("kerb", [(k * 1.2, 5.3), (k * 1.2 + 1.2, 5.3), (k * 1.2 + 1.2, 5.62), (k * 1.2, 5.62)], "fff3d6" if k % 2 else "2b2a3f", 0.03)
	for n, x, y, t, z, l in (("pink", -2.1, 4.1, 30, 0.95, .035), ("shelter", 2.6, 14.6, 0, 1, .035), ("auto", 2.75, 8.4, 62, 1.1, .03), ("palm", 6.6, 19, 200, 1.15, .05), ("rain", -7.5, 22, 0, 1.0, .05), ("sari", -1.2, 14.2, 20, 1.05, .03), ("dog", 0.42, 0.25, -24, 1.25, .0085)):
		outline(S.put(c, n, x, y, t, z), l)
	for i in range(34):  # fallen blossom
		x, y = rng.uniform(-3.4, 1.6), rng.uniform(0.2, 5.0); r = rng.uniform(.04, .085); t = rng.random() * 6
		ground("petal", [(x + math.cos(t + k * 1.57) * r, y + math.sin(t + k * 1.57) * r * (1 if k % 2 else .6)) for k in range(4)], ["f283b5", "ffc6dd", "d2478f"][i % 3], 0.012)
	o = S.look(c, (0, 0, 0), 1, 0, 0, 30); o.location = (0.1, -3.1, 1.0); o.rotation_euler = (math.radians(99.5), 0, 0)
	s.render.filepath = os.path.join(to, "title-poster.png"); s.eevee.taa_render_samples = 16; bpy.ops.render.render(write_still=True)
	for q in [q for q in bpy.data.collections if q.name.endswith(" parts")]:  # the stage only needs its own copies
		for o in list(q.objects): bpy.data.objects.remove(o)
		bpy.data.collections.remove(q)
	for o in list(bpy.context.scene.collection.objects): bpy.data.objects.remove(o)
	bpy.data.orphans_purge(do_recursive=True)
	if to == B.OUT: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(B.SRC, "namma-poster.blend"), compress=True)


if __name__ == "__main__": main()
