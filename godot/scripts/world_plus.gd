extends "res://scripts/world.gd"
## The enhanced look: richer foliage, grass, surface detail, softer light, clouds and drifting air.
## Uses the same placement data as the classic world, so nothing solid moves.

var look: Dictionary
var sky_mat: ShaderMaterial
var air_mat: ShaderMaterial
var grass := []        # per kind: {mesh, mat, far, chunks, nodes}
var grass_at := -100
var grass_k := 1.0
var detail := 1
var swapped := 0


func build(s: Dictionary, swap := Color(0, 0, 0, 0)) -> bool:
	stage = s
	var d = Pack.read("res://assets/stages/%s.dlw" % s.id)
	var e = Pack.read("res://assets/stages/%s.dle" % s.id)
	if d == null or e == null:
		return false
	look = e.look
	var C: Dictionary = s.colors
	var L := Vector3(s.light[0], s.light[1], s.light[2]).normalized()
	Gfx.ink(Color(C.ink), Color(s.tint), Color(C.sky2), Vector2(s.fog[0], s.fog[1]), s.night)
	var wet: bool = s.weather == "rain"
	set_globals(s, L, wet)

	var env := Gfx.environment()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(C.sky2)
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.15
	env.tonemap_white = 4.0
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.15
	env.adjustment_contrast = 1.1
	if detail >= 2:
		env.glow_enabled = true
		env.glow_intensity = 0.5
		env.glow_hdr_threshold = 1.0
		env.glow_bloom = 0.05
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)

	sky_mat = Gfx.plus("sky")
	sky_mat.set_shader_parameter("top", Gfx.lin(Color(C.sky)))
	sky_mat.set_shader_parameter("low", Gfx.lin(Color(C.sky2)))
	sky_mat.set_shader_parameter("sun", Gfx.lin(Color(C.sun)))
	sky_mat.set_shader_parameter("sun_dir", Vector3(L.x, 0.2, L.z).normalized())
	sky_mat.set_shader_parameter("night", 1.0 if s.night else 0.0)
	sky_mat.set_shader_parameter("cover", look.cloud)
	sky_mat.render_priority = -100
	var dome := MeshInstance3D.new()
	var sm := SphereMesh.new(); sm.radius = 100; sm.height = 200; sm.radial_segments = 32; sm.rings = 16
	dome.mesh = sm
	dome.material_override = sky_mat
	dome.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	dome.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(dome)

	sun = Gfx.sun(L, 70.0)
	sun.shadow_blur = 1.6
	if detail >= 2:
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	add_child(sun)

	var base := Gfx.plus("base")
	var terrain := Gfx.plus("terrain")
	var far := Gfx.plus("far")
	for m in [terrain, far]:
		m.set_shader_parameter("sandy", 1.0 if s.scenery == "desert" else 0.0)
		m.set_shader_parameter("snowy", 1.0 if s.surface == "snow" or s.weather == "snow" else 0.0)
	var road := Gfx.plus("road")
	road.set_shader_parameter("half_w", e.w)
	road.set_shader_parameter("city", 1.0 if look.city else 0.0)
	var leaves: Array = look.leaf
	if leaves.size() > 0:
		road.set_shader_parameter("litter_a", Gfx.lin(Color(leaves[0])))
		road.set_shader_parameter("litter_b", Gfx.lin(Color(leaves[leaves.size() - 1])))
		road.set_shader_parameter("litter", look.litter)
	var falls := Gfx.plus("falls")
	var mats := {"road": road, "terrain": terrain, "backdrop": far, "falls": falls}

	var tree_m := _leaf(0.22, 0.0)
	var bush_m := _leaf(0.07, 0.6)
	var rock_m := Gfx.plus("rock")
	var meshes := {}
	var emesh := {}
	var texs := {}
	var lod_d := 90.0 if detail >= 2 else 55.0
	for it in d.items:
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
		var gi: int = it.g
		if it.has("inst"):
			var sw = e.swap.get(gi)
			if sw != null:
				swapped += 1
				var m: Material = rock_m if sw.kind == "rock" else (bush_m if sw.kind in ["bush", "scrub", "hedge"] else tree_m)
				for k in ["near", "far"]:
					if sw[k] >= 0 and not emesh.has(sw[k]):
						emesh[sw[k]] = Gfx.mesh(e.geos[sw[k]])
				# Groups are 90 m cells; measure from the cell centre.
				var cut := lod_d + 30.0
				if sw.kind == "bush" or sw.kind == "hedge" or sw.kind == "rock":
					cut = lod_d * 0.6 + 30.0
				var n1 := _multi(emesh[sw.near], it, m)
				if sw.far >= 0:
					n1.visibility_range_end = cut
					var n2 := _multi(emesh[sw.far], it, m)
					n2.visibility_range_begin = cut
					n2.visibility_range_end = it.far
					n2.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					ranged.append([n2, it.far])
				else:
					n1.visibility_range_end = it.far
					ranged.append([n1, it.far])
				continue
			if not meshes.has(gi): meshes[gi] = Gfx.mesh(d.geos[gi])
			var mi := _multi(meshes[gi], it, base)
			if it.far > 0.0:
				mi.visibility_range_end = it.far
				ranged.append([mi, it.far])
			continue
		if not meshes.has(gi): meshes[gi] = Gfx.mesh(d.geos[gi])
		var mi := MeshInstance3D.new()
		mi.mesh = meshes[gi]
		if it.has("xf"): mi.transform = it.xf
		if it.has("tex"):
			if not texs.has(it.tex):
				texs[it.tex] = Gfx.flat("flat_two" if it.two else "flat", Color.WHITE, Gfx.texture(d.texs[it.tex]))
			mi.material_override = texs[it.tex]
		elif it.has("color"):
			var wm := Gfx.plus("water")
			wm.set_shader_parameter("col", Gfx.lin(it.color))
			mi.material_override = wm
		else:
			mi.material_override = mats.get(it.get("kind", ""), base)
		if it.has("spin"):
			spinners.append([mi, mi.transform, it.spin])
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if it.cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if it.far > 0.0:
			mi.visibility_range_end = it.far
			ranged.append([mi, it.far])
		add_child(mi)
		count += 1

	for k in e.grass:
		var m := _leaf(0.12, 1.0)
		m.set_shader_parameter("fade_far", k.far)
		grass.append({"mesh": Gfx.mesh(e.geos[k.g]), "mat": m, "far": k.far, "chunks": k.chunks, "nodes": {}})
	if s.weather != "":
		_weather(wet)
	_air()
	return true


