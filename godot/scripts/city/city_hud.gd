extends "res://scripts/ui/hud.gd"
## What is on screen in the city: the little map, where you are, and the controls for paws or wheels.

var say := ""
var say_t := 0.0
var line := ""          # what you are doing now
var tip := ""           # what the action button would do
var bits: Array = []    # [symbol, text]
var way := NAN          # which way the goal lies, on screen
var way_text := ""
var mini: Control
var facing := ""         # north, south-east...
var height := 0          # metres above the sea
var limit := 0
var ahead: Array = []    # [[street, metres, side]]
var close := ""
var _enter := ""
var _enter_t := 0.0
var _stick_id := -1
var _stick_at := Vector2.ZERO
var _stick := Vector2.ZERO
var _look := {}


func dogging() -> bool:
	return game.mode == "dog"


func map_rect() -> Rect2:
	var s := clampf(size.y * 0.3, 124.0, 232.0)
	return Rect2(M, 14, s, s)


func map_button() -> Rect2:
	return Rect2(size.x - M - 48 - 84, 12, 76, 48)


func swap_button() -> Rect2:
	return Rect2(size.x - M - 124, 68, 124, 46)


func reset_rect() -> Rect2:
	return Rect2(size.x - M - 72, 122, 72, 42) if not dogging() else Rect2(-99, -99, 1, 1)


func paws() -> Dictionary:
	var k := clampf(size.y / 420.0, 0.8, 1.15); var r := 84.0 * k; var x := size.x - M; var y := size.y - B
	return {"act": Rect2(x - r * 1.15, y - r * 1.15, r * 1.15, r * 1.15), "jump": Rect2(x - r * 2.25, y - r * 0.95, r * 0.95, r * 0.95), "bark": Rect2(x - r, y - r * 2.25, r * 0.95, r * 0.95), "sniff": Rect2(x - r * 2.1, y - r * 2.0, r * 0.9, r * 0.9)}


func _process(_dt: float) -> void:
	if mini:
		var r := map_rect(); mini.position = r.position; mini.size = r.size


## A new part of town.
func enter(name_: String) -> void:
	_enter = name_; _enter_t = 4.0


func tick(dt: float) -> void:
	say_t -= dt; _enter_t -= dt
	super.tick(dt)


func _down(id: int, p: Vector2) -> void:
	if pause_rect().has_point(p): game.audio.click(); game.pause(); return
	if map_rect().has_point(p) or map_button().has_point(p): game.audio.click(); game.open_map(); return
	if swap_button().has_point(p): game.audio.click(); game.swap(); return
	if not dogging():
		if reset_rect().has_point(p): game.audio.click(); game.recover()
		elif steer_zone().has_point(p): ctl.wheel_down(id, p, wheel_rect().get_center(), steer_zone().get_center().x)
		else: ctl.pedal_down(id, p, pedal_rects())
		return
	if not keys_mode:
		for k in paws():
			if paws()[k].grow(6).has_point(p): game.paw(k); return
		if p.x < size.x * 0.42 and p.y > size.y * 0.3:
			_stick_id = id; _stick_at = p; _stick = Vector2.ZERO; return
	_look[id] = p


func _move(id: int, p: Vector2) -> void:
	if not dogging(): super._move(id, p); return
	if id == _stick_id:
		_stick = ((p - _stick_at) / 58.0).limit_length(1.0)
		game.walk.stick = Vector2(_stick.x, -_stick.y); game.walk.hurry = _stick.length() > 0.86
	elif _look.has(id):
		game.walk.turn_camera(p - _look[id]); _look[id] = p


func let_go(id: int) -> void:
	_look.erase(id)
	if id == _stick_id: _stick_id = -1; _stick = Vector2.ZERO; game.walk.stick = Vector2.ZERO; game.walk.hurry = false


func _input(e: InputEvent) -> void:
	if (e is InputEventScreenTouch and not e.pressed): let_go(e.index)
	elif e is InputEventMouseButton and not e.pressed: let_go(100)
	super._input(e)


