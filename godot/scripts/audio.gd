extends Node
## Dustline sound: recorded engines and tyres, pre-rendered synth sounds and the menu music.
## Port of src/audio.js. On desktop and Android the recordings run through live bus filters.
## Where Godot uses sample playback (web export default) bus effects do not exist, so
## pre-filtered copies of the recordings are crossfaded instead.

const Bank := preload("res://scripts/audio_bank.gd")
const DIR := "res://assets/audio/"
## Original master gain 0.9 times the +0.67 dB make-up gain of Chrome's compressor,
## which otherwise barely touches the signal (under 1 dB of reduction below 0 dBFS).
const MASTER := 0.972
const MUSIC_LEVEL := 0.32
const SILENT := 0.0008
const QUIET := 0.01 # layer gain below which a stretch is not worth a voice
const MAX_GRAINS := 6
const SHOTS := 12
const DEFAULT_VOICE := "raftaar"

var want_music := false
var save: Dictionary = {}
## Set before setup() to force pre-filtered (1) or live-filtered (0) playback. -1 picks by platform.
var force_baked := -1
var baked := false
var paused := false

var _ready_ok := false
var _sound_on := true
var _music_on := true
var _clock := 0.0
var _driving := false
var _active := false
var _cache := {}
var _players: Array[AudioStreamPlayer] = []
var _shots: Array[AudioStreamPlayer] = []
var _shot_i := 0
var _buses: Array[String] = []
var _solo := ""
var _warm_queue: Array[AudioStream] = []
var _held := {}

var _warm: AudioEffectLowShelfFilter
var _bite: AudioEffectHighShelfFilter
var _eng_lp: AudioEffectLowPassFilter
var _gr_lp: AudioEffectLowPassFilter

var _vid := ""
var _voice: Dictionary = {}
var _layers: Array = []
var _coast: Stretch
var _sets := {}
var _old: Array = []
var _sq: Stretch
var _sq2: Stretch
var _gr: Stretch
var _sk: Stretch
var _wind: Loop
var _turbo: Loop

var _eng := Param.new(0.0)
var _eng_in := Param.new(1.0)
var _coast_g := Param.new(0.0)
var _lp := Param.new(3000.0)
var _gr_f := Param.new(2600.0)
var _wob := 0.0
var _gas := 0.0
var _rpm := 1000.0

var _music: AudioStreamPlayer
var _music_g := 0.0
var _music_gain := 1.0
var _music_len := 1.0
var _music_playing := false


## A value that glides to its target like AudioParam.setTargetAtTime.
class Param:
	var v: float
	var to: float
	var k := 0.04

	func _init(x: float) -> void:
		v = x
		to = x

	func aim(x: float, tau: float) -> void:
		to = x
		k = tau

	func step(dt: float) -> float:
		if v != to:
			v += (to - v) * (1.0 - exp(-dt / k))
			if absf(to - v) < 0.00005 * maxf(1.0, absf(to)):
				v = to
		return v


class Grain:
	var players: Array[AudioStreamPlayer] = []
	var on: Array[bool] = []
	var vol := PackedFloat32Array()
	var start := 0.0
	var dur := 0.0
	var inn := 0.0
	var fade := 0.0
	var pos := 0.0
	var live := false

	func env(now: float) -> float:
		var t := now - start
		if t < inn:
			return t / inn
		if t > dur - fade:
			return maxf(0.0, (dur - t) / fade)
		return 1.0

	func halt() -> void:
		for i in players.size():
			if on[i]:
				players[i].stop()
				on[i] = false
		live = false


