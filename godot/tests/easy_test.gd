extends SceneTree
## Fusion handling, Drift targets, thumb and button steering, automatic gas and the newcomer start.
## godot --headless -s res://tests/easy_test.gd

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Track = preload("res://scripts/sim/track.gd")
const Run = preload("res://scripts/sim/run.gd")
const Keys = preload("res://scripts/sim/keys.gd")
const Easy = preload("res://scripts/sim/easy.gd")
const Score = preload("res://scripts/sim/score.gd")
const Saves = preload("res://scripts/saves.gd")
const Controls = preload("res://scripts/controls.gd")
const H := 1.0 / 60.0
const RECT := {"hand": Rect2(650, 100, 84, 70), "brake": Rect2(648, 210, 86, 164), "gas": Rect2(742, 171, 96, 203)}

var fails := 0
var passes := 0
var tracks := {}


func ok(c: bool, what: String) -> void:
	if c: passes += 1
	else: fails += 1
	print(("PASS " if c else "FAIL ") + what)


func stage(id: String) -> Dictionary:
	for s in Data.stages():
		if s.id == id: return s
	return {}


func track(id: String):
	if not tracks.has(id):
		tracks[id] = Track.load_stage(stage(id))
	tracks[id].hint = 0
	return tracks[id]


func thumbs(o := {}):
	var s := Saves.defaults()
	s.merge(o, true)
	var c = Controls.new(s)
	c.fake_tilt = 0.0
	return c


func put(c, p: String, at: float) -> void:
	var r: Rect2 = RECT[p]
	var q := Vector2(r.get_center().x, r.end.y - r.size.y * at)
	if c.fingers.has(1): c.pedal_move(1, q, RECT)
	else: c.pedal_down(1, q, RECT)


func step(c, car) -> void:
	var u: PackedFloat64Array = c.read(H)
	car.update(u[0], u[1], u[2], u[3], H)


## Port of easyRun in tools/lab/simple.mjs.
func easy_run(id: String, mode: String, ci: int, o: Dictionary) -> Dictionary:
	var way: String = o.get("way", "arrows")
	var auto: bool = o.get("autoGas", true)
	var late := int(o.get("late", 18))
	var shaky: float = o.get("shaky", 0.25)
	var care: float = o.get("care", 0.6)
	var limit := int(o.get("limit", 420)) * 60
	var I = thumbs({"steerBy": way, "autoGas": auto, "steerHelp": 6})
	var T = track(id)
	var c = Sim.vehicle(mode, ci, T, 0)
	c.assist = 0.5
	var r = Run.new(T, c, Sim.surfaces(mode)).begin()
	var seen := []
	var rooms := []
	var rnd := 7919
	var wob := 0.0
	var held := 0.0
	var since := 0
	var pull := 0.0
	var rest := 0.0
	var off := 0
	var sl := 0
	var n := 0
	var edge_used := false
	var grip: float = c.grip_on(T.stage.surface)
	while r.state != "done" and r.tick <= limit:
		n += 1
		if r.d > T.w: off += 1
		if absf(c.drift_angle()) > 0.2 and c.speed > 6: sl += 1
		if c.edge != 0.0: edge_used = true
		T.nearest(c.x, c.z, T.hint)
		var s0: float = T.qs
		var v := maxf(3.0, c.speed)
		var p: int = T.idx(s0 + 5 + v * 0.6)
		var A := atan2(c.vl, c.vf) if v > 4 else 0.0
		seen.append(Track.wrapa(atan2(T.x[p] - c.x, T.z[p] - c.z) - c.yaw - A * 0.8) - c.yawRate * 0.1)
		if seen.size() > 60: seen.pop_front()
		if n % 30 == 0:
			rnd = (rnd * 48271) % 2147483647
			wob = (rnd / 2147483647.0 * 2 - 1) * shaky
		var e: float = -seen[maxi(0, seen.size() - 1 - late)] + wob * 0.15
		rest -= H
		if o.get("slide", false) and pull <= 0 and rest <= 0 and v > 11 and absf(A) < 0.15:
			if absf(T.k[T.idx(s0 + 6 + v * 0.35)]) > 1 / 45.0:
				pull = 0.3; rest = 3; put(I, "hand", 0.5)
		if pull > 0:
			pull -= H
			if pull <= 0: I.up(1)
		if not auto and pull <= 0:
			var in_slide: bool = c.slide != null and c.slide.mode == 1
			var lim := 60.0
			for d in range(0, 170, 4):
				lim = minf(lim, sqrt((grip * 9.81 * care) / maxf(absf(T.k[T.idx(s0 + d)]), 1e-4) + 9 * maxf(0, d - v * late / 60)))
			rooms.append(lim - v)
			if rooms.size() > 60: rooms.pop_front()
			var room: float = rooms[maxi(0, rooms.size() - 1 - late)]
			if n % 9 == 0:
				if room > (-4 if in_slide else 0): put(I, "gas", 0.75)
				elif room < -2: put(I, "brake", 0.6)
				else: I.up(1)
		since += 1
		if since > 6:
			since = 0
			if way == "arrows": held = signf(e) if absf(e) > (0.03 if held != 0 else 0.07) else 0.0
			else: held = clampf(e * 2.2 + wob * 0.4, -1, 1)
		I.x = 0.0 if o.get("idle", false) else (-held if o.get("wrong", false) else held)
		I.drift = c.slide != null; I.at = r; I.road = Keys.lean(T, c)
		var u: PackedFloat64Array = I.read(H)
		r.step(u[0], u[1], u[2], u[3])
	I.at = null
	return {"t": r.t, "off": off / 60.0, "resets": r.resets, "sliding": float(sl) / n, "done": r.s >= T.finish, "points": r.drift.total, "edge": edge_used}


