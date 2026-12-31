extends RefCounted
## Enhanced visible motion for a car model. Only drawing: nothing here reaches the simulation.
## The chassis (and so the wheels) sits on the plane through the four contact patches. The body rides
## on that plane on its own springs, and is kept within each corner's suspension travel so the wheels
## stay in their arches. Works best with vehicle_plus.gd, and also with the faithful and legacy cars.
##
## Signs: roll > 0 lifts the left side, pitch > 0 lifts the nose, heave > 0 lifts the body.

# roll, dive, squat: degrees of lean at 1 g. hz: how quickly the body moves. zeta: how soon it settles.
# up, down: metres a wheel may rise into or drop out of its arch. shake: how much road texture gets through.
const LOOKS := {
	"titli": {"roll": 7.8, "dive": 4.7, "squat": 5.0, "hz": 1.75, "zeta": 0.40, "up": 0.115, "down": 0.11, "shake": 1.25},
	"nawab": {"roll": 9.5, "dive": 5.4, "squat": 6.5, "hz": 1.15, "zeta": 0.32, "up": 0.138, "down": 0.132, "shake": 0.8},
	"pahadi": {"roll": 8.7, "dive": 5.2, "squat": 6.0, "hz": 1.35, "zeta": 0.42, "up": 0.149, "down": 0.154, "shake": 0.7},
	"raftaar": {"roll": 5.4, "dive": 3.8, "squat": 4.6, "hz": 2.2, "zeta": 0.50, "up": 0.103, "down": 0.099, "shake": 1.3},
	"garuda": {"roll": 6.5, "dive": 4.5, "squat": 5.6, "hz": 1.9, "zeta": 0.44, "up": 0.138, "down": 0.132, "shake": 0.9},
	"mayur": {"roll": 6.0, "dive": 4.0, "squat": 5.4, "hz": 1.8, "zeta": 0.48, "up": 0.115, "down": 0.11, "shake": 0.95},
	"cheetal": {"roll": 5.2, "dive": 3.7, "squat": 5.0, "hz": 2.25, "zeta": 0.48, "up": 0.103, "down": 0.099, "shake": 1.2},
	"gajraj": {"roll": 9.0, "dive": 4.9, "squat": 6.0, "hz": 1.15, "zeta": 0.40, "up": 0.161, "down": 0.165, "shake": 0.65},
}
# Road texture per surface, 0..1.
const TEXTURE := {"track": 0.05, "tarmac": 0.1, "wet": 0.12, "ice": 0.15, "broken": 0.6, "gravel": 0.5, "snow": 0.35,
	"sand": 0.4, "mud": 0.55, "grass": 0.6, "rough": 1.0, "drift": 0.5, "dune": 0.6}

const SPIN_MAX := 0.5   # most a wheel is drawn turning in one frame, rad

var amount := 1.0   # overall scale of the body's lean, for tuning

# ---- Readable state ----
var roll := 0.0
var pitch := 0.0
var heave := 0.0
var twist := 0.0       # body yaw against the wheels, rad
var surge := 0.0       # body shift forward, m
var slip_x := 0.0      # body shift left, m
var g_long := 0.0      # smoothed accelerations driving the body, m/s2
var g_lat := 0.0
var jolt := 0.0        # 0..1 strength of a recent hit or landing, fading
var rumble := 0.0      # 0..1 road texture now
var grounded := 1.0    # 1 on the ground, 0 in the air, eased
var travel := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])   # wheel rise into its arch, m
var contact := PackedVector3Array([Vector3.ZERO, Vector3.ZERO, Vector3.ZERO, Vector3.ZERO])   # drawn contact patches

# ---- setup ----
var _set := false
var _k_roll := 0.0
var _k_dive := 0.0
var _k_squat := 0.0
var _w := 10.0
var _z := 0.45
var up_max := 0.1
var down_max := 0.1
var _shake := 1.0
var _heft := 1.0
var _R := 0.3
var _wb := 2.5
var _trk := 1.5
var _cg := 0.5
var _mid := 0.0
var _rear := 0.5
var _rest: Array[Vector3] = []
var _plus := false

