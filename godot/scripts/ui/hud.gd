extends Control
## Race HUD and touch controls, drawn to match Dustline's index.html and game.css.

const UI = preload("res://scripts/ui/ui.gd")
const ARC := [165, 105, 80, 58, 40, 24, 14]
const GN := ["Hairpin", "Tight", "Sharp", "Medium", "Open", "Fast", "Flat"]
const WHEEL = preload("res://assets/ui/wheel.svg")
const M := 20.0
const B := 14.0

var game
var ctl
var keys_mode := false
var time := "0:00.0"
var kmh := 0
var count := ""
var msg := ""
var delta := ""
var delta_bad := false
var delta_t := 0.0
var points := ""
var streak := ""
var drift_a := ""
var drift_b := ""
var drift_kind := ""
var note = null
var note_sub := ""
var note_hot := false
var place := ""
var wayback := NAN
var need := false
var help_t := 0.0
var tele := ""
var wheel_deg := 0.0
var easy_x := 0.0
var shown := {"gas": 0.0, "brake": 0.0, "hand": 0.0}
var auto := false
var fade := {"delta": 0.0, "points": 0.0, "drift": 0.0, "note": 0.0, "place": 0.0, "way": 0.0, "help": 0.0}
var last := {}
var _arrows := {}
var _boxes := {}


func _ready() -> void:
	UI.fill(self)
	mouse_filter = MOUSE_FILTER_IGNORE


func reset() -> void:
	count = ""; msg = ""; delta = ""; delta_t = 0.0; points = ""; streak = ""; drift_a = ""; drift_b = ""; drift_kind = ""
	note = null; place = ""; wayback = NAN; need = false; note_hot = false
	for k in fade: fade[k] = 0.0
	last = {}
	help_t = 9.0


func show_delta(t: String, bad: bool, secs: float) -> void:
	delta = t; delta_bad = bad; delta_t = secs


func tick(dt: float) -> void:
	delta_t -= dt; help_t -= dt
	var on := {"delta": delta_t > 0.0, "points": points != "", "drift": drift_a != "", "note": note != null, "place": place != "", "way": not is_nan(wayback), "help": help_t > 0.0}
	if on.points: last.points = [points, streak]
	if on.drift: last.drift = [drift_a, drift_b, drift_kind]
	if on.note: last.note = [note, note_sub, note_hot]
	if on.place: last.place = place
	if on.way: last.way = wayback
	for k in fade:
		fade[k] = move_toward(fade[k], 1.0 if on[k] else 0.0, dt / (0.35 if k == "place" or k == "help" else 0.2))
	queue_redraw()


# ---- geometry
func pause_rect() -> Rect2:
	return Rect2(size.x - M - 48, 12, 48, 48)


func reset_rect() -> Rect2:
	var s := Vector2(112, 54) if need else Vector2(72, 46)
	return Rect2(Vector2(size.x - M - s.x, 68), s)


func wheel_rect() -> Rect2:
	var s := minf(176.0, size.y * 0.44)
	return Rect2(M + 6, size.y - B - s, s, s)


func steer_zone() -> Rect2:
	return Rect2(0, size.y * 0.28, size.x * 0.4, size.y * 0.72)


func pedal_rects() -> Dictionary:
	var bot := size.y - B - 6
	var gh := minf(minf(208.0, size.y * 0.52), size.y - 150.0)
	var bh := minf(168.0, size.y * 0.42)
	var hh := 60.0 if size.y <= 320 else 70.0
	if ctl.save.autoGas:
		var ax := size.x - M - 86
		return {"brake": Rect2(ax, bot - bh, 86, bh), "hand": Rect2(ax - 12 - 124, bot - bh, 124, bh)}
	var gx := size.x - M - 96
	var bx := gx - 12 - 86
	var hx := bx - 12 - 84
	return {"gas": Rect2(gx, bot - gh, 96, gh), "brake": Rect2(bx, bot - bh, 86, bh), "hand": Rect2(hx, bot - hh, 84, hh)}


func _input(e: InputEvent) -> void:
	if not visible or game.sheet != "" or game.waiting:
		return
	if e is InputEventScreenTouch:
		if e.pressed:
			keys_mode = false
			_down(e.index, e.position)
		else:
			ctl.up(e.index)
	elif e is InputEventScreenDrag:
		_move(e.index, e.position)
	elif e is InputEventMouseButton and e.device != InputEvent.DEVICE_ID_EMULATION and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed: _down(100, e.position)
		else: ctl.up(100)
	elif e is InputEventMouseMotion and e.device != InputEvent.DEVICE_ID_EMULATION:
		_move(100, e.position)


