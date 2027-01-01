extends Control
## Dustline's own map of Bengaluru, printed from the street data: a small one in the corner and a full sheet to explore.

const UI = preload("res://scripts/ui/ui.gd")
const PAPER := Color("f3ead2")
const PARK := Color("bccf8c")
const LAKE := Color("3b9aa3")
const LAND := Color("e7dab9")
const METRO := [Color("7a3f9a"), Color("2f8f5a"), Color("e0a91e"), Color("d9669a"), Color("2f6fc0")]
# class: ink width, fill width, fill, smallest zoom
const ROADS := [[6.4, 4.0, "ffc52e", 0.0], [5.6, 3.5, "ffc52e", 0.0], [5.0, 3.1, "f08a3c", 0.0], [3.6, 2.2, "fffaf0", 0.028], [2.6, 1.5, "fffaf0", 0.055]]

static var _mesh := {}
static var _jobs: Array = []


## The printed sheet, placed by a centre and a scale. Both maps share its meshes.
class Sheet extends Node2D:
	var meshes := {}
	var items := []

	func make(city, metro_cols: Array) -> void:
		for l in [["park", PARK, Color("9dbb6b"), 0.24], ["water", LAKE, Color("2b7f89"), 0.3], ["runway", Color("b9b2a4"), Color("8f8a80"), 0.2]]:
			var m := ShaderMaterial.new(); m.shader = load("res://shaders/city_paper.gdshader"); m.set_shader_parameter("col", l[1]); m.set_shader_parameter("dots", l[2]); m.set_shader_parameter("amount", l[3])
			_put(l[0], m, 0.0, 0.0)
		_line("shore", Color("23204a"), 1.6, 0.02)
		for c in [4, 3, 2, 1, 0]: _line("r%d" % c, Color("23204a"), ROADS[c][0], ROADS[c][3])
		for c in [4, 3, 2, 1, 0]: _line("r%d" % c, Color(ROADS[c][2]), ROADS[c][1], ROADS[c][3])
		for k in metro_cols.size():
			_line("m%d" % k, Color("fffaf0"), 5.2, 0.0); _line("m%d" % k, metro_cols[k], 2.8, 0.0)

	func _put(mesh: String, mat: ShaderMaterial, width: float, least: float) -> void:
		var mi := MeshInstance2D.new(); mi.material = mat; add_child(mi)
		items.append([mi, mesh, mat, width, least])

	func _line(mesh: String, col: Color, width: float, least: float) -> void:
		var m := ShaderMaterial.new(); m.shader = load("res://shaders/city_map.gdshader"); m.set_shader_parameter("col", col); _put(mesh, m, width, least)

	func show_at(mid: Vector2, zoom: float, size: Vector2, fat := 1.0) -> void:
		position = size * 0.5 - mid * zoom; scale = Vector2(zoom, zoom)
		for i in items:
			if i[0].mesh == null and meshes.has(i[1]): i[0].mesh = meshes[i[1]]
			i[0].visible = zoom >= i[4]
			if i[3] > 0.0:
				i[2].set_shader_parameter("zoom", zoom)
				i[2].set_shader_parameter("width", i[3] * fat * clampf(0.55 + zoom * 7.0, 0.55, 2.6))


var city
var game
var small := true
var sheet: Sheet
var ink: Control              # labels, pins and the player, drawn over the sheet
var mid := Vector2.ZERO
var zoom := 0.3
var fingers := {}
var moved := 0.0
var pick = null               # {x, z, name, about}
var card: PanelContainer
var bar: HBoxContainer
var goal_line := PackedVector2Array()
var _view := Rect2()


static func prepare(city) -> void:
	if not _jobs.is_empty() or _mesh.has("water"): return
	for n in ["water", "park", "runway"]:
		var v: PackedVector2Array = city.get(n + "v"); var i: PackedInt32Array = city.get(n + "i")
		if i.is_empty(): continue
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_INDEX] = i
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); _mesh[n] = m
	for c in 5: _jobs.append(["r%d" % c, city.mapv[c], city.maps[c], null])
	_jobs.append(["shore", city.shorev, city.shores, null])
	for k in 5: _jobs.append(["m%d" % k, city.metrov, city.metros, k])