# ---- state ----
var _live := false
var _vr := 0.0
var _vp := 0.0
var _vh := 0.0
var _vt := 0.0
var _vs := 0.0
var _vx := 0.0
var _jr := 0.0
var _jp := 0.0
var _jh := 0.0
var _jvr := 0.0
var _jvp := 0.0
var _jvh := 0.0
var _fp := 0.0
var _fr := 0.0
var _fy := 0.0
var _air := 0.0
var _odo := 0.0
var _clock := 0.0
var _tex := 0.0
var _hop := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
var _wy := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
var _spin := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
var _steer := 0.0
var _last := Vector3.ZERO
var _pv := Vector3.ZERO
var _acc := Vector3.ZERO
var _acc_t := 0.0
var _pyr := 0.0
var _yacc := 0.0
var _gear := 0
var _thr := 0.0
var _cool := 0.0
var _hit_q := Vector2.ZERO   # queued hit: strength, side
var _land_q := 0.0
var _fix := Vector3.ZERO     # eased correction that keeps wheels in their arches


func setup(model, c) -> void:
	var S: Dictionary = c.spec
	_R = S.radius; _wb = S.wheelbase; _trk = S.track; _cg = S.cg
	_mid = _wb * (0.5 - float(S.front))
	_rear = S.drive[1]
	var stiff: float = S.get("stiff", 110.0)
	var soft := clampf(110.0 / stiff, 0.6, 1.6)
	_heft = clampf(float(S.mass) / 1200.0, 0.6, 1.6)
	var L: Dictionary = LOOKS.get(S.get("id", ""), {"roll": 6.7 * pow(soft, 0.6), "dive": 4.5 * pow(soft, 0.4), "squat": 5.4 * pow(soft, 0.3),
		"hz": 1.7 / pow(soft, 0.6), "zeta": clampf(0.25 + 0.35 * float(S.get("damp", 0.6)), 0.32, 0.5), "up": 0.127, "down": 0.121, "shake": 1.0})
	_k_roll = deg_to_rad(L.roll) / 9.81
	_k_dive = deg_to_rad(L.dive) / 9.81
	_k_squat = deg_to_rad(L.squat) / 9.81
	_w = TAU * L.hz
	_z = L.zeta
	up_max = L.up; down_max = L.down
	_shake = L.shake
	_plus = c.get("plus") == true
	_rest.clear()
	for i in 4:
		var p: Vector3 = model.wheels[i].position
		_rest.append(Vector3(p.x, _R, p.z))
	_set = true


func reset() -> void:
	roll = 0.0; pitch = 0.0; heave = 0.0; twist = 0.0; surge = 0.0; slip_x = 0.0
	_vr = 0.0; _vp = 0.0; _vh = 0.0; _vt = 0.0; _vs = 0.0; _vx = 0.0
	_jr = 0.0; _jp = 0.0; _jh = 0.0; _jvr = 0.0; _jvp = 0.0; _jvh = 0.0
	g_long = 0.0; g_lat = 0.0; jolt = 0.0; rumble = 0.0; grounded = 1.0
	_air = 0.0; _yacc = 0.0; _acc = Vector3.ZERO; _acc_t = 0.0; _cool = 0.0
	_hit_q = Vector2.ZERO; _land_q = 0.0; _fix = Vector3.ZERO
	_hop.fill(0.0); _wy.fill(0.0); travel.fill(0.0)
	_live = false


## v: 0..1, how hard the car came down.
func land(v: float) -> void:
	_land_q = maxf(_land_q, clampf(v, 0.0, 1.0))


## v: impact speed in m/s, as passed to race.gd's _hit. side: +1 right, -1 left, 0 unknown or head-on.
func bump(v: float, side := 0.0) -> void:
	if v > _hit_q.x:
		_hit_q = Vector2(v, clampf(side, -1.0, 1.0))


static func _soft(x: float, lim: float) -> float:
	# Linear up to 60% of the limit, then easing toward it.
	var a := absf(x)
	var k := lim * 0.6
	if a <= k:
		return x
	var r := lim - k
	return signf(x) * (k + r * (1.0 - exp(-(a - k) / r)))


static func _wave(s: float, seed: float) -> float:
	return sin(s * 2.3 + seed) * 0.5 + sin(s * 5.1 + seed * 2.7) * 0.3 + sin(s * 11.3 + seed * 1.3) * 0.2