static func set_globals(s: Dictionary, L: Vector3, wet: bool) -> void:
	RenderingServer.global_shader_parameter_set("fx_sky", Gfx.lin(Color(s.colors.sky)))
	RenderingServer.global_shader_parameter_set("fx_sun", Gfx.lin(Color(s.colors.sun)))
	RenderingServer.global_shader_parameter_set("fx_sun_dir", L)
	RenderingServer.global_shader_parameter_set("fx_misc", Vector4(1.6 if wet else 1.0, 1.0 if wet else 0.0, -30.0, 1.0))


func _leaf(sway: float, react: float) -> ShaderMaterial:
	var m := Gfx.plus("leaf")
	m.set_shader_parameter("sway", sway)
	m.set_shader_parameter("react", react)
	return m


func _multi(mesh: Mesh, it: Dictionary, m: Material) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = it.count
	mm.buffer = it.inst
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if it.cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	count += 1
	return mi


func _chunk(k: Dictionary, i: int) -> void:
	var src: PackedFloat32Array = k.chunks[i]
	var n := int(src.size() / 4 * grass_k)
	if n == 0:
		k.nodes[i] = null
		return
	var buf := PackedFloat32Array()
	buf.resize(n * 12)
	for j in n:
		var x := src[j * 4]; var z := src[j * 4 + 2]; var sc := src[j * 4 + 3]
		var a := x * 12.9898 + z * 78.233
		var c := cos(a) * sc; var sn := sin(a) * sc
		var o := j * 12
		buf[o] = c; buf[o + 2] = sn; buf[o + 3] = x
		buf[o + 5] = sc; buf[o + 7] = src[j * 4 + 1]
		buf[o + 8] = -sn; buf[o + 10] = c; buf[o + 11] = z
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = k.mesh
	mm.instance_count = n
	mm.buffer = buf
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = k.mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	k.nodes[i] = mi