func _down(id: int, p: Vector2) -> void:
	if pause_rect().has_point(p):
		game.audio.click(); game.pause()
	elif reset_rect().has_point(p):
		game.audio.click(); game.recover()
	elif steer_zone().has_point(p):
		ctl.wheel_down(id, p, wheel_rect().get_center(), steer_zone().get_center().x)
	else:
		ctl.pedal_down(id, p, pedal_rects())


func _move(id: int, p: Vector2) -> void:
	ctl.wheel_move(id, p, wheel_rect().get_center())
	ctl.pedal_move(id, p, pedal_rects())


# ---- drawing helpers
func _w(f: Font, s: String, fs: int) -> float:
	return f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x


## Text whose line box (height = fs) starts at top.
func _t(f: Font, x: float, top: float, s: String, fs: int, col: Color, outline := 0, drop := false) -> void:
	var y := top + fs * 0.5 + (f.get_ascent(fs) - f.get_descent(fs)) * 0.5
	if f == UI.big: y -= fs * 0.06
	if outline > 0:
		outline += 3
		var ink := Color(UI.INK, col.a)
		if drop: draw_string_outline(f, Vector2(x, y + 2), s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, outline, ink)
		draw_string_outline(f, Vector2(x, y), s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, outline, ink)
	draw_string(f, Vector2(x, y), s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)


func _c(f: Font, cx: float, top: float, s: String, fs: int, col: Color, outline := 0, drop := false) -> void:
	_t(f, cx - _w(f, s, fs) / 2.0, top, s, fs, col, outline, drop)


func _box(r: Rect2, col: Color, rad := 3, border := 0, bc := Color.WHITE) -> void:
	var k := [col, rad, border, bc]
	if not _boxes.has(k):
		if _boxes.size() > 200: _boxes.clear()
		_boxes[k] = UI.box(col, border, bc, rad)
	draw_style_box(_boxes[k], r)


func _tag(pos: Vector2, s: String, bg: Color, fg: Color, a: float, px := 8.0, py := 4.0) -> void:
	var w := _w(UI.bold, s, 15)
	_box(Rect2(pos, Vector2(w + px * 2, 20 + py * 2)), Color(bg, bg.a * a))
	_t(UI.bold, pos.x + px, pos.y + py + 3, s, 15, Color(fg, a))


func _draw() -> void:
	var W := size.x
	var H := size.y
	var narrow := W <= 1000
	var white := Color.WHITE
	# clock
	_t(UI.big, M, 9, time, 44, white, 8, true)
	if fade.delta > 0.0:
		var p := Vector2(M, 88) if narrow else Vector2(M + _w(UI.big, time, 44) + 10, 20)
		_tag(p, delta, UI.ROAD if delta_bad else UI.SUN, white if delta_bad else UI.INK, fade.delta)
	if fade.points > 0.0 and last.has("points"):
		var a: float = fade.points
		_t(UI.big, M, 58, last.points[0], 26, Color(white, a), 7)
		if last.points[1] != "":
			_t(UI.big, M + _w(UI.big, last.points[0] + " ", 26), 58, last.points[1], 26, Color(UI.SUN, a), 7)
	if fade.place > 0.0 and last.has("place"):
		_tag(Vector2(M, 122 if narrow else 92), last.place, Color(UI.INK, 0.85), white, fade.place, 12, 6)
	_speedo()
	# buttons
	var pr := pause_rect()
	_box(pr, UI.INK)
	draw_rect(Rect2(pr.position + Vector2(16, 15), Vector2(5, 18)), white)
	draw_rect(Rect2(pr.position + Vector2(27, 15), Vector2(5, 18)), white)
	var rr := reset_rect()
	_box(rr, UI.SUN if need else Color(UI.INK, 0.7))
	var rf := 17 if need else 15
	_c(UI.bold, rr.get_center().x, rr.get_center().y - rf / 2.0 + 1, "Reset", rf, UI.INK if need else white)
	if fade.note > 0.0 and last.has("note"):
		_note()
	if fade.drift > 0.0 and last.has("drift"):
		var d: Array = last.drift
		var col := Color(UI.SUN if d[2] == "bank" else white, fade.drift)
		var fs := 32 if d[2] == "lost" else 46
		_c(UI.big, W / 2, 82, d[0], fs, col, 8, true)
		_c(UI.bold, W / 2, 82 + fs + 4, d[1], 17, col, 7)
	if count != "":
		_c(UI.big, W / 2, 70, count, int(minf(96.0, H * 0.22)), UI.SUN, 8, true)
	if msg != "":
		_c(UI.big, W / 2, H * 0.24, msg, 34, white, 8, true)
	if fade.way > 0.0 and last.has("way"):
		var a: float = fade.way
		var k := 64.0 / 60.0
		draw_set_transform(Vector2(W / 2, H * 0.3 + 32), last.way, Vector2(k, k))
		var pts := PackedVector2Array([Vector2(0, -24), Vector2(20, 14), Vector2(0, 5), Vector2(-20, 14)])
		draw_colored_polygon(pts, Color(UI.SUN, a))
		pts.append(pts[0])
		draw_polyline(pts, Color(UI.INK, a), 4, true)
		draw_set_transform(Vector2.ZERO)
		_c(UI.bold, W / 2, H * 0.3 + 67, "Road", 15, Color(white, a), 6)
	if tele != "":
		var lines := tele.split("\n")
		var tw := 0.0
		for l in lines: tw = maxf(tw, _w(UI.body, l, 12))
		_box(Rect2(M, 84, tw + 18, lines.size() * 15 + 14), Color("17142ad9"))
		for i in lines.size():
			_t(UI.body, M + 9, 92 + i * 15, lines[i], 12, white)
	if keys_mode:
		if fade.help > 0.0: _keyhelp()
	else:
		_touch()


