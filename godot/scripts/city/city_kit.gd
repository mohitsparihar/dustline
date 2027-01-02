extends RefCounted
## Small parts for the city, built from boxes, cylinders and domes with vertex colours. All original shapes.

const Gfx = preload("res://scripts/gfx.gd")
const GLASS := Color("22304a")
const TYRE := Color("23222e")
const CREAM := Color("f6f0e0")
const LAMP := Color("fff2b8", 0.2)
const TAIL := Color("e8392c", 0.25)

static var _made := {}
static var _noise: Texture2D
static var _land := []


class Geo:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var i := PackedInt32Array()

	func add(m: PrimitiveMesh, col: Color, t := Transform3D.IDENTITY) -> Geo:
		var a := m.get_mesh_arrays()
		var o := v.size()
		v.append_array(t * (a[Mesh.ARRAY_VERTEX] as PackedVector3Array))
		n.append_array(Transform3D(t.basis.orthonormalized(), Vector3.ZERO) * (a[Mesh.ARRAY_NORMAL] as PackedVector3Array))
		var cols := PackedColorArray()
		cols.resize(v.size() - o); cols.fill(col)
		c.append_array(cols)
		for q in a[Mesh.ARRAY_INDEX]: i.append(q + o)
		return self

	func box(w: float, h: float, d: float, x: float, y: float, z: float, col: Color, ry := 0.0, rx := 0.0) -> Geo:
		var m := BoxMesh.new(); m.size = Vector3(w, h, d)
		return add(m, col, Transform3D(Basis.from_euler(Vector3(rx, ry, 0)), Vector3(x, y, z)))

	func cyl(r0: float, r1: float, h: float, x: float, y: float, z: float, col: Color, seg := 8, t := Basis.IDENTITY) -> Geo:
		var m := CylinderMesh.new(); m.bottom_radius = r0; m.top_radius = r1; m.height = h; m.radial_segments = seg; m.rings = 0
		return add(m, col, Transform3D(t, Vector3(x, y, z)))

	func dome(r: float, h: float, x: float, y: float, z: float, col: Color, seg := 12) -> Geo:
		var m := SphereMesh.new(); m.radius = r; m.height = h; m.is_hemisphere = true; m.radial_segments = seg; m.rings = 5
		return add(m, col, Transform3D(Basis.IDENTITY, Vector3(x, y, z)))

	func ball(r: Vector3, x: float, y: float, z: float, col: Color, seg := 7, rings := 4) -> Geo:
		var m := SphereMesh.new(); m.radius = 1.0; m.height = 2.0; m.radial_segments = seg; m.rings = rings
		return add(m, col, Transform3D(Basis.from_scale(r), Vector3(x, y, z)))

	func prism(w: float, h: float, d: float, x: float, y: float, z: float, col: Color, ry := 0.0) -> Geo:
		var m := PrismMesh.new(); m.size = Vector3(w, h, d)
		return add(m, col, Transform3D(Basis.from_euler(Vector3(0, ry, 0)), Vector3(x, y, z)))

	func done() -> ArrayMesh:
		var a := []; a.resize(Mesh.ARRAY_MAX)
		a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_NORMAL] = n; a[Mesh.ARRAY_COLOR] = c; a[Mesh.ARRAY_INDEX] = i
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
		return m


static func mat(name: String) -> ShaderMaterial:
	if not _made.has("m:" + name):
		var m := Gfx.mat(name)
		if _noise == null: _noise = load("res://assets/noise.png")
		m.set_shader_parameter("noise_tex", _noise)
		_lie(m)
		_made["m:" + name] = m
	return _made["m:" + name]


## Tell every city surface how the ground lies.
static func set_land(city) -> void:
	_land = [ImageTexture.create_from_image(city.hill_image), Vector4(city.x0, city.z0, 1.0 / city.hstep, city.HILL)]
	for k in _made: if k.begins_with("m:"): _lie(_made[k])


static func _lie(m: ShaderMaterial) -> void:
	if _land.is_empty(): return
	m.set_shader_parameter("hill", _land[0]); m.set_shader_parameter("hill_box", _land[1])


static var _kay = null