func _draw() -> void:
	var W := size.x; var H := size.y; var white := Color.WHITE
	var mr := map_rect()
	# where you are, under the map
	if place != "": _where(mr)
	var bx := mr.end.x + 12
	if line != "": _tag(Vector2(bx, 14), line, UI.SUN, UI.INK, 1.0, 12, 6)
	for k in bits.size():
		var b: Array = bits[k]; var y := 54.0 + k * 30.0
		_symbol(Vector2(bx + 12, y + 12), b[0]); _t(UI.bold, bx + 30, y + 4, b[1], 17, white, 7, true)
	if not is_nan(way):
		draw_set_transform(Vector2(W / 2, 46), way, Vector2.ONE * 0.86)
		var a := PackedVector2Array([Vector2(0, -24), Vector2(20, 14), Vector2(0, 5), Vector2(-20, 14)])
		draw_colored_polygon(a, UI.SUN); a.append(a[0]); draw_polyline(a, UI.INK, 4.5, true)
		draw_set_transform(Vector2.ZERO)
		_c(UI.bold, W / 2, 72, way_text, 16, white, 7, true)
	# buttons
	var pr := pause_rect(); _box(pr, UI.INK)
	draw_rect(Rect2(pr.position + Vector2(16, 15), Vector2(5, 18)), white); draw_rect(Rect2(pr.position + Vector2(27, 15), Vector2(5, 18)), white)
	var mb := map_button(); _box(mb, UI.INK); _c(UI.bold, mb.get_center().x, mb.get_center().y - 8, "Map", 17, white)
	var sb := swap_button(); _box(sb, UI.ROAD); _c(UI.bold, sb.get_center().x, sb.get_center().y - 8, "Take the car" if dogging() else "Be the dog", 16, white)
	if not dogging():
		var rr := reset_rect(); _box(rr, Color(UI.INK, 0.75)); _c(UI.bold, rr.get_center().x, rr.get_center().y - 7, "Reset", 15, white)
		draw_set_transform(Vector2(-140, 0)); _speedo(); draw_set_transform(Vector2.ZERO)
	if _enter_t > 0.0 and say_t <= 0.0 and sheet_free():
		var a := clampf(minf(_enter_t * 2.0, (4.0 - _enter_t) * 4.0), 0.0, 1.0); var fs := 46 if H > 560 else 30; var y := H * 0.17 if H > 560 else H * 0.24
		_c(UI.bold, W / 2, y - 20, "You are now in", 16, Color(white, a), 7); _c(UI.big, W / 2, y, _enter, fs, Color(UI.SUN, a), 10, true)
	if say_t > 0.0 and say != "":
		# Long lines shrink to fit between the map and the buttons on a phone.
		var fs := 32.0 if W > 900 else 24.0; fs *= minf(1.0, (W - 2.0 * (mr.end.x + 40.0)) / maxf(1.0, _w(UI.big, say, int(fs))))
		_c(UI.big, W / 2, H * (0.24 if H > 560 else 0.34), say, int(maxf(fs, 15.0)), Color(white, clampf(say_t * 3.0, 0, 1)), 9, true)
	for h in game.walk.hearts:
		if game.cam.is_position_behind(h[0] + Vector3(0, game.city.land(h[0].x, h[0].z), 0)): continue
		_heart(game.cam.unproject_position(h[0] + Vector3(0, game.city.land(h[0].x, h[0].z), 0)), 11.0 * clampf(h[1] * 2.5, 0.0, 1.0))
	if keys_mode:
		if tip != "" and dogging(): _prompt("E", tip)
		if fade.help > 0.0: _keyhelp()
	elif dogging(): _paws()
	else: _touch()


func sheet_free() -> bool:
	return is_nan(way) or size.y > 560.0


## The card under the little map: which part of town, which street, which way you face, what comes next.
func _where(mr: Rect2) -> void:
	var tall := size.y > 560.0; var rows := []
	rows.append([note_sub, 17 if tall else 14, Color.WHITE, UI.bold])
	rows.append(["Facing %s  ·  %d m above sea" % [facing, height] + ("  ·  limit %d" % limit if limit > 0 else ""), 14 if tall else 12, UI.SUN, UI.bold])
	if tall:
		for a in ahead: rows.append([("%s: %s, %s" % [{"left": "Next left", "right": "Next right", "both sides": "Next crossing", "ahead": "Carries on as"}[a[2]], a[0], game.far_text(a[1])]), 14, Color(1, 1, 1, 0.95), UI.body])
		if close != "": rows.append(["Near " + close, 14, Color(1, 1, 1, 0.95), UI.body])
	var fs := 30 if tall else 22; var w := maxf(mr.size.x, _w(UI.big, place, fs) + 22.0); var h := fs + 14.0
	for r in rows: if r[0] != "": w = maxf(w, _w(r[3], r[0], r[1]) + 22.0); h += r[1] + 6.0
	w = minf(w, size.x * 0.42); var y := mr.end.y + 5.0
	_box(Rect2(mr.position.x, y, w, h), Color(UI.INK, 0.86)); _t(UI.big, mr.position.x + 11, y + 6, place, fs, Color.WHITE); y += fs + 9.0
	for r in rows:
		if r[0] == "": continue
		var t: String = r[0]
		if _w(r[3], t, r[1]) > w - 18.0:
			while t.length() > 4 and _w(r[3], t + "…", r[1]) > w - 18.0: t = t.left(-1)
			t += "…"
		_t(r[3], mr.position.x + 11, y, t, r[1], r[2]); y += r[1] + 6.0


