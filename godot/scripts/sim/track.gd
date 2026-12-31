extends RefCounted
## Port of the runtime half of Dustline's src/track.js and src/solids.js.
## Road shape, terrain heights, walls and corner calls are baked from the original code.

const Pack = preload("res://scripts/sim/pack.gd")
const DS := 2.0

var stage: Dictionary
var n := 0
var w := 0.0
var blend0 := 0.0
var blend := 0.0
var length := 0.0
var start := 0.0
var finish := 0.0
var hint := 0
var x := PackedFloat64Array()
var y := PackedFloat64Array()
var z := PackedFloat64Array()
var a := PackedFloat64Array()
var k := PackedFloat64Array()
var sa := PackedFloat64Array()
var ca := PackedFloat64Array()
var flags := PackedByteArray()
var far := PackedFloat32Array()
var names: Array = []
var notes: Array = []
var minX := 0.0
var minZ := 0.0
var cell := 6.0
var nx := 0
var nz := 0
var off := ""
var pace = null
var solids := PackedFloat64Array()
var cells := {}

# Result of nearest()
var qi := 0
var qs := 0.0
var qleft := 0.0
var qd := 0.0
var qh := 0.0
# Result of sample()
var gh := 0.0
var gs := ""

var _u := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
var _grip := PackedFloat64Array()
var _grip_key := 0


static func load_stage(s: Dictionary):
	var t = load("res://scripts/sim/track.gd").new()
	t.setup(s, Pack.read("res://assets/stages/%s.dlt" % s.id))
	return t


func setup(s: Dictionary, d: Dictionary) -> void:
	stage = s
	off = s.off
	n = d.n; w = d.w; blend0 = d.blend0; blend = d.blend; length = d.length; start = d.start; finish = d.finish
	x = d.x; y = d.y; z = d.z; a = d.a; k = d.k; flags = d.flags; far = d.far; names = d.names.duplicate()
	minX = d.minX; minZ = d.minZ; cell = d.cell; nx = d.nx; nz = d.nz
	pace = d.get("pace")
	sa.resize(n); ca.resize(n)
	for i in n:
		sa[i] = sin(a[i]); ca[i] = cos(a[i])
	for q in d.notes:
		notes.append({"s": float(q[0]), "end": float(q[1]), "dir": int(q[2]), "grade": int(q[3])})
	solids = d.solids
	for i in solids.size() / 3:
		var key := _key(floori(solids[i * 3] / 12.0), floori(solids[i * 3 + 1] / 12.0))
		if not cells.has(key):
			cells[key] = []
		cells[key].append(i * 3)


static func _key(i: int, j: int) -> int:
	return (i + 5000) * 10007 + j + 5000


## Collide the car with everything near it, in the original order. Calls back with each impact.
func collide(car) -> PackedFloat64Array:
	var hits := PackedFloat64Array()
	var ci := floori(car.x / 12.0)
	var cj := floori(car.z / 12.0)
	for i in range(-1, 2):
		for j in range(-1, 2):
			var l = cells.get(_key(ci + i, cj + j))
			if l != null:
				for o in l:
					var v: float = car.collide(solids[o], solids[o + 1], solids[o + 2])
					if v > 1.0:
						hits.append(v)
	return hits


func surface_at(i: int) -> String:
	return names[flags[i] >> 2]


func has_wall(side: int, i: int) -> bool:
	return (flags[i] & (1 << side)) != 0


func far_height(px: float, pz: float) -> float:
	var u := minf(nx - 1.001, maxf(0.0, (px - minX) / cell))
	var v := minf(nz - 1.001, maxf(0.0, (pz - minZ) / cell))
	var i := int(u)
	var j := int(v)
	var f := u - i
	var g := v - j
	var q := j * nx + i
	return (far[q] * (1.0 - f) + far[q + 1] * f) * (1.0 - g) + (far[q + nx] * (1.0 - f) + far[q + nx + 1] * f) * g


