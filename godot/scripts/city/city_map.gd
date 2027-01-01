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
		if not meshes.has("hills"): meshes["hills"] = _tint(city)
		var hl := Sprite2D.new(); hl.texture = meshes.hills; hl.centered = false; hl.position = Vector2(city.x0, city.z0); hl.scale = Vector2.ONE * city.cell / 2.0; add_child(hl)
		for l in [["park", PARK, Color("9dbb6b"), 0.24], ["water", LAKE, Color("2b7f89"), 0.3], ["runway", Color("b9b2a4"), Color("8f8a80"), 0.2]]:
			var m := ShaderMaterial.new(); m.shader = load("res://shaders/city_paper.gdshader"); m.set_shader_parameter("col", l[1]); m.set_shader_parameter("dots", l[2]); m.set_shader_parameter("amount", l[3])
			_put(l[0], m, 0.0, 0.0)
		_line("shore", Color("23204a"), 1.6, 0.02)
		for c in [4, 3, 2, 1, 0]: _line("r%d" % c, Color("23204a"), ROADS[c][0], ROADS[c][3])
		for c in [4, 3, 2, 1, 0]: _line("r%d" % c, Color(ROADS[c][2]), ROADS[c][1], ROADS[c][3])
		for k in metro_cols.size():
			_line("m%d" % k, Color("fffaf0"), 5.2, 0.0); _line("m%d" % k, metro_cols[k], 2.8, 0.0)

	## High ground warm, low ground cool, in printed steps.
	func _tint(city) -> ImageTexture:
		var s: Image = city.hill_image.duplicate(); s.resize(city.nx * 2, city.nz * 2, Image.INTERPOLATE_BILINEAR)
		var v := s.get_data().to_float32_array(); var b := PackedByteArray(); b.resize(v.size() * 3)
		var cols := [Color("cfe0c4"), Color("dfe6c8"), Color("f0ead0"), Color("f6e6c0"), Color("f3d9a8"), Color("edc894")]
		for i in v.size():
			var c: Color = cols[clampi(floori((v[i] + 60.0) / 22.0), 0, 5)]; b[i * 3] = c.r8; b[i * 3 + 1] = c.g8; b[i * 3 + 2] = c.b8
		return ImageTexture.create_from_image(Image.create_from_data(city.nx * 2, city.nz * 2, false, Image.FORMAT_RGB8, b))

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
var _roads: Array = []         # [point, angle, name, class] for streets worth naming, nearest first on the small map
var _roads_at := Vector2(INF, INF)
static var _main: Array = []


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
	bar.add_child(UI.plain("Where I am", func(): mid = game.here(); zoom = 0.6, "map_me"))
	bar.add_child(UI.plain("Whole city", whole, "map_all"))
	bar.add_child(UI.go("Close", func(): game.close_map(), "map_close", 22))
	card = UI.panel(UI.SHEET, 18, 14, 18, 16); add_child(card); card.visible = false


func whole() -> void:
	mid = Vector2(1500, -2500); zoom = minf(size.x / 46000.0, size.y / 36000.0)


