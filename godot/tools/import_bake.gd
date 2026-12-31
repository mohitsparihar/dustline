extends SceneTree
## Converts tools/bake output into compact Godot data under res://assets.
## BAKE=/tmp/bake godot --headless -s tools/import_bake.gd -- [ids...]

var src := OS.get_environment("BAKE")
var bin: PackedByteArray
var meta: Dictionary


func _initialize() -> void:
	var names := Array(OS.get_cmdline_user_args())
	if names.is_empty():
		names = Array(FileAccess.get_file_as_string(src + "/list.txt").split(" ", false))
	if FileAccess.file_exists(src + "/game.json"):
		DirAccess.copy_absolute(src + "/game.json", ProjectSettings.globalize_path("res://assets/data/game.json"))
	for name in names:
		meta = JSON.parse_string(FileAccess.get_file_as_string("%s/%s.json" % [src, name]))
		bin = FileAccess.get_file_as_bytes("%s/%s.bin" % [src, name])
		if meta.kind == "car":
			_car(name)
		else:
			_world(name)
	quit()


func _bytes(r: Array) -> PackedByteArray:
	return bin.slice(int(r[0]), int(r[0]) + int(r[1]))


func _f32(r: Array) -> PackedFloat32Array:
	return _bytes(r).to_float32_array()


func _f64(r: Array) -> PackedFloat64Array:
	return _bytes(r).to_float64_array()


func _surface(i: int) -> Dictionary:
	var g: Dictionary = meta.geos[i]
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = _v3(_f32(g.p))
	if g.has("nrm"):
		arr[Mesh.ARRAY_NORMAL] = _v3(_f32(g.nrm))
	if g.has("c"):
		var b := _bytes(g.c)
		var cols := PackedColorArray()
		cols.resize(b.size() / 4)
		for k in cols.size():
			cols[k] = Color8(b[k * 4], b[k * 4 + 1], b[k * 4 + 2], b[k * 4 + 3])
		arr[Mesh.ARRAY_COLOR] = cols
	if g.has("uv"):
		var f := _f32(g.uv)
		var uv := PackedVector2Array()
		uv.resize(f.size() / 2)
		for k in uv.size():
			uv[k] = Vector2(f[k * 2], f[k * 2 + 1])
		arr[Mesh.ARRAY_TEX_UV] = uv
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m.get("_surfaces")[0]


func _v3(f: PackedFloat32Array) -> PackedVector3Array:
	var out := PackedVector3Array()
	out.resize(f.size() / 3)
	for i in out.size():
		out[i] = Vector3(f[i * 3], f[i * 3 + 1], f[i * 3 + 2])
	return out


func _xf(a: Array) -> Transform3D:
	return Transform3D(Basis(Vector3(a[0], a[3], a[6]), Vector3(a[1], a[4], a[7]), Vector3(a[2], a[5], a[8])), Vector3(a[9], a[10], a[11]))


func _save(path: String, v) -> int:
	var raw := var_to_bytes(v)
	var z := raw.compress(FileAccess.COMPRESSION_ZSTD)
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_32(raw.size())
	f.store_buffer(z)
	return z.size()


func _geos() -> Array:
	var out := []
	for i in meta.geos.size():
		out.append(_surface(i))
	return out


func _car(name: String) -> void:
	var d := {"geos": _geos(), "body": int(meta.body), "hull": int(meta.hull), "wheel": int(meta.wheel), "plate": int(meta.plate), "mid": meta.mid,
		"tex": FileAccess.get_file_as_bytes("%s/%s_%d.png" % [src, name, int(meta.plateTex)]),
		"plates": meta.plates.map(_xf), "wheels": meta.wheels.map(func(w): return Vector3(w[0], w[1], w[2]))}
	print(name, " ", _save("res://assets/cars/%s.dlc" % name, d))


func _world(name: String) -> void:
	var t: Dictionary = meta.track
	var track := {}
	for k in ["n", "nx", "nz"]:
		track[k] = int(t[k])
	for k in ["w", "blend0", "blend", "length", "start", "finish", "minX", "minZ", "cell"]:
		track[k] = float(t[k])
	for k in ["x", "y", "z", "a", "k", "solids"]:
		track[k] = _f64(t[k])
	track.flags = _bytes(t.flags)
	track.far = _f32(t.far)
	track.names = t.names
	track.notes = t.notes
	if meta.pace is String:
		var old = load("res://scripts/sim/pack.gd").read("res://assets/stages/%s.dlt" % name)
		track.pace = old.pace
		assert(old.solids == track.solids, "collisions changed")
	elif meta.pace != null:
		track.pace = {"g": _f32(meta.pace.g), "rate": meta.pace.rate, "splits": meta.pace.splits}
	var ts := 0 if meta.pace is String else _save("res://assets/stages/%s.dlt" % name, track)

	var items := []
	var texs := {}
	for it in meta.items:
		if it.has("lines"):
			items.append({"lines": _v3(_f32(it.lines)), "color": Color(it.color), "opacity": it.opacity})
			continue
		var o := {"g": int(it.g), "cast": it.cast, "far": float(it.far)}
		if it.has("inst"):
			o.inst = _f32(it.inst)
			o.count = int(it.count)
		if it.has("xf"):
			o.xf = _xf(it.xf)
		if it.has("norecv"):
			o.norecv = true
		if it.has("kind"):
			o.kind = it.kind
		if it.has("spin"):
			o.spin = int(it.spin)
		if it.has("color"):
			o.color = Color(it.color)
		if it.has("tex"):
			var ti := int(it.tex)
			o.tex = ti
			o.two = it.two
			texs[ti] = FileAccess.get_file_as_bytes("%s/%s_%d.webp" % [src, name, ti])
		items.append(o)
	var ws := _save("res://assets/stages/%s.dlw" % name, {"geos": _geos(), "items": items, "texs": texs})
	var es := 0
	if FileAccess.file_exists("%s/%s.e.json" % [src, name]):
		meta = JSON.parse_string(FileAccess.get_file_as_string("%s/%s.e.json" % [src, name]))
		bin = FileAccess.get_file_as_bytes("%s/%s.e.bin" % [src, name])
		var swap := {}
		for k in meta.swap:
			var m: Dictionary = meta.swap[k]
			swap[int(k)] = {"kind": m.kind, "near": int(m.near), "far": int(m.far)}
		var grass := []
		for k in meta.grass:
			grass.append({"g": int(k.g), "far": float(k.far), "chunks": k.chunks.map(func(c): return _f32(c))})
		es = _save("res://assets/stages/%s.dle" % name, {"geos": _geos(), "swap": swap, "look": meta.look, "w": float(meta.w), "grass": grass})
	print("%s track %d KB, scenery %d KB, extra %d KB" % [name, ts / 1024, ws / 1024, es / 1024])