func _sense(c, dt: float, on: int) -> Vector3:
	# Returns (forward, left, up) acceleration.
	var sy := sin(c.yaw)
	var cy := cos(c.yaw)
	var f: float
	var l: float
	var u: float
	if _plus:
		f = c.acc_f; l = c.acc_l; u = c.acc_u
		# In a slide, slowing along the path still dips the nose.
		var s: float = c.sliding
		f = lerpf(f, c.acc_along, 0.6 * s)
		f -= c.slide.dive * 3.0 if c.slide else 0.0
	else:
		var v := Vector3(c.vx, c.vy, c.vz)
		_acc_t += dt
		if v != _pv:
			var d := (v - _pv) / maxf(_acc_t, 1.0 / 120.0)
			_acc = Vector3(d.x * sy + d.z * cy, d.x * cy - d.z * sy, d.y)
			_pv = v; _acc_t = 0.0
		elif _acc_t > 0.05:
			_acc = Vector3.ZERO
		f = _acc.x; l = _acc.y; u = _acc.z
		if c.slide:
			f -= c.slide.dive * 3.0
	if on == 0:
		return Vector3.ZERO
	return Vector3(clampf(f, -16.0, 12.0), clampf(l, -18.0, 18.0), clampf(u, -10.0, 25.0))


func _events(c) -> void:
	var heavy := 0.8 + 0.3 * _heft
	if _land_q > 0.0:
		var v := _land_q
		_land_q = 0.0
		_vh -= (0.3 + 0.7 * v) * (1.5 + 0.5 * _heft) * (_w / 10.0)
		# Whichever end touched first goes down first.
		var W: Array = c.wheels
		var fr: float = (W[0].load + W[1].load) - (W[2].load + W[3].load)
		var sd: float = (W[0].load + W[2].load) - (W[1].load + W[3].load)
		var tot: float = maxf(1.0, W[0].load + W[1].load + W[2].load + W[3].load)
		_vp -= v * (0.45 + 0.6 * clampf(fr / tot, -1.0, 1.0)) * (_w / 10.0)
		_vr -= v * 0.8 * clampf(sd / tot, -1.0, 1.0) * (_w / 10.0)
		_jvh -= v * 0.6
		jolt = maxf(jolt, v)
	if _hit_q.x > 0.0:
		var v := _hit_q.x
		var side := _hit_q.y
		_hit_q = Vector2.ZERO
		var fore := 0.0
		if _plus and c.hit_v > 0.0:
			fore = c.hit_fore
			if side == 0.0:
				side = c.hit_side
		if absf(side) < 0.2 and absf(fore) < 0.2:
			fore = -1.0 if c.vf < -1.0 else 1.0
		if _cool > 0.0 and v < 6.0:
			return
		_cool = 0.15
		var k := clampf(v / 10.0, 0.12, 1.2) / heavy
		var sc := _w / 10.0
		# The body carries on toward what was hit, then rocks back.
		_vr += side * k * 1.6 * sc          # hit on the right: left side rises
		_vp -= fore * k * 1.1 * sc          # hit on the nose: nose dips
		_vx -= side * k * 0.9
		_vs += fore * k * 1.0
		_vt += side * (fore if absf(fore) > 0.2 else 0.5) * k * 0.9
		_vh -= k * 0.5 * sc
		_jvr += side * k * 2.0
		_jvp -= fore * k * 1.5
		_jvh += k * 0.8
		jolt = maxf(jolt, minf(1.0, k))