## Plays a recording as overlapping, crossfaded stretches from random offsets.
class Stretch:
	var host
	var bus: StringName
	var streams: Array[AudioStream] = []
	var cuts := PackedFloat32Array()
	var gains := PackedFloat32Array()
	var mix := PackedFloat32Array()
	var length := 1.0
	var fade := 0.5
	var span := 2.0
	var g := Param.new(0.0)
	var rate := Param.new(1.0)
	var rpm := 1.0
	var grains: Array[Grain] = []
	var next := 0.0
	var live := false
	var last_rate := -1.0

	func add(s: AudioStream, cut: float, gain: float) -> void:
		streams.append(s)
		cuts.append(cut)
		gains.append(gain)
		mix.append(1.0 if streams.size() == 1 else 0.0)
		length = s.get_length()
		fade = minf(0.55, length * 0.16)
		span = minf(6.4, maxf(2.1, length * 0.78))

	func set_rate(r: float, now: float) -> void:
		if not live:
			rate.v = r
		elif r > rate.to * 1.08:
			next = minf(next, now + 0.18)
		rate.aim(r, 0.05)

	## Chooses the blend between pre-filtered copies for a cutoff in output Hz.
	func blend(cut_hz: float) -> void:
		var n := cuts.size()
		if n < 2:
			return
		var c := cut_hz / rate.v
		for i in n:
			mix[i] = 0.0
		if c <= cuts[0]:
			mix[0] = 1.0
		elif c >= cuts[n - 1]:
			mix[n - 1] = 1.0
		else:
			for i in n - 1:
				if c < cuts[i + 1]:
					var w := log(c / cuts[i]) / log(cuts[i + 1] / cuts[i])
					mix[i] = 1.0 - w
					mix[i + 1] = w
					break

	func _spawn(now: float, instant: bool) -> void:
		var r := maxf(0.35, rate.v)
		var need := minf(length - 0.04, (span + 0.15) * r)
		var offset := randf() * maxf(0.0, length - need)
		var dur := minf(span, maxf(fade * 2.0 + 0.25, (length - offset) / r - 0.03))
		var gr: Grain = null
		for x in grains:
			if not x.live:
				gr = x
				break
		if gr == null:
			if grains.size() >= MAX_GRAINS:
				return
			gr = Grain.new()
			for s in streams:
				gr.players.append(host._player(s, bus))
				gr.on.append(false)
				gr.vol.append(0.0)
			grains.append(gr)
		gr.start = now
		gr.dur = dur
		gr.fade = fade
		gr.inn = 0.0 if instant else minf(fade, dur * 0.35)
		gr.pos = offset
		gr.live = true
		for p in gr.players:
			p.pitch_scale = rate.v
		next = now + maxf(0.35, dur - fade)

	func halt() -> void:
		for gr in grains:
			gr.halt()
		live = false

	func update(now: float, dt: float, outer: float, wake: float) -> void:
		g.step(dt)
		var amp := g.v * outer
		if (amp < SILENT and g.to * wake < SILENT) or (g.v < QUIET and g.to < QUIET):
			if live:
				halt()
			return
		rate.step(dt)
		if not live:
			live = true
			last_rate = -1.0
			_spawn(now, true)
		var any := false
		for gr in grains:
			if not gr.live:
				continue
			gr.pos += dt * rate.v
			var left := (length - gr.pos) / rate.v
			if now >= gr.start + gr.dur or left <= 0.0:
				gr.halt()
				continue
			# The rate rose after this stretch began: hand over before the recording runs out.
			if left < fade and gr.start + gr.dur - now > left + 0.02:
				var e := gr.env(now)
				gr.dur = now - gr.start + left
				gr.fade = left / maxf(e, 0.05)
				gr.inn = 0.0
				next = minf(next, now)
			any = true
		if not any or now + 0.12 >= next:
			_spawn(now, false)
		var repitch := absf(rate.v - last_rate) > 0.0002
		if repitch:
			last_rate = rate.v
		for gr in grains:
			if not gr.live:
				continue
			var e := gr.env(now) * amp
			for i in streams.size():
				var p := gr.players[i]
				var vol := e * mix[i] * gains[i]
				if not gr.on[i]:
					# A pair starts together so both copies stay in phase.
					if mix[i] <= 0.0 and streams.size() > 2:
						continue
					gr.vol[i] = vol
					p.volume_linear = vol
					p.pitch_scale = rate.v
					p.play(gr.pos)
					gr.on[i] = true
					continue
				if absf(vol - gr.vol[i]) > 0.004 * gr.vol[i] + 0.00001 or (vol == 0.0 and gr.vol[i] != 0.0):
					gr.vol[i] = vol
					p.volume_linear = vol
				if repitch:
					p.pitch_scale = rate.v


