extends SceneTree
## godot --headless -s res://tests/audio_test.gd

const Audio := preload("res://scripts/audio.gd")
const Haptics := preload("res://scripts/haptics.gd")
const Bank := preload("res://scripts/audio_bank.gd")
const DT := 1.0 / 60.0

var checks := 0
var fails := 0


class Wheel extends RefCounted:
	var grounded := true
	var surface := "tarmac"
	var slide := 0.0
	var w := 0.0
	var comp := 0.0


class Car extends RefCounted:
	var spec := {"id": "garuda", "redline": 7000.0, "radius": 0.32, "mass": 1160.0}
	var throttle := 0.0
	var rpm := 900.0
	var boost := 0.0
	var shift := 0.0
	var speed := 0.0
	var vl := 0.0
	var wheels := [Wheel.new(), Wheel.new(), Wheel.new(), Wheel.new()]

	func roll(v: float, surf := "tarmac", slide := 0.0) -> Car:
		speed = v
		for w in wheels:
			w.surface = surf
			w.slide = slide
			w.w = v / spec["radius"]
		return self

	func rev(red: float, gas: float) -> Car:
		rpm = red * spec["redline"]
		throttle = gas
		return self


func ok(c: bool, what: String) -> void:
	checks += 1
	if not c:
		fails += 1
		printerr("FAIL: ", what)


func near(a: float, b: float, what: String, tol := 0.01) -> void:
	ok(absf(a - b) <= tol, "%s (got %f, want %f)" % [what, a, b])


func _initialize() -> void:
	seed(5)
	_run.call_deferred()


func _run() -> void:
	test_assets()
	for mode in [0, 1]:
		await test_audio(mode)
	test_haptics()
	await create_timer(0.2).timeout
	print("%d checks, %d failed" % [checks, fails])
	quit(1 if fails else 0)


func test_assets() -> void:
	var total := 0
	for d in ["rec", "synth", "baked"]:
		var dir: String = "res://assets/audio/" + d
		for f in ResourceLoader.list_directory(dir):
			var s = load(dir + "/" + f)
			ok(s is AudioStream and s.get_length() > 0.05, "loads " + f)
			var fa := FileAccess.open(dir + "/" + f, FileAccess.READ)
			if fa:
				total += fa.get_length()
	ok(total < 5_500_000, "assets under about 5 MB")
	near(load("res://assets/audio/synth/music.ogg").get_length(), 64 * 60.0 / 104.0 / 4.0, "music loop length", 0.01)


func run(a, car, secs: float) -> void:
	for i in int(secs * 60):
		a.drive(car)
		a._process(DT)


func playing(a) -> int:
	var n := 0
	for p in a._players:
		if p.playing:
			n += 1
	return n


func shots(a) -> Array:
	var r := []
	for p in a._shots:
		if p.playing:
			r.append(p.stream.resource_path.get_file().get_basename())
	r.sort()
	return r


func clear(a) -> void:
	for p in a._shots:
		p.stop()