func pose(model, c, dt: float) -> void:
	if not _set:
		setup(model, c)
	var W: Array = c.wheels
	var here := Vector3(c.x, c.y, c.z)
	var snap: bool = dt <= 0.0 or not _live or here.distance_to(_last) > 6.0 + c.speed * dt * 2.0
	if snap:
		reset()
		_live = true
		_pv = Vector3(c.vx, c.vy, c.vz); _pyr = c.yawRate; _gear = c.gear; _thr = c.throttle; _steer = c.steer
		for i in 4:
			_spin[i] = W[i].spin
	_last = here
	dt = clampf(dt, 0.0, 0.1)

	# ---- Ground frame ----
	var on := 0
	var h := [0.0, 0.0, 0.0, 0.0]
	var known := true
	for i in 4:
		h[i] = W[i].h
		if W[i].grounded: on += 1
	if W[0].x == 0.0 and W[0].z == 0.0 and W[3].x == 0.0 and W[3].z == 0.0:
		known = false   # not stepped since a reset
	var y0: float = c.y - _cg
	var gp: float = clampf((h[0] + h[1] - h[2] - h[3]) / (2.0 * _wb), -0.8, 0.8)
	var gr: float = clampf((h[0] + h[2] - h[1] - h[3]) / (2.0 * _trk), -0.8, 0.8)
	var gy: float = (h[0] + h[1] + h[2] + h[3]) * 0.25 - gp * _mid
	var gap := y0 - gy
	# How firmly the frame follows the ground.
	var hold := 0.0
	if known:
		hold = 1.0 if on >= 2 else (0.6 if on == 1 else 0.0)
		hold *= 1.0 - clampf((gap - 0.12) / 0.2, 0.0, 1.0)
	if snap:
		grounded = hold if known else 1.0
	else:
		grounded += (hold - grounded) * (1.0 - exp(-dt * (18.0 if hold > grounded else 7.0)))
	var tp: float = lerpf(c.pitch, gp, grounded) if known else c.pitch
	var tr: float = lerpf(c.roll, gr, grounded) if known else c.roll
	var ty: float = lerpf(y0, gy, grounded) if known else y0
	if snap:
		_fp = tp; _fr = tr; _fy = 0.0
	else:
		var kf := 1.0 - exp(-dt * lerpf(14.0, 40.0, grounded))
		_fp += (tp - _fp) * kf
		_fr += (tr - _fr) * kf
		# Smooth only the offset from the car, so slopes never lag.
		_fy += ((ty - y0) - _fy) * (1.0 - exp(-dt * 30.0))
	if snap:
		_fy = ty - y0
	var fp := atan(_fp)
	var fr := atan(_fr)
	var frame := Basis.from_euler(Vector3(-fp, 0.0, fr))
	var base := y0 + _fy

	# ---- Inputs ----
	var sp: float = c.speed
	var thr: float = c.throttle
	if dt > 0.0:
		_clock += dt
		_cool -= dt
		jolt = maxf(0.0, jolt - dt * 2.5)
		var a := _sense(c, dt, on)
		var f := 1.0 - exp(-dt / (0.04 if _plus else 0.08))
		g_long += (a.x - g_long) * f
		g_lat += (a.y - g_lat) * f
		_yacc += (clampf((c.yawRate - _pyr) / dt, -12.0, 12.0) - _yacc) * (1.0 - exp(-dt / 0.08))
		_pyr = c.yawRate
		_events(c)
		# A gear change nods the body.
		if c.gear > _gear and thr > 0.3 and on > 0:
			_vp -= 0.16 * (_w / 10.0) * amount
		_gear = c.gear
		# Stamping on the gas rocks the body against the engine's torque.
		var stab := maxf(0.0, thr - _thr)
		if stab > 0.0 and sp < 15.0 and on > 0:
			_vr += stab * 0.12 * _rear * (_w / 10.0)
			_vp += stab * 0.08 * (_w / 10.0)
		_thr = thr

		# Road texture.
		var tex := 0.0
		for i in 4:
			if W[i].grounded:
				tex += TEXTURE.get(W[i].surface, 0.3) * 0.25
		_tex += (tex - _tex) * (1.0 - exp(-dt * 6.0))
		_odo = fmod(_odo + c.vf * dt, 10000.0)
		rumble = _tex * clampf(sp / 14.0, 0.0, 1.0)
		var amp := rumble * 0.016 * (0.6 + 0.4 * _shake)
		for i in 4:
			var lane := 0.0 if i % 2 == 0 else 17.0
			var s := _odo + (0.0 if i < 2 else -_wb)
			_hop[i] = _wave(s * 1.3, lane) * amp if W[i].grounded else 0.0
		var push := rumble * _shake * amount
		_jvh += (_hop[0] + _hop[1] + _hop[2] + _hop[3]) * 900.0 * _shake * dt
		_jvr += (_hop[0] + _hop[2] - _hop[1] - _hop[3]) * 700.0 * _shake * dt
		_jvp += (_hop[0] + _hop[1] - _hop[2] - _hop[3]) * 400.0 * _shake * dt
		# Real bumps in the simulation shake the body too.
		if _plus:
			_jvh -= clampf(a.z, -8.0, 12.0) * 0.5 * dt * (0.5 + push)
		elif on > 0:
			_jvh -= clampf(a.z, -8.0, 12.0) * 0.3 * dt

		# ---- Targets ----
		var max_r := (up_max + down_max) / _trk * 0.95
		var max_p := (up_max + down_max) / _wb * 0.95
		var want_r := _soft(g_lat * _k_roll * amount, max_r)
		var lon := g_long
		# Launches squat visibly even in modest cars.
		var drive := thr * clampf(1.0 - sp / 30.0, 0.25, 1.0) * (0.8 if on > 0 else 0.0) if lon > -0.5 else 0.0
		var want_p := _soft((lon + drive) * (_k_squat * 0.85 if lon + drive > 0.0 else _k_dive) * amount, max_p)
		_air += ((1.0 if on == 0 else 0.0) - _air) * (1.0 - exp(-dt * 8.0))
		var want_h := -clampf(a.z, -6.0, 14.0) * 0.004 * amount - absf(g_lat) * 0.0012
		want_h += _air * 0.02
		var want_t := clampf(-_yacc * 0.0025, -0.025, 0.025) * amount
		var want_s := clampf(-g_long * 0.002, -0.025, 0.025) * amount
		var want_x := clampf(-g_lat * 0.0022, -0.03, 0.03) * amount

		var K := _w * _w
		var n := maxi(1, ceili(dt * 180.0))
		var st := dt / n
		for i in n:
			# Dampers: lighter going into the lean, firmer coming back.
			var zr := _z * (0.85 if _vr * (want_r - roll) > 0.0 and absf(want_r) > absf(roll) else 1.25)
			var zp := _z * (0.9 if _vp * (want_p - pitch) > 0.0 and absf(want_p) > absf(pitch) else 1.3)
			_vr += ((want_r - roll) * K - _vr * 2.0 * zr * _w) * st
			_vp += ((want_p - pitch) * K * 1.2 - _vp * 2.0 * zp * _w * 1.1) * st
			var zh := _z * (1.0 if _vh < 0.0 else 1.5)
			_vh += ((want_h - heave) * K * 1.6 - _vh * 2.0 * zh * _w * 1.26) * st
			roll += _vr * st; pitch += _vp * st; heave += _vh * st
			# Progressive stops.
			_vr = _stop(roll, _vr, max_r, K, st)
			_vp = _stop(pitch, _vp, max_p, K, st)
			_vh = _stop(heave, _vh, up_max * 0.8 if heave < 0.0 else down_max * 0.7, K * 1.6, st)
			_vt += ((want_t - twist) * 160.0 - _vt * 16.0) * st; twist = clampf(twist + _vt * st, -0.05, 0.05)
			_vs += ((want_s - surge) * 200.0 - _vs * 18.0) * st; surge = clampf(surge + _vs * st, -0.05, 0.05)
			_vx += ((want_x - slip_x) * 200.0 - _vx * 18.0) * st; slip_x = clampf(slip_x + _vx * st, -0.05, 0.05)
			_jvh += (-_jh * 900.0 - _jvh * 22.0) * st; _jh = clampf(_jh + _jvh * st, -0.02, 0.02)
			_jvr += (-_jr * 900.0 - _jvr * 22.0) * st; _jr = clampf(_jr + _jvr * st, -0.02, 0.02)
			_jvp += (-_jp * 900.0 - _jvp * 22.0) * st; _jp = clampf(_jp + _jvp * st, -0.015, 0.015)

	# ---- Wheels on the ground ----
	var upv := maxf(frame.y.y, 0.5)
	var need := [0.0, 0.0, 0.0, 0.0]
	var lift := 0.0
	for i in 4:
		var r := _rest[i]
		var at := base + (frame * r).y
		need[i] = (h[i] + _R - at) / upv if known else 0.0
		if W[i].grounded:
			lift = maxf(lift, need[i] - up_max)
	base += lift * upv
	var kw := 1.0 if snap else 1.0 - exp(-dt * 45.0)
	var kd := 1.0 if snap else 1.0 - exp(-dt * 12.0)
	for i in 4:
		var t: float = need[i] - lift
		if W[i].grounded or (known and t > -down_max and grounded > 0.5):
			t = clampf(t, -down_max, up_max)
			_wy[i] += (t - _wy[i]) * (1.0 if t > _wy[i] else kw)
		else:
			_wy[i] += (clampf(t, -down_max * 0.6, up_max) - _wy[i]) * kd

	# ---- Body, kept within each corner's travel ----
	var br := roll + _jr
	var bp := pitch + _jp
	var bh := heave + _jh
	# Dive pivots nearer the rear axle and squat nearer the front, so the loaded end does the moving.
	bh -= absf(pitch) * _wb * 0.12
	# Idle and low-speed engine shake.
	if sp < 6.0 and on > 0:
		var idle := (1.0 - sp / 6.0) * (0.4 + thr)
		bh += sin(_clock * 71.0) * 0.0012 * idle
		br += sin(_clock * 53.0) * 0.0015 * idle
	var fix := _fit(bh, bp, br)
	if snap:
		_fix = fix
	else:
		_fix = _fix.lerp(fix, 1.0 - exp(-dt * 25.0))
	var hard := _fit(bh + _fix.x, bp + _fix.y, br + _fix.z)
	bh += _fix.x + hard.x; bp += _fix.y + hard.y; br += _fix.z + hard.z

	# Pivot the body about its middle, at axle height.
	var piv := Vector3(0.0, _R, _mid)
	var B := Basis.from_euler(Vector3(-bp, twist, br))
	var off := piv - B * piv + Vector3(slip_x, bh, surge)
	model.position = Vector3(c.x, base, c.z)
	model.rotation = Vector3(0.0, c.yaw, 0.0)
	model.chassis.transform = Transform3D(frame, Vector3.ZERO)
	model.body.transform = Transform3D(B, off)
	model.wroll = br; model.wpitch = bp; model.heave = bh; model.ax = g_long; model.al = g_lat

	# ---- Wheels ----
	_steer = c.steer if snap else _steer + (c.steer - _steer) * (1.0 - exp(-dt * 30.0))
	var ack := tan(clampf(_steer, -0.8, 0.8))
	var burn := 0.0
	if c.slide and c.slide.mode == 1 and _rear > 0.0:
		burn = 6.0 * thr * c.slide.on
	var root := Transform3D(Basis(Vector3.UP, c.yaw) * frame, Vector3(c.x, base, c.z))
	for i in 4:
		var w = W[i]
		var r := _rest[i]
		var left := 1.0 if r.x > 0.0 else -1.0
		var arch := bh + bp * (r.z - _mid) + br * r.x
		var t := clampf(_wy[i] + _hop[i], arch - down_max * 1.15, arch + up_max * 1.15)
		travel[i] = t - arch
		var ang := 0.0
		if i < 2 and absf(ack) > 1e-3:
			# Ackermann: the inside wheel turns further.
			var rad := _wb / ack
			ang = lerpf(_steer, atan(_wb / (rad - r.x)), 0.7)
		# Camber: tops tuck in as the spring compresses, and lean a little with the body.
		var camber := left * (0.02 + clampf(travel[i], -0.12, 0.12) * 0.35) + br * 0.3
		if dt > 0.0:
			var rate: float = w.w
			if i >= 2 and burn > 0.0 and w.grounded and rate > -1.0:
				rate += burn / _R
			# Cap the drawn spin so spokes don't strobe backwards.
			_spin[i] = fmod(_spin[i] + clampf(rate * dt, -SPIN_MAX, SPIN_MAX), TAU)
		var q: Node3D = model.wheels[i]
		var wb_ := Basis(Vector3.BACK, camber) * Basis(Vector3.UP, ang) * Basis(Vector3.RIGHT, _spin[i])
		q.transform = Transform3D(wb_, Vector3(r.x, r.y + t, r.z))
		contact[i] = root * Vector3(r.x, t, r.z)