## A seamless loop of band-passed noise. Pitching it moves the band; gain keeps the level right.
class Loop:
	var p: AudioStreamPlayer
	var g := Param.new(0.0)
	var f: Param
	var f0: float
	var gain: float
	var live := false
	var last_r := -1.0
	var last_vol := -1.0

	func _init(player: AudioStreamPlayer, hz: float, k: float, start_hz: float) -> void:
		p = player
		f0 = hz
		gain = k
		f = Param.new(start_hz)

	func halt() -> void:
		if live:
			p.stop()
			live = false

	func update(dt: float, outer: float) -> void:
		g.step(dt)
		f.step(dt)
		if g.v * outer < SILENT * 0.5 and g.to * outer < SILENT * 0.5:
			halt()
			return
		var r := f.v / f0
		var vol := g.v * outer * gain * sqrt(r)
		if absf(r - last_r) > 0.0005:
			last_r = r
			p.pitch_scale = r
		if absf(vol - last_vol) > 0.004 * last_vol:
			last_vol = vol
			p.volume_linear = vol
		if not live:
			live = true
			p.play(randf() * p.stream.get_length() * 0.9)


func _init() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS


func setup(p_save: Dictionary) -> void:
	save = p_save
	if not _ready_ok:
		_build()
	levels()


func _build() -> void:
	_ready_ok = true
	if force_baked >= 0:
		baked = force_baked == 1
	else:
		baked = OS.has_feature("web") and int(ProjectSettings.get_setting_with_override(&"audio/general/default_playback_type")) == 1
	if not baked:
		var e := _bus("DustlineEngine")
		_warm = AudioEffectLowShelfFilter.new()
		_bite = AudioEffectHighShelfFilter.new()
		_bite.cutoff_hz = 420.0
		_eng_lp = _filter(AudioEffectLowPassFilter.new(), 3000.0, 0.3)
		for f in [_warm, _bite, _eng_lp]:
			AudioServer.add_bus_effect(e, f)
		_gr_lp = _filter(AudioEffectLowPassFilter.new(), 2600.0, 0.4)
		AudioServer.add_bus_effect(_bus("DustlineGravel"), _gr_lp)
		AudioServer.add_bus_effect(_bus("DustlineSkid"), _filter(AudioEffectHighPassFilter.new(), 900.0, 0.4))

	for key in Bank.GAIN:
		_synth(key)
	_sq = _stretch("squeal", "squeal", &"Master")
	_sq2 = _stretch("squeal2", "squeal2", &"Master")
	_gr = _stretch("gravel", "gravel", "DustlineGravel")
	_sk = _stretch("gravel", "skid", "DustlineSkid")
	_wind = Loop.new(_player(_loop("wind"), &"Master"), Bank.WIND_HZ, Bank.GAIN["wind"], 500.0)
	_turbo = Loop.new(_player(_loop("turbo"), &"Master"), Bank.TURBO_HZ, Bank.GAIN["turbo"], 3000.0)
	var m := _loop("music")
	_music = _player(m, &"Master")
	_music_gain = Bank.GAIN["music"] * MUSIC_LEVEL * MASTER
	_music_len = m.get_length()
	for i in SHOTS:
		_shots.append(_player(null, &"Master"))
	for st in _cache.values():
		_queue_warm(st)


## Optional: decodes a car's engine and the shared sounds ahead of time, for example while a stage
## loads. Takes a car spec Dictionary or a voice id. Matters on web, where samples decode on first use.
func prepare(spec_or_id) -> void:
	if not _ready_ok:
		return
	var entry := _engine_set(_voice_id(spec_or_id if spec_or_id is Dictionary else {"id": spec_or_id}))
	for st in _warm_queue:
		_warm_now(st)
	_warm_queue.clear()
	for l in entry[0] + [entry[1]]:
		for st in l.streams:
			_warm_now(st)


