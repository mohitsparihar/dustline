extends Node3D
## Streams Bengaluru around the car, one 200 m cell at a time: streets, kerbs, flyovers, metro, buildings, trees.

const Gfx = preload("res://scripts/gfx.gd")
const Kit = preload("res://scripts/city/city_kit.gd")
const Marks = preload("res://scripts/city/city_marks.gd")
const Data = preload("res://scripts/city/city_data.gd")
const METRO_Y := 10.6
const WALK := [2.2, 2.2, 2.2, 2.2, 2.2, 1.2, 1.2]
const FLOOR := [3.1, 3.4, 3.05, 3.9, 3.0, 3.2, 4.4, 3.4]
const WALLS := [
	["e9dcc3", "f0c9a4", "cfe0d2", "f3e3a8", "d9b8a8", "c9d6e6", "f4efe2", "e6a98a"],
	["efe2c8", "d8c7b0", "f2d9b0", "cddbd6", "e5b79c", "f6f0e0", "bfcad6", "e8cf8e"],
	["f1e8d6", "e7d3b8", "d5dfe4", "f0dcc8", "e2c3a6", "f6f2e8", "cfd8cc", "dcb79a"],
	["c9ced2", "e6e2d8", "aab4bd", "d8d2c4", "b9a58e", "f0eee8", "8f9ba6", "cfc8ba"],
	["e8b98a", "d98f6c", "f0d9a8", "9fc2b4", "e7cfae", "c97f63", "f4e6c4", "a8b9cf"],
	["f6f2e6", "efe4cf", "e9d9bf", "dfe5dc", "f4e8c8", "e8dcd0", "f8f5ee", "d8cdb8"],
	["b9c3c9", "9fb2b8", "c7b9a3", "a8bcae", "c9cdd0", "b5a796", "8fa3b3", "d0cabb"],
	["e9e1d0", "d2cbbd", "f2e6d2", "c4b8a6", "e6d6c0", "b8c4cc", "f5f1e8", "d9c0a4"]]

## The light at different times of day. sun: how high, and where from.
const TIMES := {
	"morning": {"sky": "#6fb4d8", "low": "#ffe3b8", "sun": "#fff0c8", "ink": "#2b2a5c", "tint": "#fff3dc", "light": [0.62, 0.72, 0.4], "fog": [260, 2300], "night": false, "cloud": 0.5},
	"noon": {"sky": "#4fa3d6", "low": "#dcefe8", "sun": "#fffbe6", "ink": "#25305e", "tint": "#ffffff", "light": [0.35, 1.0, 0.4], "fog": [320, 2700], "night": false, "cloud": 0.62},
	"dusk": {"sky": "#5a5aa2", "low": "#ffae78", "sun": "#ffd48a", "ink": "#2c1f52", "tint": "#ffd9b4", "light": [-0.85, 0.34, 0.3], "fog": [220, 2100], "night": false, "cloud": 0.55},
	"night": {"sky": "#26307a", "low": "#54508f", "sun": "#dfe6ff", "ink": "#0e1230", "tint": "#7f8fce", "light": [0.5, 0.75, -0.4], "fog": [180, 1700], "night": true, "cloud": 0.35},
	"rain": {"sky": "#7d93a8", "low": "#c4cfd0", "sun": "#e6ecec", "ink": "#25334f", "tint": "#d4dfe4", "light": [0.3, 0.9, 0.3], "fog": [110, 1150], "night": false, "cloud": 0.95}}

var city: Data
var time := "morning"
var env: Environment
var sun: DirectionalLight3D
var sky_mat: ShaderMaterial
var dome: MeshInstance3D
var sheet: MeshInstance3D
var cells := {}            # Vector2i -> Cell
var queue: Array = []
var at := Vector2i(1 << 20, 0)
var near := 2              # cells with everything
var reach := 5             # cells with streets and buildings
var metro_in := {}
var pinks_in := {}
var sports_in := {}
var rail_in := {}
var marks := {}
var halts := {}
var posts_by := {}
var crowd := 1.0
var busy := false
var _s := {}
var weather: ShaderMaterial
var rain: MeshInstance3D


class Cell:
	var root: Node3D
	var room: AABB             # where it is once lifted onto its hill, for the renderer
	var stage := 0
	var close := true
	var posts := PackedFloat32Array()
	var detail: Array = []
	var roof: Array = []       # tanks and plant, too small to see from far off
	var folk := PackedVector2Array()
	var stalls := PackedVector2Array()


func setup(c: Data) -> void:
	city = c; Kit.set_land(c)
	for p in c.pinks: _list(pinks_in, c.cell_at(p[0], p[1]), Vector2(p[0], p[1]))
	for p in c.sports: _list(sports_in, c.cell_at(p[0], p[1]), p)
	env = Gfx.environment()
	env.background_mode = Environment.BG_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_exposure = 1.15; env.tonemap_white = 4.0
	env.adjustment_enabled = true; env.adjustment_saturation = 1.16; env.adjustment_contrast = 1.08
	var we := WorldEnvironment.new(); we.environment = env; add_child(we)
	sky_mat = Gfx.plus("sky"); sky_mat.render_priority = -100
	dome = MeshInstance3D.new()
	var sm := SphereMesh.new(); sm.radius = 100.0; sm.height = 200.0; sm.radial_segments = 24; sm.rings = 12
	dome.mesh = sm; dome.material_override = sky_mat; dome.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	dome.custom_aabb = AABB(Vector3(-1e6, -1e6, -1e6), Vector3(2e6, 2e6, 2e6))
	add_child(dome)
	sun = Gfx.sun(Vector3(0.3, 1.0, 0.4), 90.0); add_child(sun)
	sun.shadow_bias = 0.08; sun.shadow_normal_bias = 1.6
	var im := Image.create(city.nx, city.nz, false, Image.FORMAT_L8)
	for i in city.nx * city.nz: im.set_pixel(i % city.nx, i / city.nx, Color.from_hsv(0, 0, minf(1.0, (city.cbi[i + 1] - city.cbi[i]) / 110.0)))
	var g := Kit.mat("city_ground")
	g.set_shader_parameter("town", ImageTexture.create_from_image(im))
	g.set_shader_parameter("town_box", Vector4(city.x0, city.z0, city.nx * city.cell, city.nz * city.cell))
	# One sheet of ground follows the car; parks, runways and lakes lie on it.
	sheet = MeshInstance3D.new()
	sheet.mesh = _carpet(); sheet.material_override = Kit.mat("city_ground"); sheet.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF; sheet.position.y = -0.14
	sheet.custom_aabb = AABB(Vector3(-4000, -600, -4000), Vector3(8000, 1200, 8000))
	add_child(sheet)
	_flat(city.parkv, city.parki, -0.04, _ground_mat(0.9994, 1.0, 0.0))
	_flat(city.runwayv, city.runwayi, -0.02, _ground_mat(0.999, 0.0, 1.0))
	_flat(city.waterv, city.wateri, -0.02, Kit.mat("city_water"))
	for l in city.metros.size() - 1:
		if city.metrok[l] & 16: continue
		for i in range(city.metros[l], city.metros[l + 1] - 1):
			_file(metro_in, city.metrov[i], city.metrov[i + 1], Vector2i(i, l))
	for l in city.rails.size() - 1:
		for i in range(city.rails[l], city.rails[l + 1] - 1):
			_file(rail_in, city.railv[i], city.railv[i + 1], i)


## The ground: small squares close by, where it has to fit the streets, and bigger ones further off.
func _carpet() -> ArrayMesh:
	var v := PackedVector3Array(); var ix := PackedInt32Array()
	for L in [[300.0, 12.5, 0.0], [1200.0, 50.0, 287.5], [3600.0, 200.0, 1150.0]]:
		var n := int(L[0] * 2.0 / L[1]); var o := v.size(); var low := -0.3 if L[2] > 0.0 else 0.0
		for j in n + 1: for i in n + 1: v.append(Vector3(-L[0] + i * L[1], low, -L[0] + j * L[1]))
		for j in n:
			for i in n:
				var x: float = -L[0] + (i + 0.5) * L[1]; var z: float = -L[0] + (j + 0.5) * L[1]
				if maxf(absf(x), absf(z)) + L[1] * 0.5 <= L[2]: continue
				var k := o + j * (n + 1) + i
				ix.append_array(PackedInt32Array([k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1]))
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


