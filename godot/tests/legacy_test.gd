extends SceneTree
## Compares the GDScript Legacy 3.3 physics with reference numbers from the original JavaScript.
## Run: godot --headless -s res://tests/legacy_test.gd

const Legacy := preload("res://scripts/sim/legacy.gd")
const REF_PATH := "res://tests/data/legacy_ref.json"
const HZ := 60.0
const DT := 1.0 / 60.0
const D := 180.0 / PI

# Allowed difference: absolute + relative * |reference|.
const ABS_TOL := 1e-4
const REL_TOL := 1e-4

const STATE := ["x", "y", "z", "yaw", "vx", "vy", "vz", "yawRate", "pitch", "roll", "pitchRate", "rollRate", "steer", "gear", "shift", "rpm", "vf", "vl", "speed", "air", "landed", "throttle", "boost", "shiftW"]
const WHEEL := ["w", "spin", "load", "comp", "slip", "slide", "h", "x", "z"]


class Ground:
	extends RefCounted
	var gh := 0.0
	var gs := "tarmac"
	var base := "tarmac"
	var kind := 0

	func _init(surface: String, terrain: int = 0) -> void:
		base = surface
		gs = surface
		kind = terrain

	func sample(x: float, z: float) -> void:
		match kind:
			0:
				gh = 0.0
			1: # jump ramp
				if z > 20.0 and z < 34.0:
					var q := (z - 20.0) / 14.0
					gh = (q * q) * 1.6
				else:
					gh = 0.0
			2:
				gh = z * 0.2
			3:
				gh = z * -0.2
			4: # mixed
				gh = 0.04 * x + 0.6 * sin(z * 0.08) + ((z - 60.0) * 0.25 if z > 60.0 and z < 70.0 else 0.0)
				if int(floorf(x / 6.0)) % 2 != 0:
					gs = "grass"
				elif z > 30.0 and z < 60.0:
					gs = "mud"
				elif z > 90.0:
					gs = "ice"
				else:
					gs = base
			5:
				gh = 0.5 * z + 0.3 * x
			6:
				gh = 2.5