## Draw the lines into meshes, a list at a time. True when all are done.
static func work(city) -> bool:
	if _jobs.is_empty(): return true
	var j: Array = _jobs.pop_front()
	var P: PackedVector2Array = j[1]; var S: PackedInt32Array = j[2]
	var v := PackedVector2Array(); var n := PackedVector2Array(); var c := PackedColorArray(); var ix := PackedInt32Array()
	var L := Color(0, 0, 0); var R := Color(1, 0, 0)
	for l in S.size() - 1:
		var a := S[l]; var b := S[l + 1]
		if b - a < 2 or (j[3] != null and (city.metrok[l] & 15) % 5 != j[3]): continue
		var o := v.size()
		for i in range(a, b):
			var d0 := (P[i] - P[i - 1]).normalized() if i > a else (P[i + 1] - P[i]).normalized()
			var d1 := (P[i + 1] - P[i]).normalized() if i < b - 1 else d0
			var t := d0 + d1
			t = t.normalized() if t.length_squared() > 0.01 else d1
			var k := Vector2(t.y, -t.x) / maxf(0.5, t.dot(d1))
			v.append(P[i]); v.append(P[i]); n.append(k); n.append(-k); c.append(L); c.append(R)
			if i < b - 1:
				var q := o + (i - a) * 2
				ix.append(q); ix.append(q + 1); ix.append(q + 2); ix.append(q + 1); ix.append(q + 3); ix.append(q + 2)
	if not ix.is_empty():
		var a := []; a.resize(Mesh.ARRAY_MAX); a[Mesh.ARRAY_VERTEX] = v; a[Mesh.ARRAY_TEX_UV] = n; a[Mesh.ARRAY_COLOR] = c; a[Mesh.ARRAY_INDEX] = ix
		var m := ArrayMesh.new(); m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a); _mesh[j[0]] = m
	return _jobs.is_empty()


func setup(g, c, corner: bool) -> void:
	game = g; city = c; small = corner
	prepare(c)
	clip_contents = true
	var bg := ColorRect.new(); bg.color = PAPER; UI.fill(bg); bg.mouse_filter = MOUSE_FILTER_IGNORE; add_child(bg)
	sheet = Sheet.new(); sheet.meshes = _mesh; add_child(sheet); sheet.make(c, METRO)
	ink = Control.new(); UI.fill(ink); ink.mouse_filter = MOUSE_FILTER_IGNORE; add_child(ink); ink.draw.connect(_ink)
	if small:
		mouse_filter = MOUSE_FILTER_IGNORE; return
	UI.fill(self); mouse_filter = MOUSE_FILTER_STOP; visible = false
	bar = UI.hbox(8); add_child(bar); bar.set_anchors_preset(PRESET_TOP_RIGHT); bar.grow_horizontal = GROW_DIRECTION_BEGIN; bar.offset_left = -16; bar.offset_right = -16; bar.offset_top = 14
	bar.add_child(UI.plain("Where I am", func(): mid = game.here(); zoom = 0.5, "map_me"))
	bar.add_child(UI.plain("Whole city", whole, "map_all"))
	bar.add_child(UI.go("Close", func(): game.close_map(), "map_close", 22))
	card = UI.panel(UI.SHEET, 18, 14, 18, 16); add_child(card); card.visible = false


func whole() -> void:
	mid = Vector2(1500, -2500); zoom = minf(size.x / 46000.0, size.y / 36000.0)


func open() -> void:
	visible = true; fingers.clear(); choose(null); mid = game.here(); zoom = 0.085


func choose(p) -> void:
	pick = p; UI.clear(card); card.visible = p != null
	if p == null: return
	var v := UI.vbox(3); v.custom_minimum_size.x = minf(380.0, size.x - 80.0); card.add_child(v)
	v.add_child(UI.title(p.name, 30))
	if p.about != "": v.add_child(UI.label(p.about, UI.body, 15, UI.INK, true))
	var far: float = game.here().distance_to(Vector2(p.x, p.z))
	v.add_child(UI.label("%.1f km from you" % (far / 1000.0) if far > 950.0 else "%d m from you" % int(far), UI.body, 14, Color(UI.INK, 0.7)))
	v.add_child(UI.spacer(8))
	var r := UI.flow(8); v.add_child(r)
	r.add_child(UI.go("Go here", func(): game.travel(p), "map_go", 22))
	r.add_child(UI.plain("Show the way", func(): game.set_goal(Vector2(p.x, p.z), p.name); game.close_map(), "map_way"))
	card.reset_size()


func _process(_dt: float) -> void:
	if not is_visible_in_tree(): return
	work(city)
	if small: mid = game.here()
	sheet.show_at(mid, zoom, size, 1.15 if small else 1.0)
	if card and card.visible: # wrapped text only knows its height once it has a width, so settle every frame
		card.size = card.get_combined_minimum_size()
		card.position = Vector2(16, size.y - card.size.y - 16)
	ink.queue_redraw()


func _to(p: Vector2) -> Vector2:
	return (p - mid) * zoom + size * 0.5


func _from(p: Vector2) -> Vector2:
	return (p - size * 0.5) / zoom + mid