## Parts from KayKit: City Builder Bits by Kay Lousberg (CC0), packed by tools/city/kaykit.mjs.
static func _from_kay(g: Geo, name: String, mirror := false) -> void:
	if _kay == null: _kay = JSON.parse_string(FileAccess.get_file_as_string("res://assets/city/kaykit.json"))
	var p: Dictionary = _kay[name]; var k := -1.0 if mirror else 1.0
	for q in range(0, p.v.size(), 3):
		g.v.append(Vector3(p.v[q] * k, p.v[q + 1], p.v[q + 2])); g.n.append(Vector3(p.n[q] * k, p.n[q + 1], p.n[q + 2])); g.c.append(Color8(int(p.c[q]), int(p.c[q + 1]), int(p.c[q + 2])))
	for q in range(0, p.i.size(), 3):
		for w in ([0, 2, 1] if mirror else [0, 1, 2]): g.i.append(int(p.i[q + w]))


## Made by tools/city/blender_models.py. If a file is missing, the plainer shape in _build() is used.
const BLENDER := ["pink", "rain", "round", "palm", "shelter", "flag", "stall", "auto", "walker", "sari", "gym", "play", "tank"]


static func mesh(name: String) -> ArrayMesh:
	if not _made.has(name):
		_made[name] = _from_blender(name) if BLENDER.has(name) else null
		if _made[name] == null: _made[name] = _build(name)
	return _made[name]


## Original Blender models, baked to one vertex-coloured mesh so the city's MultiMesh and shaders stay the same.
static func _from_blender(name: String) -> ArrayMesh:
	var path := "res://assets/city/blender/%s.glb" % name
	# Loaded as an imported scene: an exported game carries that, and not the .glb itself.
	if not ResourceLoader.exists(path): return null
	var packed := load(path) as PackedScene
	if packed == null: return null
	var scene := packed.instantiate()
	var verts := PackedVector3Array(); var norms := PackedVector3Array(); var cols := PackedColorArray(); var idx := PackedInt32Array()
	_gather_mesh(scene, Transform3D.IDENTITY, verts, norms, cols, idx)
	scene.free()
	if verts.is_empty() or idx.is_empty(): return null
	var arrays := []; arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts; arrays[Mesh.ARRAY_NORMAL] = norms; arrays[Mesh.ARRAY_COLOR] = cols; arrays[Mesh.ARRAY_INDEX] = idx
	var mesh := ArrayMesh.new(); mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


static func _gather_mesh(n: Node, xf: Transform3D, verts: PackedVector3Array, norms: PackedVector3Array, cols: PackedColorArray, idx: PackedInt32Array) -> void:
	var here := xf
	if n is Node3D: here = xf * (n as Node3D).transform
	if n is MeshInstance3D and (n as MeshInstance3D).mesh:
		var mesh: Mesh = (n as MeshInstance3D).mesh
		var basis := here.basis
		for s in mesh.get_surface_count():
			var a := mesh.surface_get_arrays(s)
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			var nn: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
			var cc = a[Mesh.ARRAY_COLOR]
			var ii: PackedInt32Array = a[Mesh.ARRAY_INDEX]
			var base := verts.size()
			for i in v.size():
				verts.append(here * v[i])
				norms.append((basis * (nn[i] if nn.size() == v.size() else Vector3.UP)).normalized())
				cols.append(cc[i] if cc != null and cc.size() == v.size() else Color.WHITE)
			if ii.is_empty():
				for i in v.size(): idx.append(base + i)
			else:
				for i in ii: idx.append(base + i)
	for c in n.get_children(): _gather_mesh(c, here, verts, norms, cols, idx)


static func _wheels(g: Geo, x: float, zs: Array, r: float) -> Geo:
	var ax := Basis(Vector3.BACK, PI / 2)
	for s in [1.0, -1.0]:
		for z in zs:
			g.cyl(r, r, 0.2, x * s, r, z, TYRE, 10, ax)
			g.cyl(r * 0.55, r * 0.55, 0.23, x * s, r, z, Color("d9d6cc"), 8, ax)
	return g


static func _lamps(g: Geo, x: float, y: float, z0: float, z1: float) -> Geo:
	for s in [1.0, -1.0]:
		g.box(0.26, 0.16, 0.05, x * s, y, z0, LAMP)
		g.box(0.24, 0.16, 0.05, x * s, y, z1, TAIL)
	return g


