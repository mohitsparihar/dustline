extends RefCounted
## Port of Dustline's tools/lab/scenarios.mjs (and parts of driftmode.mjs and flow.mjs).

const Sim = preload("res://scripts/sim/sim.gd")
const D := 180.0 / PI
const HZ := 60.0


class Rig:
	var c

	func slip() -> float:
		return atan2(c.vl, c.vf) * 180.0 / PI if c.speed > 1.0 else 0.0

	## inp: [steer, gas, brake, hand] or a Callable(t, c) returning that. each(t, c) -> false stops.
	func go(sec: float, inp, each := Callable()) -> float:
		var n := roundi(sec * 60.0)
		for f in n:
			var t := f / 60.0
			var u: Array = inp.call(t, c) if inp is Callable else inp
			c.update(u[0], u[1], u[2], u[3], 1.0 / 60.0)
			if each.is_valid():
				var r = each.call(t, c)
				if r is bool and not r:
					return t
		return sec


var mode := "rally"
var car := 0
var surface := "tarmac"
var tune := 0


func rig(v := 0.0, height := Callable(), surf := ""):
	var r := Rig.new()
	var g = Sim.Ground.new(surf if surf != "" else surface, height)
	var c = Sim.vehicle(mode, car, g, tune)
	c.assist = 0.5; c.vz = v; c.speed = v; c.vf = v
	for w in c.wheels:
		w.w = v / c.spec.radius
	r.c = c
	return r


static func cruise(v: float, c) -> float:
	return maxf(0.0, minf(1.0, (v - c.speed) * 0.6 + 0.12))


static func r1(x: float) -> float: return floorf(x * 10.0 + 0.5) / 10.0
static func r2(x: float) -> float: return floorf(x * 100.0 + 0.5) / 100.0
static func r0(x: float) -> float: return floorf(x + 0.5)


func acceleration() -> Dictionary:
	var r = rig()
	var m := {"a": null, "b": null}
	r.go(40, [0, 1, 0, 0], func(t, c):
		if m.a == null and c.speed > 60 / 3.6: m.a = t
		if m.b == null and c.speed > 100 / 3.6:
			m.b = t
			return false)
	return {"to60": r1(m.a) if m.a != null else null, "to100": r1(m.b) if m.b != null else null}


func topSpeed() -> Dictionary:
	var r = rig(20)
	r.go(70, [0, 1, 0, 0])
	return {"kmh": r0(r.c.speed * 3.6)}


func braking() -> Dictionary:
	var r = rig(100 / 3.6)
	var m := {"lock": 0, "n": 0}
	var t: float = r.go(15, [0, 0, 1, 0], func(_t, c):
		m.n += 1
		if c.speed > 3:
			for w in c.wheels:
				if absf(w.w * c.spec.radius) < 0.2 * c.speed:
					m.lock += 1
					break
		return c.speed > 0.5)
	return {"metres": r1(sqrt(r.c.x * r.c.x + r.c.z * r.c.z)), "g": r2(100 / 3.6 / t / 9.81), "lockedShare": r2(float(m.lock) / m.n)}


func fullLock60() -> Dictionary:
	var v := 60 / 3.6
	var r = rig(v)
	var m := {"yr": [], "t90": null, "m": 0.0}
	r.go(4, func(_t, c): return [1, cruise(v, c), 0, 0], func(t, c):
		m.yr.append(-c.yawRate); m.m = maxf(m.m, absf(r.slip()))
		if m.t90 == null and c.yaw < -PI / 2: m.t90 = t)
	var y := 0.0
	for q in m.yr.slice(-90): y += q
	y /= 90.0
	var lag := -1
	for i in m.yr.size():
		if m.yr[i] > y * 0.8:
			lag = i
			break
	var sp: float = r.c.speed
	return {"radius": r1(sp / y), "t90": r1(m.t90) if m.t90 != null else null, "lag": r2(lag / HZ), "keptKmh": r0(sp * 3.6), "slide": r0(m.m), "g": r2((y * sp) / 9.81)}