func _list(into: Dictionary, c: Vector2i, v) -> void:
	if not into.has(c): into[c] = []
	into[c].append(v)


func _file(into: Dictionary, a: Vector2, b: Vector2, v) -> void:
	var c := city.cell_at((a.x + b.x) * 0.5, (a.y + b.y) * 0.5)
	if not into.has(c): into[c] = []
	into[c].append(v)


func _ground_mat(pull: float, park: float, paved: float) -> ShaderMaterial:
	var m: ShaderMaterial = Kit.mat("city_ground").duplicate()
	m.set_shader_parameter("pull", pull); m.set_shader_parameter("park", park); m.set_shader_parameter("paved", paved)
	return m


func _flat(v: PackedVector2Array, i: PackedInt32Array, y: float, m: Material) -> void:
	if v.is_empty(): return
	var p := PackedVector3Array(); p.resize(v.size())
	for k in v.size(): p[k] = Vector3(v[k].x, y, v[k].y)
	# In squares of about 3 km, so most of them can be skipped when drawing.
	var by := {}
	for t in range(0, i.size(), 3):
		var c := Vector2i(floori(v[i[t]].x / 3000.0), floori(v[i[t]].y / 3000.0))
		if not by.has(c): by[c] = PackedInt32Array()
		by[c].append(i[t]); by[c].append(i[t + 1]); by[c].append(i[t + 2])
	for c in by:
		var idx: PackedInt32Array = by[c]
		var q := PackedVector3Array(); q.resize(idx.size())
		for k in idx.size(): q[k] = p[idx[k]]
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = q
		var am := ArrayMesh.new(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var mi := MeshInstance3D.new(); mi.mesh = am; mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 5200.0; mi.custom_aabb = AABB(Vector3(c.x * 3000.0 - 1500.0, -500, c.y * 3000.0 - 1500.0), Vector3(6000, 1000, 6000))
		add_child(mi)


func set_time(t: String) -> void:
	time = t
	var T: Dictionary = TIMES[t]
	var L := Vector3(T.light[0], T.light[1], T.light[2]).normalized()
	Gfx.ink(Color(T.ink), Color(T.tint), Color(T.low), Vector2(T.fog[0], T.fog[1]), T.night)
	var R := RenderingServer
	R.global_shader_parameter_set("fx_sky", Gfx.lin(Color(T.sky)))
	R.global_shader_parameter_set("fx_sun", Gfx.lin(Color(T.sun)) * (0.35 if T.night else 1.0))
	R.global_shader_parameter_set("fx_sun_dir", L)
	R.global_shader_parameter_set("fx_misc", Vector4(1.0, 1.0 if t == "rain" else 0.0, _base, 1.0))
	env.background_color = Color(T.low)
	sky_mat.set_shader_parameter("top", Gfx.lin(Color(T.sky)))
	sky_mat.set_shader_parameter("low", Gfx.lin(Color(T.low)))
	sky_mat.set_shader_parameter("sun", Gfx.lin(Color(T.sun)))
	sky_mat.set_shader_parameter("sun_dir", Vector3(L.x, maxf(0.16, L.y * 0.6), L.z).normalized())
	sky_mat.set_shader_parameter("night", 1.0 if T.night else 0.0)
	sky_mat.set_shader_parameter("cover", T.cloud)
	sun.transform = Transform3D(Basis.looking_at(-L, Vector3.UP), Vector3.ZERO)
	var night: float = 1.0 if T.night else 0.0
	env.glow_enabled = night > 0.5 and get_viewport() != null
	env.glow_intensity = 0.5; env.glow_hdr_threshold = 0.95; env.glow_bloom = 0.05
	var w := Kit.mat("city_water")
	w.set_shader_parameter("col", Gfx.lin(Color("#4f8f8c")) * (0.25 if T.night else 1.0))
	if rain: rain.visible = t == "rain"
	elif t == "rain": _rain()


var _base := 0.0


func _rain() -> void:
	var v := PackedVector3Array(); var uv := PackedVector2Array()
	for i in 420:
		var p := Vector3(randf() * 50, randf() * 24, randf() * 50)
		v.append(p); v.append(p); uv.append(Vector2.ZERO); uv.append(Vector2(1, 0))
	var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_TEX_UV] = uv
	var am := ArrayMesh.new(); am.add_surface_from_arrays(Mesh.PRIMITIVE_LINES, a)
	weather = Gfx.mat("weather"); weather.set_shader_parameter("rain", true); weather.set_shader_parameter("col", Color(Color("f2f7ee"), 0.45))
	rain = MeshInstance3D.new(); rain.mesh = am; rain.material_override = weather
	rain.custom_aabb = AABB(Vector3(-1e5, -1e5, -1e5), Vector3(2e5, 2e5, 2e5)); rain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(rain)


func set_quality(q: int) -> void:
	near = [1, 2, 2][q]; reach = [3, 4, 6][q]; crowd = [0.5, 0.8, 1.0][q]
	sun.directional_shadow_max_distance = [55.0, 90.0, 130.0][q]
	at = Vector2i(1 << 20, 0)


# ---- streaming
func update(t: float, cam: Vector3, car) -> void:
	dome.position = cam
	sky_mat.set_shader_parameter("t", t)
	sheet.position.x = snappedf(cam.x, 200.0); sheet.position.z = snappedf(cam.z, 200.0)
	if rain and rain.visible:
		weather.set_shader_parameter("t", t); weather.set_shader_parameter("cam", cam)
	var R := RenderingServer
	var up: float = city.land(car.x, car.z)
	if absf(up - _base) > 4.0: _base = up; R.global_shader_parameter_set("fx_misc", Vector4(1.0, 1.0 if time == "rain" else 0.0, _base, 1.0))
	R.global_shader_parameter_set("fx_car", Vector4(car.x, car.y + up, car.z, car.speed))
	R.global_shader_parameter_set("fx_car_v", Vector4(car.vx, 0.0, car.vz, t))
	R.global_shader_parameter_set("ink_head", Vector3(car.x, car.y + up, car.z))
	R.global_shader_parameter_set("ink_head_dir", Vector2(sin(car.yaw), cos(car.yaw)))
	# Look ahead at speed, so the next streets are ready first.
	_want(car.x + car.vx * 2.0, car.z + car.vz * 2.0)
	work(3500)


func _want(x: float, z: float) -> void:
	var c := city.cell_at(x, z)
	if c == at: return
	at = c
	for k in cells.keys():
		if maxi(absi(k.x - c.x), absi(k.y - c.y)) > reach + 1:
			cells[k].root.queue_free(); cells.erase(k)
	queue.clear()
	for i in range(-reach, reach + 1):
		for j in range(-reach, reach + 1):
			var k := c + Vector2i(i, j)
			var d := Vector2(i, j).length()
			if d > reach + 0.5 or not city.has(k): continue
			var full := maxi(absi(i), absi(j)) <= near
			if not cells.has(k):
				var n := Cell.new(); n.root = Node3D.new(); add_child(n.root); n.room = _room(k)
				cells[k] = n
			for q in cells[k].detail: q.visible = maxi(absi(i), absi(j)) <= near + 1
			cells[k].close = maxi(absi(i), absi(j)) <= mini(near, 2)
			for q in cells[k].roof: q.visible = cells[k].close
			if cells[k].stage < (4 if full else 2): queue.append([d, k, 4 if full else 2])
	queue.sort_custom(func(a, b): return a[0] < b[0])
	_marks(x, z)


func _room(k: Vector2i) -> AABB:
	var o := city.corner(k); var lo := 1e9; var hi := -1e9
	for i in 5:
		for j in 5:
			var h: float = city.land(o.x + i * 50.0, o.y + j * 50.0); lo = minf(lo, h); hi = maxf(hi, h)
	return AABB(Vector3(o.x - 60.0, lo - 8.0, o.y - 60.0), Vector3(city.cell + 120.0, hi - lo + 100.0, city.cell + 120.0))


