extends RefCounted
## Port of Dustline's src/keys.js: turns arrow keys into something a hand on a wheel could do.

const Drift = preload("res://scripts/sim/drift.gd")
const ON := 3.4
const BACK := 6.0
const FOLLOW := 2.0
const CALM := 0.16
const MOST := 0.15
const MIX := 0.8
const GAS := 2.8
const EASE := 0.6

var steer := 0.0
var gas := 0.0
var brake := 0.0


static func _turn(a: float) -> float:
	return a - TAU * floorf(a / TAU + 0.5)


static func lean(track, car) -> Dictionary:
	var sp: float = car.speed
	var v := maxf(3.0, sp)
	track.nearest(car.x, car.z, track.hint)
	var slide := atan2(car.vl, car.vf) if sp > 4.0 else 0.0
	if car.slide:
		var S = car.slide
		var L := 5.0 + v * 0.5
		var i: int = track.idx(track.qs + L)
		var way: float = car.yaw + slide * (1.0 if S.mode != 0 or car.h_flow != 0.0 else 0.35)
		var away := _turn(atan2(track.x[i] - car.x, track.z[i] - car.z) - way)
		return {"away": away, "speed": car.vf, "spin": car.yawRate, "slide": slide, "drift": true, "flow": car.h_flow != 0.0, "eager": S.eager(),
			"side": S.side if S.mode == 1 else 0.0, "need": ((-2.0 * sin(away)) / L) * v * v / (S.mu * 9.81) if S.mode == 1 else 0.0}
	var flow: bool = not car.legacy and car.h_flow != 0.0
	var i: int = track.idx(track.qs + 4.0 + v * 0.45)
	var way: float = car.yaw + slide * (1.0 if flow else 0.35) if sp > 4.0 else car.yaw
	return {"away": _turn(atan2(track.x[i] - car.x, track.z[i] - car.z) - way), "speed": car.vf, "spin": car.yawRate, "flow": flow, "slide": slide, "drift": false}


func update(left: bool, right: bool, g: bool, b: bool, road, dt: float) -> void:
	var key := (1.0 if right else 0.0) - (1.0 if left else 0.0)
	if road != null and road.drift and (not road.flow or road.side != 0.0):
		_drift(key, g, b, road, dt)
		return
	var want := key
	var glide: bool = road != null and road.flow
	var rate := (2.4 if glide else ON) if key != 0.0 else (2.4 if glide else BACK)
	if road != null:
		var mix := MIX * clampf((road.speed - 4.0) / 6.0, 0.0, 1.0)
		var guide := clampf(-(road.away * FOLLOW - road.spin * CALM), -MOST, MOST)
		want = clampf(key * (1.0 - mix * 0.65) + guide * mix, -1.0, 1.0) if key != 0.0 else guide
	if key != 0.0 and signf(steer) == -key:
		rate = 4.0 if glide else BACK
	steer += clampf(want - steer, -dt * rate, dt * rate)
	var most := 1.0
	if road != null:
		most = 1.0 - EASE * clampf((absf(road.slide) - (0.4 if glide else 0.12)) / 0.3, 0.0, 1.0)
	gas += clampf((most if g else 0.0) - gas, -dt * 8.0, dt * GAS)
	brake += clampf((1.0 if b else 0.0) - brake, -dt * 10.0, dt * 3.6)


func _drift(key: float, g: bool, b: bool, road: Dictionary, dt: float) -> void:
	var side: float = road.side
	var want := key
	var rate := 3.2 if key != 0.0 else 5.0
	if side != 0.0:
		var rel: float = road.need * side
		var fit := Drift.wheel_for(rel)
		if key == side:
			want = side * clampf(fit + 0.2, 0.3, 1.0)
		elif key == 0.0:
			want = side * clampf(fit, -0.5, 0.5)
		elif rel > -0.35:
			want = side * clampf(fit - 0.3, -0.5, 0.5)
		rate = 5.0 if key == -side else 3.5
	else:
		var mix := MIX * clampf((road.speed - 4.0) / 6.0, 0.0, 1.0)
		var guide := clampf(-(road.away * FOLLOW - road.spin * CALM), -MOST, MOST)
		want = clampf(key * (1.0 - mix * 0.45) + guide * mix, -1.0, 1.0) if key != 0.0 else guide
		if key != 0.0 and road.eager != 0.0 and (road.eager == 2.0 or road.eager == key):
			want = key * 0.85; rate = 6.0
	if key != 0.0 and signf(steer) == -key:
		rate = 6.0
	steer += clampf(want - steer, -dt * rate, dt * rate)
	var most := 1.0 if side != 0.0 else 1.0 - EASE * clampf((absf(road.slide) - 0.12) / 0.3, 0.0, 1.0)
	gas += clampf((most if g else 0.0) - gas, -dt * (5.0 if side != 0.0 else 8.0), dt * 5.0)
	brake += clampf((1.0 if b else 0.0) - brake, -dt * 10.0, dt * 6.0)