func _speedo() -> void:
	var small := size.x <= 640
	var w := 92.0 if small else 116.0
	var h := 49.0 if small else 62.0
	var o := Vector2(size.x - M - (54.0 if small else 58.0) - w, 5)
	var k := w / 120.0
	var c := o + Vector2(60, 58) * k
	var back := PackedVector2Array()
	for i in 33:
		back.append(c + Vector2.from_angle(PI + PI * i / 32.0) * 54 * k)
	back.append(o + Vector2(114, 63) * k); back.append(o + Vector2(6, 63) * k)
	draw_colored_polygon(back, Color(UI.INK, 0.85))
	draw_arc(c, 48 * k, PI, TAU, 40, Color(1, 1, 1, 0.18), 7 * k, true)
	var f := minf(240.0, kmh) / 240.0
	if f > 0.0:
		draw_arc(c, 48 * k, PI, PI + PI * f, maxi(3, int(40 * f)), UI.ROAD if kmh >= 160 else UI.SUN, 7 * k, true)
	for i in range(1, 12):
		var d := Vector2.from_angle(PI + PI * i / 12.0)
		var major := i % 2 == 0
		draw_line(c + d * (50.0 if major else 50.0) * k, c + d * (44.0 if major else 47.0) * k, Color(1, 1, 1, 0.75), 1.6 * k, true)
	var n := PackedVector2Array()
	for p in [Vector2(-33, -4.4), Vector2(-55, 0), Vector2(-33, 4.4)]:
		n.append(c + (p * k).rotated(PI * f))
	draw_colored_polygon(n, Color.WHITE)
	n.append(n[0])
	draw_polyline(n, UI.INK, 1.2 * k, true)
	var fs := 23 if small else 30
	_c(UI.big, c.x, o.y + h - (10 if small else 12) - fs, str(kmh), fs, Color.WHITE, 8, true)
	var ss := 8 if small else 10
	_c(UI.bold, c.x, o.y + h - 2 - ss, "km/h", ss, Color.WHITE)


func _arrow(grade: int, dir: int) -> Array:
	var key := grade * 2 + (1 if dir > 0 else 0)
	if _arrows.has(key): return _arrows[key]
	var a := deg_to_rad(ARC[grade])
	var p := Vector2(0, 16)
	var h := 0.0
	var pts := PackedVector2Array([p])
	p.y -= 14; pts.append(p)
	for i in 12:
		h += a / 12.0
		p += Vector2(sin(h), -cos(h)) * (15.0 * a) / 12.0
		pts.append(p)
	for i in 2:
		p += Vector2(sin(h), -cos(h)) * 5.0
		pts.append(p)
	var head := PackedVector2Array()
	for d in [0.0, 2.1, -2.1]:
		head.append(p + Vector2(sin(h + d), -cos(h + d)) * 11.0)
	var r := Rect2(pts[0], Vector2.ZERO)
	for q in pts: r = r.expand(q)
	var c := r.get_center()
	var k := 58.0 / 56.0
	var m := Vector2(k * (1 if dir > 0 else -1), k)
	for i in pts.size(): pts[i] = (pts[i] - c) * m
	for i in 3: head[i] = (head[i] - c) * m
	_arrows[key] = [pts, head]
	return _arrows[key]