static func _build(name: String) -> ArrayMesh:
	var g := Geo.new()
	var W := Color.WHITE   # takes the instance's paint
	match name:
		"unit":
			for f in [[Vector3(0, 0, 1), Vector3(1, 0, 0)], [Vector3(0, 0, -1), Vector3(-1, 0, 0)], [Vector3(1, 0, 0), Vector3(0, 0, -1)], [Vector3(-1, 0, 0), Vector3(0, 0, 1)]]:
				var o := g.v.size()
				for q in [Vector2(-0.5, 0), Vector2(0.5, 0), Vector2(0.5, 1), Vector2(-0.5, 1)]:
					g.v.append(f[0] * 0.5 + f[1] * q.x + Vector3(0, q.y, 0)); g.n.append(f[0]); g.c.append(W)
				for q in [0, 2, 1, 0, 3, 2]: g.i.append(o + q)
			var o := g.v.size()
			for q in [Vector3(-0.5, 1, -0.5), Vector3(0.5, 1, -0.5), Vector3(0.5, 1, 0.5), Vector3(-0.5, 1, 0.5)]:
				g.v.append(q); g.n.append(Vector3.UP); g.c.append(W)
			for q in [0, 1, 2, 0, 2, 3]: g.i.append(o + q)
		"tank":
			g.box(2.9, 2.5, 3.2, 1.6, 1.25, 0.4, Color("d9cdb8")).box(3.2, 0.18, 3.5, 1.6, 2.58, 0.4, Color("bfb39f"))
			for s in [0.0, 1.5]:
				g.box(1.3, 0.7, 1.3, -1.6, 0.35, s, Color("a89c8b")).cyl(0.6, 0.6, 1.1, -1.6, 1.25, s, Color("1f1e28"), 6).cyl(0.6, 0.2, 0.25, -1.6, 1.92, s, Color("1f1e28"), 6)
		"plant":
			g.box(5, 1.6, 3, 0, 0.8, 0, Color("b9bcc0")).box(1.8, 2.2, 1.8, 4.2, 1.1, 1, Color("9ea3a9")).cyl(0.9, 0.9, 0.5, -1.2, 1.85, 0, Color("5b6068"), 10).cyl(0.9, 0.9, 0.5, 1.2, 1.85, 0, Color("5b6068"), 10)
		"auto":
			_lamps(g, 0.42, 0.72, 1.33, -1.36)
			var ax := Basis(Vector3.BACK, PI / 2)
			for w in [[0.58, -0.9], [-0.58, -0.9], [0.0, 1.05]]: g.cyl(0.24, 0.24, 0.16, w[0], 0.24, w[1], TYRE, 10, ax)
			g.box(1.28, 0.5, 1.5, 0, 0.66, -0.55, W).box(1.0, 0.56, 0.9, 0, 0.68, 0.72, W).box(0.62, 0.3, 0.3, 0, 0.5, 1.22, W)
			g.box(1.22, 0.62, 0.9, 0, 1.2, -0.72, Color("23222e")).box(0.98, 0.56, 0.06, 0, 1.22, 0.98, GLASS, 0.0, -0.18)
			g.box(1.32, 0.14, 2.2, 0, 1.72, -0.18, Color("f5c22e")).box(1.3, 0.5, 0.08, 0, 1.45, -1.25, Color("f5c22e"))
			for s in [0.6, -0.6]: g.box(0.06, 0.8, 0.06, s, 1.28, 0.5, Color("23222e"))
		"hatch", "taxi":
			_wheels(g, 0.72, [1.12, -1.12], 0.31); _lamps(g, 0.56, 0.72, 1.84, -1.84)
			g.box(1.58, 0.48, 3.66, 0, 0.62, 0, W).box(1.5, 0.12, 3.5, 0, 0.9, -0.02, W).box(1.36, 0.48, 1.9, 0, 1.18, -0.3, GLASS).box(1.3, 0.09, 1.6, 0, 1.45, -0.34, W).box(1.6, 0.16, 3.7, 0, 0.36, 0, Color("3a3850"))
			if name == "taxi": g.box(0.5, 0.18, 0.2, 0, 1.58, -0.2, Color("fff2b8", 0.2)).box(1.6, 0.14, 3.0, 0, 0.72, 0, Color("f5c22e"))
		"suv":
			_wheels(g, 0.8, [1.3, -1.3], 0.37); _lamps(g, 0.62, 0.9, 2.1, -2.1)
			g.box(1.76, 0.66, 4.16, 0, 0.82, 0, W).box(1.56, 0.58, 2.8, 0, 1.42, -0.5, GLASS).box(1.52, 0.1, 2.6, 0, 1.76, -0.52, W).box(1.8, 0.2, 4.2, 0, 0.5, 0, Color("3a3850"))
		"bus":
			_wheels(g, 1.08, [3.4, -2.6], 0.5); _lamps(g, 0.9, 0.8, 5.62, -5.62)
			g.box(2.5, 1.25, 11.2, 0, 1.15, 0, W).box(2.44, 0.95, 10.9, 0, 2.2, 0, GLASS).box(2.5, 0.4, 11.2, 0, 2.86, 0, W).box(2.54, 0.24, 11.24, 0, 1.55, 0, CREAM)
			for k in 6: g.box(2.5, 0.95, 0.14, 0, 2.2, -4.6 + k * 1.9, W)
			# a wide windscreen, a lit route board front and back, the doors on the kerb side, bumpers and mirrors
			g.box(2.3, 1.25, 0.08, 0, 2.0, 5.6, GLASS).box(1.9, 0.9, 0.08, 0, 2.15, -5.6, GLASS).box(2.1, 0.36, 0.1, 0, 2.86, 5.61, Color("23222e")).box(1.5, 0.3, 0.1, 0, 2.86, -5.61, Color("23222e"))
			for z in [4.5, -0.9]: g.box(0.06, 2.1, 1.15, 1.26, 1.5, z, Color("dfe3e6")).box(0.08, 1.7, 0.48, 1.27, 1.6, z - 0.27, GLASS).box(0.08, 1.7, 0.48, 1.27, 1.6, z + 0.27, GLASS)
			g.box(2.52, 0.3, 11.4, 0, 0.52, 0, Color("3a3850")).box(2.4, 0.16, 10.9, 0, 3.1, 0, CREAM).box(1.3, 0.24, 2.4, 0, 3.26, -1.5, Color("b9bcc0"))
			for s in [1.0, -1.0]: g.box(0.1, 0.5, 0.2, 1.42 * s, 2.3, 5.7, TYRE).box(0.3, 0.05, 0.05, 1.3 * s, 2.55, 5.65, TYRE)
		"truck":
			_wheels(g, 0.98, [2.3, -1.3, -2.4], 0.48); _lamps(g, 0.8, 0.85, 3.42, -3.5)
			g.box(2.2, 1.9, 1.7, 0, 1.55, 2.5, Color("f0a63a")).box(2.0, 0.7, 0.08, 0, 1.95, 3.37, GLASS).box(2.3, 0.3, 1.5, 0, 2.62, 2.4, Color("c8322a"))
			g.box(2.3, 1.5, 5.0, 0, 1.75, -0.95, W).box(2.34, 0.2, 5.04, 0, 1.5, -0.95, CREAM).box(2.1, 0.7, 4.7, 0, 2.7, -0.95, Color("c9a26b"))
		"bike":
			var ax := Basis(Vector3.BACK, PI / 2)
			for z in [0.62, -0.62]: g.cyl(0.27, 0.27, 0.11, 0, 0.27, z, TYRE, 10, ax)
			g.box(0.34, 0.34, 0.85, 0, 0.56, -0.25, W).box(0.38, 0.5, 0.1, 0, 0.62, 0.42, W).box(0.62, 0.05, 0.05, 0, 1.02, 0.48, TYRE).box(0.16, 0.12, 0.05, 0, 0.9, 0.55, LAMP).box(0.18, 0.1, 0.04, 0, 0.66, -0.7, TAIL)
			g.box(0.4, 0.6, 0.26, 0, 1.12, -0.18, Color("3f6f86"), 0.0, 0.1).box(0.36, 0.16, 0.5, 0, 0.8, 0.05, Color("2b2a3f")).ball(Vector3(0.15, 0.17, 0.16), 0, 1.58, -0.12, Color("23222e"), 7, 4)
			for s in [0.24, -0.24]: g.box(0.1, 0.1, 0.5, s, 1.16, 0.14, Color("3f6f86"), 0.0, 0.2)
		"walker":
			for s in [0.09, -0.09]: g.box(0.13, 0.78, 0.15, s, 0.39, 0, Color("3a3654"))
			g.box(0.42, 0.62, 0.24, 0, 1.06, 0, W)
			for s in [0.26, -0.26]: g.box(0.1, 0.58, 0.12, s, 1.05, 0.02, W)
			g.ball(Vector3(0.13, 0.15, 0.13), 0, 1.54, 0, Color("8a5a3c"), 7, 4).ball(Vector3(0.145, 0.1, 0.145), 0, 1.63, -0.02, Color("1d1a26"), 7, 3)
		"sari":
			g.cyl(0.3, 0.17, 1.0, 0, 0.5, 0, W, 8).box(0.38, 0.5, 0.24, 0, 1.16, 0, W).box(0.14, 0.95, 0.27, 0.13, 1.0, 0.0, Color("f5c22e"))
			g.ball(Vector3(0.13, 0.15, 0.13), 0, 1.54, 0, Color("8a5a3c"), 7, 4).ball(Vector3(0.15, 0.13, 0.16), 0, 1.58, -0.04, Color("1d1a26"), 7, 3)
		"lamp":
			g.cyl(0.11, 0.07, 8.2, 0, 4.1, 0, Color("4b5160"), 6).box(0.09, 0.09, 2.5, 0, 8.15, 1.15, Color("4b5160"), 0.0, -0.06).box(0.34, 0.12, 0.8, 0, 8.16, 2.4, Color("fff2c8", 0.2))
		"stall":
			g.box(2.4, 0.9, 1.3, 0, 0.55, 0, Color("3f7f86")).box(2.5, 0.08, 1.4, 0, 1.02, 0, Color("c9a26b"))
			for x in [1.15, -1.15]:
				for z in [0.6, -0.6]: g.box(0.06, 1.5, 0.06, x, 1.75, z, Color("4b4452"))
			g.prism(2.9, 0.5, 1.9, 0, 2.7, 0, W)
			for k in 7: g.ball(Vector3(0.17, 0.15, 0.17), -0.95 + k * 0.32, 1.2, 0.3, [Color("ff8a2e"), Color("e2452b"), Color("ffc52e"), Color("57a845")][k % 4], 6, 3)
			for k in 6: g.ball(Vector3(0.19, 0.16, 0.19), -0.85 + k * 0.34, 1.2, -0.2, [Color("57a845"), Color("ffc52e"), Color("e2452b")][k % 3], 6, 3)
		"shelter":
			g.box(7, 0.16, 2.2, 0, 2.7, 0, Color("2f6fc0")).box(6.8, 1.9, 0.08, 0, 1.45, -0.95, Color("bcd3dc")).box(5, 0.1, 0.5, 0, 0.55, -0.5, Color("b9bcc0")).box(7, 0.95, 0.12, 0, 3.2, 1.0, Color("1d4f9e")).box(7.1, 0.1, 0.16, 0, 3.7, 1.0, Color("ffc52e"))
			for s in [2.0, 0.0, -2.0]: g.box(0.12, 0.5, 0.4, s, 0.27, -0.5, Color("8b8f98"))
			g.box(1.3, 1.5, 0.05, -2.4, 1.5, -0.88, Color("f5c22e")).box(1.1, 0.9, 0.06, -2.4, 1.6, -0.87, Color("f6f0e0"))
			for x in [3.3, -3.3]: g.box(0.12, 2.7, 0.12, x, 1.35, 0.9, Color("4b5160")).box(0.12, 2.7, 0.12, x, 1.35, -0.95, Color("4b5160"))
		"flag": # a stop with just a post
			g.cyl(0.05, 0.05, 2.9, 0, 1.45, 0, Color("4b5160"), 6).box(1.9, 0.62, 0.07, 0, 2.75, 0, Color("1d4f9e")).box(1.96, 0.08, 0.09, 0, 3.1, 0, Color("ffc52e")).box(0.5, 0.62, 0.06, 0, 1.75, 0, Color("f6f0e0"))
		"signal": _from_kay(g, "signal", true)
		"bench", "bin": _from_kay(g, name)
		"board": g.box(1, 1, 1, 0, 0.5, 0, W)
		"arrow":
			g.box(0.1, 0.34, 0.04, 0, -0.1, 0, CREAM).prism(0.36, 0.26, 0.04, 0, 0.19, 0, CREAM)
		"petals":
			var rng := RandomNumberGenerator.new(); rng.seed = 5
			for k in 32:
				var a := rng.randf() * TAU; var r := sqrt(rng.randf()) * 3.2; var s := rng.randf_range(0.08, 0.17); var t := rng.randf() * TAU; var o := g.v.size()
				for q in 4: g.v.append(Vector3(cos(a) * r + cos(t + q * PI / 2) * s, 0, sin(a) * r + sin(t + q * PI / 2) * s * 0.7)); g.n.append(Vector3.UP); g.c.append(Color("f4a9c8") if k % 3 else Color("e070a4"))
				for q in [0, 1, 2, 0, 2, 3]: g.i.append(o + q)
		"gym": _gym(g)
		"play": _play(g)
		"coach":
			g.box(2.8, 2.9, 20.4, 0, 1.75, 0, Color("dfe3e6")).box(2.84, 1.0, 19.6, 0, 2.1, 0, GLASS).box(2.86, 0.3, 20.44, 0, 1.25, 0, W).box(2.4, 0.3, 19, 0, 3.3, 0, Color("9ea3a9"))
			for k in 4: g.box(2.88, 2.1, 1.3, 0, 1.6, -7.5 + k * 5, Color("c3c9ce"))
		"station":
			for s in [1, -1]:
				g.box(5.5, 0.9, 120, 7.2 * s, 10.9, 0, Color("cfcac0")).box(0.4, 3.2, 120, 9.8 * s, 12.9, 0, W).box(0.3, 1.6, 118, 9.95 * s, 13.2, 0, GLASS).box(6.5, 0.35, 124, 6.8 * s, 16.4, 0, Color("eef0ec"), 0.0, 0.0)
				for k in 9: g.cyl(0.3, 0.3, 5.4, 6.4 * s, 13.8, -56 + k * 14, Color("8b8f98"), 6)
				for k in 9: g.box(4.6, 0.7, 0.8, 6.9 * s, 10.1, -56 + k * 14, Color("b9b4aa"))
			g.box(14, 0.35, 124, 0, 17.6, 0, Color("eef0ec")).box(9, 1.6, 0.4, 0, 15.6, 61, Color("7a3f9a"))
		"pigeon":
			g.ball(Vector3(0.09, 0.09, 0.16), 0, 0.13, 0, W, 7, 4).ball(Vector3(0.05, 0.06, 0.06), 0, 0.25, 0.12, Color("4d6b7a"), 6, 4).box(0.02, 0.02, 0.06, 0, 0.245, 0.19, Color("f0a63a")).box(0.1, 0.02, 0.14, 0, 0.14, -0.19, Color("55596b"))
		"wing":
			g.box(0.26, 0.015, 0.14, 0.15, 0, 0, W)
		"rain", "round", "pink", "palm":
			_tree(g, name)
	return g.done()