## Build for up to this many microseconds. True when nothing is left.
func work(usec: int) -> bool:
	var t0 := Time.get_ticks_usec()
	while not queue.is_empty():
		var q = queue[0]
		var c: Cell = cells.get(q[1])
		if c == null or c.stage >= q[2]:
			queue.pop_front(); continue
		match c.stage:
			0: _roads(c, q[1])
			1: _buildings(c, q[1]); _sides(c, q[1], true)
			2: _sides(c, q[1])
			3: _props(c, q[1])
		c.stage += 1
		if Time.get_ticks_usec() - t0 > usec: return queue.is_empty()
	return true


## Nearest person or stall to a point, or null.
func find(kind: String, p: Vector2, r: float):
	var best = null; var bd := r * r
	var k0 := city.cell_at(p.x, p.y)
	for i in range(-1, 2):
		for j in range(-1, 2):
			var c: Cell = cells.get(k0 + Vector2i(i, j))
			if c == null: continue
			for q in (c.folk if kind == "folk" else c.stalls):
				var d := p.distance_squared_to(q)
				if d < bd: bd = d; best = q
	return best


func posts_near(p: Vector2, r: float) -> PackedFloat32Array:
	var out := PackedFloat32Array()
	var lo := city.cell_at(p.x - r, p.y - r); var hi := city.cell_at(p.x + r, p.y + r)
	for i in range(lo.x, hi.x + 1):
		for j in range(lo.y, hi.y + 1):
			var c: Cell = cells.get(Vector2i(i, j))
			if c == null: continue
			var P := c.posts
			for k in range(0, P.size(), 4):
				if absf(P[k] - p.x) < r and absf(P[k + 1] - p.y) < r: out.append_array(P.slice(k, k + 4))
	for id in marks:
		var m: Dictionary = marks[id].info
		if id == "stadium": continue
		# Landmarks are solid: a row of posts round the walls is enough to stop a car.
		if Vector2(m.x, m.z).distance_to(p) < r + maxf(m.w, m.d):
			var s := sin(m.yaw); var k_ := cos(m.yaw)
			var hw: float = m.w * 0.5 - 2.0; var hd: float = m.d * 0.5 - 2.0
			var l := -hw
			while l <= hw:
				for f in [-hd, hd]: _post_if(out, m.x + l * k_ + f * s, m.z - l * s + f * k_, p, r)
				l += 3.5
			var f2 := -hd
			while f2 <= hd:
				for l2 in [-hw, hw]: _post_if(out, m.x + l2 * k_ + f2 * s, m.z - l2 * s + f2 * k_, p, r)
				f2 += 3.5
	return out


func _post_if(out: PackedFloat32Array, x: float, z: float, p: Vector2, r: float) -> void:
	if absf(x - p.x) < r and absf(z - p.y) < r: out.append_array(PackedFloat32Array([x, z, 2.2, 8.0]))


func _along(e: int) -> PackedFloat32Array:
	if _s.has(e): return _s[e]
	if _s.size() > 6000: _s.clear()
	var a := city.es[e]; var b := city.es[e + 1]
	var o := PackedFloat32Array(); o.resize(b - a); o[0] = 0.0
	for i in range(a + 1, b): o[i - a] = o[i - a - 1] + city.pts[i].distance_to(city.pts[i - 1])
	_s[e] = o
	return o


## Left-hand direction at a road point, lengthened on bends so the edges meet.
func _left(i: int, a: int, b: int) -> Vector2:
	var P := city.pts
	var u := (P[i] - P[i - 1]).normalized() if i > a else (P[i + 1] - P[i]).normalized()
	if i > a and i < b - 1:
		var v := (P[i + 1] - P[i]).normalized()
		var m := (u + v).normalized()
		var k := 1.0 / maxf(0.62, m.dot(v))
		return Vector2(m.y, -m.x) * k
	return Vector2(u.y, -u.x)


func _mesh(c: Cell, v: PackedVector3Array, uv: PackedVector2Array, uv2: PackedVector2Array, col: PackedColorArray, ix: PackedInt32Array, mat: String, shadow: bool) -> MeshInstance3D:
	if ix.is_empty(): return null
	var a := []; a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_TEX_UV] = uv; a[Mesh.ARRAY_COLOR] = col; a[Mesh.ARRAY_INDEX] = ix
	if not uv2.is_empty(): a[Mesh.ARRAY_TEX_UV2] = uv2
	var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	var mi := MeshInstance3D.new(); mi.mesh = m; mi.material_override = Kit.mat(mat); mi.custom_aabb = c.room
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	c.root.add_child(mi)
	return mi


func _roads(c: Cell, k: Vector2i) -> void:
	var v := PackedVector3Array(); var uv := PackedVector2Array(); var uv2 := PackedVector2Array(); var col := PackedColorArray(); var ix := PackedInt32Array()
	var P := city.pts; var id := city.id(k)
	for q in range(city.cni[id], city.cni[id + 1]):
		var n := city.cn[q]
		var r := city.nr[n] * 0.1
		if r <= 0.0: continue
		var o := v.size(); var p := city.nxz[n]; var y := city.nh[n] * 0.1 + 0.02
		var cc := Color(0, 0.1, city.nc[n] * 0.1, 0.5)
		v.append(Vector3(p.x, y, p.y)); uv.append(Vector2.ZERO); uv2.append(Vector2.ZERO); col.append(cc)
		var seg := 14 if r > 4.0 else 9
		for s in seg:
			var a := TAU * s / seg
			v.append(Vector3(p.x + cos(a) * r, y, p.y + sin(a) * r)); uv.append(Vector2.ZERO); uv2.append(Vector2.ZERO); col.append(cc)
			ix.append(o); ix.append(o + 1 + s); ix.append(o + 1 + (s + 1) % seg)
	for q in range(city.csi[id], city.csi[id + 1]):
		var i := city.cs[q]; var e := city.pe[i]
		var a := city.es[e]; var b := city.es[e + 1]; var S := _along(e)
		var hw := city.ew[e] * 0.1; var f := city.ef[e]; var cls := city.ec[e]
		var cc := Color(hw / 25.0, city.ek[e] * 0.1, cls * 0.1, (((1 if f & 1 else 0) | (2 if f & 8 else 0) | (4 if f & 4 else 0)) + 0.1) / 16.0)
		var t0 := city.e0[e] * 0.2; var t1 := city.e1[e] * 0.2; var L := S[b - a - 1]
		var lift := 0.045 - cls * 0.004
		var o := v.size()
		for m: int in [i, i + 1]:
			var l := _left(m, a, b); var p := P[m]; var y: float = city.ph[m] * 0.1 + lift; var s: float = S[m - a]
			for g: float in [-1.0, 1.0]:
				v.append(Vector3(p.x - l.x * hw * g, y, p.y - l.y * hw * g)); uv.append(Vector2(hw * g, s)); uv2.append(Vector2(s - t0, L - t1 - s)); col.append(cc)
		for w in [0, 1, 2, 1, 3, 2]: ix.append(o + w)
	_mesh(c, v, uv, uv2, col, ix, "city_road", false)


func _multi(c: Cell, mesh: String, mat: Material, buf: PackedFloat32Array, custom := false, shadow := true, far := 0.0) -> MultiMeshInstance3D:
	if buf.is_empty(): return null
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = true; mm.use_custom_data = custom
	mm.mesh = Kit.mesh(mesh); mm.instance_count = buf.size() / (20 if custom else 16); mm.buffer = buf
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = mat; mi.custom_aabb = c.room
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shadow else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	c.root.add_child(mi)
	return mi


static func _put(buf: PackedFloat32Array, x: float, y: float, z: float, yaw: float, sx: float, sy: float, sz: float, col: Color) -> void:
	var s := sin(yaw); var k := cos(yaw)
	buf.append_array(PackedFloat32Array([k * sx, 0.0, s * sz, x, 0.0, sy, 0.0, y, -s * sx, 0.0, k * sz, z, col.r, col.g, col.b, col.a]))