# Counts engine and script errors, which otherwise only abort the function they happen in.
class ErrorLog:
	extends Logger
	var count := 0

	func _log_error(_function: String, _file: String, _line: int, _code: String, _rationale: String, _editor_notify: bool, error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		if error_type != ERROR_TYPE_WARNING:
			count += 1

	func _log_message(_message: String, _error: bool) -> void:
		pass


var errors := ErrorLog.new()
var cars: Array
var checks := 0
var failures := 0
var done := false
var opts: Dictionary
var made: Array = []
var frames: Array = []
var stats := {}
var group := ""


func _initialize() -> void:
	OS.add_logger(errors)
	_run()


func _process(_delta: float) -> bool:
	# Only reached when a script error aborted _run().
	if not done:
		printerr("FAILED: the test aborted before finishing")
		quit(1)
	return true


func _run() -> void:
	var started := Time.get_ticks_msec()
	var text := FileAccess.get_file_as_string(REF_PATH)
	var ref = JSON.parse_string(text)
	if typeof(ref) != TYPE_DICTIONARY:
		printerr("FAILED: cannot read ", REF_PATH)
		done = true
		quit(1)
		return
	cars = Legacy.cars()
	_check_tables(ref)
	_check_interface()
	_check_noise(ref.noise)

	for cs in ref.cases:
		if errors.count > 0:
			break
		opts = cs
		made = []
		frames = []
		group = cs.name
		var label := _label(cs)
		var metrics = call("_s_" + cs.name)
		if typeof(metrics) != TYPE_DICTIONARY or metrics.is_empty():
			_fail(label, "scenario did not run")
			continue
		_compare_metrics(label, metrics, cs.metrics)
		_compare_rounded(label, metrics, cs.rounded)
		_expect(made.size() == cs.end.size(), label, "car count")
		for i in mini(made.size(), cs.end.size()):
			_expect(frames[i] == int(cs.end[i].frames), label, "frames %d != %d" % [frames[i], cs.end[i].frames])
			_compare_state(label, _snap(made[i]), cs.end[i])

	for cs in ref.extras:
		if errors.count > 0:
			break
		opts = cs
		group = cs.name
		var label := _label(cs)
		var res = call("_x_" + cs.name)
		if typeof(res) != TYPE_DICTIONARY or res.is_empty():
			_fail(label, "scenario did not run")
			continue
		_compare_metrics(label, res.metrics, cs.metrics)
		_expect(res.end.size() == cs.end.size(), label, "snapshot count")
		for i in mini(res.end.size(), cs.end.size()):
			_compare_state(label, res.end[i], cs.end[i])

	print("\n%-14s %6s %12s %12s %12s" % ["scenario", "cases", "metric err", "pos err (m)", "yaw err"])
	for g in stats:
		var s: Dictionary = stats[g]
		print("%-14s %6d %12s %12s %12s" % [g, s.cases, _sci(s.metric), _sci(s.pos), _sci(s.yaw)])
	var worst_m := 0.0
	var worst_p := 0.0
	var worst_y := 0.0
	var worst_r := 0.0
	for g in stats:
		worst_m = maxf(worst_m, stats[g].metric)
		worst_p = maxf(worst_p, stats[g].pos)
		worst_y = maxf(worst_y, stats[g].yaw)
		worst_r = maxf(worst_r, stats[g].rel)
	print("Worst: metric %s, position %s m, yaw %s rad, state relative %s" % [_sci(worst_m), _sci(worst_p), _sci(worst_y), _sci(worst_r)])

	if errors.count == 0:
		_benchmark()
	OS.remove_logger(errors)
	_expect(errors.count == 0, "engine", "%d engine or script errors" % errors.count)
	print("\n%d lab cases, %d extra cases, %d checks, %d failures in %.1f s" % [ref.cases.size(), ref.extras.size(), checks, failures, (Time.get_ticks_msec() - started) / 1000.0])
	print("PASSED" if failures == 0 else "FAILED")
	done = true
	quit(0 if failures == 0 else 1)


# ---------- checking ----------

func _label(cs: Dictionary) -> String:
	var s := "%s %s %s" % [cs.name, cars[int(cs.car)].id, cs.surface]
	if cs.has("tune"):
		s += " tune=%d assist=%.1f" % [cs.tune, cs.assist]
	_stat().cases += 1
	return s


func _stat() -> Dictionary:
	if not stats.has(group):
		stats[group] = {"cases": 0, "metric": 0.0, "pos": 0.0, "yaw": 0.0, "rel": 0.0}
	return stats[group]


func _sci(v: float) -> String:
	if v == 0.0:
		return "0"
	var e := floorf(log(absf(v)) / log(10.0))
	return "%.2fe%d" % [v / pow(10.0, e), int(e)]


func _fail(label: String, msg: String) -> void:
	failures += 1
	if failures <= 40:
		printerr("FAIL %s: %s" % [label, msg])


func _expect(ok: bool, label: String, msg: String) -> void:
	checks += 1
	if not ok:
		_fail(label, msg)


func _near(got: float, want: float, label: String, what: String) -> float:
	checks += 1
	var err := absf(got - want)
	if not (err <= ABS_TOL + REL_TOL * absf(want)):
		_fail(label, "%s = %s, expected %s" % [what, str(got), str(want)])
		return err if is_finite(err) else INF
	return err


func _is_num(v) -> bool:
	return typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT


func _compare_metrics(label: String, got: Dictionary, want: Dictionary) -> void:
	_expect(got.size() == want.size(), label, "metric count")
	for key in want:
		if not got.has(key):
			_fail(label, "missing metric " + key)
			continue
		var g = got[key]
		var w = want[key]
		if _is_num(g) and _is_num(w):
			var err := _near(g, w, label, key)
			_stat().metric = maxf(_stat().metric, err)
		else:
			_expect(typeof(g) == typeof(w) and g == w, label, "%s = %s, expected %s" % [key, str(g), str(w)])


# The official rounded lab numbers: allow half a rounding step of the coarsest metric plus slack.
func _compare_rounded(label: String, got: Dictionary, want: Dictionary) -> void:
	for key in want:
		var g = got.get(key)
		var w = want[key]
		if _is_num(g) and _is_num(w):
			_expect(absf(g - w) <= 0.5 + 0.01, label, "%s = %s, lab value %s" % [key, str(g), str(w)])
		else:
			_expect(typeof(g) == typeof(w) and g == w, label, "%s = %s, lab value %s" % [key, str(g), str(w)])


func _compare_state(label: String, got: Dictionary, want: Dictionary) -> void:
	var st := _stat()
	for key in STATE + ["drift"]:
		var err := _near(got[key], want[key], label, key)
		st.rel = maxf(st.rel, err / maxf(1.0, absf(want[key])))
	st.pos = maxf(st.pos, _hyp(got.x - want.x, got.z - want.z))
	st.yaw = maxf(st.yaw, absf(got.yaw - want.yaw))
	for i in 4:
		var g: Dictionary = got.wheels[i]
		var w: Dictionary = want.wheels[i]
		for key in WHEEL:
			var err := _near(g[key], w[key], label, "wheel%d.%s" % [i, key])
			st.rel = maxf(st.rel, err / maxf(1.0, absf(w[key])))
		_expect(g.surface == w.surface, label, "wheel%d.surface" % i)
		_expect(g.grounded == w.grounded, label, "wheel%d.grounded" % i)


func _same(got, want, label: String) -> void:
	if _is_num(want):
		_expect(_is_num(got) and absf(got - want) <= 1e-12 * maxf(1.0, absf(want)), label, "%s != %s" % [str(got), str(want)])
	elif typeof(want) == TYPE_ARRAY:
		_expect(typeof(got) == TYPE_ARRAY and got.size() == want.size(), label, "array size")
		if typeof(got) == TYPE_ARRAY and got.size() == want.size():
			for i in want.size():
				_same(got[i], want[i], "%s[%d]" % [label, i])
	elif typeof(want) == TYPE_DICTIONARY:
		_expect(typeof(got) == TYPE_DICTIONARY and got.keys() == want.keys(), label, "keys differ")
		if typeof(got) == TYPE_DICTIONARY:
			for key in want:
				_same(got.get(key), want[key], label + "." + key)
	else:
		_expect(typeof(got) == typeof(want) and got == want, label, "%s != %s" % [str(got), str(want)])


func _check_tables(ref: Dictionary) -> void:
	_same(Legacy.G, ref.G, "G")
	_same(Legacy.STEP, ref.STEP, "STEP")
	_same(Legacy.GRIP, ref.GRIP, "GRIP")
	_same(cars, ref.cars, "cars")
	_same(Legacy.surfaces(), ref.surfaces, "surfaces")
	var copy := Legacy.cars()
	copy[0].gears[0] = 99.0
	_expect(Legacy.cars()[0].gears[0] != 99.0, "cars", "returns an independent copy")
	for d in ref.derived:
		var c := Legacy.new(cars[int(d.car)], Ground.new("tarmac", 6), int(d.tune))
		var label := "derived %s/%d" % [cars[int(d.car)].id, d.tune]
		for key in ["bhp", "torque", "a", "k", "c", "sag", "Iy", "Ip", "Ir", "y", "assist", "tune"]:
			_same(c.get(key), d[key], label + "." + key)
		for i in 4:
			for key in d.wheels[i]:
				_same(c.wheels[i].get(key), d.wheels[i][key], "%s.wheel%d.%s" % [label, i, key])


func _check_interface() -> void:
	var spec: Dictionary = cars[4]
	var c := Legacy.new(spec, Ground.new("gravel"))
	_expect(c is RefCounted, "api", "extends RefCounted")
	_expect(is_same(c.spec, spec) and c.tune == 0, "api", "spec and default tune")
	_expect(c.legacy == true and c.slide == null and c.how == null and c.slipAngle == 0.0, "api", "shared fields")
	_expect(not c.has_method("contact") and not c.has_method("gripOn"), "api", "no contact or gripOn")
	for key in STATE + ["assist", "bhp", "tune", "spec", "sag", "k", "c", "a", "wheels"]:
		_expect(key in c, "api", "missing " + key)
	for key in WHEEL + ["rl", "rf", "front", "surface", "grounded"]:
		_expect(key in c.wheels[0], "api", "missing wheel." + key)
	_expect(c.wheels[0] is RefCounted and typeof(c.wheels[0].surface) == TYPE_STRING, "api", "wheel types")
	c.launch(0.0, 0.0, 0.0, 2.0)
	c.update(1.0, 0.0, 0.0, 0.0, DT)
	_expect(c.slipAngle == 0.0 and c.drift_angle() == 0.0, "api", "slipAngle is 0 at low speed")
	c.launch(0.0, 0.0, 0.0, 15.0)
	c.yaw = 0.5
	c.update(0.0, 0.0, 0.0, 0.0, DT)
	_expect(c.slipAngle != 0.0 and c.slipAngle == atan2(c.vl, c.vf) and c.drift_angle() == c.slipAngle, "api", "slipAngle = atan2(vl, vf)")
	c.reset(1.0, 2.0, 0.3)
	_expect(c.slipAngle == 0.0 and c.x == 1.0 and c.z == 2.0 and c.yaw == 0.3 and c.speed == 0.0, "api", "reset")


func _bits(hex: String) -> float:
	return hex.hex_decode().decode_double(0)


func _check_noise(samples: Array) -> void:
	for s in samples:
		var nx := _bits(s[0])
		var ny := _bits(s[1])
		var want := _bits(s[2])
		var got := Legacy.noise(nx, ny)
		_expect(got == want, "noise", "noise(%s, %s) = %s, expected %s" % [nx, ny, got, want])


# ---------- helpers ----------

func _hyp(p: float, q: float) -> float:
	return sqrt(p * p + q * q)


func _snap(c: Legacy) -> Dictionary:
	var d := {}
	for key in STATE:
		d[key] = float(c.get(key))
	d.drift = c.drift_angle()
	var ws := []
	for w in c.wheels:
		var e := {}
		for key in WHEEL:
			e[key] = float(w.get(key))
		e.surface = w.surface
		e.grounded = w.grounded
		ws.append(e)
	d.wheels = ws
	return d


func _car(terrain: int = 0, tune: int = 0) -> Legacy:
	return Legacy.new(cars[int(opts.car)], Ground.new(opts.surface, terrain), tune)


func _rig(v: float = 0.0, terrain: int = 0) -> Legacy:
	var c := _car(terrain, int(opts.tune))
	c.assist = opts.assist
	c.vz = v
	c.speed = v
	c.vf = v
	for w in c.wheels:
		w.w = v / c.spec.radius
	made.append(c)
	frames.append(0)
	return c


func _tick(c: Legacy, steer: float, gas: float, brake: float, hand: float) -> void:
	c.update(steer, gas, brake, hand, DT)
	frames[frames.size() - 1] += 1


func _n(sec: float) -> int:
	return roundi(sec * HZ)


func _go(c: Legacy, sec: float, steer: float = 0.0, gas: float = 0.0, brake: float = 0.0, hand: float = 0.0) -> void:
	for f in _n(sec):
		_tick(c, steer, gas, brake, hand)


func _slip(c: Legacy) -> float:
	return atan2(c.vl, c.vf) * D if c.speed > 1.0 else 0.0


func _cruise(v: float, c: Legacy) -> float:
	return maxf(0.0, minf(1.0, (v - c.speed) * 0.6 + 0.12))


# ---------- lab scenarios (tools/lab/scenarios.mjs) ----------

func _s_acceleration() -> Dictionary:
	var c := _rig()
	var a = null
	var b = null
	for f in _n(40):
		var t := f / HZ
		_tick(c, 0.0, 1.0, 0.0, 0.0)
		if a == null and c.speed > 60.0 / 3.6:
			a = t
		if b == null and c.speed > 100.0 / 3.6:
			b = t
			break
	return {"to60": a, "to100": b}


func _s_topSpeed() -> Dictionary:
	var c := _rig(20.0)
	_go(c, 70, 0.0, 1.0)
	return {"kmh": c.speed * 3.6}


func _s_braking() -> Dictionary:
	var c := _rig(100.0 / 3.6)
	var lock := 0
	var n := 0
	var stop := 15.0
	var radius: float = c.spec.radius
	for f in _n(15):
		_tick(c, 0.0, 0.0, 1.0, 0.0)
		n += 1
		if c.speed > 3.0:
			for w in c.wheels:
				if absf(w.w * radius) < 0.2 * c.speed:
					lock += 1
					break
		if not (c.speed > 0.5):
			stop = f / HZ
			break
	return {"metres": _hyp(c.x, c.z), "g": 100.0 / 3.6 / stop / 9.81, "lockedShare": float(lock) / n}


func _s_fullLock60() -> Dictionary:
	var v := 60.0 / 3.6
	var c := _rig(v)
	var yr := PackedFloat64Array()
	var t90 = null
	var m := 0.0
	for f in _n(4):
		_tick(c, 1.0, _cruise(v, c), 0.0, 0.0)
		yr.append(-c.yawRate)
		m = maxf(m, absf(_slip(c)))
		if t90 == null and c.yaw < -PI / 2.0:
			t90 = f / HZ
	var y := 0.0
	for i in range(yr.size() - 90, yr.size()):
		y += yr[i]
	y /= 90.0
	var idx := -1
	for i in yr.size():
		if yr[i] > y * 0.8:
			idx = i
			break
	return {"radius": c.speed / y, "t90": t90, "lag": idx / HZ, "keptKmh": c.speed * 3.6, "slide": m, "g": (y * c.speed) / 9.81}


func _s_slalom() -> Dictionary:
	var v := 60.0 / 3.6
	var c := _rig(v)
	var m := 0.0
	var ym := 0.0
	for f in _n(8):
		var t := f / HZ
		_tick(c, 0.7 * sin((t * 2.0 * PI) / 1.6), _cruise(v, c), 0.0, 0.0)
		m = maxf(m, absf(_slip(c)))
		ym = maxf(ym, absf(c.yawRate))
	return {"keptKmh": c.speed * 3.6, "slide": m, "yawRate": ym}


func _s_handbrakeTurn() -> Dictionary:
	var c := _rig(60.0 / 3.6)
	var m := 0.0
	for f in _n(0.6):
		_tick(c, 0.8, 0.0, 0.0, 1.0)
		m = maxf(m, absf(_slip(c)))
	var turned := absf(c.yaw) * D
	var caught = null
	for f in _n(3):
		_tick(c, 0.0, 0.6, 0.0, 0.0)
		m = maxf(m, absf(_slip(c)))
		if caught == null and absf(_slip(c)) < 5.0:
			caught = f / HZ
	return {"turned": turned, "peak": m, "caught": "no" if caught == null else caught}


func _s_holdSlide() -> Dictionary:
	var c := _rig(70.0 / 3.6)
	_go(c, 0.45, 0.9, 0.0, 0.0, 1.0)
	var held := 0.0
	var spun := false
	for f in _n(3):
		var e := 25.0 - absf(_slip(c))
		_tick(c, maxf(-1.0, minf(1.0, 0.15 + e * 0.05)), maxf(0.2, minf(1.0, 0.6 + e * 0.015)), 0.0, 0.0)
		var s := absf(_slip(c))
		if s > 12.0 and s < 45.0:
			held += 1.0 / HZ
		if s > 80.0:
			spun = true
	return {"heldSec": held, "spun": spun, "exitKmh": c.speed * 3.6}


func _s_handsOffSpin() -> Dictionary:
	var c := _rig(65.0 / 3.6)
	c.yaw = 1.4
	c.yawRate = 1.2
	var ok := 0
	var stop := 6.0
	for f in _n(6):
		_tick(c, 0.0, 0.0, 0.0, 0.0)
		ok = ok + 1 if absf(_slip(c)) < 10.0 else 0
		if not (ok < 12 and c.speed > 1.0):
			stop = f / HZ
			break
	return {"sec": stop, "endKmh": c.speed * 3.6, "straight": absf(_slip(c)) < 12.0}


func _s_jump() -> Dictionary:
	var c := _rig(80.0 / 3.6, 1)
	var air := 0.0
	var pit := 0.0
	var squat := 0.0
	var settle := 0.0 # JS treats a null settle as 0 in `settle - land`
	var land = null
	for f in _n(6):
		var t := f / HZ
		_tick(c, 0.0, 0.4, 0.0, 0.0)
		if c.z > 34.0:
			air = maxf(air, c.air)
			pit = maxf(pit, absf(c.pitch) * D)
			var any := false
			for w in c.wheels:
				any = any or w.grounded
			if any and land == null and air > 0.15:
				land = t
			if land != null:
				for w in c.wheels:
					squat = maxf(squat, w.comp - c.sag)
				if absf(c.vy) > 0.12:
					settle = t
	return {"airSec": air, "pitch": pit, "squatCm": squat * 100.0, "settleSec": null if land == null else settle - land}


func _s_hill() -> Dictionary:
	var up := _rig(0.0, 2)
	_go(up, 6, 0.0, 1.0)
	var dn := _rig(60.0 / 3.6, 3)
	var z0 := dn.z
	for f in _n(12):
		_tick(dn, 0.0, 0.0, 1.0, 0.0)
		if not (dn.speed > 0.5):
			break
	var park := _rig(0.0, 2)
	_go(park, 5, 0.0, 0.0, 0.0, 1.0)
	return {"climbKmh": up.speed * 3.6, "downhillStop": dn.z - z0, "parkedCreepCm": absf(park.z) * 100.0}


func _s_symmetry() -> Dictionary:
	var xs := []
	for d in [1.0, -1.0]:
		var c := _rig(18.0)
		for f in _n(4):
			_tick(c, d * sin((f / HZ) * 2.0), 0.6, 0.0, 0.0)
		xs.append(c.x)
	return {"mirrorErrorCm": (absf(xs[0] + xs[1]) * 1000.0) / 10.0}


func _s_lowSpeed() -> Dictionary:
	var c := _rig()
	_go(c, 4, 1.0, 0.18)
	var crawl := c.speed * 3.6
	var rad := absf(c.speed / (c.yawRate if c.yawRate != 0.0 else 1e-6))
	var s := _rig()
	_go(s, 3)
	return {"crawlKmh": crawl, "turnRadius": rad, "restJitter": (s.speed * 1e4) / 1e4}


# ---------- extra scenarios (tools/legacy/gen_ref.mjs) ----------

func _drive(c: Legacy, n: int, steer: float = 0.0, gas: float = 0.0, brake: float = 0.0, hand: float = 0.0) -> void:
	for f in n:
		c.update(steer, gas, brake, hand, DT)


func _x_collision() -> Dictionary:
	var c := _car()
	c.launch(3.0, -2.0, 0.3, 20.0)
	var px := 3.0 + sin(0.3) * 12.0 + 0.9
	var pz := -2.0 + cos(0.3) * 12.0
	var peak := 0.0
	for f in 90:
		c.update(0.0, 0.5, 0.0, 0.0, DT)
		peak = maxf(peak, c.collide(px, pz, 0.8))
	var end := [_snap(c)]
	c.launch(0.0, 0.0, 0.0, 15.0)
	var head_on := c.collide(0.0, 1.5, 0.5)
	end.append(_snap(c))
	c.launch(0.0, 0.0, 1.0, 10.0)
	c.vx = -c.vx
	c.vz = -c.vz
	var rear := c.collide(-sin(1.0) * 1.6 + 0.4, -cos(1.0) * 1.6, 0.6)
	end.append(_snap(c))
	var miss := c.collide(100.0, 100.0, 1.0)
	c.reset(0.0, 0.0, 0.0)
	var centre := c.collide(0.0, c.spec.wheelbase * 0.42, 0.5)
	end.append(_snap(c))
	return {"metrics": {"glance": peak, "headOn": head_on, "rear": rear, "miss": miss, "centre": centre}, "end": end}


func _x_reverse() -> Dictionary:
	var c := _car()
	_drive(c, 150, 0.5, 0.0, 1.0)
	var back := _snap(c)
	_drive(c, 120, -0.3, 1.0)
	var away := _snap(c)
	c.reset(0.0, 0.0, 0.0)
	_drive(c, 50, 0.0, 0.0, 1.0)
	_drive(c, 30, 0.0, 0.8)
	var slow := _snap(c)
	c.launch(0.0, 0.0, 0.0, 14.0)
	c.yaw = 2.8
	_drive(c, 150, 0.0, 0.8)
	return {"metrics": {"reverseVf": back.vf}, "end": [back, away, slow, _snap(c)]}


func _x_mixed() -> Dictionary:
	var c := _car(4, 1)
	c.assist = 0.7
	c.launch(0.5, 0.0, 0.02, 22.0)
	var landed := 0.0
	var end := []
	var dts := [1.0 / 60.0, 1.0 / 30.0, 1.0 / 144.0, 0.021, 0.001]
	for s in 5:
		var dt: float = dts[s]
		var n := roundi(1.5 / dt)
		for f in n:
			var steer := (0.6 if s % 2 else -0.6) * sin(f * dt * 4.2)
			c.update(steer, 0.0 if s == 3 else 0.9, 0.3 if s == 3 else 0.0, 1.0 if s == 1 and f < 10 else 0.0, dt)
			landed = maxf(landed, c.landed)
		end.append(_snap(c))
	return {"metrics": {"landed": landed}, "end": end}


func _x_drop() -> Dictionary:
	var c := _car(5)
	c.launch(0.0, 0.0, 0.4, 8.0)
	c.y += 4.0
	c.pitchRate = 6.0
	c.rollRate = -6.0
	_drive(c, 20)
	var mid := _snap(c)
	var landed := 0.0
	for f in 120:
		c.update(0.0, 0.3, 0.0, 0.0, DT)
		landed = maxf(landed, c.landed)
	return {"metrics": {"landed": landed}, "end": [mid, _snap(c)]}


func _x_sweep() -> Dictionary:
	var c := _car()
	c.launch(-5.0, -7.0, 0.2, 16.0)
	_drive(c, 90, -0.7, 0.8)
	return {"metrics": {}, "end": [_snap(c)]}


func _benchmark() -> void:
	print("")
	for surface in ["tarmac", "rough"]:
		var best := INF
		var n := 300
		for rep in 3:
			var c := Legacy.new(cars[4], Ground.new(surface))
			c.launch(0.0, 0.0, 0.0, 15.0)
			var t0 := Time.get_ticks_usec()
			for f in n:
				c.update(0.7 * sin(f * 0.05), 0.8, 0.0, 0.0, DT)
			best = minf(best, (Time.get_ticks_usec() - t0) / 1000.0)
		var per_frame := best / n
		print("Speed on %s: %.3f ms per 60 Hz frame (%.1f us per 240 Hz step), %.0fx real time" % [surface, per_frame, per_frame * 250.0, (1000.0 / 60.0) / per_frame])