## A set of the painted steel machines found in Bengaluru's parks, on a rubber floor. Our own shapes.
static func _gym(g: Geo) -> void:
	var B := Color("2f6fc0"); var Y := Color("f5b81e"); var R := Color("e2452b"); var K := Color("2b2a3f")
	g.box(14, 0.08, 10, 0, 0.04, 0, Color("b5654a")).box(14.3, 0.12, 0.2, 0, 0.06, 5.05, CREAM).box(14.3, 0.12, 0.2, 0, 0.06, -5.05, CREAM).box(0.2, 0.12, 10.2, 7.05, 0.06, 0, CREAM).box(0.2, 0.12, 10.2, -7.05, 0.06, 0, CREAM)
	# pull-up bars at two heights
	for x in [-6.0, -4.4, -2.8]: g.cyl(0.06, 0.06, 2.5 if x < -4.0 else 2.0, x, 1.25 if x < -4.0 else 1.0, -3.2, B, 6)
	g.box(1.6, 0.06, 0.06, -5.2, 2.45, -3.2, Y).box(1.6, 0.06, 0.06, -3.6, 1.95, -3.2, Y)
	# air walker: a frame with two swinging foot rests
	for x in [0.2, 2.2]: g.cyl(0.07, 0.07, 1.5, x, 0.75, -3.2, Y, 6)
	g.box(2.1, 0.08, 0.08, 1.2, 1.5, -3.2, Y).box(1.2, 0.06, 0.06, 1.2, 1.25, -2.75, K)
	for s in [-1.0, 1.0]: g.box(0.07, 1.15, 0.07, 1.2 + s * 0.28, 0.9, -3.2 + s * 0.28, B, 0.0, s * 0.45).box(0.24, 0.06, 0.5, 1.2 + s * 0.28, 0.36, -3.2 + s * 0.55, K)
	# twister: three turning plates round a post
	g.cyl(0.08, 0.08, 1.5, 5.0, 0.75, -2.8, B, 6).cyl(0.36, 0.36, 0.05, 5.0, 1.3, -2.8, Y, 10)
	for k in 3: g.cyl(0.24, 0.24, 0.08, 5.0 + sin(k * 2.094) * 0.75, 0.22, -2.8 + cos(k * 2.094) * 0.75, R, 9)
	# chest press: two seats back to back
	g.cyl(0.09, 0.09, 2.0, -4.2, 1.0, 2.2, Y, 6)
	for s in [-1.0, 1.0]:
		g.box(0.45, 0.07, 0.42, -4.2 + s * 0.75, 0.55, 2.2, B).box(0.07, 0.6, 0.42, -4.2 + s * 0.5, 0.95, 2.2, B).box(0.07, 0.5, 0.07, -4.2 + s * 0.75, 0.3, 2.2, K)
		for z in [-0.42, 0.42]: g.box(1.0, 0.06, 0.06, -4.2 + s * 0.6, 1.65, 2.2 + z, R).box(0.06, 0.6, 0.06, -4.2 + s * 1.1, 1.35, 2.2 + z, R)
	# leg press and exercise cycle
	g.cyl(0.08, 0.08, 1.3, 0.2, 0.65, 2.2, B, 6).box(0.45, 0.07, 0.45, -0.7, 0.55, 2.2, Y).box(0.07, 0.6, 0.45, -0.95, 0.9, 2.2, Y).box(0.07, 0.4, 0.5, 0.1, 0.6, 2.2, K).box(0.8, 0.06, 0.06, -0.3, 0.4, 2.2, B)
	g.box(0.08, 0.9, 0.08, 4.0, 0.45, 2.4, R).box(0.35, 0.08, 0.28, 4.0, 0.92, 2.4, K).box(0.08, 1.15, 0.08, 4.75, 0.58, 2.4, R).box(0.06, 0.06, 0.6, 4.75, 1.15, 2.4, K).box(0.8, 0.08, 0.08, 4.4, 0.35, 2.4, R).cyl(0.22, 0.22, 0.06, 4.5, 0.42, 2.4, Y, 10, Basis(Vector3.RIGHT, PI / 2))