## A prop: its paint goes in the custom data, so only the white parts of the shape take it.
static func _prop(buf: PackedFloat32Array, x: float, y: float, z: float, yaw: float, sx: float, sy: float, sz: float, col: Color) -> void:
	_put(buf, x, y, z, yaw, sx, sy, sz, Color.WHITE); buf.append_array(PackedFloat32Array([col.r, col.g, col.b, 1.0]))


func _buildings(c: Cell, k: Vector2i) -> void:
	var id := city.id(k); var org := city.corner(k); var u := city.cell / 255.0
	var buf := PackedFloat32Array(); var tank := PackedFloat32Array(); var plant := PackedFloat32Array()
	for q in range(city.cbi[id], city.cbi[id + 1]):
		var x := org.x + city.bx[q] * u; var z := org.y + city.bz[q] * u; var yaw := city.by[q] * TAU / 256.0
		var w := city.bw[q] * 0.25; var d := city.bd[q] * 0.25; var fl := city.bf[q]; var st := city.bs[q]
		var h: float = fl * FLOOR[st] + (0.0 if st == 6 else 0.9)
		var r := fposmod(sin(q * 12.9898) * 43758.5453, 1.0); var r2 := fposmod(r * 971.13, 1.0); var r3 := fposmod(r * 57.77, 1.0)
		var col := Color(WALLS[st][int(r3 * 7.99)])
		_put(buf, x, -0.1, z, yaw, w, h + 0.1, d, col)
		buf.append_array(PackedFloat32Array([st / 8.0, r, r2, fl / 32.0]))
		if st in [0, 1, 2, 4, 5] and r2 > 0.25: _prop(tank, x, h - 0.2, z, yaw + (PI if r > 0.5 else 0.0), 1, 1, 1, Color.WHITE)
		elif st in [3, 7]: _prop(plant, x, h - 0.2, z, yaw, 1.6 if st == 3 else 1.0, 1.4 if st == 3 else 1.0, 1.6 if st == 3 else 1.0, Color.WHITE)
	_multi(c, "unit", Kit.mat("city_build"), buf, true)
	for e in [["tank", tank], ["plant", plant]]:
		var m := _multi(c, e[0], Kit.mat("city_prop"), e[1], true, false)
		if m: m.visible = c.close; c.roof.append(m)


var _v: PackedVector3Array
var _uv: PackedVector2Array
var _c: PackedColorArray
var _i: PackedInt32Array


func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, u0: float, u1: float, s0: float, s1: float, col: Color) -> void:
	var o := _v.size()
	_v.append(a); _v.append(b); _v.append(c); _v.append(d)
	_uv.append(Vector2(u0, s0)); _uv.append(Vector2(u0, s1)); _uv.append(Vector2(u1, s0)); _uv.append(Vector2(u1, s1))
	for k in 4: _c.append(col)
	for k in [0, 1, 2, 1, 3, 2]: _i.append(o + k)


func _boxy(p: Vector3, sz: Vector3, yaw: float, col: Color) -> void:
	var B := Basis(Vector3.UP, yaw)
	var h := sz * 0.5
	var f := func(x, y, z): return p + B * Vector3(h.x * x, h.y * y, h.z * z)
	_quad(f.call(-1, 1, -1), f.call(1, 1, -1), f.call(-1, 1, 1), f.call(1, 1, 1), 0, sz.z, 0, sz.x, col)
	for q in [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]:
		_quad(f.call(q[0], -1, q[1]), f.call(q[2], -1, q[3]), f.call(q[0], 1, q[1]), f.call(q[2], 1, q[3]), 0, sz.y, 0, 4, col)


const SLAB := Color(0.69, 0.66, 0.62, 0.0)
const CURB := Color(0.93, 0.9, 0.8, 0.2)
const CAMPUS := Color(0.97, 0.76, 0.16, 0.2)
const CONC := Color(0.70, 0.69, 0.68, 0.4)
const HEDGE := Color(0.33, 0.55, 0.26, 0.6)
const RAIL := Color(1, 1, 1, 0.8)
const PLAIN := Color(0.44, 0.42, 0.41, 1.0)