func move(M: Dictionary, how: String, ci: int, at: float, mode: String, o := {}) -> int:
	var I = thumbs(o)
	var c = Sim.vehicle(mode, ci, Sim.Ground.new())
	c.launch(0, 0, 0, M[how].v)
	I.drift = true
	var got := ""
	for st in M[how].steps:
		I.fake_tilt = st[2]
		if st[1] != null: put(I, st[1], at)
		else: I.up(1)
		for i in roundi(st[0] * 60):
			step(I, c)
			if c.slide.mode == 1: got = c.slide.how
	for i in 60: step(I, c)
	if got != how: return 0
	return 2 if c.slide.mode == 1 and absf(rad_to_deg(atan2(c.vl, c.vf))) > 10 else 1


func _initialize() -> void:
	var ref: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/data/easy_ref.json"))

	# saves
	ok(Easy.way_of({"tilt": true}) == "tilt" and Easy.way_of({"tilt": false}) == "wheel" and Easy.way_of({"tilt": true, "steerBy": "x"}) == "tilt", "old saves keep their steering")
	var f := "user://easy_test.json"
	DirAccess.remove_absolute(f)
	var a = Saves.new(); a.load_from(f, true)
	ok(a.d.steerBy == "thumb" and a.d.handling == "medium" and not a.d.autoGas and not a.d.tilt, "new phone player starts with thumb and Medium")
	var b = Saves.new(); b.load_from(f, false)
	ok(b.d.steerBy == "tilt" and b.d.handling == "medium", "new laptop player starts with Medium")
	var w := FileAccess.open(f, FileAccess.WRITE); w.store_string('{"tilt": false, "handling": "pro"}'); w.close()
	var c = Saves.new(); c.load_from(f, true)
	ok(c.d.steerBy == "wheel" and c.d.handling == "hard" and c.d.steerHelp == 6, "an old Pro save becomes Hard")
	DirAccess.remove_absolute(f)

	# targets and scoring
	var good := true
	for s in Data.stages():
		var g := Saves.drift_targets(s, "hard")
		good = good and Data.presets().hard.goals.has(s.id) and g[0] < g[1] and g[1] < g[2] and g == Saves.drift_targets(s, "medium")
		good = good and Saves.drift_targets(s, "easy")[0] == s.drift[0]
	ok(good, "every road has its own Medium and Hard drift targets")
	ok(Saves.drift_targets({"id": "munnar~2", "drift": [1, 2, 3]}, "hard")[0] == 30000 and Saves.drift_targets({"id": "newroad", "drift": [1, 2, 3]}, "hard")[0] == 15, "targets for revised and unknown roads")
	var free_ = Score.new()
	var capped = Score.new(3)
	for i in 1800:
		for d in [free_, capped]:
			d.update(H, 0.4 * (-1 if (i / 60) % 2 else 1), 20, 0, true, i / 3.0)
	ok(free_.links > 20 and free_.value() / free_.live > 6 and absf(capped.value() / capped.live - 1.75) < 0.01, "weaving points are capped")

	# road sense
	var T = track("ecr")
	var car = Sim.vehicle("medium", 4, T)
	var i := 300
	T.hint = i
	var at := func(off: float, yaw: float) -> float:
		car.launch(T.x[i] + T.ca[i] * off, T.z[i] - T.sa[i] * off, T.a[i] + yaw, 20)
		return T.edge(car, 1.0)
	ok(at.call(0.0, 0.0) == 0.0 and at.call(3.0, 0.2) > 0.5 and at.call(-3.0, -0.2) < -0.5, "road sense is quiet mid-road and turns back at the edges")
	for assist in [0.5, 0.0]:
		var v = Sim.vehicle("medium", 4, Sim.Ground.new()); v.assist = assist; v.launch(0, 0, 0, 20)
		for k in 24: v.update(1, 1, 0, 1, H)
		ok(v.slide.mode == (1 if assist > 0 else 0), "Medium slide with help %.1f" % assist)
	var K = Keys.new()
	var road := Keys.lean(T, car)
	K.update(false, true, true, false, road, H)
	ok(road.flow and absf(K.steer - 2.4 * H) < 1e-9, "Medium uses Flow's keyboard hands before a slide")

	# thumb pad and pedals
	var I = thumbs({"steerBy": "thumb"})
	I.wheel_down(3, Vector2(100, 5), Vector2.ZERO, 150)
	var z0: float = I.x
	I.wheel_move(3, Vector2(131, 5), Vector2.ZERO); var z1: float = I.x
	I.wheel_move(3, Vector2(400, 5), Vector2.ZERO); var z2: float = I.x
	I.wheel_move(3, Vector2(369, 5), Vector2.ZERO); var z3: float = I.x
	I.up(3)
	ok(z0 == 0 and z1 == 0.5 and z2 == 1 and z3 == 0.5 and I.x == 0, "thumb pad follows a finger and lets go")
	var pedal := func(y: float, drift: bool) -> float:
		var h = thumbs(); h.drift = drift; put(h, "gas", y)
		for k in 60: h.read(H)
		return h.ped.gas
	ok(pedal.call(0.2, true) < 0.4 and pedal.call(0.55, true) == 1.0 and absf(pedal.call(0.5, false) - (0.06 + 0.94 * pow(0.42 / 0.76, 1.25))) < 0.02, "Drift pedal is flat out from the middle up")
	var bad := []
	for m in ref.moves:
		var got := move(ref.MOVES, m.how, int(m.car), 0.6, m.mode)
		if got != int(m.got) or got == 0: bad.append("%s %s %d: %d/%d" % [m.mode, m.how, m.car, got, m.got])
	ok(bad.is_empty(), "%d drift moves by thumb match the original %s" % [ref.moves.size(), bad])
	ok(move(ref.MOVES, "Brake tap", 4, 0.6, "hard", {"pedal": 1}) > 0, "gentle pedal response still allows drift moves")

	# automatic gas
	var E = Easy.new()
	var j := 20
	T.hint = j; car.launch(T.x[j], T.z[j], T.a[j], 10)
	for k in 90: E.pedals(T, car, H)
	ok(E.gas == 1.0, "automatic gas accelerates")
	for k in 30: E.pedals(T, car, H, 1.0)
	ok(E.gas == 0.0 and E.brake > 0.9, "brake pedal overrides automatic gas")
	for k in 30: E.pedals(T, car, H, 1.0, 1.0)
	ok(E.brake == 0.0, "drift button releases the automatic brake")

	# whole runs by a clumsy stand-in player
	var times := {}
	for R in ref.runs:
		var r := easy_run(R.stage, R.mode, int(R.car), R.o)
		var name := "%s %s %s (%s): %.2f s, js %.2f s, off %.1f, resets %d, sliding %.0f%%, pts %d/%d" % [R.kind, R.stage, R.mode, R.o.way, r.t, R.t, r.off, r.resets, r.sliding * 100, r.points, R.points]
		times[R.kind] = r.t
		var near: bool = absf(r.t - R.t) < R.t * 0.03
		match R.kind:
			"clean": ok(r.done and r.off < 0.5 and r.resets == 0 and near, name)
			"slide": ok(r.done and r.sliding > 0.15 and r.edge and near, name)
			"idle": ok(r.off > 5 and r.resets >= 1, name)
			"wrong": ok(r.off > 5, name)
			_: ok(r.done and near, name)
	ok(times.own < times.auto - 3, "pressing your own gas is quicker than automatic gas")
	print("%d passed, %d failed" % [passes, fails])
	quit(1 if fails else 0)