## Keeps grass built only around the car, at most one new chunk per kind each frame.
func stream(s: float, all := false) -> void:
	var at := int(s / 40.0)
	for k in grass:
		var reach := ceili(k.far / 40.0)
		if at != grass_at:
			for i in k.nodes.keys():
				if absi(i - at) > reach + 1:
					if k.nodes[i]: k.nodes[i].queue_free()
					k.nodes.erase(i)
		for o in [0, 1, -1, 2, 3, -2, -3]:
			var i: int = at + o
			if absi(o) > reach or i < 0 or i >= k.chunks.size() or k.nodes.has(i): continue
			_chunk(k, i)
			if not all: break
	grass_at = at


func _weather(rain: bool) -> void:
	var n := (700 if rain else 600) if detail >= 2 else (450 if rain else 400)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var v := PackedVector3Array()
	var uv := PackedVector2Array()
	var corners := [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]
	for i in n:
		var p := Vector3(rng.randf() * 40, rng.randf() * 20, rng.randf() * 40)
		for c in corners:
			v.append(p); uv.append(c)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_TEX_UV] = uv
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	weather = Gfx.mat("plus_weather")
	weather.set_shader_parameter("rain", rain)
	weather.set_shader_parameter("col", Color(0.9, 0.95, 1.0, 0.55) if rain else Color(1, 1, 1, 0.9))
	var mi := MeshInstance3D.new()
	mi.mesh = am
	mi.material_override = weather
	mi.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func _air() -> void:
	var mode: int = {"leaves": 0, "motes": 1, "sand": 2, "fireflies": 3}.get(look.air, -1)
	if mode < 0: return
	var cols: Array = look.leaf
	var n := int(110 * look.leaves)
	match mode:
		1: cols = ["#f4e6c8"]; n = 60
		2: cols = ["#f6d79a", "#e8b870"]; n = 120
		3: cols = ["#d8ff70", "#fff0a0"]; n = 70
	if detail < 2: n = int(n * 0.7)
	if n < 1 or cols.is_empty(): return
	air_mat = Gfx.plus("air")
	air_mat.set_shader_parameter("mode", mode)
	var names := ["col_a", "col_b", "col_c"]
	for i in 3:
		air_mat.set_shader_parameter(names[i], Gfx.lin(Color(cols[i % cols.size()])))
	var q := QuadMesh.new(); q.size = Vector2(2, 2)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = q
	mm.instance_count = n
	var rng := RandomNumberGenerator.new(); rng.seed = 11
	for i in n:
		mm.set_instance_transform(i, Transform3D())
		mm.set_instance_custom_data(i, Color(rng.randf(), rng.randf(), rng.randf(), rng.randf()))
	mm.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = air_mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func set_quality(q: int) -> void:
	sun.directional_shadow_max_distance = [40.0, 60.0, 80.0][q] if detail < 2 else [50.0, 80.0, 110.0][q]
	grass_k = [0.5, 0.75, 1.0][q] if detail < 2 else 1.0
	var k: float = [0.7, 0.9, 1.0][q]
	for r in ranged:
		r[0].visibility_range_end = r[1] * k


func update(t: float, cam: Vector3, car) -> void:
	super.update(t, cam, car)
	var v := Vector3(car.vx, 0, car.vz)
	RenderingServer.global_shader_parameter_set("fx_car", Vector4(car.x, car.y, car.z, car.speed))
	RenderingServer.global_shader_parameter_set("fx_car_v", Vector4(v.x, 0, v.z, fmod(t, 3600.0)))
	sky_mat.set_shader_parameter("t", t)
	if air_mat:
		var fwd := Vector3(car.x - cam.x, 0, car.z - cam.z).normalized()
		air_mat.set_shader_parameter("centre", Vector3(car.x, car.y, car.z) + fwd * 10.0)
	if weather:
		weather.set_shader_parameter("vel", v)