func nearest(px: float, pz: float, h: int = -1, span: int = 14) -> void:
	var lo := 0
	var hi := n - 1
	var st := 1
	if h >= 0:
		lo = maxi(0, h - span); hi = mini(n - 1, h + span)
	else:
		st = 6
	var bi := lo
	var bd := 1e18
	var i := lo
	while i <= hi:
		var u := px - x[i]
		var v := pz - z[i]
		var d := u * u + v * v
		if d < bd:
			bd = d; bi = i
		i += st
	if st > 1:
		for j in range(maxi(0, bi - 6), mini(n - 1, bi + 6) + 1):
			var u := px - x[j]
			var v := pz - z[j]
			var d := u * u + v * v
			if d < bd:
				bd = d; bi = j
	var s_ := sa[bi]
	var c_ := ca[bi]
	var dx := px - x[bi]
	var dz := pz - z[bi]
	var along := minf(DS, maxf(-DS, dx * s_ + dz * c_))
	var o := mini(n - 1, maxi(0, bi + (1 if along >= 0.0 else -1)))
	qi = bi
	qs = bi * DS + along
	qleft = dx * c_ - dz * s_
	qd = sqrt(bd)
	qh = y[bi] + ((y[o] - y[bi]) * absf(along)) / DS


func sample(px: float, pz: float) -> void:
	nearest(px, pz, hint)
	if qd > w + 25.0:
		nearest(px, pz, hint, 45)
	hint = qi
	var o := absf(qleft)
	if o > qd + 2.0:
		o = qd
	var t := clampf((o - (w + blend0)) / blend, 0.0, 1.0)
	t = t * t * (3.0 - 2.0 * t)
	gh = qh * (1.0 - t) + far_height(px, pz) * t if t > 0.0 else qh
	gs = names[flags[qi] >> 2] if o < w + 0.3 else off


## Ground height without disturbing the physics' search hint.
func peek(px: float, pz: float) -> float:
	var h := hint
	sample(px, pz)
	hint = h
	return gh


static func wrapa(v: float) -> float:
	return atan2(sin(v), cos(v))


func fence(car, h: int) -> float:
	if car.legacy:
		return _fence_legacy(car, h)
	nearest(car.x, car.z, h)
	var s := 0 if qleft > 0.0 else 1
	if (flags[qi] & (1 << s)) == 0 or car.y - qh > 1.6:
		return 0.0
	var i := qi
	var g := -1.0 if s == 1 else 1.0
	var lx := ca[i] * g
	var lz := -sa[i] * g
	var lim := w + 0.94
	var hit := 0.0
	var bs: float = car.box_side
	for c in 4:
		var l := bs if c % 2 == 0 else -bs
		var f: float = car.box_front if c < 2 else car.box_back
		var sy := sin(car.yaw)
		var cy := cos(car.yaw)
		var px: float = car.x + l * cy + f * sy
		var pz: float = car.z - l * sy + f * cy
		var over := (px - x[i]) * lx + (pz - z[i]) * lz - lim
		if over > 0.0 and over < 4.0:
			hit = maxf(hit, car.contact(l, f, -lx, -lz, over))
	if hit > 0.0 and car.h_wall != 0.0:
		var e := wrapa(a[i] - car.yaw)
		if absf(e) < 1.3:
			car.yawRate += e * car.h_wall * minf(1.0, hit * 0.25)
	return hit


func _fence_legacy(car, h: int) -> float:
	nearest(car.x, car.z, h)
	var s := 0 if qleft > 0.0 else 1
	var over := absf(qleft) - (w + 1.0 - 0.75)
	if over <= 0.0 or over > 3.0 or not has_wall(s, qi):
		return 0.0
	var g := -1.0 if qleft > 0.0 else 1.0
	var fx := ca[qi] * g
	var fz := -sa[qi] * g
	car.x += fx * over; car.z += fz * over
	var vn: float = car.vx * fx + car.vz * fz
	if vn >= 0.0:
		return 0.0
	car.vx -= fx * vn * 1.2; car.vz -= fz * vn * 1.2
	var f := 1.0 - minf(0.12, -vn * 0.012)
	car.vx *= f; car.vz *= f
	var e := wrapa(a[qi] - car.yaw)
	if absf(e) < 1.3:
		car.yawRate += e * minf(1.0, -vn * 0.25)
	return -vn