func _queue_warm(st: AudioStream) -> void:
	if baked and OS.has_feature("web"):
		_warm_queue.append(st)


func _warm_now(st: AudioStream) -> void:
	if baked and OS.has_feature("web") and not AudioServer.is_stream_registered_as_sample(st):
		AudioServer.register_stream_as_sample(st)


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		for i in range(_buses.size() - 1, -1, -1):
			var b := AudioServer.get_bus_index(_buses[i])
			if b > 0:
				AudioServer.remove_bus(b)


func _bus(n: String) -> int:
	var i := AudioServer.get_bus_index(n)
	if i >= 0:
		while AudioServer.get_bus_effect_count(i) > 0:
			AudioServer.remove_bus_effect(i, 0)
	else:
		i = AudioServer.bus_count
		AudioServer.add_bus(i)
		AudioServer.set_bus_name(i, n)
	AudioServer.set_bus_send(i, &"Master")
	_buses.append(n)
	return i


## Web Audio gives lowpass and highpass Q in dB; Godot's default filter is the same single biquad.
func _filter(f: AudioEffectFilter, hz: float, q_db: float) -> AudioEffectFilter:
	f.cutoff_hz = hz
	f.resonance = db_to_linear(q_db)
	f.db = AudioEffectFilter.FILTER_6DB
	return f


func _load(path: String) -> AudioStream:
	if not _cache.has(path):
		_cache[path] = load(DIR + path)
	return _cache[path]


func _synth(key: String) -> AudioStream:
	return _load("synth/" + key + ".ogg")


func _loop(key: String) -> AudioStream:
	var s := _synth(key)
	s.set("loop", true)
	return s


func _player(s: AudioStream, bus: StringName) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.stream = s
	p.bus = bus
	if not baked:
		p.playback_type = AudioServer.PLAYBACK_TYPE_STREAM
	add_child(p)
	_players.append(p)
	return p


func _stretch(rec: String, key: String, bus: StringName) -> Stretch:
	var s := Stretch.new()
	s.host = self
	s.bus = &"Master" if baked else bus
	if baked and Bank.BAKED.has(key) and ResourceLoader.exists(DIR + "baked/%s_0.ogg" % key):
		var list: Array = Bank.BAKED[key]
		for i in list.size():
			s.add(_load("baked/%s_%d.ogg" % [key, i]), float(list[i][0]), float(list[i][1]))
	else:
		s.add(_load("rec/" + rec + ".mp3"), 0.0, 1.0)
	return s


func levels() -> void:
	_sound_on = bool(save.get("sound", true))
	_music_on = bool(save.get("music", true))
	if not _ready_ok:
		return
	if not _sound_on:
		for p in _shots:
			p.stop()
		_silence()
	if not _music_on:
		_music.stop()
		_music_playing = false
		_music_g = 0.0


func pause(p: bool) -> void:
	if p == paused:
		return
	paused = p
	for pl in _players:
		if pl.has_stream_playback():
			pl.stream_paused = p
			# A paused web sample holds its last value, so silence it as well.
			if p and baked:
				_held[pl] = pl.volume_db
				pl.volume_db = -100.0
	if not p:
		for pl in _held:
			pl.volume_db = _held[pl]
		_held.clear()


func _silence() -> void:
	for s in _all():
		s.halt()
		s.g.v = 0.0
		s.g.to = 0.0
	for l in [_wind, _turbo]:
		l.halt()
		l.g.v = 0.0
		l.g.to = 0.0
	_old.clear()
	_eng.v = 0.0
	_eng.to = 0.0
	_coast_g.v = 0.0
	_coast_g.to = 0.0
	_driving = false
	_active = false


func _all() -> Array:
	var a: Array = [_sq, _sq2, _gr, _sk]
	a.append_array(_layers)
	a.append_array(_old)
	if _coast:
		a.append(_coast)
	return a