func test_audio(mode: int) -> void:
	var tag := "baked: " if mode else "live: "
	var save := {"sound": true, "music": true}
	var a = Audio.new()
	a.force_baked = mode
	a.setup(save) # before entering the tree
	root.add_child(a)
	a.set_process(false)
	ok(is_same(a.save, save), tag + "keeps save reference")
	ok(a.baked == (mode == 1), tag + "mode")
	ok((AudioServer.get_bus_index("DustlineEngine") > 0) == (mode == 0), tag + "filter bus")
	ok(playing(a) == 0, tag + "silent at start")

	a.prepare({"id": "cheetal", "voice": "garuda"})
	ok(a._sets.has("garuda"), tag + "prepare")

	# Every voice, including borrowed and unknown ones.
	for id in Bank.VOICE:
		var k := Car.new()
		k.spec["id"] = id
		run(a, k.rev(0.6, 0.8), 0.3)
		ok(a._vid == id and playing(a) > 0, tag + id + " plays")
	var c := Car.new()
	c.spec["id"] = "mayur"
	c.spec["voice"] = "raftaar"
	run(a, c.rev(0.5, 0.5), 0.1)
	ok(a._vid == "raftaar", tag + "borrowed voice")
	c.spec["voice"] = "nope"
	run(a, c, 0.1)
	ok(a._vid == Audio.DEFAULT_VOICE, tag + "unknown voice falls back")

	# Pitch mapping and crossfade.
	c = Car.new().rev(0.13 + 0.87 * (2800.0 - 850.0) / (6400.0 - 850.0), 1.0)
	run(a, c, 1.0)
	near(a._rpm, 2800.0, tag + "rpm mapping", 30.0)
	near(a._layers[1].rate.v, 1.0, tag + "layer rate", 0.02)
	near(a._layers[1].g.v, 1.0, tag + "layer weight", 0.02)
	near(a._layers[2].rate.to, 2800.0 / 3700.0, tag + "neighbour rate", 0.02)
	ok(not a._layers[0].live and not a._coast.live and not a._sq.live and not a._wind.live and not a._turbo.live, tag + "silent layers stopped")
	var red: float = c.rpm / 7000.0
	near(a._eng.v, (0.92 + red * 0.16) * 1.1, tag + "engine gain")
	near(a._lp.v, (1500.0 + red * 2200.0 + 2600.0 + red * 5200.0) * 1.15, tag + "engine lowpass", 5.0)
	if mode == 0:
		near(a._eng_lp.cutoff_hz, a._lp.v, "lowpass applied", 1.0)
		near(a._bite.gain, db_to_linear(7.5), "high shelf applied")
		near(a._eng_lp.resonance, db_to_linear(0.3), "resonance")
	else:
		near(a._layers[1].mix[1], 1.0, "baked bright copy on throttle", 0.3)
	c.shift = 0.1
	a.drive(c)
	near(a._eng.to, (0.92 + red * 0.16) * 1.1 * 0.6, tag + "shift dip")
	c.shift = 0.0

	# Overlapping stretches keep sounding without gaps.
	var most := 0
	var gap := false
	for i in 60 * 12:
		a.drive(c)
		a._process(DT)
		var live := 0
		var sum := 0.0
		for g in a._layers[1].grains:
			if g.live:
				live += 1
				sum += g.env(a._clock)
		most = maxi(most, live)
		gap = gap or sum < 0.5
	ok(most >= 2 and not gap, tag + "stretches overlap without gaps")

	# Coast and exhaust pops.
	c.rev(0.9, 1.0)
	c.boost = 1.0
	run(a, c, 1.0)
	ok(a._turbo.live, tag + "turbo")
	near(a._turbo.p.pitch_scale, (1800.0 + 0.9 * 4200.0) / Bank.TURBO_HZ, tag + "turbo pitch", 0.02)
	clear(a)
	c.throttle = 0.0
	a.drive(c)
	ok(shots(a).size() == 1 and shots(a)[0].begins_with("pop"), tag + "exhaust pop")
	run(a, c, 0.6)
	near(a._coast_g.v, 0.85, tag + "coast gain")
	ok(a._coast.live, tag + "coast plays")
	if mode == 1:
		near(a._layers[2].mix[0], 1.0, "baked dull copy off throttle", 0.3)
	clear(a)

	# Tyres and wind.
	c.roll(25.0, "tarmac", 10.0)
	run(a, c, 0.8)
	near(a._sq.g.v, 1.5, tag + "squeal", 0.02)
	near(a._sq2.g.v, (5.0 / 7.0) * 1.1, tag + "squeal2", 0.02)
	near(a._eng_in.v, 0.7, tag + "engine dip")
	ok(a._wind.live and not a._sk.live, tag + "wind on, skid off")
	c.roll(25.0, "gravel", 8.0)
	run(a, c, 0.8)
	near(a._gr.g.v, 0.45, tag + "gravel")
	near(a._sk.g.v, 0.4, tag + "skid")
	near(a._gr_f.v, 2800.0, tag + "gravel lowpass", 5.0)
	ok(not a._sq.live, tag + "squeal stopped")
	c.roll(25.0, "snow")
	a.drive(c)
	near(a._gr_f.to, 900.0, tag + "snow lowpass")
	c.roll(25.0, "wet", 4.0)
	a.drive(c)
	near(a._sk.g.to, 4.0 * 0.4 * 0.05, tag + "wet split")

	# Bad input does not leak NaN.
	var bad := Car.new()
	bad.rpm = NAN
	bad.speed = -3.0
	run(a, bad, 0.1)
	ok(is_finite(a._eng.v) and is_finite(a._rpm), tag + "non-finite input")

	# A single drive(null) fades everything out.
	a.drive(null)
	for i in 90:
		a._process(DT)
	ok(playing(a) == 0, tag + "drive(null) silences")

	# One-shots.
	a.click()
	ok(shots(a) == ["click"], tag + "click")
	clear(a)
	a.score(3)
	a.count(false)
	a.count(true)
	a.thud(5.0)
	ok(shots(a) == ["count", "go", "score3", "thud"], tag + "one-shots")
	clear(a)
	a.score(20)
	ok(shots(a) == ["score7"], tag + "score beyond range")
	clear(a)
	a.land(0.3)
	ok(shots(a) == ["grit0", "knock1", "thump1"], tag + "light landing")
	clear(a)
	a.land(0.9, 1950.0, 1.0)
	ok(shots(a) == ["grit2", "knockb3", "thump3"], tag + "heavy loose landing")
	for i in 30:
		a.click()
	ok(shots(a).size() == Audio.SHOTS, tag + "pool bounded")
	clear(a)

	# Music.
	a.want_music = true
	for i in 10:
		a._process(DT)
	ok(a._music.playing, tag + "music starts")
	a.pause(true)
	var t: float = a._clock
	a._process(DT)
	ok(a._music.stream_paused and a._clock == t, tag + "pause")
	a.pause(false)
	ok(a._music.playing, tag + "resume")
	a.want_music = false
	for i in 30:
		a._process(DT)
	ok(not a._music.playing, tag + "music stops")

	# Settings.
	run(a, c, 0.3)
	a.want_music = true
	a._process(DT)
	save["sound"] = false
	save["music"] = false
	a.levels()
	a.click()
	run(a, c, 0.2)
	ok(playing(a) == 0, tag + "levels() mutes")
	save["sound"] = true
	a.levels()
	a.want_music = false

	# Real output through the mixer.
	var cap := AudioEffectCapture.new()
	cap.buffer_length = 2.0
	AudioServer.add_bus_effect(0, cap)
	a.set_process(true)
	c = Car.new().rev(0.7, 1.0)
	var e := 0.0
	var n := 0
	var until := Time.get_ticks_msec() + 1200
	while Time.get_ticks_msec() < until:
		a.drive(c)
		await process_frame
		for v in cap.get_buffer(cap.get_frames_available()):
			e += v.x * v.x
			n += 1
	var rms := sqrt(e / maxi(n, 1))
	ok(n > 0 and rms > 0.05 and rms < 0.6, tag + "audible output (rms %f over %d frames)" % [rms, n])
	AudioServer.remove_bus_effect(0, AudioServer.get_bus_effect_count(0) - 1)
	a._silence()
	await create_timer(0.3).timeout
	a.free()
	ok(AudioServer.get_bus_index("DustlineEngine") < 0, tag + "buses removed")


