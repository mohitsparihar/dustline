"""Pictures of the Blender work in namma-models.blend, drawn by Blender itself.

  blender -b tools/city/blender-src/namma-models.blend -P tools/city/blender_shots.py -- <folder> [trees furniture auto people parks]
"""
import math
import os
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import blender_models as B

# what stands where: model, x, y (towards the back), turn in degrees, and its size
SETS = {
	"trees": ([("pink", -8.5, 0, 0, 1), ("rain", 0, 1.5, 0, 1), ("round", 7.6, 0, 20, 1), ("palm", 12.4, 1, 180, 1), ("walker", -6.2, -2.2, 20, 1), ("auto", 3.6, -2.6, 50, 1)], (1.4, 0, 4.3), 30, 8, "bfe0e6", "e8d5a8"),
	"pink": ([("pink", 0, 0, 0, 1), ("sari", 2.0, -1.2, -20, 1)], (0.2, 0, 3.9), 17, 4, "9fd3e0", "e8d5a8"),
	"shelter": ([("shelter", 0, 0, 0, 1), ("flag", 5.2, -0.4, 25, 1), ("sari", -0.7, -0.35, 15, 1), ("walker", 1.0, -0.55, -30, 1)], (1.3, 0, 1.8), 12.2, 7, "ffd98a", "cfc6b6"),
	"auto": ([("auto", -1.75, 0, 38, 1), ("auto", 1.75, 0.5, 205, 1)], (0, 0, 0.9), 6.6, 12, "f7b7c9", "cfc6b6"),
	"stall": ([("stall", 0, 0, 24, 1), ("walker", 1.95, -0.7, -60, 1), ("sari", -1.9, -0.6, 40, 1)], (0, 0, 1.35), 6.8, 9, "a8dccb", "cfc6b6"),
	"gym": ([("gym", 0, 0, 0, 1), ("walker", -5.2, -2.2, 180, 1), ("sari", 3.0, 0.3, 40, 1)], (0, 0, 0.7), 18, 24, "bfe0e6", "9dbb62"),
	"play": ([("play", 0, 0, -20, 1)], (0, 0, 1.1), 14.5, 18, "ffd98a", "9dbb62"),
}


def stage(back, floor):
	for c in list(bpy.context.scene.collection.children): c.hide_render = True
	for o in bpy.context.scene.collection.objects: o.hide_render = True
	c = bpy.data.collections.new("stage"); bpy.context.scene.collection.children.link(c)
	m = bpy.data.meshes.new("floor"); m.from_pydata([(-300, -60, 0), (300, -60, 0), (300, 90, 0), (-300, 90, 0)], [], [(0, 1, 2, 3)]); m.materials.append(B.ink_material("floor", colour=B.rgb(floor)))
	c.objects.link(bpy.data.objects.new("floor", m))
	m = bpy.data.meshes.new("sky"); m.from_pydata([(-400, 90, -50), (400, 90, -50), (400, 90, 300), (-400, 90, 300)], [], [(0, 1, 2, 3)]); k = bpy.data.materials.new("sky"); k.use_nodes = True
	n = k.node_tree; n.nodes.clear(); e = n.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*[v ** 2.2 for v in B.rgb(back)], 1); n.links.new(e.outputs[0], n.nodes.new("ShaderNodeOutputMaterial").inputs[0]); m.materials.append(k)
	q = bpy.data.objects.new("sky", m); q.visible_shadow = False; c.objects.link(q)
	w = bpy.data.worlds.new("dark"); w.color = (0, 0, 0); bpy.context.scene.world = w  # only the sun lights the scene, so shadows stay solid ink
	s = bpy.data.lights.new("sun", "SUN"); s.energy = 3.2; s.angle = 0.005; o = bpy.data.objects.new("sun", s); o.rotation_euler = (math.radians(48), 0, math.radians(38)); c.objects.link(o)
	return c


def setup(w=1600, h=900):
	s = bpy.context.scene; s.render.engine = "BLENDER_EEVEE"; s.eevee.taa_render_samples = 12; s.render.resolution_x = w; s.render.resolution_y = h
	s.view_settings.view_transform = "Standard"; s.render.image_settings.file_format = "PNG"
	return s


def put(c, name, x, y, turn, size=1.0):
	o = bpy.data.objects.new(name + " copy", bpy.data.objects[name].data); o.location = (x, y, 0); o.rotation_euler.z = math.radians(turn); o.scale = (size,) * 3; c.objects.link(o)
	return o


def look(c, mid, wide, up, turn=0.0, lens=55):
	d = bpy.data.cameras.new("cam"); d.lens = lens; o = bpy.data.objects.new("cam", d); c.objects.link(o); far = wide * lens / 36.0; e = math.radians(up); t = math.radians(turn)
	d.clip_end = 900; mid = Vector(mid); o.location = mid + Vector((math.sin(t) * math.cos(e), -math.cos(t) * math.cos(e), math.sin(e))) * far; o.rotation_euler = (mid - o.location).to_track_quat("-Z", "Y").to_euler()
	bpy.context.scene.camera = o
	return o


if __name__ == "__main__":
	a = sys.argv[sys.argv.index("--") + 1:]; s = setup()
	for name in a[1:] or SETS:
		things, mid, wide, up, back, floor = SETS[name]; c = stage(back, floor)
		for t in things: put(c, *t)
		look(c, mid, wide, up); s.render.filepath = os.path.join(a[0], "render-%s.png" % name); bpy.ops.render.render(write_still=True)
		c.hide_render = True