func _set_voice(id: String) -> void:
	if id == _vid:
		return
	for s in _layers:
		s.g.aim(0.0, 0.05)
		_old.append(s)
	if _coast:
		_coast.g.v *= _coast_g.v
		_coast.g.aim(0.0, 0.05)
		_old.append(_coast)
	_vid = id
	_voice = Bank.VOICE[id]
	var entry := _engine_set(id)
	_layers = entry[0]
	_coast = entry[1]
	_coast.g.v = 1.0
	_coast.g.to = 1.0
	for s in _layers:
		_old.erase(s)
	_old.erase(_coast)
	if not baked:
		# Godot shelf gain is the square root of the linear gain; resonance 0.5 matches Web Audio's slope.
		_warm.cutoff_hz = float(_voice["warmHz"]) * 1.6
		_warm.gain = db_to_linear(float(_voice["warm"]) * 0.5)
		_bite.gain = db_to_linear(float(_voice["bite"]) * 0.5)


static func _voice_id(spec: Dictionary) -> String:
	var id = spec.get("voice")
	if id == null or str(id) == "":
		id = spec.get("id", "")
	var key := str(id)
	return key if Bank.VOICE.has(key) else DEFAULT_VOICE


func _engine_set(id: String) -> Array:
	if not _sets.has(id):
		var list: Array = []
		for l in Bank.ENGINES[id]:
			var s := _stretch(l[1], l[1], "DustlineEngine")
			s.rpm = float(l[0])
			list.append(s)
		var c: Array = Bank.COAST[id]
		var cs := _stretch(c[1], c[1], "DustlineEngine")
		cs.rpm = float(c[0])
		_sets[id] = [list, cs]
	return _sets[id]


static func _num(x, fallback := 0.0) -> float:
	if x == null:
		return fallback
	var f := float(x)
	return f if is_finite(f) else fallback