func _note() -> void:
	var n: Dictionary = last.note[0]
	var sub: String = last.note[1]
	var hot: bool = last.note[2]
	var a: float = fade.note
	var txt := "%s %s" % [GN[n.grade], "right" if n.dir > 0 else "left"]
	var fs := 28 if size.x <= 640 else 34
	var ss := 19 if hot else 16
	var tw := maxf(_w(UI.big, txt, fs), _w(UI.bold, sub, ss))
	var w := 58 + 9 + tw + (16 if hot else 0)
	var x := size.x / 2 - w / 2
	if hot:
		_box(Rect2(x, 10, w, 58), Color(UI.ROAD, a))
		x += 4
	var ar := _arrow(n.grade, n.dir)
	var c := Vector2(x + 29, 39)
	var ink := Color(UI.INK, a)
	var fillc := Color(UI.SUN if n.grade < 3 else Color.WHITE, a)
	draw_set_transform(c)
	var pts: PackedVector2Array = ar[0]
	var head: PackedVector2Array = ar[1]
	var ring := head.duplicate(); ring.append(head[0])
	draw_polyline(pts, ink, 13, true)
	draw_circle(pts[0], 6.5, ink)
	draw_colored_polygon(head, ink)
	draw_polyline(ring, ink, 7, true)
	for q in head: draw_circle(q, 3.5, ink)
	draw_polyline(pts, fillc, 7, true)
	draw_circle(pts[0], 3.5, fillc)
	draw_colored_polygon(head, fillc)
	draw_set_transform(Vector2.ZERO)
	var top := 39 - (fs + 3 + ss) / 2.0
	_t(UI.big, x + 67, top, txt, fs, Color(1, 1, 1, a), 8, true)
	_t(UI.bold, x + 67, top + fs + 3, sub, ss, Color(1, 1, 1, a), 7, true)


func _keyhelp() -> void:
	var a: float = fade.help
	var items := [[[0, 1], "steer"], [[2], "gas"], [[3], "brake"], [["Space"], "handbrake"], [["T"], "back on road"], [["Esc"], "pause"]]
	var w := 0.0
	for it in items:
		w += 9
		for k in it[0]: w += (28.0 if k is int else _w(UI.bold, k, 14) + 14) + 2
		w += 4 + _w(UI.body, it[1], 15)
	var x := size.x / 2 - w / 2
	var y := size.y - 18 - 38
	_box(Rect2(x - 14, y, w + 28, 38), Color(UI.INK, 0.85 * a))
	for it in items:
		x += 9
		for k in it[0]:
			var kw: float = 28.0 if k is int else _w(UI.bold, k, 14) + 14
			_box(Rect2(x, y + 8, kw, 22), Color(1, 1, 1, a))
			var c := Vector2(x + kw / 2, y + 19)
			if k is int:
				var d: Vector2 = [Vector2.LEFT, Vector2.RIGHT, Vector2.UP, Vector2.DOWN][k]
				var s := d.orthogonal()
				var ink := Color(UI.INK, a)
				draw_line(c - d * 5, c + d * 5, ink, 2, true)
				draw_polyline(PackedVector2Array([c + d * 1 + s * 4, c + d * 5, c + d * 1 - s * 4]), ink, 2, true)
			else:
				_c(UI.bold, c.x, y + 12, k, 14, Color(UI.INK, a))
			x += kw + 2
		x += 4
		_t(UI.body, x, y + 12, it[1], 15, Color(1, 1, 1, a))
		x += _w(UI.body, it[1], 15)


func tray_rect() -> Rect2:
	return Rect2(M + 6, size.y - B - 18 - 76, minf(232.0, size.x * 0.34), 76)


func way_rects() -> Array:
	var h := minf(150.0, size.y * 0.4)
	var w := (size.x * 0.4 - M - 6 - 12) / 2.0
	return [Rect2(M + 6, size.y - B - h, w, h), Rect2(M + 6 + w + 12, size.y - B - h, w, h)]


func _tri(c: Vector2, dir: float, len: float, half: float, col: Color) -> void:
	draw_colored_polygon(PackedVector2Array([c + Vector2(dir * len / 2, 0), c + Vector2(-dir * len / 2, -half), c + Vector2(-dir * len / 2, half)]), col)


