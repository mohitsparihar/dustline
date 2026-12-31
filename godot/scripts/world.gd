extends Node3D
## One stage's scenery, baked from Dustline's own src/world.js.

const Gfx = preload("res://scripts/gfx.gd")
const Pack = preload("res://scripts/sim/pack.gd")

var stage: Dictionary
var sun: DirectionalLight3D
var spinners := []
var ranged := []
var weather: ShaderMaterial
var count := 0


func build(s: Dictionary, swap := Color(0, 0, 0, 0)) -> bool:
	stage = s
	var d = Pack.read("res://assets/stages/%s.dlw" % s.id)
	if d == null:
		return false
	var C: Dictionary = s.colors
	var L := Vector3(s.light[0], s.light[1], s.light[2]).normalized()
	Gfx.ink(Color(C.ink), Color(s.tint), Color(C.sky2), Vector2(s.fog[0], s.fog[1]), s.night)
	var env := Gfx.environment()
	var sky := Sky.new()
	var sm := Gfx.mat("sky")
	sm.set_shader_parameter("top", Gfx.lin(Color(C.sky)))
	sm.set_shader_parameter("low", Gfx.lin(Color(C.sky2)))
	sm.set_shader_parameter("sun", Gfx.lin(Color(C.sun)))
	sm.set_shader_parameter("sun_dir", Vector3(L.x, 0.2, L.z).normalized())
	sm.set_shader_parameter("night", 1.0 if s.night else 0.0)
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_32
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	sun = Gfx.sun(L, 60.0)
	add_child(sun)

	var ink := Gfx.mat("ink")
	if swap.a > 0.0:
		ink = Gfx.mat("ink_lab")
		var from := Color(C.road)
		ink.set_shader_parameter("swap_from", Vector3(from.r, from.g, from.b))
		ink.set_shader_parameter("swap_to", Gfx.lin(swap))
	var ink_far := Gfx.mat("ink_far")
	var meshes := []
	for g in d.geos:
		meshes.append(Gfx.mesh(g))
	var texs := {}
	for it in d.items:
		var node: GeometryInstance3D
		if it.has("lines"):
			var arr := []
			arr.resize(Mesh.ARRAY_MAX)
			arr[Mesh.ARRAY_VERTEX] = it.lines
			var am := ArrayMesh.new()
			am.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, arr)
			var li := MeshInstance3D.new()
			li.mesh = am
			li.material_override = Gfx.flat("flat_alpha", Color(it.color, it.opacity))
			li.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(li)
			count += 1
			continue
		if it.has("inst"):
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = meshes[it.g]
			mm.instance_count = it.count
			mm.buffer = it.inst
			var mi := MultiMeshInstance3D.new()
			mi.multimesh = mm
			mi.material_override = ink
			node = mi
		else:
			var mi := MeshInstance3D.new()
			mi.mesh = meshes[it.g]
			if it.has("xf"):
				mi.transform = it.xf
			if it.has("tex"):
				if not texs.has(it.tex):
					texs[it.tex] = Gfx.flat("flat_two" if it.two else "flat", Color.WHITE, Gfx.texture(d.texs[it.tex]))
				mi.material_override = texs[it.tex]
			elif it.has("color"):
				mi.material_override = Gfx.flat("flat", it.color)
			elif it.has("norecv") and not it.cast:
				mi.material_override = ink_far
			else:
				mi.material_override = ink
			if it.has("spin"):
				spinners.append([mi, mi.transform, it.spin])
			node = mi
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if it.cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if it.far > 0.0:
			node.visibility_range_end = it.far
			ranged.append([node, it.far])
		add_child(node)
		count += 1
	if s.weather != "":
		_weather(s.weather == "rain")
	return true


func _weather(rain: bool) -> void:
	var n := 340 if rain else 460
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var v := PackedVector3Array()
	var uv := PackedVector2Array()
	var corners := [Vector2(0, 0), Vector2(1, 0)] if rain else [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]
	for i in n:
		var p := Vector3(rng.randf() * 50, rng.randf() * 24, rng.randf() * 50)
		for c in corners:
			v.append(p); uv.append(c)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_LINES if rain else Mesh.PRIMITIVE_TRIANGLES, arr)
	weather = Gfx.mat("weather")
	weather.set_shader_parameter("rain", rain)
	weather.set_shader_parameter("col", Color(Color("f2f7ee"), 0.5) if rain else Color.WHITE)
	var mi := MeshInstance3D.new()
	mi.mesh = am
	mi.material_override = weather
	mi.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func set_quality(q: int) -> void:
	sun.directional_shadow_max_distance = [40.0, 60.0, 60.0][q]
	var k: float = [0.75, 1.0, 1.0][q]
	for r in ranged:
		r[0].visibility_range_end = r[1] * k


func update(t: float, cam: Vector3, car) -> void:
	for s in spinners:
		var base: Transform3D = s[1]
		s[0].transform = Transform3D(base.basis * Basis(Vector3.BACK, -t * 0.9 + s[2]), base.origin)
	if weather:
		weather.set_shader_parameter("t", t)
		weather.set_shader_parameter("cam", cam)
	if stage.night:
		RenderingServer.global_shader_parameter_set("ink_head", Vector3(car.x, car.y, car.z))
		RenderingServer.global_shader_parameter_set("ink_head_dir", Vector2(sin(car.yaw), cos(car.yaw)))