func slalom() -> Dictionary:
	var v := 60 / 3.6
	var r = rig(v)
	var m := {"m": 0.0, "y": 0.0}
	r.go(8, func(t, c): return [0.7 * sin((t * 2 * PI) / 1.6), cruise(v, c), 0, 0], func(_t, c):
		m.m = maxf(m.m, absf(r.slip())); m.y = maxf(m.y, absf(c.yawRate)))
	return {"keptKmh": r0(r.c.speed * 3.6), "slide": r0(m.m), "yawRate": r2(m.y)}


func _turn(gas: float, brake: float) -> Array:
	var v := 60 / 3.6
	var r = rig(v)
	r.go(1.4, func(_t, c): return [0.6, cruise(v, c), 0, 0])
	var s0 := absf(r.slip())
	var y0: float = absf(r.c.yawRate) / r.c.speed
	var m := {"m": 0.0, "k": 0.0}
	r.go(1, [0.6, gas, brake, 0], func(_t, c):
		m.m = maxf(m.m, absf(r.slip())); m.k = maxf(m.k, absf(c.yawRate) / maxf(4, c.speed)))
	return [r1(m.m - s0), r2(m.k / y0)]


func balance() -> Dictionary:
	var l := _turn(0, 0)
	var p := _turn(1, 0)
	var b := _turn(0, 0.4)
	return {"liftSlide": l[0], "liftTighten": l[1], "powerSlide": p[0], "powerTighten": p[1], "trailBrakeSlide": b[0], "trailBrakeTighten": b[1]}


func handbrakeTurn() -> Dictionary:
	var r = rig(60 / 3.6)
	var m := {"m": 0.0, "c": null}
	r.go(0.6, [0.8, 0, 0, 1], func(_t, _c): m.m = maxf(m.m, absf(r.slip())))
	var turned: float = absf(r.c.yaw) * D
	r.go(3, [0, 0.6, 0, 0], func(t, _c):
		m.m = maxf(m.m, absf(r.slip()))
		if m.c == null and absf(r.slip()) < 5: m.c = t)
	return {"turned": r0(turned), "peak": r0(m.m), "caught": "no" if m.c == null else r1(m.c)}


func holdSlide() -> Dictionary:
	var r = rig(70 / 3.6)
	r.go(0.45, [0.9, 0, 0, 1])
	var m := {"held": 0.0, "spun": false}
	r.go(3, func(_t, _c):
		var e := 25 - absf(r.slip())
		return [clampf(0.15 + e * 0.05, -1, 1), clampf(0.6 + e * 0.015, 0.2, 1), 0, 0], func(_t, _c):
		var s := absf(r.slip())
		if s > 12 and s < 45: m.held += 1 / HZ
		if s > 80: m.spun = true)
	return {"heldSec": r1(m.held), "spun": m.spun, "exitKmh": r0(r.c.speed * 3.6)}


func driftHold() -> Dictionary:
	var r = rig(70 / 3.6)
	r.go(0.4, [0.8, 0, 0, 1])
	var m := {"held": 0.0, "last": absf(r.slip()), "rate": 0.0, "max": 0.0}
	r.go(4, func(_t, _c):
		var s := absf(r.slip())
		m.rate += ((s - m.last) * HZ - m.rate) * 0.3; m.last = s
		var e := 25 - s
		return [clampf(0.1 + e * 0.045 - m.rate * 0.012, -1, 1), clampf(0.6 + e * 0.012 - m.rate * 0.004, 0.15, 1), 0, 0], func(_t, _c):
		var s := absf(r.slip())
		m.max = maxf(m.max, s)
		if s > 12 and s < 45: m.held += 1 / HZ)
	return {"heldSec": r1(m.held), "of": 4, "max": r0(m.max), "exitKmh": r0(r.c.speed * 3.6)}


