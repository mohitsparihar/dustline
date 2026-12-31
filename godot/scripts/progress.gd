extends RefCounted
## Cloud progress for signed-in players. Godot books stay Easy, Medium and Hard, classic and enhanced apart.

const Pack = preload("res://scripts/net_pack.gd")
const Saves = preload("res://scripts/saves.gd")
const Data = preload("res://scripts/sim/data.gd")

const BOOKS := ["easy", "medium", "hard", "easy+", "medium+", "hard+"]
const FROM_OLD := {"arcade": "easy", "flow": "easy", "fusion": "medium", "rally": "medium", "flair": "medium", "drift": "hard", "pro": "hard", "legacy": "hard"}
const LOT := 6

var game
var net
var note := ""
var busy := false
var again := false
var odd := {}


func cloud_mode(book: String) -> String:
	return book.trim_suffix("+") + "plus" if book.ends_with("+") else book


func book_of(mode: String) -> String:
	if mode.ends_with("plus"):
		return mode.trim_suffix("plus") + "+"
	if BOOKS.has(mode):
		return mode
	return FROM_OLD.get(mode, Data.canon(mode))


func ranks() -> Dictionary:
	var o := {}
	for m in BOOKS:
		var b: Dictionary = game.saves.book(m)
		var cloud := cloud_mode(m)
		for id in b.get("best", {}):
			var r = b.best[id]
			if r and float(r.t) > 0:
				o["best.%s.%s" % [cloud, id]] = -float(r.t)
		for id in b.get("drift", {}):
			if float(b.drift[id]) > 0:
				o["drift.%s.%s" % [cloud, id]] = float(b.drift[id])
	o.garage = float(game.save.get("touched", 1))
	return o


func read_piece(name: String):
	var p: PackedStringArray = name.split(".")
	if name == "garage":
		return {"at": game.save.get("touched", 1), "car": game.save.car, "paint": game.save.paint, "setup": game.save.setup, "more": game.save.get("more", {}), "handling": game.save.handling}
	var b: Dictionary = game.saves.book(book_of(p[1]))
	if p[0] == "drift":
		return {"points": int(b.drift.get(p[2], 0))}
	var rec: Dictionary = b.best.get(p[2], {})
	var g: PackedFloat32Array = game.saves.load_ghost(book_of(p[1]), p[2])
	return {"t": rec.get("t", 0), "car": rec.get("car", 0), "tune": rec.get("tune", 0), "splits": rec.get("splits", []), "g": Pack.pack_ghost(g) if g.size() else null}


func write_piece(name: String, d: Dictionary) -> bool:
	var p: PackedStringArray = name.split(".")
	if name == "garage":
		if float(d.at) <= float(game.save.get("touched", 1)):
			return false
		game.save.touched = d.at
		game.save.car = int(d.car)
		if d.paint is Array:
			for i in mini(game.save.paint.size(), d.paint.size()):
				game.save.paint[i] = int(d.paint[i])
		if d.setup is Array:
			for i in mini(game.save.setup.size(), d.setup.size()):
				game.save.setup[i] = int(d.setup[i])
		if d.get("more") is Dictionary:
			game.save.more = d.more
		game.save.handling = Data.canon(str(d.get("handling", game.save.handling)))
		return true
	if p.size() < 3:
		return false
	var book_id := book_of(p[1])
	var b: Dictionary = game.saves.book(book_id)
	if p[0] == "drift":
		if not (float(d.points) > float(b.drift.get(p[2], 0))):
			return false
		b.drift[p[2]] = int(d.points)
		return true
	if p[0] != "best":
		return false
	if b.best.has(p[2]) and float(b.best[p[2]].t) <= float(d.t):
		return false
	b.best[p[2]] = {"t": d.t, "car": d.car, "tune": d.get("tune", 0), "preset": book_id.trim_suffix("+"), "splits": d.get("splits", [])}
	if d.get("g"):
		game.saves.save_ghost(book_id, p[2], Pack.unpack_ghost(str(d.g)))
	return true


func wipe() -> void:
	game.save.best = {}
	game.save.drift = {}
	game.save.books = {}
	game.save.erase("touched")
	var dir := DirAccess.open(game.saves.path.get_base_dir())
	if dir:
		var prefix: String = game.saves.path.get_file().get_basename() + "."
		dir.list_dir_begin()
		var n := dir.get_next()
		while n != "":
			if n.begins_with(prefix) and n.ends_with(".ghost"):
				DirAccess.remove_absolute(game.saves.path.get_base_dir().path_join(n))
			n = dir.get_next()
	game.saves.store()


func run() -> bool:
	if not net.signed():
		return false
	if busy:
		again = true
		return false
	busy = true
	var ok := await _round()
	busy = false
	return ok


func _round() -> bool:
	note = ""
	while true:
		again = false
		var who: String = str(net.me.id)
		var kept: Dictionary = await net.ask("kept")
		if not kept.ok:
			note = str(kept.code)
			return false
		var far: Dictionary = kept.body.get("pieces", {})
		var here := ranks()
		var need: Array = far.keys().filter(func(k): return not (here.get(k, -INF) >= float(far[k])))
		var got: Array = []
		for i in range(0, need.size(), LOT):
			var lot: Array = need.slice(i, mini(i + LOT, need.size()))
			var fetched: Dictionary = await net.ask("fetch", {"pieces": lot})
			if str(net.me.get("id", "")) != who:
				return false
			if not fetched.ok:
				note = str(fetched.code)
				return false
			for k in fetched.body.get("pieces", {}):
				if write_piece(k, fetched.body.pieces[k]):
					got.append(k)
		if got.size():
			game.saves.store()
			game.cloud_changed(got)
		here = ranks()
		var send: Array = here.keys().filter(func(k): return not (float(far.get(k, -INF)) >= float(here[k])) and not odd.has(k + str(here[k])))
		for i in range(0, send.size(), LOT):
			if str(net.me.get("id", "")) != who:
				return false
			var lot: Array = send.slice(i, mini(i + LOT, send.size()))
			var now := ranks()
			var pieces := {}
			for k in lot:
				if now.has(k):
					pieces[k] = read_piece(k)
			var put: Dictionary = await net.ask("keep", {"pieces": pieces})
			if not put.ok:
				note = str(put.code)
				return false
			var took: Array = put.body.get("took", [])
			for k in lot:
				if not took.has(k):
					odd[k + str(here.get(k, 0))] = true
		if not again:
			break
	return true
