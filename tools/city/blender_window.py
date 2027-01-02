"""Pictures of the Blender window itself, with the models open in it. Needs a display and ffmpeg.

  xvfb-run -s "-screen 0 1920x1080x24" blender --window-geometry 0 0 1920 1080 tools/city/blender-src/namma-models.blend -P tools/city/blender_window.py -- <folder> [names]
"""
import math
import os
import subprocess
import sys

import bpy
from mathutils import Euler, Vector

# picture: model, part to select, how far the game's mesh stands beside the parts, camera turn and tilt, view distance
SHOTS = {
	"pink": ("pink", "blossom", (6.5, 0, 0), 20, 78, 19, 3.9), "rain": ("rain", "leaves", (12, 0, 0), 20, 74, 30, 4.2),
	"shelter": ("shelter", "roof wing", (9.3, 0, 0), 24, 74, 18, 1.8), "auto": ("auto", "hood", (3.1, 0, 0), 38, 70, 7.4, .9),
	"stall": ("stall", "awning strip", (4.2, 0, 0), 28, 72, 9.5, 1.3), "gym": ("gym", "press arm", None, 24, 62, 19, .6),
	"people": ("sari", "skirt", None, 24, 80, 4.6, .85), "poster": (None, "dog copy", None, 40, 76, 21, 3.6),
}
a = sys.argv[sys.argv.index("--") + 1:]; queue = a[1:] or [k for k in SHOTS if k != "poster"]
bpy.context.preferences.view.show_splash = False


def show(name):
	model, part, beside, turn, tilt, far, up = SHOTS[name]; w = bpy.context.window_manager.windows[0]
	view = next(x for x in w.screen.areas if x.type == "VIEW_3D"); space = view.spaces[0]; props = next(x for x in w.screen.areas if x.type == "PROPERTIES")
	keep = {"gym": ["gym"], "people": ["sari", "walker"]}.get(name, [model])
	for c in bpy.data.collections: c.hide_viewport = bool(model) and c.name.replace(" parts", "") not in keep
	for o in bpy.context.scene.collection.objects: o.hide_viewport = bool(model) and not (beside and o.name == model)
	bpy.ops.object.select_all(action="DESELECT"); o = next(o for o in bpy.data.objects if o.name.startswith((model + "." if model else "") + part)); o.select_set(True); w.view_layer.objects.active = o
	s = space.shading; s.type = "SOLID"; s.light = "STUDIO"; s.color_type = "MATERIAL"; s.show_cavity = True; s.show_object_outline = True; s.show_shadows = True; s.background_type = "VIEWPORT"; s.background_color = (.16, .15, .22)
	if not model: s.type = "RENDERED"
	v = space.overlay; v.show_wireframes = bool(model); v.wireframe_threshold = 1.0; v.wireframe_opacity = .55; v.show_floor = True; v.show_relationship_lines = False; space.show_region_ui = False
	if model:
		at = (bpy.data.objects[model].location - Vector((0, 14, 0))).copy()
		if beside: g = bpy.data.objects[model]; g.location = at + Vector(beside); at = at + Vector(beside) / 2
		if name == "people": at.x -= 1.0
	else: at = Vector((.5, 7, 0))
	r = space.region_3d; r.view_perspective = "PERSP"; r.view_location = at + Vector((0, 0, up)); r.view_distance = far; r.view_rotation = Euler((math.radians(tilt), 0, math.radians(turn))).to_quaternion()
	try: props.spaces[0].context = "MODIFIER" if o.modifiers else "OBJECT"
	except TypeError: pass
	for x in w.screen.areas: x.tag_redraw()


state = {"now": None}


def step():
	if state["now"]:
		subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "x11grab", "-video_size", "1920x1080", "-i", os.environ["DISPLAY"], "-frames:v", "1", os.path.join(a[0], "blender-window-%s.png" % state["now"])]); state["now"] = None
	if not queue: os._exit(0)  # leave without saving anything
	state["now"] = queue.pop(0); show(state["now"])
	return 2.5 if state["now"] != "poster" else 12.0


bpy.app.timers.register(step, first_interval=2.0)
