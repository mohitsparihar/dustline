extends Node3D
## Moving traffic and people. Everything keeps to the left, follows the streets, and waits for a dog in the road.

const Kit = preload("res://scripts/city/city_kit.gd")
const KINDS := ["auto", "hatch", "suv", "taxi", "bus", "truck", "bike", "walker", "sari"]
const LEN := {"auto": 2.7, "hatch": 3.7, "suv": 4.2, "taxi": 3.7, "bus": 11.3, "truck": 7.0, "bike": 1.9, "walker": 0.4, "sari": 0.4}
const WIDE := {"auto": 0.66, "hatch": 0.8, "suv": 0.9, "taxi": 0.8, "bus": 1.27, "truck": 1.17, "bike": 0.35, "walker": 0.25, "sari": 0.25}
const PAINT := ["f4f1ea", "c9ced2", "8f2f2a", "3f5f86", "2b2a3f", "b9b2a4", "e2452b", "f5c22e", "5a8f7b", "f4f1ea"]
const SPEED := [19.0, 16.0, 12.5, 11.0, 9.5, 6.5, 4.0]


class Mover:
	var kind := ""
	var foot := false
	var e := 0
	var dir := 1
	var s := 0.0
	var j := 0
	var off := 0.0
	var v := 0.0
	var top := 1.0
	var pos := Vector3.ZERO
	var fwd := Vector2(0, 1)
	var yaw := 0.0
	var pitch := 0.0
	var col := Color.WHITE
	var turn := PackedVector2Array()
	var tl := 1.0
	var tu := 0.0
	var ty := Vector2.ZERO
	var gap := 99.0
	var stuck := 0.0
	var brave := 0.0
	var hold := 0.0
	var ph := 0.0
	var honked := 0.0
	var last := -1             # the stop it has just called at
	var route := ""
	var dodge := 0.0


var city
var world
var movers: Array = []
var want := 70
var people := 40
var me := Vector2.ZERO
var me_y := 0.0
var me_r := 1.4
var me_v := Vector2.ZERO
var honk: Callable
var _mm := {}
var _grid := {}
var _tick := 0
var _first := true
var trains := []
var _numbers: Array = []


func setup(c, w) -> void:
	city = c; world = w
	for k in KINDS + ["coach"]:
		var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = true; mm.use_custom_data = true; mm.mesh = Kit.mesh(k); mm.instance_count = 72
		for i in 72: mm.set_instance_color(i, Color.WHITE)
		mm.visible_instance_count = 0
		var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = Kit.mat("city_prop"); mi.custom_aabb = AABB(Vector3(-1e5, -1e3, -1e5), Vector3(2e5, 2e3, 2e5))
		add_child(mi); _mm[k] = mm
	for i in 12:
		var t := Label3D.new(); t.font = load("res://assets/fonts/body-bold.woff2"); t.font_size = 48; t.pixel_size = 0.0066; t.outline_size = 0; t.double_sided = false; t.modulate = Color("ffb02e"); t.visible = false; add_child(t); _numbers.append(t)
	for l in city.metros.size() - 1:
		if city.metrok[l] & 16: continue
		var a: int = city.metros[l]; var b: int = city.metros[l + 1]
		if b - a < 60: continue
		var S := PackedFloat32Array([0.0])
		for i in range(a + 1, b): S.append(S[S.size() - 1] + city.metrov[i].distance_to(city.metrov[i - 1]))
		trains.append({"a": a, "s": S, "len": S[S.size() - 1], "line": city.metrok[l] & 15})


func clear() -> void:
	movers.clear(); _first = true


func _offset(m: Mover) -> void:
	var hw: float = city.ew[m.e] * 0.1
	if m.foot:
		var wk: float = 1.15 if city.ec[m.e] <= 4 else 0.6
		m.off = (hw + wk) * signf(m.off if m.off != 0.0 else 1.0)
		if city.ef[m.e] & 8 and m.off * m.dir < 0.0: m.off = -m.off
		return
	var one: bool = city.ef[m.e] & 1
	var n: int = maxi(1, city.ek[m.e] if one else city.ek[m.e] / 2)
	var lw := (2.0 * hw if one else hw) / n
	var lane := 0 if m.kind in ["bus", "truck"] else randi() % n
	m.off = hw - lw * (lane + 0.5)
	if m.kind == "bike": m.off += lw * 0.22
	elif n == 1: m.off = maxf(m.off, hw - 1.9)


