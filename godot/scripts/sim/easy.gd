extends RefCounted
## Port of Dustline's src/easy.js: thumb and button steering, and automatic gas.

const Drift = preload("res://scripts/sim/drift.gd")
const PRESS := 0.05
const PUSH := 0.15
const SLIDE := 0.2
const AGAINST := 0.6
const WAYS := ["tilt", "wheel", "thumb", "arrows"]

var steer := 0.0
var gas := 0.0
var brake := 0.0
var soft := 0.0
var since := 0.0
var last := 0.0


static func way_of(save: Dictionary) -> String:
	var w = save.get("steerBy", "")
	if w in WAYS:
		return w
	return "tilt" if save.get("tilt", false) else "wheel"


func reset() -> void:
	steer = 0.0; gas = 0.0; brake = 0.0; soft = 0.0; since = 0.0; last = 0.0


func turn(x: float, road, help: float, dt: float, firm := false, hand := false, bend := 0.0) -> float:
	var want := x
	var rate := 3.6 if firm else 9.0
	var a := absf(x)
	if road != null:
		var pull := clampf(-(road.away * 2.2 - road.spin * 0.16), -1.0, 1.0)
		var side: float = road.get("side", 0.0)
		if hand:
			want = signf(x) * maxf(a, 0.7) if a > 0.15 else bend * 0.75
		elif side != 0.0:
			var s := x * side
			var need: float = road.need * side
			var fit := Drift.wheel_for(need)
			var follow := minf(1.0, help * 1.6)
			want = x if s < -0.6 and need < -0.3 else side * clampf(fit * follow + (1.0 - follow) * 0.3 + s * lerpf(0.7, SLIDE, follow), -0.6, 1.0)
			rate = 5.0
		else:
			var fast := clampf((road.speed - 4.0) / 8.0, 0.0, 1.0)
			if firm:
				since = since + dt if a != 0.0 and signf(x) == last else 0.0
				last = signf(x)
				var line := clampf(pull * help * 2.4, -0.8, 0.8)
				if line * x < 0.0:
					line *= AGAINST
				var add := lerpf(0.75, PRESS + PUSH * minf(1.0, since), help)
				want = lerpf(x, clampf(line + x * add, -1.0, 1.0), fast) if a != 0.0 else clampf(pull, -0.4 * help, 0.4 * help)
			else:
				var most := 0.4 * help
				want = clampf(x * (1.0 - 0.3 * help * fast) + clampf(pull, -most, most) * (1.0 - 0.4 * a), -1.0, 1.0)
		if x != 0.0 and signf(steer) == -signf(x):
			rate = maxf(rate, 6.0)
	steer += clampf(want - steer, -dt * rate, dt * rate)
	return steer


## Gas that slows for bends.
func pedals(track, car, dt: float, brk := 0.0, hand := 0.0, road = null, pace := 0.6) -> void:
	track.nearest(car.x, car.z, track.hint)
	var s0: float = track.qs
	var v: float = car.speed
	var S = car.slide
	var held: bool = S != null and S.mode == 1
	var lim := 60.0
	var gr: PackedFloat64Array = track._grips(car)
	for d in range(0, 170, 4):
		var i: int = track.idx(s0 + d)
		var mu := (0.8 if car.legacy else gr[track.flags[i] >> 2]) * 0.92 * pace
		lim = minf(lim, sqrt((mu * 9.81) / maxf(absf(track.k[i]), 1e-4) + 1.2 * mu * 9.81 * maxf(0.0, d - v * 0.25)))
	var g := 1.0 if v < lim else 0.0
	var stop := clampf((v - lim) * 0.25, 0.2, 0.9) if not held and v > lim + 1.0 else 0.0
	if held:
		var need: float = road.get("need", 0.0) * S.side if road != null else 0.6
		var straight: bool = absf(track.k[track.idx(s0 + 8.0)]) < 0.01
		g = 1.0 if v < lim * 1.15 else 0.5
		if need > 1.1 and v > 9.0:
			stop = 0.8; g = 0.0
		elif straight and absf(need) < 0.5:
			g = 0.0
	var loose: bool = S != null or (not car.legacy and car.h_flow != 0.0)
	if not held and v > 6.0 and absf(atan2(car.vl, car.vf)) > (0.35 if loose else 0.14):
		g *= 0.6; stop = 0.0
	if brk > 0.05:
		g = 0.0; stop = brk
	if hand != 0.0:
		stop = 0.0
	if g == 0.0 or stop != 0.0:
		soft = 0.7
	else:
		soft -= dt
	if not held and hand == 0.0 and soft > 0.0:
		g = minf(g, 0.7)
	gas += clampf(g - gas, -dt * 8.0, dt * 4.0)
	brake += clampf(stop - brake, -dt * 9.0, dt * 6.0)


## The next proper bend within reach: 1 right, -1 left, 0 none.
static func bend_ahead(track, car) -> float:
	track.nearest(car.x, car.z, track.hint)
	var s0: float = track.qs
	var sum := 0.0
	var d := 4.0
	while d < 12.0 + car.speed * 0.9:
		sum += track.k[track.idx(s0 + d)]
		d += 4.0
	return -signf(sum) if absf(sum) > 0.03 else 0.0