func _prompt(k: String, t: String) -> void:
	var w := _w(UI.bold, t, 18) + 62.0; var r := Rect2(size.x / 2 - w / 2, size.y - 118, w, 44)
	_box(r, UI.INK, 22); _box(Rect2(r.position + Vector2(8, 7), Vector2(30, 30)), UI.SUN, 15)
	_c(UI.bold, r.position.x + 23, r.position.y + 14, k, 17, UI.INK); _t(UI.bold, r.position.x + 47, r.position.y + 14, t, 18, Color.WHITE)


func _paws() -> void:
	var P := paws()
	for k in P:
		var r: Rect2 = P[k]; var hot: bool = k == "act" and tip != ""; var c := r.get_center(); var rad := r.size.x / 2
		if k == "act" and tip == "": continue
		draw_circle(c, rad, UI.SUN if hot else Color(UI.INK, 0.5), true, -1, true); draw_circle(c, rad, UI.INK if hot else Color(1, 1, 1, 0.8), false, 2.5, true)
		_c(UI.bold, c.x, c.y - 8, {"act": {"Say hello": "Hello", "Beg for a biscuit": "Beg", "Get in the car": "Get in"}.get(tip, tip), "jump": "Jump", "bark": "Bark", "sniff": "Sniff"}[k], 15 if k == "act" else 16, UI.INK if hot else Color.WHITE, 0 if hot else 5)
	var s := _stick_at if _stick_id >= 0 else Vector2(M + 78, size.y - B - 78)
	draw_circle(s, 62, Color(UI.INK, 0.28), true, -1, true); draw_circle(s, 62, Color(1, 1, 1, 0.7), false, 2.5, true)
	draw_circle(s + _stick * 46.0, 29, UI.SUN if _stick_id >= 0 else Color(UI.SHEET, 0.85), true, -1, true); draw_circle(s + _stick * 46.0, 29, UI.INK, false, 3, true)


func _heart(p: Vector2, r: float) -> void:
	for q in [[r + 2.5, UI.INK], [r, UI.ROAD]]:
		var k: float = q[0]
		draw_circle(p + Vector2(-k * 0.46, 0), k * 0.58, q[1], true, -1, true); draw_circle(p + Vector2(k * 0.46, 0), k * 0.58, q[1], true, -1, true)
		draw_colored_polygon(PackedVector2Array([p + Vector2(-k * 0.99, k * 0.24), p + Vector2(0, -k * 0.2), p + Vector2(k * 0.99, k * 0.24), p + Vector2(0, k * 1.3)]), q[1])


func _symbol(p: Vector2, s: String) -> void:
	match s:
		"heart": _heart(p, 8.0)
		"paw":
			for q in [[2.0, UI.INK], [0.0, UI.SUN]]:
				draw_circle(p + Vector2(0, 3), 6.0 + q[0], q[1], true, -1, true)
				for k in 4: draw_circle(p + Vector2(-7.5 + k * 5.0, -5.0 if k in [1, 2] else -1.5), 2.7 + q[0], q[1], true, -1, true)
		"star":
			var a := PackedVector2Array()
			for k in 10: a.append(p + Vector2.from_angle(-PI / 2 + k * PI / 5) * (10.0 if k % 2 == 0 else 4.6))
			draw_colored_polygon(a, UI.SUN); a.append(a[0]); draw_polyline(a, UI.INK, 2.0, true)


func _keyhelp() -> void:
	var a: float = fade.help
	var items: Array = [["WASD", "walk"], ["Shift", "run"], ["Space", "jump"], ["F", "bark"], ["Q", "sniff"], ["Drag", "look"], ["M", "map"], ["C", "take the car"]] if dogging() else [["WASD", "drive"], ["Space", "handbrake"], ["T", "reset"], ["V", "camera"], ["M", "map"], ["C", "be the dog"]]
	var w := 0.0
	for it in items: w += _w(UI.bold, it[0], 14) + 14 + 6 + _w(UI.body, it[1], 15) + 14
	var x := size.x / 2 - w / 2 + 7; var y := size.y - 56.0
	_box(Rect2(x - 14, y, w + 16, 38), Color(UI.INK, 0.88 * a))
	for it in items:
		var kw := _w(UI.bold, it[0], 14) + 14
		_box(Rect2(x, y + 8, kw, 22), Color(1, 1, 1, a)); _c(UI.bold, x + kw / 2, y + 12, it[0], 14, Color(UI.INK, a)); x += kw + 6
		_t(UI.body, x, y + 12, it[1], 15, Color(1, 1, 1, a)); x += _w(UI.body, it[1], 15) + 14