func _at(m: Mover) -> void:
	var a: int = city.es[m.e]; var b: int = city.es[m.e + 1]; var S: PackedFloat32Array = world._along(m.e)
	while m.j < b - a - 2 and S[m.j + 1] < m.s: m.j += 1
	while m.j > 0 and S[m.j] > m.s: m.j -= 1
	var i := a + m.j; var l := maxf(S[m.j + 1] - S[m.j], 0.01); var t := (m.s - S[m.j]) / l
	var P: PackedVector2Array = city.pts
	var d := (P[i + 1] - P[i]) / l * m.dir
	var p := P[i].lerp(P[i + 1], t) + Vector2(d.y, -d.x) * (m.off + m.dodge)
	var h0: float = city.ph[i] * 0.1; var h1: float = city.ph[i + 1] * 0.1
	m.fwd = d
	m.pos = Vector3(p.x, lerpf(h0, h1, t) + (0.13 if m.foot else 0.02), p.y)
	m.pitch = -atan2((h1 - h0) * m.dir, l)


func _next(m: Mover) -> bool:
	var n: int = city.eb[m.e] if m.dir > 0 else city.ea[m.e]
	var best := -1; var bw := -1.0
	var L: PackedInt32Array = city.edges_at(n)
	for e in L:
		if e == m.e: continue
		var out: bool = city.ea[e] == n
		if not m.foot and not out and city.ef[e] & 1: continue
		var cls: int = city.ec[e]
		if not m.foot and cls == 6 and m.kind in ["bus", "truck", "suv"]: continue
		if m.foot and (cls == 0 or city.ef[e] & (2 | 4)): continue
		var k: int = city.es[e] if out else city.es[e + 1] - 1
		var d: Vector2 = (city.pts[k + (1 if out else -1)] - city.pts[k]).normalized()
		var w := randf() * 0.9 + m.fwd.dot(d) * 0.8 - absf(cls - city.ec[m.e]) * 0.15 - (0.8 if cls >= 5 and city.ec[m.e] < 5 and not m.foot else 0.0)
		if w > bw: bw = w; best = e
	if best < 0:
		if not m.foot and city.ef[m.e] & 1: return false
		best = m.e
		if L.size() > 1 and not m.foot: return false
	var p0 := Vector2(m.pos.x, m.pos.z); var d0 := m.fwd; var y0 := m.pos.y
	var was_out: bool = city.ea[best] == n
	if best == m.e: m.dir = -m.dir
	else: m.dir = 1 if was_out else -1
	m.e = best
	var S: PackedFloat32Array = world._along(best); var len := S[S.size() - 1]
	var t0: float = city.e0[best] * 0.2; var t1: float = city.e1[best] * 0.2
	m.s = minf(t0, len * 0.45) if m.dir > 0 else maxf(len - t1, len * 0.55)
	m.j = 0 if m.dir > 0 else S.size() - 2
	_offset(m); _at(m)
	var p1 := Vector2(m.pos.x, m.pos.z); var k := p0.distance_to(p1) * 0.4
	m.turn = PackedVector2Array([p0, p0 + d0 * k, p1 - m.fwd * k, p1]); m.ty = Vector2(y0, m.pos.y); m.tu = 0.0; m.tl = maxf(0.3, k * 2.7)
	return true


