extends SceneTree
## Every stage's scenery and every car model load; every car drives in every handling mode;
## driving aids, collisions, scoring and formatting behave.
## godot --headless -s res://tests/content_test.gd -- --fixed --save=user://test2.json

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Track = preload("res://scripts/sim/track.gd")
const Run = preload("res://scripts/sim/run.gd")
const Keys = preload("res://scripts/sim/keys.gd")
const Score = preload("res://scripts/sim/score.gd")
const UI = preload("res://scripts/ui/ui.gd")
const Scen = preload("res://tests/scenarios.gd")

var fails := 0
var passes := 0


func ok(c: bool, what: String, quiet := false) -> void:
	if c: passes += 1
	else: fails += 1
	if not c or not quiet: print(("PASS " if c else "FAIL ") + what)


func _initialize() -> void:
	_go.call_deferred()


func _go() -> void:
	DirAccess.remove_absolute("user://test2.json")
	root.size = Vector2i(1280, 720)
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	await process_frame
	g.frozen = true
	var stages: Array = Data.stages()
	ok(stages.size() >= 31, "%d stages" % stages.size())
	ok(Data.cars().size() >= 8, "%d cars" % Data.cars().size())
	ok(Sim.modes() == ["easy", "medium", "hard"], "Easy, Medium and Hard are the driving modes")
	var slow := 0
	for i in stages.size():
		var t0 := Time.get_ticks_msec()
		g.save.car = i % 8
		g.start(i)
		slow = maxi(slow, Time.get_ticks_msec() - t0)
		var r = g.race
		r.auto = true
		r.skip(6, false)
		r.skip(0.5)
		ok(r.world.count > 50 and (r.track.notes.size() > 0 or stages[i].id == "ecr") and r.car.speed > 2 and r.ghost != null and r.model.wheels.size() == 4, "stage %s loads and drives" % stages[i].id, true)
		await process_frame
	ok(true, "all stages loaded (slowest %d ms)" % slow)
	# The enhanced scenery on every stage, and the classic look beside it.
	for i in stages.size():
		g.start(i)
		var r = g.race
		r.auto = true
		r.skip(5, false); r.skip(0.3)
		var w = r.world
		var near := 0
		var T = r.track
		for k in w.grass:
			for ch in range(0, k.chunks.size(), 10):
				var c: PackedFloat32Array = k.chunks[ch]
				for j in range(0, c.size(), 40):
					T.nearest(c[j], c[j + 2])
					if T.qd < T.w: near += 1
		ok(w.swapped > 0 and near == 0 and r.dress != null, "enhanced scenery on %s (%d groups, %d on road)" % [stages[i].id, w.swapped, near], true)
		r.fx.sparks(r.car, 8.0); r.fx.land(r.car, 1.0); r.fx.update(r.car, 0.03); r.fx.clear()
		await process_frame
	ok(true, "enhanced scenery on every stage, clear of the road")
	g.save.look = 0; g.save.plus = false
	g.start(0); g.race.auto = true; g.race.skip(4, false)
	ok(g.race.rich == 0 and g.race.dress == null and g.race.book_id == "medium" and g.race.world.count > 50, "classic graphics and physics still load")
	g.save.look = 2; g.save.plus = true
	g.start(0); g.race.skip(0.2, false)
	ok(g.race.rich == 2, "rich graphics load")
	g.save.look = 1
	for c in Data.all().courses:
		g._start(c, true)
		g.race.auto = true
		g.race.skip(3, false)
		ok(g.race.run.state == "run" and g.race.car.speed > 2, "test course " + c.id, true)
	g.save.tele = true
	g.race.skip(0.5)
	ok(g.hud.tele.contains("rpm"), "telemetry shows")
	g.save.tele = false

	# garage: every car and paint
	g.sel = 0
	g.garage()
	for i in 8:
		for p in 3:
			g.save.car = i; g.save.paint[i] = p
			g.garage_view.show_card()
			ok(g.garage_view.car.wheels.size() == 4, "garage car %d paint %d" % [i, p], true)
	g.to_map()

	# every car in every mode on a real stage for 25 s, and every power level
	var T = Track.load_stage(stages[0])
	for mode in Sim.modes():
		for ci in Sim.car_count(mode):
			var car = Sim.vehicle(mode, ci, T, ci % 3)
			var run = Run.new(T, car, Sim.surfaces(mode)).begin()
			for k in 60 * 25:
				var u: PackedFloat64Array = T.autopilot(car, 0.78)
				run.step(u[0], u[1], u[2], u[3])
			ok(run.s > T.start + 150 and run.resets == 0 and is_finite(car.y), "%s in %s (%.0f m)" % [Data.cars()[ci].id, mode, run.s], true)
	ok(true, "every car drove in every mode")
	for ci in 8:
		var sp := []
		for tn in 3:
			var car = Sim.vehicle("rally", ci, Sim.Ground.new(), tn)
			for k in 300: car.update(0, 1, 0, 0, 1 / 60.0)
			sp.append(car.speed)
		ok(sp[0] < sp[1] and sp[1] < sp[2], "power levels for car %d" % ci, true)

	# driving help
	var a = Sim.vehicle("rally", 4, Sim.Ground.new()); a.assist = 0.0
	var b = Sim.vehicle("rally", 4, Sim.Ground.new()); b.assist = 1.0
	for c in [a, b]:
		c.launch(0, 0, 0, 20); c.yaw = 1.2; c.yawRate = 1.0
		for k in 40: c.update(0, 0.3, 0, 0, 1 / 60.0)
	ok(absf(a.yaw - b.yaw) > 0.01, "driving help changes the car")

	# drift entries
	var S = Scen.new(); S.mode = "drift"; S.car = 4
	for e in S.ENTRIES:
		ok(S.entry(e) == e, "drift entry: " + e)

	# aids
	var car = Sim.vehicle("rally", 4, T)
	var run = Run.new(T, car, Sim.surfaces("rally")).begin()
	run.cd = 0.2
	var n: Dictionary = T.notes.filter(func(q): return q.grade <= 3)[0]
	var i: int = T.idx(n.s - 30)
	run.step(0, 0, 0, 0)
	T.hint = i; car.launch(T.x[i], T.z[i], T.a[i], 40)
	ok(T.too_fast(car, i * 2.0), "Brake warning when too fast")
	car.launch(T.x[i], T.z[i], T.a[i], 5)
	ok(not T.too_fast(car, i * 2.0), "no Brake warning when slow")
	ok(is_nan(T.way_back(car)), "no way-back arrow on the road")
	car.x += T.ca[i] * 40; car.z -= T.sa[i] * 40
	ok(T.way_back(car) < 0, "way-back arrow points to the road")
	for k in 100: run.step(0, 0, 0, 0)
	ok(run.resets == 1, "automatic reset off the road")

	# keyboard help
	var K = Keys.new()
	car.launch(T.x[i], T.z[i], T.a[i], 25)
	for k in 60: K.update(false, true, true, false, Keys.lean(T, car), 1 / 60.0)
	ok(K.steer > 0.2 and K.steer < 0.8, "keyboard help softens a held arrow")

	# collisions
	car = Sim.vehicle("rally", 4, Sim.Ground.new()); car.launch(0, 0, 0, 20)
	var hit := 0.0
	for k in 60:
		car.update(0, 0, 0, 0, 1 / 60.0); hit = maxf(hit, car.collide(0, 10, 0.5))
	ok(hit > 10 and car.z < 10, "collision stops the car")

	# scoring
	var sc = Score.new()
	var s := 0.0
	for rep in 3:
		for k in 90:
			s += 0.3; sc.update(1 / 60.0, 0.5, 20, 0, true, s)
		for k in 60:
			s += 0.3; sc.update(1 / 60.0, 0, 20, 0, true, s)
	ok(sc.total > 0 and sc.streak == 4 and sc.best == 3, "drift points and streaks")
	ok(sc.crash("Crashed").type == "lost" and sc.streak == 1, "crash ends the streak")
	ok(UI.num(1234567) == "12,34,567" and UI.fmt(71.02, 2) == "1:11.02" and UI.fmt(177, 0) == "2:57", "number and time formats")
	print("%d passed, %d failed" % [passes, fails])
	quit(1 if fails else 0)