func _gui_input(e: InputEvent) -> void:
	if small: return
	if e is InputEventMouseButton and e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
		_zoom(1.18 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.18, e.position)
	elif e is InputEventScreenTouch or (e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT and e.device != InputEvent.DEVICE_ID_EMULATION):
		var id: int = e.index if e is InputEventScreenTouch else 100
		if e.pressed:
			if fingers.is_empty(): moved = 0.0
			fingers[id] = e.position
		else:
			if fingers.size() == 1 and moved < 8.0: _tap(e.position)
			fingers.erase(id)
	elif (e is InputEventScreenDrag) or (e is InputEventMouseMotion and fingers.has(100) and e.device != InputEvent.DEVICE_ID_EMULATION):
		var id: int = e.index if e is InputEventScreenDrag else 100
		if not fingers.has(id): return
		if fingers.size() == 2:
			var o: Vector2 = fingers[fingers.keys().filter(func(k): return k != id)[0]]
			_zoom(e.position.distance_to(o) / maxf(fingers[id].distance_to(o), 1.0), o)
		else: mid -= e.relative / zoom
		moved += e.relative.length(); fingers[id] = e.position
	accept_event()


func _zoom(k: float, at: Vector2) -> void:
	var w := _from(at); zoom = clampf(zoom * k, 0.012, 2.4); mid += w - _from(at)


func _tap(p: Vector2) -> void:
	var best = null; var bd := 26.0
	for s in city.stops:
		var d := _to(Vector2(s.x, s.z)).distance_to(p)
		if d < bd: bd = d; best = {"x": s.x, "z": s.z, "yaw": s.yaw, "name": s.name, "about": s.about}
	for s in city.landmarks:
		var d := _to(Vector2(s.x, s.z)).distance_to(p)
		if d < bd: bd = d; best = {"x": s.x, "z": s.z, "yaw": s.yaw, "name": s.name, "about": "Landmark" + (", found" if game.seen.has(s.id) else ", not found yet"), "mark": s}
	if best == null:
		var w := _from(p); var n: Dictionary = city.nearest(w.x, w.y)
		if not n.is_empty(): best = {"x": n.x, "z": n.z, "yaw": n.yaw, "name": city.names[city.en[n.edge]] if city.names[city.en[n.edge]] != "" else "A small lane", "about": game.area(Vector2(n.x, n.z))}
	choose(best)


func _label(f: Font, at: Vector2, t: String, fs: int, col: Color, taken: Array, halo := PAPER, must := false) -> bool:
	var w := f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var r := Rect2(at.x - w / 2 - 3, at.y - fs * 0.6, w + 6, fs * 1.15)
	if not must:
		if not _view.encloses(r): return false
		for q in taken: if q.intersects(r): return false
	taken.append(r)
	var p := Vector2(at.x - w / 2, at.y + fs * 0.34)
	ink.draw_string_outline(f, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 7, halo); ink.draw_string(f, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)
	return true