func idx(s: float) -> int:
	return mini(n - 1, maxi(0, int(floorf(s / DS + 0.5))))


func next_note(s: float):
	for q in notes:
		if q.end - 6.0 > s:
			return q
	return null


func _grips(car) -> PackedFloat64Array:
	if _grip_key != car.get_instance_id():
		_grip_key = car.get_instance_id()
		_grip = PackedFloat64Array()
		for nm in names:
			if car.legacy:
				var L = load("res://scripts/sim/legacy.gd")
				_grip.append(L.surfaces()[nm].mu * L.GRIP * minf(car.spec.grip[0], car.spec.grip[1]))
			else:
				_grip.append(car.grip_on(nm))
	return _grip


## Simple driver used by tests. Returns [steer, gas, brake, hand].
func autopilot(car, skill: float = 0.85) -> PackedFloat64Array:
	nearest(car.x, car.z, hint)
	var s0 := qs
	var sp: float = car.speed
	var v := maxf(3.0, sp)
	var look := idx(s0 + 3.5 + v * 0.42)
	var want := atan2(x[look] - car.x, z[look] - car.z)
	var da: float = car.drift_angle()
	var err: float = want - car.yaw - (0.6 * da if (not car.legacy and car.h_flow != 0.0) else 0.0)
	err = wrapa(err)
	var gr := _grips(car)
	var lim := 60.0
	for d in range(0, 240, 4):
		var i := mini(n - 1, maxi(0, int(floorf((s0 + d) / DS + 0.5))))
		var mu := gr[flags[i] >> 2] * 0.92 * skill
		lim = minf(lim, sqrt((mu * 9.81) / maxf(absf(k[i]), 1e-4) + 2.0 * mu * 0.6 * 9.81 * d))
	var dv := lim - sp
	var u := _u
	if car.slide and car.slide.mode == 1:
		var e := wrapa(want - car.yaw - da)
		car.slide.guide(sp, e, 3.5 + v * 0.42, k[idx(s0 + 8.0)], dv, u)
		return u
	u[0] = maxf(-1.0, minf(1.0, -(err * 2.6 - car.yawRate * 0.12)))
	u[1] = minf(1.0, dv * 0.5) * (0.25 if absf(da) > 0.16 else 1.0) if dv > 0.0 else 0.0
	u[2] = minf(1.0, -dv * 0.25) if dv < -1.0 else 0.0
	u[3] = 0.0
	if car.slide:
		car.slide.calm_input(u)
	return u


## True when the car is going too fast for a bend it is about to reach.
func too_fast(car, s: float) -> bool:
	var v: float = car.speed
	if car.legacy or v < 9.0:
		return false
	var gr := _grips(car)
	var d := 4.0
	while d < 30.0 + v * 4.5:
		var i := idx(s + d)
		var mu := gr[flags[i] >> 2] * 0.8
		var kk := absf(k[i])
		if kk > 1.0 / 220.0 and v * v > (mu * 9.81) / kk + 2.0 * mu * 0.62 * 9.81 * maxf(0.0, d - v * 0.35):
			return true
		d += 5.0
	return false


## Which way the road is from a car that has left it (left positive), or NAN while on the road.
func way_back(car) -> float:
	nearest(car.x, car.z, hint, 45)
	if qd < w + 4.0:
		return NAN
	var i := idx(qs + 8.0)
	return wrapa(atan2(x[i] - car.x, z[i] - car.z) - car.yaw)


## Fusion's road sense: 0 while a slide stays on the road, above 0 when it is about to leave on the left.
func edge(c, ahead: float = 0.75) -> float:
	var v: float = c.speed
	if v < 6.0:
		return 0.0
	var way: float = c.yaw + atan2(c.vl, c.vf) + clampf(c.yawRate, -1.5, 1.5) * ahead * 0.5
	var L := v * ahead
	nearest(c.x + sin(way) * L, c.z + cos(way) * L, hint, 36)
	var over := absf(qleft) - (w - 1.6)
	return signf(qleft) * minf(1.0, over / 3.0) if over > 0.0 else 0.0