func _touch() -> void:
	match ctl.way():
		"thumb":
			var r := tray_rect()
			var c := r.get_center()
			_box(r, Color(UI.INK, 0.25), 38, 2, Color(1, 1, 1, 0.69))
			_tri(Vector2(r.position.x + 23, c.y), -1, 10, 10, Color(1, 1, 1, 0.82))
			_tri(Vector2(r.end.x - 23, c.y), 1, 10, 10, Color(1, 1, 1, 0.82))
			var k := c + Vector2(easy_x * 74.0, 0)
			var al := 1.0 if ctl.holding else 0.85
			draw_circle(k, 30.5, Color(UI.INK, al), false, 3, true)
			draw_circle(k, 29, Color(UI.SUN if ctl.holding else UI.SHEET, al), true, -1, true)
		"arrows":
			var rs := way_rects()
			for i in 2:
				var d := 1.0 if i == 1 else -1.0
				var on := easy_x * d > 0.3
				_box(rs[i], Color(UI.SUN, 0.85) if on else Color(UI.INK, 0.25), 14, 2, Color(1, 1, 1, 0.69))
				_tri(rs[i].get_center(), d, 28, 16, UI.INK if on else Color.WHITE)
		_:
			_wheel()
	_pedals()


func _wheel() -> void:
	var wr := wheel_rect()
	var a := 1.0 if ctl.holding else 0.66
	draw_set_transform(wr.get_center(), deg_to_rad(wheel_deg))
	draw_texture_rect(WHEEL, Rect2(-wr.size / 2, wr.size), false, Color(1, 1, 1, a))
	draw_set_transform(Vector2.ZERO)


func _pedals() -> void:
	var rects := pedal_rects()
	for n in rects:
		var r: Rect2 = rects[n]
		var v: float = shown[n]
		var on: bool = (v if auto else ctl.want[n]) > 0.0
		var c := r.get_center()
		var edge := Color(1, 1, 1, 0.69)
		if n == "hand":
			_box(r, UI.SUN if on else Color(UI.INK, 0.25), 14, 2, edge)
			var col := UI.INK if on else Color.WHITE
			var dy := -12.0 if auto else 0.0
			if ctl.save.autoGas:
				_c(UI.bold, c.x, c.y - 10 + dy, "Drift", 22, col)
			else:
				_c(UI.bold, c.x, c.y - 15 + dy, "Hand-", 14, col)
				_c(UI.bold, c.x, c.y + 1 + dy, "brake", 14, col)
			if auto: _c(UI.bold, c.x, c.y + 6, "%d%%" % roundi(v * 100), 18, col)
			continue
		_box(r, Color(UI.INK, 0.25), 14)
		if v > 0.01:
			var fh := r.size.y * v
			var pts := PackedVector2Array()
			var top := r.end.y - fh
			# rounded bottom corners
			for i in 7:
				var q := Vector2.from_angle(PI * 0.5 * i / 6.0) * 14
				pts.append(Vector2(r.end.x - 14, r.end.y - 14) + q)
			for i in 7:
				var q := Vector2.from_angle(PI * 0.5 + PI * 0.5 * i / 6.0) * 14
				pts.append(Vector2(r.position.x + 14, r.end.y - 14) + q)
			for i in 7:
				pts.append(Vector2(r.position.x + 14, r.position.y + 14) + Vector2.from_angle(PI + PI * 0.5 * i / 6.0) * 14)
			for i in 7:
				pts.append(Vector2(r.end.x - 14, r.position.y + 14) + Vector2.from_angle(PI * 1.5 + PI * 0.5 * i / 6.0) * 14)
			var clip := PackedVector2Array([Vector2(r.position.x - 1, top), Vector2(r.end.x + 1, top), r.end + Vector2(1, 1), Vector2(r.position.x - 1, r.end.y + 1)])
			for poly in Geometry2D.intersect_polygons(pts, clip):
				draw_colored_polygon(poly, Color(UI.SUN, 0.85))
		var sb := UI.box(Color(0, 0, 0, 0), 2, edge, 14)
		sb.draw_center = false
		draw_style_box(sb, r)
		var dy := -12.0 if auto else 0.0
		_c(UI.bold, c.x, c.y - 7 + dy, "Gas" if n == "gas" else "Brake", 15, Color.WHITE, 5)
		if auto: _c(UI.bold, c.x, c.y - 2, "%d%%" % roundi(v * 100), 20, Color.WHITE, 5)