## tall: flyovers and metro, which are seen from far off and so are built first. Otherwise kerbs, medians and railway.
func _sides(c: Cell, k: Vector2i, tall := false) -> void:
	_v = PackedVector3Array(); _uv = PackedVector2Array(); _c = PackedColorArray(); _i = PackedInt32Array()
	var P := city.pts; var id := city.id(k)
	for q in range(city.csi[id], city.csi[id + 1]):
		var i := city.cs[q]; var e := city.pe[i]; var a := city.es[e]; var b := city.es[e + 1]; var S := _along(e)
		var hw := city.ew[e] * 0.1; var f := city.ef[e]; var cls := city.ec[e]; var L := S[b - a - 1]
		var h0 := city.ph[i] * 0.1; var h1 := city.ph[i + 1] * 0.1; var s0 := S[i - a]; var s1 := S[i + 1 - a]
		var l0 := _left(i, a, b); var l1 := _left(i + 1, a, b); var p0 := P[i]; var p1 := P[i + 1]
		var high := maxf(h0, h1) > 0.9
		if high != tall: continue
		var kb := CURB if city.ez[e] != 2 else CAMPUS # campus roads paint their kerbs yellow and black
		var lo := maxf(s0, city.e0[e] * 0.2 + (0.0 if high else 0.6)); var hi := minf(s1, L - city.e1[e] * 0.2 - (0.0 if high else 0.6))
		if f & 2 and high: # underside and pillars
			var D := Vector3(0, -1.25, 0)
			var A := Vector3(p0.x, h0, p0.y); var B := Vector3(p1.x, h1, p1.y); var L0 := Vector3(l0.x, 0, l0.y) * (hw + 0.35); var L1 := Vector3(l1.x, 0, l1.y) * (hw + 0.35)
			_quad(A + L0 + D, B + L1 + D, A - L0 + D, B - L1 + D, 0, hw * 2, s0, s1, CONC)
			if h0 > 4.0 and int(s0 / 26.0) != int((s0 - (s1 - s0)) / 26.0) and i > a:
				var yaw := atan2(p1.x - p0.x, p1.y - p0.y)
				_boxy(Vector3(p0.x, (h0 - 1.2) * 0.5, p0.y), Vector3(1.5, h0 - 1.2, 1.5), yaw, CONC)
				_boxy(Vector3(p0.x, h0 - 1.7, p0.y), Vector3(minf(hw * 1.5, 9.0), 0.9, 1.7), yaw, CONC)
				_boxy(Vector3(p0.x, 0.55, p0.y), Vector3(1.8, 1.1, 1.8), yaw, RAIL)
				c.posts.append_array(PackedFloat32Array([p0.x, p0.y, 1.0, h0 - 1.5]))
		if hi - lo < 0.5: continue
		var t0 := (lo - s0) / (s1 - s0); var t1 := (hi - s0) / (s1 - s0)
		var A2 := p0.lerp(p1, t0); var B2 := p0.lerp(p1, t1); var ha := lerpf(h0, h1, t0); var hb := lerpf(h0, h1, t1)
		var la := l0.lerp(l1, t0); var lb := l0.lerp(l1, t1)
		var A3 := Vector3(A2.x, ha, A2.y); var B3 := Vector3(B2.x, hb, B2.y)
		for side: float in [1.0, -1.0]:
			if city.pf[i] & (1 if side > 0 else 2): continue
			var u := Vector3(la.x, 0, la.y) * side; var w := Vector3(lb.x, 0, lb.y) * side
			var Y := Vector3.UP
			if high:
				var deck: bool = f & 2
				_quad(A3 + u * hw, B3 + w * hw, A3 + u * hw + Y * 0.95, B3 + w * hw + Y * 0.95, 0, 0.95, lo, hi, CONC)
				_quad(A3 + u * hw + Y * 0.95, B3 + w * hw + Y * 0.95, A3 + u * (hw + 0.35) + Y * 0.95, B3 + w * (hw + 0.35) + Y * 0.95, 0, 0.35, lo, hi, RAIL)
				var da := ha + 0.1 if not deck else 1.25; var db := hb + 0.1 if not deck else 1.25
				_quad(A3 + u * (hw + 0.35) + Y * 0.95, B3 + w * (hw + 0.35) + Y * 0.95, A3 + u * (hw + 0.35) - Y * da, B3 + w * (hw + 0.35) - Y * db, 0, da + 1, lo, hi, CONC)
			elif side < 0 and f & 8:
				var mw := maxf(0.25, minf(3.0, city.em[e] * 0.05))
				var t := 0.3 if mw > 0.5 else 0.7
				_quad(A3 + u * hw, B3 + w * hw, A3 + u * hw + Y * t, B3 + w * hw + Y * t, 0, t, lo, hi, kb if mw > 0.5 else CONC)
				_quad(A3 + u * hw + Y * t, B3 + w * hw + Y * t, A3 + u * (hw + mw) + Y * t, B3 + w * (hw + mw) + Y * t, 0, mw, lo, hi, HEDGE if mw > 0.5 else RAIL)
				if mw > 1.1:
					var x0 := hw + mw * 0.45
					_quad(A3 + u * x0 + Y * t, B3 + w * x0 + Y * t, A3 + u * (x0 + 0.1) + Y * 0.95, B3 + w * (x0 + 0.1) + Y * 0.95, 0, 1, lo, hi, HEDGE)
					_quad(A3 + u * (x0 + 0.1) + Y * 0.95, B3 + w * (x0 + 0.1) + Y * 0.95, A3 + u * (hw + mw) + Y * 0.95, B3 + w * (hw + mw) + Y * 0.95, 0, 1, lo, hi, HEDGE)
			elif cls == 0:
				_quad(A3 + u * (hw + 0.3) + Y * 0.45, B3 + w * (hw + 0.3) + Y * 0.45, A3 + u * (hw + 0.3) + Y * 0.8, B3 + w * (hw + 0.3) + Y * 0.8, 0, 0.3, lo, hi, RAIL)
			elif not f & 4:
				var wk: float = WALK[cls]; var t := 0.13
				_quad(A3 + u * hw, B3 + w * hw, A3 + u * hw + Y * t, B3 + w * hw + Y * t, 0, t, lo, hi, kb if cls <= 4 else CONC)
				_quad(A3 + u * hw + Y * t, B3 + w * hw + Y * t, A3 + u * (hw + 0.25) + Y * t, B3 + w * (hw + 0.25) + Y * t, 0, 0.25, lo, hi, kb if cls <= 4 else CONC)
				_quad(A3 + u * (hw + 0.25) + Y * t, B3 + w * (hw + 0.25) + Y * t, A3 + u * (hw + wk) + Y * t, B3 + w * (hw + wk) + Y * t, 0, wk, lo, hi, SLAB)
				_quad(A3 + u * (hw + wk) + Y * t, B3 + w * (hw + wk) + Y * t, A3 + u * (hw + wk) - Y * 0.1, B3 + w * (hw + wk) - Y * 0.1, 0, t, lo, hi, CONC)
	for m in metro_in.get(k, []) if tall else []: _metro(c, m.x, m.y)
	for m in rail_in.get(k, []) if not tall else []:
		var p0 := city.railv[m]; var p1 := city.railv[m + 1]; var d := (p1 - p0).normalized(); var l := Vector2(d.y, -d.x)
		var s := p0.distance_to(p1)
		for w in [[1.7, 0.03, PLAIN], [0.82, 0.12, Color(0.75, 0.74, 0.76, 1)]]:
			for g in ([0.0] if w[0] > 1.0 else [-0.8, 0.8]):
				var x: float = w[0] if w[0] > 1.0 else 0.06
				var a3 := Vector3(p0.x + l.x * g, w[1], p0.y + l.y * g); var b3 := Vector3(p1.x + l.x * g, w[1], p1.y + l.y * g); var o3 := Vector3(l.x, 0, l.y) * x
				_quad(a3 + o3, b3 + o3, a3 - o3, b3 - o3, 0, x * 2, 0, s, w[2])
	# Kerbs and hedges would only stripe themselves with shadow, so just the decks, walls and pillars cast one.
	var mi := _mesh(c, _v, _uv, PackedVector2Array(), _c, _i, "city_side", false)
	if mi and not tall: c.detail.append(mi)
	if not tall: return
	var sv := PackedVector3Array(); var si := PackedInt32Array()
	for q4 in range(0, _v.size(), 4):
		if absf(_c[q4].a - 0.4) > 0.05 or maxf(_v[q4].y, _v[q4 + 2].y) < 0.9: continue
		var o := sv.size()
		for w in 4: sv.append(_v[q4 + w])
		for w in [0, 1, 2, 1, 3, 2]: si.append(o + w)
	if not si.is_empty():
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = sv; a[Mesh.ARRAY_INDEX] = si
		var am := ArrayMesh.new(); am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		var sh := MeshInstance3D.new(); sh.mesh = am; sh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY; sh.material_override = Kit.mat("city_side"); sh.custom_aabb = c.room
		c.root.add_child(sh)


func _metro(c: Cell, i: int, _line: int) -> void:
	var p0 := city.metrov[i]; var p1 := city.metrov[i + 1]; var d := (p1 - p0).normalized(); var n := p0.distance_to(p1)
	if n < 0.5: return
	var l := Vector3(d.y, 0, -d.x); var A := Vector3(p0.x, METRO_Y, p0.y); var B := Vector3(p1.x, METRO_Y, p1.y); var Y := Vector3.UP
	var C := Color(0.80, 0.79, 0.76, 0.4)
	_quad(A + l * 4.3, B + l * 4.3, A - l * 4.3, B - l * 4.3, 0, 8.6, 0, n, C)
	_quad(A + l * 2.2 - Y * 1.9, B + l * 2.2 - Y * 1.9, A - l * 2.2 - Y * 1.9, B - l * 2.2 - Y * 1.9, 0, 4, 0, n, C)
	for g: float in [1.0, -1.0]:
		_quad(A + l * 4.3 * g + Y * 1.1, B + l * 4.3 * g + Y * 1.1, A + l * 4.3 * g - Y * 0.5, B + l * 4.3 * g - Y * 0.5, 0, 1.6, 0, n, C)
		_quad(A + l * 4.3 * g - Y * 0.5, B + l * 4.3 * g - Y * 0.5, A + l * 2.2 * g - Y * 1.9, B + l * 2.2 * g - Y * 1.9, 0, 2, 0, n, C)
	if i % 2 == 0:
		var yaw := atan2(d.x, d.y)
		# A pillar would stand in the road here only if the line runs over a median, as it does in the city.
		_boxy(Vector3(p0.x, (METRO_Y - 2.6) * 0.5, p0.y), Vector3(1.5, METRO_Y - 2.6, 1.5), yaw, C)
		_boxy(Vector3(p0.x, METRO_Y - 2.3, p0.y), Vector3(4.6, 0.9, 1.9), yaw, C)
		_boxy(Vector3(p0.x, 0.6, p0.y), Vector3(1.7, 1.2, 1.7), yaw, RAIL)
		c.posts.append_array(PackedFloat32Array([p0.x, p0.y, 0.95, 8.0]))