static func _play(g: Geo) -> void:
	var B := Color("2f6fc0"); var Y := Color("f5b81e"); var R := Color("e2452b"); var S := Color("d9b98a")
	g.box(10, 0.06, 8, 0, 0.03, 0, S)
	# slide
	for q in [[-3.6, -1.6], [-2.6, -1.6], [-3.6, -0.6], [-2.6, -0.6]]: g.cyl(0.06, 0.06, 2.3, q[0], 1.15, q[1], B, 6)
	g.box(1.1, 0.08, 1.1, -3.1, 1.5, -1.1, Y).prism(1.5, 0.6, 1.4, -3.1, 2.55, -1.1, R).box(0.7, 0.07, 2.9, -3.1, 0.82, 0.85, Y, 0.0, 0.5)
	for s in [-0.37, 0.37]: g.box(0.06, 0.22, 2.9, -3.1 + s, 0.92, 0.85, R, 0.0, 0.5)
	for k in 5: g.box(0.7, 0.05, 0.05, -3.1, 0.3 + k * 0.28, -2.15 + k * 0.1, B)
	# swings
	for x in [0.6, 4.0]:
		for s in [-1.0, 1.0]: g.cyl(0.06, 0.06, 2.6, x, 1.2, s * 0.55, R, 6, Basis(Vector3.RIGHT, -s * 0.45))
	g.box(3.6, 0.08, 0.08, 2.3, 2.38, 0, R)
	for x in [1.6, 3.0]:
		for s in [-0.2, 0.2]: g.box(0.025, 1.8, 0.025, x + s, 1.48, 0, Color("3a3850"))
		g.box(0.5, 0.05, 0.22, x, 0.56, 0, Y)