func drive(car) -> void:
	if not _ready_ok or not _sound_on:
		return
	if car == null:
		if _driving:
			_driving = false
			for prm in [_eng, _coast_g, _sq.g, _sq2.g, _gr.g, _sk.g, _wind.g, _turbo.g]:
				prm.aim(0.0, 0.06)
		return
	var spec: Dictionary = car.spec
	_set_voice(_voice_id(spec))
	_driving = true
	_active = true
	var v := _voice
	var gas := clampf(_num(car.throttle), 0.0, 1.5)
	var red := clampf(_num(car.rpm) / maxf(1.0, _num(spec.get("redline", 6500.0), 6500.0)), 0.0, 2.0)
	var speed := absf(_num(car.speed))
	var boost := clampf(_num(car.boost), 0.0, 2.0)

	# Real engines never hold a perfectly even note, so the speed wanders very slightly.
	_wob += (randf() - 0.5) * 0.004 - _wob * 0.12
	var idle := float(v["idle"])
	var rpm := (idle + (float(v["top"]) - idle) * clampf((red - 0.13) / 0.87, 0.0, 1.03)) * (1.0 + _wob)
	_rpm = rpm
	var x := log(rpm)
	var lift := clampf((0.42 - gas) / 0.42, 0.0, 1.0) * clampf((red - 0.18) / 0.35, 0.0, 1.0)
	var n := _layers.size()
	for i in n:
		var l: Stretch = _layers[i]
		var m := log(l.rpm)
		var w := 1.0
		if x < m:
			if i > 0:
				var a := log(_layers[i - 1].rpm)
				w = (x - a) / (m - a)
		elif i < n - 1:
			var b := log(_layers[i + 1].rpm)
			w = (b - x) / (b - m)
		l.g.aim(sin(clampf(w, 0.0, 1.0) * PI * 0.5) * (1.0 - 0.45 * lift), 0.035)
		l.set_rate(clampf(rpm / l.rpm, 0.35, 2.2), _clock)
	_coast.set_rate(clampf(rpm / _coast.rpm, 0.45, 1.8), _clock)
	_coast_g.aim(lift * 0.85, 0.06)

	# Pressing the gas opens the sound up; lifting off brings in the recorded coast and a duller note.
	_lp.aim((1500.0 + red * 2200.0 + gas * (2600.0 + red * 5200.0)) * float(v["air"]), 0.07)
	var shift := 0.6 if _num(car.shift) > 0.0 else 1.0
	_eng.aim((0.46 + gas * 0.46 + red * 0.16) * float(v["level"]) * shift, 0.04)
	var whistle := float(v["whistle"])
	_turbo.g.aim(whistle * boost * red * 0.12, 0.12)
	_turbo.f.aim(maxf(200.0, 1800.0 + boost * red * 4200.0), 0.1)

	# Lifting off at high revs lets the exhaust pop.
	if _gas > 0.6 and gas < 0.1 and red > 0.6 and whistle >= 0.5:
		_shot("pop%d" % (randi() % Bank.POPS))
	_gas = gas

	# Tyres: hard ground screeches, loose ground rumbles and sprays.
	var wheels = car.wheels
	var hard := 0.0
	var soft := 0.0
	for w in wheels:
		if not w.grounded:
			continue
		var s = w.surface
		var sl := maxf(0.0, _num(w.slide))
		if s == "track" or s == "tarmac":
			hard += sl
		elif s == "wet" or s == "broken":
			hard += sl * 0.45
			soft += sl * 0.4
		elif s != "ice":
			soft += sl
		else:
			hard += sl * 0.2
	hard /= 4.0
	soft /= 4.0
	var cry := clampf((hard - 2.2) / 6.0, 0.0, 1.0)
	var on := 0.0
	var surf = ""
	if wheels.size() > 2:
		on = 1.0 if wheels[2].grounded else 0.0
		surf = wheels[2].surface
	var loose := 1.0
	match surf:
		"track", "tarmac": loose = 0.12
		"wet": loose = 0.25
		"ice": loose = 0.15
		"snow": loose = 0.5
	_sq.set_rate(0.86 + minf(0.3, speed * 0.006) + 0.04, _clock)
	_sq2.set_rate(0.9 + minf(0.22, hard * 0.012), _clock)
	var gr_rate := 0.75 + minf(0.55, speed * 0.013)
	_gr.set_rate(gr_rate, _clock)
	_sk.set_rate(gr_rate, _clock)
	_sq.g.aim(pow(cry, 1.2) * 1.5, 0.05)
	_sq2.g.aim(clampf((hard - 5.0) / 7.0, 0.0, 1.0) * 1.1, 0.06)
	_gr.g.aim(on * loose * minf(0.55, speed * 0.018), 0.08)
	_gr_f.aim(900.0 if surf == "snow" else 1300.0 + speed * 60.0, 0.1)
	_eng_in.aim(1.0 - 0.3 * cry, 0.06)
	_sk.g.aim(minf(0.5, soft * 0.05), 0.05)
	_wind.g.aim(minf(0.16, (speed / 60.0) * (speed / 60.0) * 0.16), 0.2)
	_wind.f.aim(maxf(100.0, 350.0 + speed * 14.0), 0.2)


func _process(delta: float) -> void:
	if not _ready_ok or paused:
		return
	var dt := delta / Engine.time_scale if Engine.time_scale > 0.0 else 0.0
	dt = minf(dt, 0.25)
	_clock += dt
	_step_music(dt)
	if not _warm_queue.is_empty() and not _active:
		_warm_now(_warm_queue.pop_back())
	if _active:
		_step(dt)


func _o(group: String) -> float:
	return MASTER if _solo == "" or _solo == group else 0.0