func handsOffSpin() -> Dictionary:
	var r = rig(65 / 3.6)
	r.c.yaw = 1.4; r.c.yawRate = 1.2
	var m := {"ok": 0}
	var t: float = r.go(6, [0, 0, 0, 0], func(_t, c):
		m.ok = m.ok + 1 if absf(r.slip()) < 10 else 0
		return m.ok < 12 and c.speed > 1)
	return {"sec": r1(t), "endKmh": r0(r.c.speed * 3.6), "straight": absf(r.slip()) < 12}


func jump() -> Dictionary:
	var r = rig(80 / 3.6, func(_x, z): return pow((z - 20) / 14, 2) * 1.6 if z > 20 and z < 34 else 0.0)
	var m := {"air": 0.0, "pit": 0.0, "squat": 0.0, "settle": null, "land": null}
	r.go(6, [0, 0.4, 0, 0], func(t, c):
		if c.z > 34:
			m.air = maxf(m.air, c.air); m.pit = maxf(m.pit, absf(c.pitch) * D)
			if m.land == null and m.air > 0.15 and c.wheels.any(func(w): return w.grounded): m.land = t
			if m.land != null:
				for w in c.wheels: m.squat = maxf(m.squat, w.comp - c.sag)
				if absf(c.vy) > 0.12: m.settle = t)
	return {"airSec": r2(m.air), "pitch": r0(m.pit), "squatCm": r0(m.squat * 100), "settleSec": null if m.land == null else r1((m.settle if m.settle != null else 0.0) - m.land)}


func hill() -> Dictionary:
	var up = rig(0, func(_x, z): return z * 0.2)
	up.go(6, [0, 1, 0, 0])
	var dn = rig(60 / 3.6, func(_x, z): return z * -0.2)
	var z0: float = dn.c.z
	dn.go(12, [0, 0, 1, 0], func(_t, c): return c.speed > 0.5)
	var park = rig(0, func(_x, z): return z * 0.2)
	park.go(5, [0, 0, 0, 1])
	return {"climbKmh": r0(up.c.speed * 3.6), "downhillStop": r1(dn.c.z - z0), "parkedCreepCm": r0(absf(park.c.z) * 100)}


func symmetry() -> Dictionary:
	var xs := []
	for d in [1.0, -1.0]:
		var r = rig(18)
		r.go(4, func(t, _c): return [d * sin(t * 2), 0.6, 0, 0])
		xs.append(r.c.x)
	return {"mirrorErrorCm": r0(absf(xs[0] + xs[1]) * 1000) / 10}


func lowSpeed() -> Dictionary:
	var r = rig()
	r.go(4, [1, 0.18, 0, 0])
	var crawl: float = r.c.speed * 3.6
	var rad: float = absf(r.c.speed / (r.c.yawRate if r.c.yawRate != 0 else 1e-6))
	var s = rig()
	s.go(3, [0, 0, 0, 0])
	return {"crawlKmh": r1(crawl), "turnRadius": r1(rad), "restJitter": r0(s.c.speed * 1e4) / 1e4}


func collide() -> Dictionary:
	var r = rig(20)
	var m := {"hit": 0.0}
	r.go(1.5, [0.2, 0.5, 0, 0], func(_t, c): m.hit = maxf(m.hit, c.collide(0.6, 12, 0.5)))
	return {"hit": m.hit, "x": r.c.x, "z": r.c.z, "yaw": r.c.yaw}


# ---- flow.mjs
static func _ease(t: float) -> float:
	t = clampf(t, 0, 1)
	return t * t * (3 - 2 * t)


func settled(surf: String, steer: float, gas: float) -> float:
	var r = rig(20, Callable(), surf)
	var m := {"sum": 0.0, "n": 0}
	r.go(3.2, func(t, _c): return [steer * _ease(t / 0.4), gas, 0, 0], func(t, _c):
		if t > 1.4:
			m.sum += absf(r.slip()); m.n += 1)
	return r1(m.sum / m.n)


func flow() -> Dictionary:
	var r = rig(20, Callable(), "tarmac")
	var y := []
	r.go(1.2, [0.5, 0.4, 0, 0], func(_t, c): y.append(absf(c.yawRate)))
	var top: float = y.slice(0, 50).max()
	var i := -1
	for j in y.size():
		if y[j] > top * 0.6:
			i = j
			break
	return {"a": settled("tarmac", 0.75, 0.8), "b": settled("gravel", 1, 0.8), "answer": r1((i / HZ) * 100) / 100}