## Trees carry their sway in vertex alpha: nothing at the trunk, most at the leaf tips.
static func _tree(g: Geo, name: String) -> void:
	var bark := Color(0.40, 0.29, 0.24, 0.0)
	if name == "palm":
		for k in 4: g.cyl(0.2 - k * 0.02, 0.18 - k * 0.02, 2.1, 0.06 * k * k, 1.05 + k * 2.05, 0, Color(0.50, 0.43, 0.36, 0.05 * k), 6)
		for k in 9:
			var a := TAU * k / 9.0
			var t := Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, -0.15 + 0.35 * (k % 3)), Vector3(0.55, 8.3, 0))
			for q in 3:
				var m := PrismMesh.new(); m.size = Vector3(0.95 - q * 0.22, 1.35, 0.06)
				var p := Transform3D(Basis(Vector3.RIGHT, PI / 2 + 0.3 + q * 0.42), Vector3(0, 0.1 - 0.28 * q * q, 0.75 + q * 1.05))
				g.add(m, Color(0.34 + q * 0.03, 0.55 + q * 0.03, 0.25, 0.4 + q * 0.3), t * p)
		for k in 4: g.ball(Vector3(0.18, 0.2, 0.18), 0.55 + cos(k * 1.57) * 0.28, 8.0, sin(k * 1.57) * 0.28, Color(0.55, 0.62, 0.25, 0.3), 6, 3)
		return
	if name == "pink": _trumpet(g, bark); return
	var leaf := Color("4f8f3c")
	var dark := Color("37702f")
	var wide := name == "rain"
	g.cyl(0.42 if wide else 0.24, 0.24 if wide else 0.15, 4.2 if wide else 3.0, 0, 2.1 if wide else 1.5, 0, bark, 7)
	var limbs := 5 if wide else 3
	for k in limbs:
		var a := TAU * k / limbs + 0.4
		var b := Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, 0.85 if wide else 0.5)
		g.cyl(0.16, 0.07, 3.4 if wide else 1.8, sin(a) * 1.2 * (1.0 if wide else 0.4), 5.0 if wide else 3.5, cos(a) * 1.2 * (1.0 if wide else 0.4), bark, 5, b)
	var rng := RandomNumberGenerator.new(); rng.seed = hash(name)
	var blobs := 10 if wide else 7
	for k in blobs:
		var a := k * 2.4
		var r := sqrt(float(k) / blobs) * (4.2 if wide else 1.7)
		var y := (6.9 - r * 0.24 if wide else 5.0 - r * 0.55) + rng.randf_range(-0.3, 0.5)
		var s := rng.randf_range(1.5, 2.1) if wide else rng.randf_range(1.05, 1.5)
		var col := dark.lerp(leaf, rng.randf_range(0.3, 1.0)); col.a = 0.55
		var o := g.v.size()
		g.ball(Vector3(s, s * (0.55 if wide else 0.8), s), cos(a) * r, y, sin(a) * r, col, 7, 3)
		# broken outline, and shade gathered underneath
		for q in range(o, g.v.size()):
			var p := g.v[q]
			var h := sin(p.x * 12.9 + p.y * 7.3 + p.z * 5.1) * 0.22
			g.v[q] = p + g.n[q] * h
			var u := clampf(0.5 + g.n[q].y * 0.5, 0.0, 1.0)
			g.c[q] = Color(lerpf(dark.r * 0.62, leaf.r * 1.12, u), lerpf(dark.g * 0.62, leaf.g * 1.12, u), lerpf(dark.b * 0.7, leaf.b * 1.05, u), 0.3 + 0.5 * u)