func feel(h, calls: Array, car, secs: float, off := "") -> Dictionary:
	calls.clear()
	var t := 0.0
	var end := -1.0
	var on := 0
	var sent := 0
	var top := 0
	var frames := int(secs * 60)
	for i in frames:
		var before := calls.size()
		h.update(car, DT, off)
		for e in calls.slice(before):
			end = t + e[0] / 1000.0
			if e[0] > 0:
				sent += 1
				top = maxi(top, e[1])
		if end > t:
			on += 1
		t += DT
	return {"share": float(on) / frames, "calls": sent / secs, "top": top, "n": calls.size()}


func haptics(calls: Array, buzz := true, amt := 6):
	var h = Haptics.new({"buzz": buzz, "buzzAmt": amt})
	h.output = func(ms: int, amp: int) -> bool:
		calls.append([ms, amp])
		return true
	return h


func test_haptics() -> void:
	var calls := []
	for s in ["tarmac", "track", "wet", "gravel", "snow"]:
		ok(feel(haptics(calls), calls, Car.new().roll(20.0, s, 3.0), 2.0)["n"] == 0, "smooth " + s + " silent")
	var h = haptics(calls)
	var r := feel(h, calls, Car.new().roll(18.0, "rough"), 4.0, "rough")
	ok(r["share"] > 0.95 and r["calls"] < 8, "off-road is one continuous rumble")
	ok(calls[0][0] == 420, "rumble length")
	r = feel(h, calls, Car.new().roll(18.0, "tarmac"), 1.0, "rough")
	ok(r["n"] >= 1 and calls[-1][0] == 0 and r["share"] < 0.5, "stops back on the road")

	var c := Car.new().roll(27.0)
	for w in c.wheels:
		w.w = 0.0
	h = haptics(calls)
	ok(feel(h, calls, c, 0.2)["n"] == 0, "brief slip ignored")
	ok(feel(h, calls, c, 1.0)["share"] > 0.8, "locked wheels felt")
	ok(feel(haptics(calls), calls, Car.new().roll(20.0, "tarmac", 14.0), 1.2)["share"] > 0.5, "hard slide felt")
	c = Car.new().roll(12.0, "snow", 20.0)
	for w in c.wheels:
		w.w *= 2.0
	ok(feel(haptics(calls), calls, c, 2.0)["n"] == 0, "wheelspin on snow silent")
	c.vl = 6.0
	ok(feel(haptics(calls), calls, c, 2.0)["share"] > 0.5, "sideways on snow felt")

	h = haptics(calls)
	c = Car.new().roll(20.0)
	feel(h, calls, c, 0.1)
	c.wheels[0].comp = 0.08
	h.update(c, DT)
	ok(calls.size() == 1 and calls[0][0] == 38, "jolt thump")

	ok(feel(haptics(calls, false), calls, Car.new().roll(18.0, "rough"), 1.0, "rough")["n"] == 0, "buzz off")
	var lo: int = feel(haptics(calls, true, 3), calls, Car.new().roll(18.0, "rough"), 1.0, "rough")["top"]
	var hi: int = feel(haptics(calls, true, 9), calls, Car.new().roll(18.0, "rough"), 1.0, "rough")["top"]
	ok(hi > lo * 1.5, "buzzAmt scales")
	ok(feel(haptics(calls, true, 10), calls, Car.new().roll(30.0, "rough"), 1.0, "rough")["top"] <= 255, "capped")

	h = haptics(calls)
	calls.clear()
	h.hit(6.0)
	ok(calls[0] == [120, 248], "hit")
	h.land(0.5, 1150.0)
	ok(calls[1] == [75, 145], "land")
	h.stop()
	ok(calls[2][0] == 0, "stop")
	ok(h.test() and calls[3] == [450, 255], "test buzz")
	h = haptics(calls, false)
	calls.clear()
	h.hit(6.0)
	h.land(1.0)
	ok(calls.is_empty(), "no pulses when off")
	if not (OS.has_feature("mobile") or OS.has_feature("web_android")):
		ok(Haptics.new({"buzz": true, "buzzAmt": 6}).test() == false, "test() false on desktop")