func _spawn(foot: bool) -> void:
	var r := randf_range(18.0 if _first else 120.0, 230.0) if not foot else randf_range(8.0 if _first else 55.0, 110.0)
	var q := me + Vector2.from_angle(randf() * TAU) * r
	var c: Vector2i = city.cell_at(q.x, q.y)
	if not city.has(c): return
	var id: int = city.id(c); var n: int = city.csi[id + 1] - city.csi[id]
	if n == 0: return
	var i: int = city.cs[city.csi[id] + randi() % n]
	var e: int = city.pe[i]; var cls: int = city.ec[e]
	if not foot and randf() < [0.0, 0.0, 0.0, 0.0, 0.1, 0.82, 0.93][cls]: return
	if foot and (cls == 0 or city.ef[e] & (2 | 4)): return
	if city.pts[i].distance_to(me) < (12.0 if _first else 45.0): return
	var m := Mover.new(); m.foot = foot; m.e = e
	if foot: m.kind = "sari" if randf() < 0.45 else "walker"
	else:
		var x := randf()
		if cls in [1, 2, 3] and randf() < 0.07: x = 0.93
		m.kind = "bike" if x < 0.34 else ("auto" if x < 0.56 else ("hatch" if x < 0.75 else ("suv" if x < 0.86 else ("taxi" if x < 0.91 else ("bus" if x < 0.96 else "truck")))))
		if cls >= 5 and m.kind in ["bus", "truck"]: m.kind = "auto"
	m.dir = 1 if city.ef[e] & 1 and not foot else (1 if randf() < 0.5 else -1)
	m.off = 1.0 if randf() < 0.5 else -1.0
	var S: PackedFloat32Array = world._along(e)
	m.j = i - city.es[e]; m.s = S[m.j]
	m.top = randf_range(0.8, 1.15); m.ph = randf() * 9.0
	match m.kind:
		"auto": m.col = Color("2f8f4a") if randf() < 0.85 else Color("2b2a3f")
		"bus": m.col = Color(["2f6fc0", "3a8fd0", "2f6fc0", "2f8f6a", "c8412f"][randi() % 5])
		"truck": m.col = Color(["c8742a", "3f7f86", "b9a24a"][randi() % 3])
		"taxi": m.col = Color("f4f1ea")
		"walker", "sari": m.col = Color.from_hsv(randf(), randf_range(0.4, 0.8), randf_range(0.65, 0.98))
		_: m.col = Color(PAINT[randi() % PAINT.size()])
	_offset(m); _at(m); m.yaw = atan2(m.fwd.x, m.fwd.y)
	m.v = 1.2 if foot else SPEED[cls] * 0.6
	movers.append(m)


func _key(p: Vector3) -> int:
	return floori(p.x / 14.0) * 73856093 ^ floori(p.z / 14.0) * 19349663


func update(dt: float, t: float) -> void:
	_tick += 1
	var cars := 0; var folk := 0
	for m in movers:
		if m.foot: folk += 1
		else: cars += 1
	for i in (120 if _first else 3):
		if cars < want: _spawn(false)
		if folk < people: _spawn(true)
		if _first:
			cars = 0; folk = 0
			for m in movers:
				if m.foot: folk += 1
				else: cars += 1
	_first = false
	_grid.clear()
	for m in movers:
		if m.foot: continue
		var k := _key(m.pos)
		if not _grid.has(k): _grid[k] = []
		_grid[k].append(m)
	var n := {}
	for k in KINDS: n[k] = 0
	var i := movers.size() - 1
	while i >= 0:
		var m: Mover = movers[i]
		if not _move(m, dt, i):
			movers.remove_at(i)
		else:
			var c: int = n[m.kind]
			if c < 72:
				var b := Basis.from_euler(Vector3(m.pitch, m.yaw, 0))
				var p := m.pos
				if m.foot:
					m.ph += m.v * dt * 4.6
					p.y += absf(sin(m.ph)) * 0.06
					b = Basis.from_euler(Vector3(0.04, m.yaw + sin(m.ph) * 0.1, sin(m.ph) * 0.07))
				elif m.kind == "bike" and not m.turn.is_empty(): b = b * Basis(Vector3.BACK, 0.12 * signf(m.turn[3].direction_to(m.turn[0]).cross(m.fwd)))
				_mm[m.kind].set_instance_transform(c, Transform3D(b, p)); _mm[m.kind].set_instance_custom_data(c, m.col)
				n[m.kind] = c + 1
		i -= 1
	for k in KINDS: _mm[k].visible_instance_count = n[k]
	_trains(t); _plates()


