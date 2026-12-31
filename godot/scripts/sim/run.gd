extends RefCounted
## Port of Dustline's src/run.js: one run of a stage, without drawing or sound.

const Score = preload("res://scripts/sim/score.gd")
const Track = preload("res://scripts/sim/track.gd")
const STEP := 1.0 / 60.0

var track: Track
var car
var surfaces: Dictionary
var lab := false
var on := {}   # callbacks: count, hit, split, drift, recover, wrong, finish

var state := "count"
var cd := 3.2
var last := 9
var t := 0.0
var tick := 0
var rec := PackedFloat32Array()
var recT := 0.0
var splits: Array = []
var next := 0
var off := 0.0
var stuck := 0.0
var wrong := 0.0
var cool := 0.0
var s := 0.0
var d := 0.0
var hit := 0.0
var drift: Score
var inp := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])
var resets := 0
var _limit := 26.0
var log: Array = []
var notes: Array = []
var assist0 := 0.5


func _init(track_, car_, surfaces_: Dictionary, lab_ := false, on_ := {}) -> void:
	track = track_; car = car_; surfaces = surfaces_; lab = lab_; on = on_
	_limit = 9.0 if track.stage.tight else (45.0 if track.stage.id == "noida" else 26.0)


func _emit(name: String, args: Array = []) -> void:
	if on.has(name):
		on[name].callv(args)


func begin():
	var i := track.idx(track.start)
	track.hint = i
	car.reset(track.x[i], track.z[i], track.a[i])
	state = "run" if lab else "count"
	cd = 3.2; last = 9; t = 0.0; tick = 0; rec = PackedFloat32Array(); recT = 0.0; splits = []; next = 0
	off = 0.0; stuck = 0.0; wrong = 0.0; cool = 0.0; s = track.start; d = 0.0; hit = 0.0; resets = 0
	drift = Score.new(3) if car.slide else Score.new()
	drift.far = s
	log = []; notes = []; assist0 = car.assist
	return self


func help(v: float) -> void:
	if v == car.assist:
		return
	car.assist = v
	if state == "count" or state == "run":
		notes.append([tick, "h", int(round(v * 10.0))])


func recover(asked := false) -> bool:
	if state != "run" or cool > 0.0:
		return false
	if asked:
		notes.append([tick, "r"])
	track.nearest(car.x, car.z, roundi(s / 2.0), 45)
	var at := maxf(track.start, track.qs - 2.0)
	var i := track.idx(at)
	car.launch(track.x[i], track.z[i], track.a[i], 9.0)
	track.hint = roundi(at / 2.0)
	off = 0.0; stuck = 0.0; wrong = 0.0; cool = 1.5
	resets += 1
	_drift(drift.crash("Reset"))
	_emit("recover", [track.a[i]])
	return true


func _drift(e) -> void:
	if e != null:
		_emit("drift", [e])


func bump(v: float, kind: String) -> void:
	if v > 1.0:
		if v > 2.5:
			hit = maxf(hit, v)
		_emit("hit", [v, kind])


static func _jsround(v: float) -> float:
	return floorf(v + 0.5)


func step(st: float, gas: float, brake: float, hand: float) -> void:
	var dt := STEP
	if state == "done":
		st = 0.0; gas = 0.0
		brake = 0.55 if car.vf > 1.5 else 0.0
		hand = 1.0 if car.vf <= 1.5 else 0.0
	else:
		var qs := int(_jsround(clampf(st, -1.0, 1.0) * 2047.0))
		var qg := int(_jsround(clampf(gas, 0.0, 1.0) * 255.0))
		var qb := int(_jsround(clampf(brake, 0.0, 1.0) * 127.0))
		var qh := 1 if hand > 0.5 else 0
		if not lab:
			log.append({"steer": qs, "gas": qg, "brake": qb, "hand": qh})
		st = qs / 2047.0
		gas = qg / 255.0
		brake = qb / 127.0
		hand = float(qh)
	if state == "count":
		cd -= dt
		var n := ceili(cd - 0.2)
		gas = 0.0; brake = 0.0; hand = 1.0
		if n != last:
			last = n
			_emit("count", [n])
		if n <= 0:
			state = "run"
	tick += 1
	inp[0] = st; inp[1] = gas; inp[2] = brake; inp[3] = hand
	if car.h_guard != 0.0:
		var held: bool = car.slide != null and car.slide.mode == 1
		car.edge = track.edge(car, car.h_ahead) if held and not lab else 0.0
		if not held and not lab and car.get("plus"):
			car.sense_road(track)
	car.update(st, gas, brake, hand, dt)
	bump(track.fence(car, track.hint), "fence")
	for v in track.collide(car):
		bump(v, "solid")
	track.nearest(car.x, car.z, track.hint)
	s = track.qs; d = track.qd
	if lab:
		t += dt
	elif state == "run":
		_race(track.qi, track.qs, track.qd, track.qh, gas, brake, dt)


func _race(qi: int, qs: float, qd: float, qh: float, gas: float, brake: float, dt: float) -> void:
	t += dt; recT -= dt
	if recT <= 0.0:
		recT += 0.1
		rec.append(snappedf(car.x, 0.01)); rec.append(snappedf(car.y - car.spec.cg, 0.01))
		rec.append(snappedf(car.z, 0.01)); rec.append(snappedf(car.yaw, 0.001))
	if next < 3 and qs > track.start + ((track.finish - track.start) * (next + 1)) / 4.0:
		splits.append(snappedf(t, 0.01))
		next += 1
		_emit("split", [next - 1])
	var sp: float = car.speed
	off = off + dt if (qd > track.w + _limit or car.y < qh - 14.0 or (sp < 1.0 and qd > track.w + 3.0)) else 0.0
	if hit > 2.5:
		_drift(drift.crash("Crashed"))
	else:
		_drift(drift.update(dt, atan2(car.vl, car.vf) if sp > 4.0 else 0.0, sp, surfaces[car.wheels[2].surface].loose, qd < track.w + 3.0, qs))
	hit = 0.0
	cool -= dt
	stuck = stuck + dt if (sp < 2.5 and gas + brake > 0.3 and qs > track.start + 15.0) else 0.0
	if off > 1.2 or stuck > 2.5:
		recover()
	if cos(car.yaw - track.a[qi]) < -0.3 and car.speed > 5.0 and car.vf > 0.0:
		wrong += dt
		if wrong > 1.2:
			_emit("wrong")
	else:
		wrong = 0.0
	if qs >= track.finish:
		state = "done"
		_drift(drift.bank())
		_emit("finish")
