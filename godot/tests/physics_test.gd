extends SceneTree
## Compares the GDScript physics with numbers recorded from the original JS lab scenarios.
## godot --headless -s res://tests/physics_test.gd -- [--cars=0,4] [--modes=rally,flow] [--out=file]

const Scen = preload("res://tests/scenarios.gd")
const Data = preload("res://scripts/sim/data.gd")
const VNoise = preload("res://scripts/sim/noise.gd")

var total := 0
var exact := 0
var close := 0
var worst := []
var lines := []
var fails := 0


func log_(s: String) -> void:
	print(s); lines.append(s)


func cmp(label: String, got, want) -> void:
	if want is Dictionary:
		for k in want:
			cmp(label + "." + k, got.get(k), want[k])
		return
	total += 1
	if want is float or want is int:
		if not (got is float or got is int):
			worst.append([1e9, "%s: got %s want %s" % [label, got, want]])
			return
		var d := absf(got - want)
		var rel := d / maxf(absf(want), 1.0)
		if d <= 1e-6 * maxf(1.0, absf(want)):
			exact += 1; close += 1
		elif rel <= 0.02 or d <= 0.11:
			close += 1
		else:
			worst.append([rel, "%s: got %s want %s" % [label, got, want]])
	elif typeof(got) == typeof(want) and got == want:
		exact += 1; close += 1
	else:
		worst.append([1e9, "%s: got %s want %s" % [label, got, want]])


func _initialize() -> void:
	var ref: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/data/lab_ref.json"))
	var cars := range(8)
	var modes := ["rally", "arcade", "pro", "flow", "drift", "fusion"]
	var out := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--cars="): cars = Array(a.substr(7).split(",")).map(func(q): return int(q))
		if a.begins_with("--modes="): modes = Array(a.substr(8).split(","))
		if a.begins_with("--out="): out = a.substr(6)
	for q in ref.noise:
		if absf(VNoise.noise(q[0], q[1]) - q[2]) > 1e-12:
			fails += 1; log_("FAIL noise %s" % [q])
	var t0 := Time.get_ticks_msec()
	var S = Scen.new()
	for mode in modes:
		var before := [total, exact, close]
		for ci in cars:
			var id: String = Data.cars()[ci].id
			var key: String = mode + "/" + id
			S.mode = mode; S.car = ci; S.tune = 0
			for n in ref.plan:
				for surf in ref.plan[n]:
					S.surface = surf
					cmp(key + "/" + n + "/" + surf, S.call(n), ref.lab[key][n + "/" + surf])
			S.surface = "tarmac"
			cmp(key + "/collide", S.collide(), ref.collide[key])
			cmp(key + "/flow", S.flow(), ref.flow[key])
			if mode == "rally":
				for tn in [1, 2]:
					S.tune = tn
					cmp(key + "/tune%d" % tn, S.acceleration(), ref.tunes[id][tn - 1])
				S.tune = 0
			if mode == "drift":
				cmp(key + "/driftmode", S.drift_summary(), ref.drift[id])
		var n: int = total - before[0]
		log_("%-7s %5d values, %5.1f%% identical, %5.1f%% within 2%%" % [mode, n, 100.0 * (exact - before[1]) / n, 100.0 * (close - before[2]) / n])
	log_("TOTAL   %5d values, %5.1f%% identical, %5.1f%% within 2%%  (%.0f s)" % [total, 100.0 * exact / total, 100.0 * close / total, (Time.get_ticks_msec() - t0) / 1000.0])
	worst.sort_custom(func(a, b): return a[0] > b[0])
	for w in worst.slice(0, 40):
		log_("  off: " + w[1])
	if close < total * 0.97:
		fails += 1
		log_("FAIL: fewer than 97% of values within 2%")
	if out != "":
		var f := FileAccess.open(out, FileAccess.WRITE)
		f.store_string("\n".join(lines) + "\n")
	quit(1 if fails else 0)