static func _stop(x: float, v: float, lim: float, K: float, st: float) -> float:
	var over := absf(x) - lim * 0.85
	if over <= 0.0:
		return v
	var s := signf(x)
	v -= s * over * K * 6.0 * st
	if v * s > 0.0:
		v *= maxf(0.0, 1.0 - 20.0 * st)
	return v


## Smallest change to (heave, pitch, roll) that brings every wheel back inside its travel.
func _fit(bh: float, bp: float, br: float) -> Vector3:
	var fh := 0.0
	var fp := 0.0
	var fr := 0.0
	for it in 3:
		var e := [0.0, 0.0, 0.0, 0.0]
		var any := false
		for i in 4:
			var r := _rest[i]
			var t: float = _wy[i] - ((bh + fh) + (bp + fp) * (r.z - _mid) + (br + fr) * r.x)
			if t > up_max:
				e[i] = t - up_max; any = true
			elif t < -down_max:
				e[i] = t + down_max; any = true
		if not any:
			break
		# e > 0: wheel too high in its arch, so raise that corner of the body.
		var ef: float = (e[0] + e[1]) * 0.5
		var eb: float = (e[2] + e[3]) * 0.5
		var el: float = (e[0] + e[2]) * 0.5
		var er: float = (e[1] + e[3]) * 0.5
		fh += (ef + eb) * 0.5
		fp += (ef - eb) / _wb
		fr += (el - er) / _trk
	return Vector3(fh, fp, fr)