# ---- driftmode.mjs
func measure(r, sec: float, inp: Array) -> Dictionary:
	var m := {"a": 0.0, "v": 0.0, "p": 0.0, "n": 0, "turned": 0.0, "dist": 0.0, "held": 0.0, "last": atan2(r.c.vx, r.c.vz)}
	r.go(sec, inp, func(_t, c):
		var h := atan2(c.vx, c.vz)
		var d: float = h - m.last
		d = atan2(sin(d), cos(d)); m.last = h; m.turned += d; m.dist += c.speed / 60
		var s: float = r.slip()
		m.a += s; m.v += c.speed; m.p += c.pitch * D; m.n += 1
		if absf(s) > 10: m.held += 1.0 / 60)
	return {"a": m.a / m.n, "v": m.v / m.n, "pitch": m.p / m.n, "r": m.dist / maxf(absf(m.turned), 1e-3), "held": m.held}


func enter(steer := 0.7, gas := 1.0):
	var r = rig(20)
	r.go(0.2, [0, 1, 0, 0]); r.go(0.3, [signf(steer), 1, 0, 1]); r.go(1.5, [steer, gas, 0, 0])
	return r


const ENTRIES := {
	"Handbrake": [18, [[0.5, [0, 1, 0, 0]], [0.3, [0.8, 1, 0, 1]]]],
	"Brake tap": [22, [[0.5, [0, 1, 0, 0]], [0.25, [0.7, 0, 1, 0]], [0.2, [0.7, 1, 0, 0]]]],
	"Lift-off": [24, [[1.0, [0, 1, 0, 0]], [0.3, [0.7, 0, 0, 0]], [0.2, [0.7, 1, 0, 0]]]],
	"Flick": [22, [[1.0, [0, 1, 0, 0]], [0.45, [-0.7, 1, 0, 0]], [0.2, [0.8, 1, 0, 0]]]],
	"Power slide": [14, [[0.8, [0.9, 0, 0, 0]], [0.8, [0.9, 1, 0, 0]]]],
}


func entry(how: String) -> String:
	var r = rig(ENTRIES[how][0], Callable(), "gravel" if how == "Power slide" else "")
	for s in ENTRIES[how][1]:
		r.go(s[0], s[1])
	return r.c.slide.how if r.c.slide.mode == 1 else ""


func drift_summary() -> Dictionary:
	var hold := measure(enter(), 8, [0.7, 1, 0, 0])
	var tight := measure(enter(1), 1, [1, 1, 0, 0])
	var wide := measure(enter(0.3), 1, [0.3, 1, 0, 0])
	var half := measure(enter(0.7, 0.4), 1, [0.7, 0.4, 0, 0])
	var dive := measure(enter(), 1, [0.7, 0, 1, 0])
	var m := {"link": -1.0, "out": -1.0, "peak": 0.0}
	var L = enter()
	L.go(2.5, [-0.8, 1, 0, 0], func(t, _c):
		if m.link < 0 and L.slip() < -10: m.link = t)
	var E = enter()
	E.go(3, [0, 0, 0, 0], func(t, c):
		if m.out < 0 and absf(E.slip()) < 4 and c.slide.mode == 0: m.out = t)
	var S = rig(26)
	var pk := func(_t, _c): m.peak = maxf(m.peak, absf(S.slip()))
	S.go(1.2, [1, 1, 0, 1], pk); S.go(2, [1, 1, 0, 0], pk); S.go(0.8, [1, 0, 1, 0], pk)
	var en := {}
	for k in ENTRIES: en[k] = entry(k)
	return {"held": hold.held, "angle": hold.a, "speed": hold.v, "tight": tight.r, "wide": wide.r, "half": half.a, "dive": dive.r, "divePitch": dive.pitch, "link": m.link, "out": m.out, "peak": m.peak, "entries": en}