## Tabebuia rosea, the pink trumpet tree: a tall bare trunk, then flowers and hardly a leaf, in loose uneven clouds.
static func _trumpet(g: Geo, bark: Color) -> void:
	g.cyl(0.2, 0.13, 3.2, 0, 1.6, 0, bark, 6)
	for k in 4:
		var a := TAU * k / 4.0 + 0.5
		g.cyl(0.1, 0.04, 2.7, sin(a) * 0.75, 4.2, cos(a) * 0.75, bark, 5, Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, 0.55))
	var rng := RandomNumberGenerator.new(); rng.seed = 21
	var pale := Color("ffc4dc"); var mid := Color("f08dba"); var deep := Color("c9568f")
	for k in 9:
		var a := k * 2.4; var r := sqrt(float(k) / 9.0) * 2.5; var s := rng.randf_range(0.95, 1.45); var o := g.v.size()
		g.ball(Vector3(s * 1.1, s * 0.75, s * 1.1), cos(a) * r, 6.3 - r * 0.62 + rng.randf_range(-0.35, 0.5), sin(a) * r, mid, 6, 2)
		for q in range(o, g.v.size()):
			var p := g.v[q]; g.v[q] = p + g.n[q] * sin(p.x * 11.3 + p.y * 8.1 + p.z * 6.7) * 0.24
			var u := clampf(0.5 + g.n[q].y * 0.55 + sin(p.x * 23.0 + p.z * 19.0) * 0.16, 0.0, 1.0); var c := deep.lerp(mid, u * 2.0) if u < 0.5 else mid.lerp(pale, u * 2.0 - 1.0)
			g.c[q] = Color(c.r, c.g, c.b, 0.3 + 0.5 * u)
