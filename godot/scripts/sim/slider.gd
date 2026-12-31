extends RefCounted
## A demo driver for Drift mode that pulls the handbrake into bends (from tools/lab/driftmode.mjs).

var seen := []
var pull := 0.0
var rest := 0.0
var dir := 0.0
var steer := 0.0
var out := PackedFloat64Array([0, 0, 0, 0])


func drive(run) -> PackedFloat64Array:
	var c = run.car
	var T = run.track
	var S = c.slide
	T.nearest(c.x, c.z, T.hint)
	var s: float = T.qs
	var v: float = c.speed
	var u: PackedFloat64Array = T.autopilot(c, 0.8).duplicate()
	rest -= 1 / 60.0
	var k: float = T.k[T.idx(s + 6 + v * 0.3)]
	if S.mode == 0 and rest <= 0 and absf(k) > 1 / 60.0 and absf(T.k[T.idx(s + 14 + v * 0.3)]) > 1 / 70.0 and v > 11:
		pull = 0.25; dir = -signf(k); rest = 2.5
	if pull > 0:
		pull -= 1 / 60.0
		u = PackedFloat64Array([dir * 0.8, 1, 0, 1])
	seen.append(u)
	if seen.size() > 20: seen.pop_front()
	var w: PackedFloat64Array = u if pull > 0 or S.mode != 1 else seen[maxi(0, seen.size() - 7)]
	steer += clampf(w[0] - steer, -0.1, 0.1)
	out[0] = steer; out[1] = w[1]; out[2] = w[2]; out[3] = w[3]
	return out