func _props(c: Cell, k: Vector2i) -> void:
	var id := city.id(k); var org := city.corner(k); var u := city.cell / 255.0; var P := city.pts
	var B := {}
	for n in ["rain", "round", "pink", "palm", "lamp", "stall", "walker", "sari", "auto", "hatch", "suv", "bike", "shelter", "flag", "petals", "gym", "play", "signal", "bench", "bin", "board", "arrow"]: B[n] = PackedFloat32Array()
	var rng := RandomNumberGenerator.new(); rng.seed = id * 7919 + 13
	for q in range(city.cti[id], city.cti[id + 1]):
		if rng.randf() > crowd: continue
		var tx := org.x + city.tx[q] * u; var tz := org.y + city.tz[q] * u
		# Some corners of the parks are planted with trumpet trees, whole groves at a time.
		_tree(c, B, rng, tx, tz, 0.0, false, maxf(_blossom(-1, Vector2(tx, tz)), 0.55 if hash(Vector2i(floori(tx / 90.0), floori(tz / 90.0))) % 9 == 0 else 0.05))
	for p in pinks_in.get(k, []): _tree(c, B, rng, p.x, p.y, 0.0, false, 1.0)
	_halts(c, k, B, rng)
	_sports(c, k, B, rng)
	for q in range(city.csi[id], city.csi[id + 1]):
		var i := city.cs[q]; var e := city.pe[i]; var f := city.ef[e]; var cls := city.ec[e]
		if f & (2 | 4 | 32) or cls == 0: continue
		var a := city.es[e]; var S := _along(e); var s0 := S[i - a]; var s1 := S[i + 1 - a]; var hw := city.ew[e] * 0.1
		var lo := maxf(s0, city.e0[e] * 0.2 + 5.0); var hi := minf(s1, S[S.size() - 1] - city.e1[e] * 0.2 - 5.0)
		if hi <= lo: continue
		var d := (P[i + 1] - P[i]).normalized(); var l := Vector2(d.y, -d.x); var zn := city.ez[e]; var yaw := atan2(d.x, d.y)
		var busy_k: float = [1.6, 1.3, 0.8, 0.6, 1.0, 0.8, 0.6, 0.3][zn] * crowd
		var pinky := _blossom(e, P[i])
		for side: float in [1.0, -1.0]:
			var stops := PackedFloat32Array()
			for h in city.halts_on(e): if (city.hs[h] == 1) == (side > 0): stops.append(city.ht[h])
			if side < 0 and f & 8:
				# Flowering trees along planted medians
				if city.em[e] * 0.05 > 1.2:
					var sm := ceilf(lo / 15.0) * 15.0
					while sm < hi:
						var pm := P[i] + d * (sm - s0) - l * (hw + city.em[e] * 0.05)
						if rng.randf() < 0.75:
							if rng.randf() < maxf(pinky, 0.5 if zn in [1, 2, 4] else 0.2): _pink(B, pm.x, pm.y, 0.3, rng.randf() * TAU, 0.85)
							else: _put(B["round"], pm.x, 0.2, pm.y, rng.randf() * TAU, 0.8, 0.8, 0.8, Color.WHITE)
						sm += 15.0
				continue
			if city.pf[i] & (1 if side > 0 else 2): continue
			var wk: float = WALK[cls]; var step := 7.0
			var s := ceilf(lo / step) * step
			while s < hi:
				var n := int(s / step); var r := rng.randf(); var o := P[i] + d * (s - s0)
				var edge := o + l * side * (hw + 0.55); var mid := o + l * side * (hw + wk * 0.62); var face := yaw - PI / 2 * side
				var at_stop := false
				for w in stops: if absf(w - s) < 9.0: at_stop = true
				if at_stop:
					s += step; continue
				if (cls <= 4 and n % 5 == (0 if side > 0 else 2)) or (cls > 4 and side > 0 and n % 6 == 0):
					_prop(B.lamp, edge.x, 0.1, edge.y, face, 1, 1 if cls <= 4 else 0.8, 1 if cls <= 4 else 0.7, Color.WHITE)
					c.posts.append_array(PackedFloat32Array([edge.x, edge.y, 0.12, 8.0]))
				elif r < maxf([0.05, 0.16, 0.24, 0.1, 0.5, 0.26, 0.2, 0.16][zn], 0.42 if pinky > 0.5 else 0.0): _tree(c, B, rng, edge.x, edge.y, 0.1, zn == 4, pinky)
				elif _arrival(mid): pass # keep the spots where you arrive clear
				elif cls <= 4 and zn != 7 and r > 0.965:
					c.stalls.append(mid)
					_prop(B.stall, mid.x, 0.12, mid.y, face, 1, 1, 1, Color(["e2452b", "ffc52e", "2b8c96", "57a845", "2f6fc0"][rng.randi() % 5]))
					c.posts.append_array(PackedFloat32Array([mid.x, mid.y, 0.9, 3.0]))
				elif r > 0.55 and r < 0.55 + 0.2 * busy_k:
					var cl := Color.from_hsv(rng.randf(), rng.randf_range(0.35, 0.8), rng.randf_range(0.6, 0.98))
					mid += Vector2(rng.randf_range(-0.4, 0.4), rng.randf_range(-0.4, 0.4)); c.folk.append(mid)
					_prop(B["sari" if rng.randf() < 0.4 else "walker"], mid.x, 0.13, mid.y, rng.randf() * TAU, 1, rng.randf_range(0.92, 1.06), 1, cl)
				# Parked along the kerb
				if cls in [4, 5] and hw > 2.9 and rng.randf() < 0.16 * busy_k and n % 5 != 0:
					var kind: String = ["bike", "bike", "hatch", "auto", "suv", "bike"][rng.randi() % 6]
					var w: float = {"bike": 0.5, "auto": 0.75, "hatch": 0.95, "suv": 1.0}[kind]
					var at_ := o + l * side * (hw - w + (0.5 if cls == 5 else 0.0))
					var cl := Color("2f8f4a") if kind == "auto" else Color(["f4f1ea", "c9ced2", "8f2f2a", "3f5f86", "23222e", "b9b2a4"][rng.randi() % 6])
					_prop(B[kind], at_.x, 0.05, at_.y, yaw + (0.0 if side > 0 else PI), 1, 1, 1, cl)
					if kind != "bike":
						for g: float in [1.0, -1.0]: c.posts.append_array(PackedFloat32Array([at_.x + d.x * g, at_.y + d.y * g, 0.72, 2.0]))
				s += step
	_signs(c, k, B)
	for n in B:
		var tree: bool = n in ["rain", "round", "pink", "palm"]
		var m := _multi(c, n, _leaf() if tree else Kit.mat("city_prop"), B[n], not tree, not n in ["lamp", "petals", "arrow"])
		if m: c.detail.append(m)


func _arrival(p: Vector2) -> bool:
	for s in city.stops:
		if absf(s.x - p.x) < 15.0 and absf(s.z - p.y) < 15.0: return true
	return false


func _leaf() -> ShaderMaterial:
	var m := Kit.mat("city_leaf")
	return m


func _tree(c: Cell, B: Dictionary, rng: RandomNumberGenerator, x: float, z: float, y: float, big := false, pinky := 0.05) -> void:
	var r := rng.randf(); var n := "round"
	if rng.randf() < pinky:
		_pink(B, x, z, y, rng.randf() * TAU, rng.randf_range(0.85, 1.25)); c.posts.append_array(PackedFloat32Array([x, z, 0.34, 4.0])); return
	if r < (0.55 if big else 0.3): n = "rain"
	elif r > 0.84: n = "palm"
	var s := rng.randf_range(0.8, 1.2)
	var t := rng.randf_range(0.86, 1.1)
	_put(B[n], x, y, z, rng.randf() * TAU, s, s * rng.randf_range(0.9, 1.1), s, Color(t * rng.randf_range(0.94, 1.08), t, t * 0.95))
	c.posts.append_array(PackedFloat32Array([x, z, 0.36, 4.0]))


func _pink(B: Dictionary, x: float, z: float, y: float, yaw: float, s: float) -> void:
	_put(B.pink, x, y, z, yaw, s, s, s, Color.WHITE); _prop(B.petals, x, 0.16, z, yaw, s, 1, s, Color.BLACK)


## How likely a tree here is a pink trumpet tree. Known places for them come from tools/city/places.mjs, and about
## one named street in seven is planted with little else, as in the real layouts.
func _blossom(e: int, p: Vector2) -> float:
	for b in city.bloom: if p.distance_squared_to(Vector2(b.x, b.z)) < b.r * b.r: return 0.6
	if e >= 0 and city.en[e] > 0 and city.ez[e] in [1, 2, 4, 5, 6] and hash(city.names[city.en[e]]) % 7 == 0: return 0.75
	return 0.07


