extends SceneTree
## Loads every stage and has the automatic driver finish it, comparing with the JS game.
## godot --headless -s res://tests/stages_test.gd -- [--part=0/3] [--only=munnar] [--out=file] [--plus]
## --plus drives the same stages with the enhanced car and only requires each to finish.

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Track = preload("res://scripts/sim/track.gd")
const Run = preload("res://scripts/sim/run.gd")


func _initialize() -> void:
	var ref: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/data/stages_ref.json"))
	var part := 0
	var parts := 1
	var only := ""
	var out := ""
	var mode_over := ""
	var plus := false
	var ratios := []
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--part="):
			part = int(a.substr(7).split("/")[0]); parts = int(a.substr(7).split("/")[1])
		if a.begins_with("--only="): only = a.substr(7)
		if a.begins_with("--out="): out = a.substr(6)
		if a.begins_with("--mode="): mode_over = a.substr(7)
		if a == "--plus": plus = true
	var fails := 0
	var res := {}
	var stages: Array = Data.stages()
	for j in stages.size():
		var s: Dictionary = stages[j]
		if j % parts != part or (only != "" and s.id != only):
			continue
		var R: Dictionary = ref[s.id]
		var T = Track.load_stage(s)
		var mode: String = mode_over if mode_over != "" else R.mode
		var ci := int(R.car) % Sim.car_count(mode)
		var car = Sim.vehicle(mode, ci, T, int(R.tune), plus)
		var run = Run.new(T, car, Sim.surfaces(mode)).begin()
		var t0 := Time.get_ticks_msec()
		var err := 0.0
		while run.state != "done" and run.tick < 30000:
			var u: PackedFloat64Array = T.autopilot(car, 0.78)
			run.step(u[0], u[1], u[2], u[3])
			if mode_over == "" and not plus and run.tick % 300 == 0 and run.tick <= 1800:
				var p: Array = R.trace[run.tick / 300 - 1]
				err = maxf(err, Vector2(car.x - p[0], car.z - p[1]).length())
		if plus:
			var fin: bool = run.state == "done"
			if fin: ratios.append(run.t / R.t)
			else: fails += 1
			res[s.id] = {"mode": mode, "car": Data.cars()[ci].id, "tune": int(R.tune), "ok": fin, "t": run.t, "ref": R.t, "ratio": run.t / R.t, "resets": run.resets, "refResets": R.resets,
				"points": run.drift.total, "refPoints": R.points, "wall": (Time.get_ticks_msec() - t0) / 1000.0}
			print("%s %-12s %-6s %-8s plus %7.2f  ref %7.2f  ratio %.3f  resets %d/%d  pts %d/%d" % ["PASS" if fin else "FAIL", s.id, mode, Data.cars()[ci].id, run.t, R.t, run.t / R.t, run.resets, R.resets, run.drift.total, R.points])
			continue
		var ok: bool = run.state == "done" and T.notes.size() == int(R.notes) and T.solids.size() / 3 == int(R.solids)
		if not ok:
			fails += 1
		var wall := (Time.get_ticks_msec() - t0) / 1000.0
		res[s.id] = {"mode": mode, "car": Data.cars()[ci].id, "tune": int(R.tune), "ok": ok, "t": run.t, "ref": R.t, "resets": run.resets, "refResets": R.resets,
			"points": run.drift.total, "refPoints": R.points, "traceErr": err, "wall": wall}
		print("%s %-12s %-6s %-8s godot %7.2f  js %7.2f  diff %+.2f%%  resets %d/%d  pts %d/%d  trace30s %.4f m  (%.0fx)" % ["PASS" if ok else "FAIL", s.id, mode, Data.cars()[ci].id, run.t, R.t, 100.0 * (run.t - R.t) / R.t, run.resets, R.resets, run.drift.total, R.points, err, run.t / wall])
	if plus and not ratios.is_empty():
		var sum := 0.0
		for r in ratios: sum += r
		print("%d of %d finished, time ratio mean %.3f, min %.3f, max %.3f" % [ratios.size(), res.size(), sum / ratios.size(), ratios.min(), ratios.max()])
	if out != "":
		var f := FileAccess.open(out, FileAccess.WRITE)
		f.store_string(JSON.stringify(res))
	quit(1 if fails else 0)