func open() -> void:
	visible = true; fingers.clear(); choose(null); mid = game.here(); zoom = 0.3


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
	if small: _near_names()
	if goal_line.size() > 1:
		var l := PackedVector2Array()
		for p in goal_line: 
			var q := _to(p)
			if l.is_empty() or q.distance_squared_to(l[l.size() - 1]) > 6.0: l.append(q)
		if l.size() > 1: ink.draw_polyline(l, UI.INK, 8.0, true); ink.draw_polyline(l, UI.ROAD, 4.6, true)
	var taken: Array = []; var said := {}
	if not small:
		taken.append(Rect2(size.x - 420, 0, 420, 70)); taken.append(Rect2(0, 0, 330, 74)); taken.append(Rect2(size.x - 560, size.y - 66, 560, 66)); taken.append(Rect2(size.x - 84, size.y - 152, 84, 90))
		var at_me := _to(game.here()); taken.append(Rect2(at_me - Vector2(190, 90), Vector2(380, 108)))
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
		_road_names(taken)
		for b in city.bloom if zoom > 0.05 else []:
			var p := _to(Vector2(b.x, b.z))
			if _view.has_point(p):
				_flower(p, 9.0); taken.append(Rect2(p - Vector2(9, 9), Vector2(18, 18)))
				if zoom > 0.07: _label(UI.bold, p + Vector2(0, 17), b.name.split(",")[0], 13, Color("b83b78"), taken)
		if zoom > 0.36:
			for s in city.sports:
				var p := _to(Vector2(s[0], s[1]))
				if _view.has_point(p): _gym(p, int(s[3]) == 0); if zoom > 0.45: _label(UI.bold, p + Vector2(0, 15), ("Gym" if int(s[3]) == 0 else "Playground"), 11, Color("3f6a2a"), taken)
		if zoom > 0.2:
			for s in city.pois: _label(UI.bold, _to(Vector2(s.x, s.z)), s.name, 12, Color("7a4a2a"), taken)
		if zoom > 0.5: _stops_in_view(taken)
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
	if small: _names_small(taken)
	for q in game.pins():
		var p := _to(q[0]).clamp(Vector2(13, 13), size - Vector2(13, 13))
		ink.draw_circle(p, 8.5, UI.INK, true, -1, true); ink.draw_circle(p, 6.0, q[1], true, -1, true)
	var me := _to(game.here()); var a := PackedVector2Array()
	# a beam of light shows which way you are looking
	var look := Vector2.from_angle(PI / 2 - game.heading()); var fan := PackedVector2Array([me]); var reach := 46.0 if small else 70.0
	for k in 9: fan.append(me + look.rotated(-0.5 + k * 0.125) * reach)
	ink.draw_colored_polygon(fan, Color(UI.ROAD, 0.28))
	for p in [Vector2(0, -13), Vector2(9.5, 10), Vector2(0, 5), Vector2(-9.5, 10)]: a.append(me + p.rotated(PI - game.heading()))
	ink.draw_colored_polygon(a, UI.ROAD); a.append(a[0]); ink.draw_polyline(a, UI.INK, 2.6, true)
	if small:
		ink.draw_rect(Rect2(Vector2.ZERO, size), UI.INK, false, 5.0); _north(Vector2(size.x - 21, 23), 13.0)
	else:
		ink.draw_rect(Rect2(14, 12, 300, 58), UI.INK)
		ink.draw_string(UI.big, Vector2(28, 53), "Namma Bengaluru", HORIZONTAL_ALIGNMENT_LEFT, -1, 36, UI.SUN)
		_here(me); _north(Vector2(size.x - 42, size.y - 112), 25.0)
		var bar_m := 1.0
		for k: int in [100, 200, 500, 1000, 2000, 5000, 10000]: if k * zoom < 170.0: bar_m = k
		var cr := "Street data © OpenStreetMap contributors. Bus stops: Vonter/bmtc-gtfs. Heights: Mapzen, SRTM"
		var cw: float = UI.body.get_string_size(cr, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x; ink.draw_rect(Rect2(size.x - 30 - cw, size.y - 58, cw + 12, 50), Color(PAPER, 0.88))
		ink.draw_string(UI.body, Vector2(size.x - 24 - UI.body.get_string_size(cr, HORIZONTAL_ALIGNMENT_LEFT, -1, 11).x, size.y - 46), cr, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color(UI.INK, 0.75))
		var o := Vector2(size.x - 24 - bar_m * zoom, size.y - 22)
		ink.draw_rect(Rect2(o, Vector2(bar_m * zoom, 6)), UI.INK)
		ink.draw_rect(Rect2(o + Vector2(2, 2), Vector2(bar_m * zoom / 2 - 2, 2)), PAPER)
		ink.draw_string(UI.bold, o + Vector2(0, -6), "%d m" % int(bar_m) if bar_m < 1000 else "%d km" % int(bar_m / 1000), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, UI.INK)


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


## Where to write the names of the bigger roads: every so often along each.
func _mains() -> Array:
	if _main.is_empty():
		var last := {}
		for e in city.major:
			var n: int = city.en[e]
			if n == 0 or city.ef[e] & 4 or city.el[e] < 40.0: continue
			var i: int = (city.es[e] + city.es[e + 1]) / 2 - 1; i = maxi(i, city.es[e]); var p: Vector2 = (city.pts[i] + city.pts[i + 1]) * 0.5
			if last.has(n) and last[n].any(func(q): return q.distance_squared_to(p) < 490000.0): continue
			if not last.has(n): last[n] = []
			last[n].append(p); var d: Vector2 = city.pts[i + 1] - city.pts[i]; _main.append([p, d.angle(), city.names[n], city.ec[e]])
	return _main


func _road_names(taken: Array) -> void:
	var n := 0; var used := {}
	for r in _mains():
		if zoom < [0.02, 0.03, 0.035, 0.07, 0.14][r[3]]: continue
		var p := _to(r[0])
		if not _view.has_point(p) or (used.has(r[2]) and used[r[2]].distance_to(p) < 330.0): continue
		if _along_road(p, r[1], r[2], 14 if r[3] <= 2 else 12, taken): used[r[2]] = p; n += 1
		if n > 60: return
	if zoom < 0.34: return
	if _roads_at.distance_to(mid) > 60.0 / zoom: _roads = _lane_names(size.length() * 0.55 / zoom); _roads_at = mid
	for r in _roads:
		var p := _to(r[0])
		if used.has(r[2]) or not _view.has_point(p): continue
		if _along_road(p, r[1], r[2], 11, taken): used[r[2]] = p; n += 1
		if n > 90: return


## Names of every street within r of the middle, each at its nearest point: [[point, angle, name, class]]
func _lane_names(r: float) -> Array:
	var best := {}; r = minf(r, 900.0); var lo: Vector2i = city.cell_at(mid.x - r, mid.y - r); var hi: Vector2i = city.cell_at(mid.x + r, mid.y + r)
	for i in range(lo.x, hi.x + 1):
		for j in range(lo.y, hi.y + 1):
			var c := Vector2i(i, j)
			if not city.has(c): continue
			for q in range(city.csi[city.id(c)], city.csi[city.id(c) + 1]):
				var p: int = city.cs[q]; var e: int = city.pe[p]; var n: int = city.en[e]
				if n == 0 or city.ef[e] & 4: continue
				var a: Vector2 = city.pts[p]; var b: Vector2 = city.pts[p + 1]; var m := (a + b) * 0.5; var d := m.distance_to(mid)
				if d > r or a.distance_squared_to(b) < 60.0: continue
				if not best.has(n) or best[n][4] > d: best[n] = [m, (b - a).angle(), city.names[n], city.ec[e], d]
	var out: Array = best.values(); out.sort_custom(func(a, b): return a[4] + a[3] * 25.0 < b[4] + b[3] * 25.0)
	return out


func _near_names() -> void:
	if _roads_at.distance_to(mid) < 22.0: return
	_roads_at = mid; _roads = _lane_names(size.x * 0.46 / zoom)


func _names_small(taken: Array) -> void:
	taken.append(Rect2(size * 0.5 - Vector2(15, 15), Vector2(30, 30))); taken.append(Rect2(size.x - 40, 0, 40, 44)); var n := 0
	for r in _roads:
		if _along_road(_to(r[0]), r[1], r[2], 12, taken): n += 1
		if n >= 5: return


## A name written along its road.
func _along_road(p: Vector2, turn: float, t: String, fs: int, taken: Array) -> bool:
	if turn > PI / 2: turn -= PI
	elif turn < -PI / 2: turn += PI
	var w := UI.bold.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var h := Vector2(absf(cos(turn)) * w + absf(sin(turn)) * fs, absf(sin(turn)) * w + absf(cos(turn)) * fs) * 0.5
	if small: p = p.clamp(h + Vector2(4, 4), (size - h - Vector2(4, 4)).max(h + Vector2(4, 4))) # slide along to fit
	var r := Rect2(p - h, h * 2.0)
	if not _view.encloses(r): return false
	# a slanting name only fills a thin strip of its box, so test along it
	var d := Vector2.from_angle(turn); var bits := []
	for k in maxi(1, int(w / fs)) + 1: bits.append(Rect2(p + d * (-w * 0.5 + k * fs) - Vector2(fs, fs) * 0.55, Vector2(fs, fs) * 1.1))
	for q in taken: for b in bits: if q.intersects(b): return false
	taken.append_array(bits)
	ink.draw_set_transform(p, turn)
	ink.draw_string_outline(UI.bold, Vector2(-w / 2, fs * 0.34), t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 6, PAPER); ink.draw_string(UI.bold, Vector2(-w / 2, fs * 0.34), t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.INK)
	ink.draw_set_transform(Vector2.ZERO)
	return true


func _stops_in_view(taken: Array) -> void:
	var lo: Vector2i = city.cell_at(_from(Vector2.ZERO).x, _from(Vector2.ZERO).y); var hi: Vector2i = city.cell_at(_from(size).x, _from(size).y)
	for i in range(lo.x, hi.x + 1):
		for j in range(lo.y, hi.y + 1):
			var c := Vector2i(i, j)
			if not city.has(c): continue
			for h in range(city.chi[city.id(c)], city.chi[city.id(c) + 1]):
				var q: Array = city.along(city.he[h], city.ht[h]); var d: Vector2 = q[1]; var p := _to(q[0] + Vector2(d.y, -d.x) * (1.0 if city.hs[h] else -1.0) * 9.0)
				if not _view.has_point(p): continue
				ink.draw_rect(Rect2(p - Vector2(6, 6), Vector2(12, 12)), Color("1d4f9e")); ink.draw_string(UI.bold, p + Vector2(-4, 4), "B", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("fffaf0"))
				if zoom > 0.8: _label(UI.bold, p + Vector2(0, 13), city.names[city.hn[h]], 11, Color("1d4f9e"), taken)


## The flag over the player on the full map, in words.
func _here(me: Vector2) -> void:
	var p: Vector2 = game.here(); var n: Dictionary = city.nearest(p.x, p.y); var st: String = game.street(n.edge) if not n.is_empty() else ""
	var a: String = "You are in " + game.area(p); var b: String = ("on " + st if st != "" else "on a small lane") + ", facing " + game.wind(game.heading()) + ", %d m above sea" % city.metres_up(p.x, p.y)
	var w := maxf(UI.big.get_string_size(a, HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x, UI.bold.get_string_size(b, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x) + 24.0
	var on := Rect2(Vector2.ZERO, size).has_point(me); var at := Vector2(clampf(me.x - w / 2, 12.0, maxf(12.0, size.x - w - 12.0)), me.y - 84.0) if on else Vector2(14, 78)
	if at.y < 78.0: at.y = me.y + 26.0 if on else 78.0
	ink.draw_rect(Rect2(at, Vector2(w, 56)), UI.ROAD); ink.draw_rect(Rect2(at, Vector2(w, 56)), UI.INK, false, 3.0)
	if on and at.y < me.y: ink.draw_colored_polygon(PackedVector2Array([Vector2(me.x - 9, at.y + 56), Vector2(me.x + 9, at.y + 56), Vector2(me.x, at.y + 68)]), UI.INK)
	ink.draw_string(UI.big, at + Vector2(12, 27), a, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color.WHITE); ink.draw_string(UI.bold, at + Vector2(12, 46), b, HORIZONTAL_ALIGNMENT_LEFT, -1, 14, Color.WHITE)


func _north(c: Vector2, r: float) -> void:
	ink.draw_circle(c, r, PAPER, true, -1, true); ink.draw_circle(c, r, UI.INK, false, 2.2, true)
	ink.draw_colored_polygon(PackedVector2Array([c + Vector2(0, -r * 1.25), c + Vector2(r * 0.42, -r * 0.45), c + Vector2(-r * 0.42, -r * 0.45)]), UI.ROAD)
	var fs := int(r * 1.15); ink.draw_string(UI.bold, c + Vector2(-UI.bold.get_string_size("N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x / 2, r * 0.66), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, fs, UI.INK)


func _flower(c: Vector2, r: float) -> void:
	for q in [[1.25, UI.INK], [1.0, Color("f08dba")]]:
		for k in 5: ink.draw_circle(c + Vector2.from_angle(-PI / 2 + k * TAU / 5) * r * 0.55, r * 0.46 * q[0], q[1], true, -1, true)
	ink.draw_circle(c, r * 0.3, UI.SUN, true, -1, true)


func _gym(p: Vector2, gym: bool) -> void:
	if not gym: ink.draw_circle(p, 5.5, Color("3f7f3a"), true, -1, true); ink.draw_circle(p, 3.0, UI.SUN, true, -1, true); return
	# a dumb-bell
	for q in [[1.3, UI.INK], [0.0, Color("57a845")]]:
		var w: float = q[0]; ink.draw_rect(Rect2(p - Vector2(7 + w, 1 + w), Vector2(14 + w * 2, 2 + w * 2)), q[1])
		for x in [-6.5, 3.5]: ink.draw_rect(Rect2(p + Vector2(x - w, -5 - w), Vector2(3 + w * 2, 10 + w * 2)), q[1])


func _star(c: Vector2, r: float, got: bool) -> void:
	var p := PackedVector2Array()
	for k in 10: p.append(c + Vector2.from_angle(-PI / 2 + k * PI / 5) * (r if k % 2 == 0 else r * 0.46))
	ink.draw_colored_polygon(p, UI.SUN if got else Color("fffaf0")); p.append(p[0]); ink.draw_polyline(p, UI.INK, 2.0, true)


func _metro(p: Vector2) -> void:
	ink.draw_rect(Rect2(p - Vector2(6.5, 6.5), Vector2(13, 13)), METRO[0]); ink.draw_rect(Rect2(p - Vector2(6.5, 6.5), Vector2(13, 13)), Color("fffaf0"), false, 1.6)
	ink.draw_string(UI.bold, p + Vector2(-5, 4), "M", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("fffaf0"))
