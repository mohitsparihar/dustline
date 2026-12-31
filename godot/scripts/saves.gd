extends RefCounted
## Settings and records. Times and drift scores belong to a handling mode.

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Easy = preload("res://scripts/sim/easy.gd")

var path := "user://dustline.json"
var d := {}


static func defaults() -> Dictionary:
	var z := []
	z.resize(Data.cars().size()); z.fill(0)
	return {"car": 0, "paint": z.duplicate(), "setup": z.duplicate(), "assist": 5, "tilt": true, "tiltSens": 5, "tiltDead": 2, "tiltSmooth": 4, "tiltCentre": 0.0,
		"wheelSens": 5, "steerBy": "", "steerHelp": 6, "autoGas": false, "pedal": 7, "analog": true, "view": 0, "buzz": true, "buzzAmt": 6, "sound": true, "music": true, "ghost": true, "chase": "best",
		"keyHelp": true, "fill": true, "quality": 1, "look": 1, "plus": true, "points": true, "dev": false, "tele": false, "labSurface": "tarmac",
		"handling": "medium", "page": "india", "books": {}, "touched": 0, "more": {}}


func load_from(p := "user://dustline.json", phone := false) -> void:
	path = p
	d = defaults()
	if FileAccess.file_exists(path):
		var got = JSON.parse_string(FileAccess.get_file_as_string(path))
		if got is Dictionary:
			for k in got:
				if d.has(k):
					if d[k] is int and got[k] is float:
						d[k] = int(got[k])
					elif d[k] is Array and got[k] is Array:
						for i in mini(d[k].size(), got[k].size()):
							d[k][i] = int(got[k][i])
					elif typeof(d[k]) == typeof(got[k]):
						d[k] = got[k]
	elif phone:
		# Somebody opening the game for the first time on a phone starts with the thumb and Medium.
		d.steerBy = "thumb"; d.tilt = false; d.autoGas = false; d.handling = "medium"
	d.steerBy = Easy.way_of(d)
	d.handling = canon(d.handling)
	_migrate_books()
	_migrate_ghosts()


func store() -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify(d))


static func canon(mode: String) -> String:
	return Data.canon(mode)


## Records key: enhanced driving keeps its own book.
static func book_id(mode: String, plus: bool) -> String:
	mode = canon(mode)
	return mode + "+" if plus else mode


func _migrate_books() -> void:
	var books: Dictionary = d.books
	var moved := {}
	for key in books.keys().duplicate():
		var plus: bool = str(key).ends_with("+")
		var src: String = str(key).trim_suffix("+")
		var dest: String = canon(src) + ("+" if plus else "")
		if dest == key:
			continue
		var from: Dictionary = books[key]
		if not moved.has(dest):
			moved[dest] = books.get(dest, {"best": {}, "drift": {}})
		var into: Dictionary = moved[dest]
		for id in from.get("best", {}):
			var rec = from.best[id]
			if not into.best.has(id) or float(rec.t) < float(into.best[id].t):
				into.best[id] = rec
		for id in from.get("drift", {}):
			into.drift[id] = maxf(float(into.drift.get(id, 0)), float(from.drift[id]))
		books.erase(key)
	for dest in moved:
		books[dest] = moved[dest]
	d.books = books


func now_book() -> Dictionary:
	return book(book_id(d.handling, d.plus))


func book(mode: String) -> Dictionary:
	var plus := mode.ends_with("+")
	mode = canon(mode.trim_suffix("+")) + ("+" if plus else "")
	if not d.books.has(mode):
		d.books[mode] = {"best": {}, "drift": {}}
	return d.books[mode]


func car_now() -> int:
	return d.car if d.car >= 0 and d.car < Sim.car_count(d.handling) else 0


func new_here() -> bool:
	for b in d.books.values():
		if not b.best.is_empty():
			return false
	return true


static func stamp_times(s: Dictionary, mode: String) -> Array:
	var pace: float = Data.presets()[mode].pace
	var out := []
	for i in 3:
		out.append(roundi(s.times[i] * pace * (1.0 if i > 0 else Data.all().home[int(s.level)])))
	return out


static func drift_targets(s: Dictionary, mode: String) -> Array:
	var P: Dictionary = Data.presets()[mode]
	var base: String = s.id.split("~")[0]
	if P.has("goals") and P.goals.has(base):
		return P.goals[base]
	var k: float = P.drift
	return s.drift.map(func(n): return n * k)


# Ghost traces are kept in their own files so the settings file stays small.
func _gpath(mode: String, id: String) -> String:
	var plus := mode.ends_with("+")
	mode = canon(mode.trim_suffix("+")) + ("+" if plus else "")
	return "%s.%s.%s.ghost" % [path.get_basename(), mode, id]


func _migrate_ghosts() -> void:
	var dir := DirAccess.open(path.get_base_dir())
	if dir == null:
		return
	var prefix: String = path.get_file().get_basename() + "."
	dir.list_dir_begin()
	var name := dir.get_next()
	while name != "":
		if name.begins_with(prefix) and name.ends_with(".ghost"):
			var mid: String = name.substr(prefix.length(), name.length() - prefix.length() - 6)
			var dot := mid.rfind(".")
			if dot > 0:
				var old_mode: String = mid.substr(0, dot)
				var id: String = mid.substr(dot + 1)
				var plus := old_mode.ends_with("+")
				var src: String = old_mode.trim_suffix("+")
				var dest: String = canon(src) + ("+" if plus else "")
				if dest != old_mode:
					var from := path.get_base_dir().path_join(name)
					var to := _gpath(dest, id)
					if not FileAccess.file_exists(to):
						DirAccess.rename_absolute(from, to)
					else:
						DirAccess.remove_absolute(from)
		name = dir.get_next()


func save_ghost(mode: String, id: String, g: PackedFloat32Array) -> void:
	var f := FileAccess.open_compressed(_gpath(mode, id), FileAccess.WRITE, FileAccess.COMPRESSION_ZSTD)
	if f:
		f.store_var(g)


func load_ghost(mode: String, id: String) -> PackedFloat32Array:
	var f := FileAccess.open_compressed(_gpath(mode, id), FileAccess.READ, FileAccess.COMPRESSION_ZSTD)
	if f:
		var g = f.get_var()
		if g is PackedFloat32Array:
			return g
	return PackedFloat32Array()