func _text(c: Cell, s: String, size: int, px: float, at: Vector3, yaw: float, far: float, col := Color("f6f0e0"), font := "body-bold") -> Label3D:
	var t := Label3D.new(); t.text = s; t.font = load("res://assets/fonts/%s.woff2" % font); t.font_size = size; t.pixel_size = px; t.outline_size = 0; t.double_sided = false
	t.position = at + Vector3(0, city.land(at.x, at.z), 0); t.rotation.y = yaw; t.visibility_range_end = far; t.modulate = col
	c.root.add_child(t); c.detail.append(t)
	return t


## Bus stops where they really are, with their names and a few of the routes that call there.
func _halts(c: Cell, k: Vector2i, B: Dictionary, rng: RandomNumberGenerator) -> void:
	var id := city.id(k)
	for h in range(city.chi[id], city.chi[id + 1]):
		var e := city.he[h]; var side := 1.0 if city.hs[h] else -1.0; var q := city.along(e, city.ht[h]); var d: Vector2 = q[1]; var l := Vector2(d.y, -d.x) * side
		var wide := city.ec[e] <= 4; var big: bool = wide and city.hc[h] >= 3; var face := atan2(-l.x, -l.y)
		var p: Vector2 = q[0] + l * (city.ew[e] * 0.1 + (1.5 if big else 0.75))
		if _arrival(p): continue
		var nm: String = city.names[city.hn[h]]; var out := Vector2(sin(face), cos(face))
		if big:
			_prop(B.shelter, p.x, 0.12, p.y, face, 1, 1, 0.8, Color.WHITE)
			for g: float in [3.3, -3.3]: c.posts.append_array(PackedFloat32Array([p.x + d.x * g - out.x * 0.5, p.y + d.y * g - out.y * 0.5, 0.2, 3.0]))
			_prop(B.bin, p.x + d.x * 4.2, 0.12, p.y + d.y * 4.2, face, 1, 1, 1, Color.WHITE)
			var f := p + out * 0.9
			_text(c, nm, 60, minf(0.0085, 6.6 / maxf(1.0, nm.length() * 34.0)), Vector3(f.x, 3.46, f.y), face, 120.0)
			_text(c, "Bus  " + city.names[city.hr[h]], 44, 0.0062, Vector3(f.x, 3.05, f.y), face, 60.0, Color("ffc52e"))
			for i in rng.randi() % 4:
				var w := p + d * rng.randf_range(-2.6, 2.6) + out * rng.randf_range(0.1, 0.7); c.folk.append(w)
				_prop(B["sari" if rng.randf() < 0.4 else "walker"], w.x, 0.13, w.y, face + rng.randf_range(-0.7, 0.7), 1, rng.randf_range(0.92, 1.06), 1, Color.from_hsv(rng.randf(), 0.6, 0.85))
		else:
			_prop(B.flag, p.x, 0.1, p.y, face + PI / 2, 1, 1, 1, Color.WHITE); c.posts.append_array(PackedFloat32Array([p.x, p.y, 0.1, 3.0]))
			for g: float in [1.0, -1.0]:
				var v := Vector2(sin(face + PI / 2 * g), cos(face + PI / 2 * g)) * 0.05
				_text(c, nm, 48, minf(0.0062, 1.8 / maxf(1.0, nm.length() * 27.0)), Vector3(p.x + v.x, 2.94, p.y + v.y), face + PI / 2 * g, 45.0)
				_text(c, "Bus  " + city.names[city.hr[h]].split("  ")[0], 40, 0.0055, Vector3(p.x + v.x, 2.7, p.y + v.y), face + PI / 2 * g, 35.0, Color("ffc52e"))


## Open-air gyms and playgrounds, with someone using them.
func _sports(c: Cell, k: Vector2i, B: Dictionary, rng: RandomNumberGenerator) -> void:
	for s in sports_in.get(k, []):
		var p := Vector2(s[0], s[1]); var yaw: float = s[2]; var f := Vector2(sin(yaw), cos(yaw)); var l := Vector2(f.y, -f.x); var gym: bool = int(s[3]) == 0
		var at_ := func(x: float, z: float) -> Vector2: return p + l * x + f * z
		_prop(B["gym" if gym else "play"], p.x, 0.02, p.y, yaw, 1, 1, 1, Color.WHITE)
		for q in ([[-5.2, -3.2], [-3.6, -3.2], [0.2, -3.2], [2.2, -3.2], [5, -2.8], [-4.2, 2.2], [-0.3, 2.2], [4.4, 2.4]] if gym else [[-3.1, -1.1], [-3.1, 1.0], [0.6, 0], [4, 0]]):
			var w: Vector2 = at_.call(q[0], q[1]); c.posts.append_array(PackedFloat32Array([w.x, w.y, 0.3, 2.0]))
		for x in [-5.0, 0.0, 5.0] if gym else [-3.0, 3.0]:
			var w: Vector2 = at_.call(x, 6.0 if gym else 4.8); _prop(B.bench, w.x, 0.0, w.y, yaw + PI, 1, 1, 1, Color.WHITE)
		for q in ([[-5.2, -2.7], [1.2, -3.2], [5.0, -2.1], [-3.4, 2.2], [3.9, 2.4], [6.0, 4.0]] if gym else [[-3.1, 2.6], [1.6, 0.6], [2, 3]]):
			if rng.randf() > 0.6 * crowd: continue
			var w: Vector2 = at_.call(q[0], q[1]); c.folk.append(w)
			_prop(B["sari" if rng.randf() < 0.3 else "walker"], w.x, 0.3, w.y, rng.randf() * TAU, 1 if gym else 0.8, 1.0 if gym else 0.7, 1 if gym else 0.8, Color.from_hsv(rng.randf(), 0.65, 0.9))
		var b: Vector2 = at_.call(7.9 if gym else 5.6, 5.2 if gym else 4.0); var nm: String = s[4] if s[4] != "" else ("Open-air gym" if gym else "Playground")
		var wd := maxf(2.4, nm.length() * 0.17 + 0.4)
		_plate(B, b, yaw, wd, 1.5, 0.85, Color("2c6b3a")); c.posts.append_array(PackedFloat32Array([b.x, b.y, 0.15, 3.0]))
		_text(c, nm, 52, 0.0062, Vector3(b.x + f.x * 0.06, 2.1, b.y + f.y * 0.06), yaw, 80.0)
		if s[4] != "": _text(c, "Open-air gym, free for all" if gym else "Playground", 36, 0.0056, Vector3(b.x + f.x * 0.06, 1.74, b.y + f.y * 0.06), yaw, 50.0, Color("ffc52e"))


## A board on a post.
func _plate(B: Dictionary, p: Vector2, yaw: float, w: float, y: float, h: float, col: Color) -> void:
	_prop(B.board, p.x, 0.0, p.y, yaw, 0.09, y + h, 0.06, Color("4b5160")); _prop(B.board, p.x, y, p.y, yaw, w, h, 0.09, col)