func _move(m: Mover, dt: float, i: int) -> bool:
	var p := Vector2(m.pos.x, m.pos.z); var far := p.distance_squared_to(me)
	if far > (72900.0 if not m.foot else 19600.0): return false
	m.hold -= dt; m.brave -= dt; m.honked -= dt
	var top: float = (1.25 if m.foot else SPEED[city.ec[m.e]]) * m.top
	if not m.turn.is_empty() and not m.foot: top = minf(top, 5.5 if absf(m.turn[3].direction_to(m.turn[0]).dot(m.fwd)) < 0.9 else 9.0)
	var yd := absf(m.pos.y - me_y)
	if m.foot:
		# People step back from a passing car.
		if far < 36.0 and yd < 2.0 and me_v.length_squared() > 9.0 and me_r > 1.0: m.dodge = move_toward(m.dodge, signf(m.off) * 1.6, dt * 6.0)
		else: m.dodge = move_toward(m.dodge, 0.0, dt)
		if m.hold > 0.0: top = 0.0
	elif (i + _tick) % 3 == 0:
		m.gap = 99.0
		var reach := 5.0 + m.v * 1.3; var hl: float = LEN[m.kind] * 0.5
		if m.brave <= 0.0:
			var seen := {}
			for q in [m.pos, m.pos + Vector3(m.fwd.x, 0, m.fwd.y) * 9.0, m.pos + Vector3(m.fwd.x, 0, m.fwd.y) * 20.0]:
				var k := _key(q)
				if seen.has(k): continue
				seen[k] = true
				for o in _grid.get(k, []):
					if o == m or absf(o.pos.y - m.pos.y) > 2.5: continue
					var u := Vector2(o.pos.x, o.pos.z) - p; var f := u.dot(m.fwd)
					if f <= 0.0 or f > reach + 12.0: continue
					if absf(u.cross(m.fwd)) < WIDE[m.kind] + WIDE[o.kind] + 0.25 and (o.fwd.dot(m.fwd) > -0.5):
						m.gap = minf(m.gap, f - hl - LEN[o.kind] * 0.5)
		var u := me + me_v * 0.4 - p; var f := u.dot(m.fwd)
		if yd < 2.5 and f > 0.0 and f < reach + 8.0 and absf(u.cross(m.fwd)) < WIDE[m.kind] + me_r:
			m.gap = minf(m.gap, f - hl - me_r)
			if m.gap < 5.0 and m.honked < 0.0 and m.v < 2.0:
				m.honked = randf_range(3.0, 9.0)
				if honk.is_valid(): honk.call(m)
	if m.hold > 0.0: top = 0.0
	if m.gap < 90.0 and not m.foot: top = minf(top, maxf(0.0, (m.gap - 1.6) * 0.9))
	m.v = move_toward(m.v, top, dt * (9.0 if top < m.v else 2.6))
	if m.v < 0.2 and not m.foot and m.hold <= 0.0:
		m.stuck += dt
		if m.stuck > 6.0: m.stuck = 0.0; m.brave = 2.5
		if m.stuck > 3.0 and far > 14400.0: return false
	else: m.stuck = 0.0
	var go := m.v * dt
	if not m.turn.is_empty():
		m.tu += go / m.tl; var u := minf(m.tu, 1.0); var w := 1.0 - u; var T := m.turn
		var q := T[0] * w * w * w + T[1] * 3.0 * w * w * u + T[2] * 3.0 * w * u * u + T[3] * u * u * u
		var d := (T[1] - T[0]) * w * w + (T[2] - T[1]) * 2.0 * w * u + (T[3] - T[2]) * u * u
		if d.length_squared() > 1e-6: m.fwd = d.normalized()
		m.pos = Vector3(q.x, lerpf(m.ty.x, m.ty.y, u), q.y)
		if u >= 1.0: m.turn = PackedVector2Array()
	else:
		m.s += go * m.dir
		var S: PackedFloat32Array = world._along(m.e); var L := S[S.size() - 1]
		if (m.dir > 0 and m.s >= L - minf(city.e1[m.e] * 0.2, L * 0.45)) or (m.dir < 0 and m.s <= minf(city.e0[m.e] * 0.2, L * 0.45)):
			if not _next(m): return false
		else:
			_at(m)
			if m.kind == "bus": _call(m, go)
	m.yaw = lerp_angle(m.yaw, atan2(m.fwd.x, m.fwd.y), 1.0 - exp(-dt * 9.0))
	return true