func _ink() -> void:
	_view = Rect2(Vector2.ZERO, size).grow(-4)
	if zoom > 0.16: _lanes()
	if goal_line.size() > 1:
		var l := PackedVector2Array()
		for p in goal_line: 
			var q := _to(p)
			if l.is_empty() or q.distance_squared_to(l[l.size() - 1]) > 6.0: l.append(q)
		if l.size() > 1: ink.draw_polyline(l, UI.INK, 8.0, true); ink.draw_polyline(l, UI.ROAD, 4.6, true)
	var taken: Array = []; var said := {}
	if not small:
		taken.append(Rect2(size.x - 420, 0, 420, 70)); taken.append(Rect2(0, 0, 330, 74)); taken.append(Rect2(size.x - 260, size.y - 66, 260, 66))
		if card.visible: taken.append(Rect2(card.position, card.size))
		for s in city.landmarks:
			var p := _to(Vector2(s.x, s.z))
			if zoom > 0.03 and _view.has_point(p): _star(p, 9.0, game.seen.has(s.id)); taken.append(Rect2(p - Vector2(9, 9), Vector2(18, 18)))
		for s in city.stops:
			var p := _to(Vector2(s.x, s.z))
			if not _view.has_point(p): continue
			var on: bool = pick != null and pick.name == s.name
			if _label(UI.big, p + Vector2(0, -17), s.name, 21 if zoom > 0.03 else 17, UI.INK, taken, PAPER) or on:
				ink.draw_circle(p, 7.0 if not on else 10.0, UI.INK, true, -1, true); ink.draw_circle(p, 4.4 if not on else 7.0, UI.ROAD if on else UI.SUN, true, -1, true)
				taken.append(Rect2(p - Vector2(8, 8), Vector2(16, 16)))
		if zoom > 0.03:
			for s in city.landmarks: _label(UI.bold, _to(Vector2(s.x, s.z)) + Vector2(0, 17), s.name, 13, UI.ROAD, taken)
			for l in city.lakes: if l.r * zoom > 13.0 and not said.has(l.name) and _label(UI.bold, _to(Vector2(l.x, l.z)), l.name, 13, Color("fffaf0"), taken, Color("23697a")): said[l.name] = true
			for l in city.parks: if l.r * zoom > 24.0: _label(UI.bold, _to(Vector2(l.x, l.z)), l.name, 13, Color("3f6a2a"), taken)
		if zoom > 0.05:
			for s in city.stations:
				var p := _to(Vector2(s.x, s.z))
				if _view.has_point(p): _metro(p); if zoom > 0.1: _label(UI.bold, p + Vector2(0, 15), s.name, 12, METRO[0], taken)
			for q in city.places: if int(q.k) <= (2 if zoom < 0.1 else 3): _label(UI.bold, _to(Vector2(q.x, q.z)), q.name, 14 if int(q.k) < 3 else 12, Color(UI.INK, 0.82), taken)
	else:
		for s in city.landmarks:
			var p := _to(Vector2(s.x, s.z))
			if _view.has_point(p): _star(p, 8.0, game.seen.has(s.id))
		for s in city.stations:
			var p := _to(Vector2(s.x, s.z))
			if _view.has_point(p): _metro(p)
	for q in game.pins():
		var p := _to(q[0]).clamp(Vector2(13, 13), size - Vector2(13, 13))
		ink.draw_circle(p, 8.5, UI.INK, true, -1, true); ink.draw_circle(p, 6.0, q[1], true, -1, true)
	var me := _to(game.here()); var a := PackedVector2Array()
	for p in [Vector2(0, -13), Vector2(9.5, 10), Vector2(0, 5), Vector2(-9.5, 10)]: a.append(me + p.rotated(PI - game.heading()))
	ink.draw_colored_polygon(a, UI.ROAD); a.append(a[0]); ink.draw_polyline(a, UI.INK, 2.6, true)
	if small:
		ink.draw_rect(Rect2(Vector2.ZERO, size), UI.INK, false, 5.0)
	else:
		ink.draw_rect(Rect2(14, 12, 300, 58), UI.INK)
		ink.draw_string(UI.big, Vector2(28, 53), "Namma Bengaluru", HORIZONTAL_ALIGNMENT_LEFT, -1, 36, UI.SUN)
		var bar_m := 1.0
		for k: int in [100, 200, 500, 1000, 2000, 5000, 10000]: if k * zoom < 170.0: bar_m = k
		var o := Vector2(size.x - 24 - bar_m * zoom, size.y - 22)
		ink.draw_rect(Rect2(o, Vector2(bar_m * zoom, 6)), UI.INK)
		ink.draw_rect(Rect2(o + Vector2(2, 2), Vector2(bar_m * zoom / 2 - 2, 2)), PAPER)
		ink.draw_string(UI.bold, o + Vector2(0, -6), "%d m" % int(bar_m) if bar_m < 1000 else "%d km" % int(bar_m / 1000), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, UI.INK)
		var cr := "Street data © OpenStreetMap contributors"
		ink.draw_string(UI.body, Vector2(size.x - 24 - UI.body.get_string_size(cr, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x, size.y - 46), cr, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(UI.INK, 0.75))


## Small streets, taken straight from the cells in view when zoomed in.
func _lanes() -> void:
	var lo: Vector2i = city.cell_at(_from(Vector2.ZERO).x, _from(Vector2.ZERO).y); var hi: Vector2i = city.cell_at(_from(size).x, _from(size).y)
	if (hi.x - lo.x) * (hi.y - lo.y) > 190: return
	var l := PackedVector2Array()
	for i in range(lo.x, hi.x + 1):
		for j in range(lo.y, hi.y + 1):
			var c := Vector2i(i, j)
			if not city.has(c): continue
			for q in range(city.csi[city.id(c)], city.csi[city.id(c) + 1]):
				var p: int = city.cs[q]
				if city.ec[city.pe[p]] >= 5: l.append(_to(city.pts[p])); l.append(_to(city.pts[p + 1]))
	if l.size() > 1: ink.draw_multiline(l, Color("b9a981"), clampf(zoom * 6.0, 1.0, 5.0))


func _star(c: Vector2, r: float, got: bool) -> void:
	var p := PackedVector2Array()
	for k in 10: p.append(c + Vector2.from_angle(-PI / 2 + k * PI / 5) * (r if k % 2 == 0 else r * 0.46))
	ink.draw_colored_polygon(p, UI.SUN if got else Color("fffaf0")); p.append(p[0]); ink.draw_polyline(p, UI.INK, 2.0, true)


func _metro(p: Vector2) -> void:
	ink.draw_rect(Rect2(p - Vector2(6.5, 6.5), Vector2(13, 13)), METRO[0]); ink.draw_rect(Rect2(p - Vector2(6.5, 6.5), Vector2(13, 13)), Color("fffaf0"), false, 1.6)
	ink.draw_string(UI.bold, p + Vector2(-5, 4), "M", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("fffaf0"))