## At junctions: a green board with each street's real name, its area and height above the sea, traffic signals on the
## big ones, and on main roads an overhead board that says what lies ahead, left and right.
func _signs(c: Cell, k: Vector2i, B: Dictionary) -> void:
	var id := city.id(k); var n := 0; var seen := {}
	var js: Array = Array(city.cn.slice(city.cni[id], city.cni[id + 1])).filter(func(j): return city.nc[j] <= 5 and city.nd[j] >= 3)
	js.sort_custom(func(a, b): return city.nc[a] < city.nc[b])
	for j: int in js:
		var big := {}
		for e in city.edges_at(j): if city.ec[e] <= 3 and not city.ef[e] & (4 | 32): big[city.en[e]] = true
		for e in city.edges_at(j):
			if city.ef[e] & (4 | 32) or city.el[e] < 30: continue
			var nm: String = city.names[city.en[e]]
			var a := city.es[e]; var b := city.es[e + 1]; var first := city.ea[e] == j
			var p := city.pts[a if first else b - 1]; var d := ((city.pts[a + 1] - p) if first else (city.pts[b - 2] - p)).normalized()
			var l := Vector2(d.y, -d.x); var tr := (city.e0[e] if first else city.e1[e]) * 0.2; var hw := city.ew[e] * 0.1
			if big.size() > 1 and city.nc[j] <= 3 and city.ec[e] <= 4 and not (city.ef[e] & 1 and first):
				var g := p + d * (tr + 1.2) + l * (hw + 0.5)
				_prop(B.signal, g.x, 0.1, g.y, atan2(d.x, d.y), 1, 1, 1, Color.WHITE); c.posts.append_array(PackedFloat32Array([g.x, g.y, 0.14, 6.0]))
			if nm == "" or seen.has(nm) or n > 11: continue
			seen[nm] = true; n += 1
			var o := p + d * (tr + 2.4) + l * (hw + 0.8); var yaw := atan2(-d.x, -d.y)
			var ref: String = city.names[city.er[e]]; var sub: String = game_area.call(o) if game_area.is_valid() else ""
			sub = "  ·  ".join([ref, sub, "%d m up" % city.metres_up(o.x, o.y)].filter(func(t): return t != ""))
			var w := maxf(2.4, maxf(nm.length() * 0.205, sub.length() * 0.115) + 0.5)
			_plate(B, o, yaw, w, 2.1, 0.66, Color("1f6b4a")); _prop(B.board, o.x, 1.72, o.y, yaw, w, 0.38, 0.09, Color("f5c22e")); c.posts.append_array(PackedFloat32Array([o.x, o.y, 0.1, 3.0]))
			for s: float in [1.0, -1.0]:
				var v := Vector2(-d.x, -d.y) * 0.06 * s; var turn := yaw + (0.0 if s > 0 else PI)
				_text(c, nm, 56, 0.0066, Vector3(o.x + v.x, 2.43, o.y + v.y), turn, 85.0)
				_text(c, sub, 40, 0.0052, Vector3(o.x + v.x, 1.91, o.y + v.y), turn, 40.0, Color("23204a"))
	_guide(c, k, B)


## One overhead board in a square at most, 45 m before the end of a main road.
func _guide(c: Cell, k: Vector2i, B: Dictionary) -> void:
	var id := city.id(k); var done := {}
	for q in range(city.csi[id], city.csi[id + 1]):
		var i := city.cs[q]; var e := city.pe[i]
		if done.has(e) or city.ec[e] > 3 or city.ef[e] & (2 | 4 | 32) or city.el[e] < 110.0: continue
		done[e] = true
		for dir in ([1] if city.ef[e] & 1 else [1, -1]):
			var j := city.eb[e] if dir > 0 else city.ea[e]
			if city.nd[j] < 3 or city.nc[j] > 3: continue
			var tr := (city.e1[e] if dir > 0 else city.e0[e]) * 0.2 + 45.0; var at_ := city.along(e, city.el[e] - tr if dir > 0 else tr); var p: Vector2 = at_[0]; var d: Vector2 = at_[1] * dir
			if city.cell_at(p.x, p.y) != k: continue
			var ways := {} # which ways the junction lets you go
			for o in city.edges_at(j):
				if o == e or city.ec[o] > 4: continue
				var out := city.ea[o] == j
				if city.ef[o] & 1 and not out: continue
				var r: Vector2 = (city.pts[city.es[o] + 1] - city.pts[city.es[o]]) if out else (city.pts[city.es[o + 1] - 2] - city.pts[city.es[o + 1] - 1])
				var t := d.angle_to(r); ways[0 if absf(t) < 0.7 else (-1 if t < 0.0 else 1)] = true
			var rows := []
			for w in [0, -1, 1]:
				if not ways.has(w): continue
				var best = null; var bd := 14000.0
				for s in city.stops:
					var u := Vector2(s.x - p.x, s.z - p.y); var l := u.length(); var t := d.angle_to(u)
					if l < 900.0 or l > bd or (absf(t) > 0.6 if w == 0 else (t * w < 0.6 or t * w > 2.2)): continue
					bd = l; best = s
				if best: rows.append([w, best.name, "%.1f km" % (bd / 1000.0) if bd < 9950.0 else "%d km" % roundi(bd / 1000.0)])
			if rows.size() < 2: continue
			var l := Vector2(d.y, -d.x); var hw := city.ew[e] * 0.1; var yaw := atan2(-d.x, -d.y); var long := 0.0; var font: Font = load("res://assets/fonts/body-bold.woff2")
			for r in rows: long = maxf(long, font.get_string_size(r[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 64).x * 0.0088 + font.get_string_size(r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 56).x * 0.0082)
			var w_ := maxf(long + 1.6, 4.4); var h_ := rows.size() * 0.72 + 0.3; var post := p + l * (hw + 0.7); var mid := p + l * (hw + 0.5 - w_ * 0.5)
			_prop(B.board, post.x, 0.0, post.y, yaw, 0.24, 5.5 + h_, 0.24, Color("8b8f98")); c.posts.append_array(PackedFloat32Array([post.x, post.y, 0.2, 8.0]))
			_prop(B.board, mid.x, 5.3, mid.y, yaw, w_, h_, 0.12, Color("14633f")); _prop(B.board, mid.x, 5.22, mid.y, yaw, w_ + 0.12, 0.08, 0.14, Color("f6f0e0"))
			var face := Vector2(-d.x, -d.y) * 0.08; var right := Vector2(cos(yaw), -sin(yaw))
			for r in rows.size():
				var y := 5.3 + h_ - 0.5 - r * 0.72; var a := mid + face - right * (w_ * 0.5 - 0.45); var t := mid + face - right * (w_ * 0.5 - 0.85); var z_ := mid + face + right * (w_ * 0.5 - 0.3)
				var m := B.arrow as PackedFloat32Array; var turn: float = -PI / 2 * rows[r][0]
				var bs := Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, turn) * 1.25
				m.append_array(PackedFloat32Array([bs.x.x, bs.y.x, bs.z.x, a.x, bs.x.y, bs.y.y, bs.z.y, y, bs.x.z, bs.y.z, bs.z.z, a.y, 1, 1, 1, 1, 1, 1, 1, 1])); B.arrow = m
				var L := _text(c, rows[r][1], 64, 0.0088, Vector3(t.x, y, t.y), yaw, 150.0); L.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
				var R := _text(c, rows[r][2], 56, 0.0082, Vector3(z_.x, y, z_.y), yaw, 150.0, Color("ffc52e")); R.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
			return


var game_area: Callable


func _marks(x: float, z: float) -> void:
	for s in city.stations:
		if not s.get("up", 0): continue
		var key: String = "st:" + s.name + str(s.x); var d := Vector2(s.x - x, s.z - z).length()
		if d < 1100.0 and not halts.has(key):
			var mi := MeshInstance3D.new(); mi.mesh = Kit.mesh("station"); mi.material_override = Kit.mat("city_prop"); mi.position = Vector3(s.x, 0, s.z); mi.rotation.y = s.yaw; add_child(mi)
			var up: float = city.land(s.x, s.z); mi.custom_aabb = AABB(Vector3(-70, up - 20.0, -70), Vector3(140, 60, 140))
			for g in [1.0, -1.0]:
				var t := Label3D.new(); t.text = s.name; t.font = load("res://assets/fonts/display.woff2"); t.font_size = 90; t.pixel_size = 0.016; t.outline_size = 0; t.position = Vector3(10.15 * g, 12.0 + up, 0); t.rotation.y = PI / 2 * g; t.modulate = Color("23204a"); t.visibility_range_end = 260.0; mi.add_child(t)
			halts[key] = mi
		elif d > 1500.0 and halts.has(key): halts[key].queue_free(); halts.erase(key)
	for m in city.landmarks:
		var d := Vector2(m.x - x, m.z - z).length()
		if d < 1900.0 and not marks.has(m.id):
			var mi := MeshInstance3D.new(); mi.mesh = Marks.build(m.id); mi.material_override = Kit.mat("city_prop")
			mi.position = Vector3(m.x, 0, m.z); mi.rotation.y = m.yaw; add_child(mi)
			mi.custom_aabb = AABB(Vector3(-170, city.land(m.x, m.z) - 30.0, -170), Vector3(340, 190, 340))
			marks[m.id] = {"node": mi, "info": m}
		elif d > 2400.0 and marks.has(m.id):
			marks[m.id].node.queue_free(); marks.erase(m.id)