func _step(dt: float) -> void:
	_eng.step(dt)
	_eng_in.step(dt)
	_coast_g.step(dt)
	_lp.step(dt)
	_gr_f.step(dt)
	if not _driving and _eng.v < SILENT:
		_silence()
		return
	var outer := _eng.v * _eng_in.v * _o("engine")
	if baked:
		for l in _layers:
			l.blend(_lp.v)
		_gr.blend(_gr_f.v)
	else:
		_eng_lp.cutoff_hz = _lp.v
		_gr_lp.cutoff_hz = _gr_f.v
	# Layers wake on the target level, so they start while the engine gain is still rising.
	var wake := maxf(outer, _eng.to * _eng_in.to * _o("engine"))
	for l in _layers:
		l.update(_clock, dt, outer, wake)
	_coast.update(_clock, dt, outer * _coast_g.v, wake * maxf(_coast_g.v, _coast_g.to))
	for i in range(_old.size() - 1, -1, -1):
		var o: Stretch = _old[i]
		o.update(_clock, dt, outer, wake)
		if not o.live:
			_old.remove_at(i)
	_sq.update(_clock, dt, _o("squeal"), _o("squeal"))
	_sq2.update(_clock, dt, _o("squeal"), _o("squeal"))
	_gr.update(_clock, dt, _o("gravel"), _o("gravel"))
	_sk.update(_clock, dt, _o("skid"), _o("skid"))
	_wind.update(dt, _o("wind"))
	_turbo.update(dt, _o("turbo"))


func _step_music(dt: float) -> void:
	var on := want_music and _music_on
	if on:
		if not _music_playing:
			# The original sequencer keeps counting while silent, so music resumes mid-loop.
			_music_playing = true
			_music_g = 0.0
			_music.volume_db = -100.0
			_music.play(fmod(_clock, _music_len))
		if _music_g < 1.0:
			_music_g = minf(1.0, _music_g + dt / 0.03)
			_music.volume_linear = _music_g * _music_gain
	elif _music_playing:
		_music_g -= dt / 0.3
		if _music_g <= 0.0:
			_music_g = 0.0
			_music_playing = false
			_music.stop()
		else:
			_music.volume_linear = _music_g * _music_gain


func _shot(key: String, gain := 1.0, pitch := 1.0) -> void:
	if not _ready_ok or not _sound_on or paused or gain <= 0.0005 or not is_inside_tree():
		return
	var p: AudioStreamPlayer = null
	for i in SHOTS:
		var c := _shots[(_shot_i + i) % SHOTS]
		if not c.playing:
			p = c
			_shot_i = (_shot_i + i + 1) % SHOTS
			break
	if p == null:
		p = _shots[_shot_i]
		_shot_i = (_shot_i + 1) % SHOTS
	p.stream = _synth(key)
	p.volume_linear = gain * float(Bank.GAIN[key]) * MASTER
	p.pitch_scale = pitch
	p.play()


func click() -> void:
	_shot("click")


func score(n: int) -> void:
	var i := clampi(n, 1, Bank.SCORES)
	_shot("score%d" % i, 1.0, clampf(pow(2.0, (n - i) / 6.0), 0.25, 4.0))


func count(go: bool) -> void:
	_shot("go" if go else "count")


static func _nearest(list: Array, x: float) -> int:
	var best := 0
	for i in list.size():
		if absf(float(list[i]) - x) < absf(float(list[best]) - x):
			best = i
	return best


## Coming down on the wheels: a low thump, lower and longer for a heavy car, with grit on loose ground.
func land(v: float, mass: float = 1100.0, loose: float = 0.0) -> void:
	var h := clampf(mass / 1150.0, 0.6, 1.7)
	var n := clampf(v, 0.0, 1.0)
	var ref: float = Bank.LAND_REF
	var m := _nearest(Bank.MASSES, h)
	_shot("thump%d" % m, (0.2 + 0.4 * n) / (0.2 + 0.4 * ref))
	if n <= 0.0:
		return
	_shot(("knockb%d" if n > 0.45 else "knock%d") % m, n / ref)
	var l := maxf(loose, 0.0)
	var gi := 0 if l <= 0.0 else maxi(1, _nearest(Bank.LOOSE, l))
	_shot("grit%d" % gi, (n / ref) * (0.08 + 0.2 * l) / (0.08 + 0.2 * float(Bank.LOOSE[gi])))


func thud(v: float) -> void:
	_shot("thud", minf(0.6, v * 0.08) / 0.6)