## A bus pulls up at each stop on its side of the street.
func _call(m: Mover, go: float) -> void:
	for h in city.halts_on(m.e):
		if (city.hs[h] == 1) != (m.dir > 0) or m.last == h: continue
		var left: float = (city.ht[h] - m.s) * m.dir
		if left > -1.0 and left < maxf(1.5, go * 2.0):
			m.last = h; m.hold = randf_range(3.0, 5.5); m.v = 0.0
			if m.route == "": m.route = _route(h)
		elif left > 0.0 and left < 22.0: m.v = minf(m.v, 1.0 + left * 0.45)


func _route(h: int) -> String:
	var r: PackedStringArray = city.names[city.hr[h]].split("  ", false)
	return r[randi() % r.size()] if r.size() > 0 else ""


## Route numbers on the buses near you, front and back.
func _plates() -> void:
	var n := 0
	for m in movers:
		if m.kind != "bus" or n >= _numbers.size() - 1: continue
		if Vector2(m.pos.x, m.pos.z).distance_squared_to(me) > 4900.0: continue
		if m.route == "":
			var h: PackedInt32Array = city.halts_on(m.e); m.route = _route(h[0]) if h.size() > 0 else ["500-D", "201-R", "335-E", "G-3", "KIA-9", "600-F", "356-C"][randi() % 7]
		for s: float in [1.0, -1.0]:
			var t: Label3D = _numbers[n]; n += 1; var x: float = m.pos.x + sin(m.yaw) * 5.69 * s; var z: float = m.pos.z + cos(m.yaw) * 5.69 * s
			t.visible = true; t.text = m.route; t.rotation = Vector3(0, m.yaw + (0.0 if s > 0 else PI), 0)
			t.position = Vector3(x, m.pos.y + 2.86 + city.land(x, z) - sin(m.pitch) * 5.69 * s, z)
	for k in range(n, _numbers.size()): _numbers[k].visible = false


## Bumps between the player's car and the traffic. Returns the hardest, in m/s.
func solid(car) -> float:
	var hit := 0.0
	for m in movers:
		if m.foot or absf(m.pos.y - me_y) > 2.0: continue
		var u := Vector2(m.pos.x - car.x, m.pos.z - car.z); var hl: float = LEN[m.kind] * 0.5; var w: float = WIDE[m.kind]
		if u.length_squared() > pow(hl + 4.0, 2): continue
		var n := maxi(1, roundi(hl / w) - 1)
		for k in range(-n, n + 1):
			var f := (hl - w) * k / n
			var h: float = car.collide(m.pos.x + m.fwd.x * f, m.pos.z + m.fwd.y * f, w)
			if h > 0.0:
				hit = maxf(hit, h)
				if h > 1.0: m.hold = 2.5; m.v = 0.0
	return hit


func _trains(t: float) -> void:
	var n := 0; var mm: MultiMesh = _mm.coach
	var cols := [Color("7a3f9a"), Color("2f8f5a"), Color("f5c22e"), Color("e8829f"), Color("2f6fc0")]
	for L in trains:
		var runs := maxi(1, int(L.len / 2600.0))
		for k in runs * 2:
			var back: bool = k % 2 == 1
			var s := fposmod(t * 15.0 + (k / 2) * L.len / runs + (900.0 if back else 0.0), L.len)
			if back: s = L.len - s
			for c in 6:
				var q := s - c * 21.0
				if q < 2.0 or q > L.len - 2.0 or n >= 72: continue
				var S: PackedFloat32Array = L.s
				var i := clampi(S.bsearch(q) - 1, 0, S.size() - 2)
				var a: Vector2 = city.metrov[L.a + i]; var b: Vector2 = city.metrov[L.a + i + 1]
				var p := a.lerp(b, (q - S[i]) / maxf(S[i + 1] - S[i], 0.01))
				if p.distance_squared_to(me) > 1.4e6: break
				var d := (b - a).normalized(); var l := Vector2(d.y, -d.x) * (2.1 if not back else -2.1)
				mm.set_instance_transform(n, Transform3D(Basis(Vector3.UP, atan2(d.x, d.y)), Vector3(p.x + l.x, 10.75, p.y + l.y)))
				mm.set_instance_custom_data(n, cols[L.line % 5]); n += 1
	mm.visible_instance_count = n
