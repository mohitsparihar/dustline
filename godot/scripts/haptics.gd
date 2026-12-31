extends RefCounted
## Vibration as information. A car whose tyres are working normally is silent. It speaks up when wheels
## leave the road, when they lock, spin or slide hard, and when something is hit.
## Rumble is one continuous feeling, never a row of pulses. Port of src/haptics.js.

const PATIENCE := 0.25 # seconds of lost grip before it is worth mentioning
const HOLD := 420 # each rumble lasts longer than the wait before the next, so there are no gaps
const REFRESH := 0.3

var save: Dictionary
## Optional replacement for the device: func(ms: int, amp: int) -> bool. ms == 0 means stop.
## amp is 1..255 as in the original.
var output := Callable()

var level := 0.0
var sent := 0.0
var age := 9.0
var busy := 0.0
var rest := 0.0
var slip := 0.0
var _prev := PackedFloat32Array()
var _has_prev := false
var _device := false
var _web := false


func _init(p_save: Dictionary) -> void:
	save = p_save
	_web = OS.has_feature("web")
	if OS.has_feature("android") or OS.has_feature("ios"):
		_device = true
	elif _web and OS.has_feature("web_android"):
		_device = bool(JavaScriptBridge.eval("typeof navigator.vibrate === 'function'", true))
	reset()


func reset() -> void:
	level = 0.0
	sent = 0.0
	age = 9.0
	busy = 0.0
	rest = 0.0
	slip = 0.0
	_has_prev = false


func _amount() -> float:
	var a = save.get("buzzAmt", 6)
	return 6.0 if a == null else float(a)


func strength() -> float:
	return _amount() / 6.0 if bool(save.get("buzz", false)) else 0.0


func _send(ms: float, amp: float) -> bool:
	var t := clampi(roundi(ms), 10, 600)
	var a := clampi(roundi(amp), 1, 255)
	if output.is_valid():
		var r = output.call(t, a)
		return not (r is bool and not r)
	if not _device:
		return false
	# Godot truncates amplitude * 255, so aim at the middle of the step.
	Input.vibrate_handheld(t, minf(1.0, (a + 0.5) / 255.0))
	return true


func _quiet() -> void:
	if output.is_valid():
		output.call(0, 0)
	elif not _device:
		return
	elif _web:
		Input.vibrate_handheld(0, 0.0)
	else:
		# Godot ignores a zero duration on Android; a 1 ms pulse at minimum strength replaces the rumble.
		Input.vibrate_handheld(1, 1.5 / 255.0)


## What the driver should feel, 0 to 1. off: the surface beside the road, or "" where there is no road edge.
func want(car, off: String, dt: float = 1.0) -> float:
	var speed := float(car.speed)
	if speed < 3.0:
		slip = 0.0
		return 0.0
	var r := float(car.spec.get("radius", 0.32))
	var vl := absf(float(car.vl))
	var out := 0.0
	var lost := 0.0
	for w in car.wheels:
		if not w.grounded:
			continue
		var s = w.surface
		if off != "" and s == off:
			out += 0.25
			continue
		# How far the tyre is from rolling cleanly. Loose roads always slip a little, so they need more.
		var soft: bool = not (s == "tarmac" or s == "track" or s == "wet")
		var roll := float(w.w) * r
		var locked := absf(roll) < 0.25 * speed and speed > 6.0
		# A driven wheel spinning up on loose or icy ground is ordinary driving there.
		if soft and roll > speed * 1.15 and vl < 3.0:
			continue
		var sl := clampf((float(w.slide) - (9.0 if soft else 6.0)) / (12.0 if soft else 8.0), 0.0, 1.0)
		if locked:
			sl = maxf(sl, 0.35 if soft else 0.6)
		lost += 0.25 * sl
	slip = slip + dt if lost > 0.12 else maxf(0.0, slip - dt * 3.0)
	var fast := clampf(speed / 22.0, 0.35, 1.0)
	var a := (0.22 + 0.5 * out) * fast if out > 0.0 else 0.0
	var b := lost * 0.7 if lost > 0.12 and slip > PATIENCE else 0.0
	return maxf(a, b)


func update(car, dt: float, off: String = "") -> void:
	if car == null:
		return
	var k := strength()
	busy -= dt
	rest -= dt
	age += dt
	# One thump for a single big jolt, well spaced so a rough road never turns into a rattle.
	var wheels = car.wheels
	var n: int = wheels.size()
	if _prev.size() != n:
		_prev.resize(n)
		_has_prev = false
	var jolt := 0.0
	for i in n:
		var w = wheels[i]
		var c: float = float(w.comp) if w.grounded else NAN
		if _has_prev and dt > 0.0 and not is_nan(c) and not is_nan(_prev[i]):
			jolt = maxf(jolt, (c - _prev[i]) / dt)
		_prev[i] = c
	_has_prev = true
	if k == 0.0:
		if sent != 0.0:
			stop()
		return
	if jolt > 2.4 and rest <= 0.0 and busy <= 0.0 and float(car.speed) > 6.0:
		rest = 0.7
		pulse(38.0, 80.0 + minf(70.0, (jolt - 2.4) * 30.0), 0.06)
		return
	var target := want(car, off, dt)
	level += (target - level) * (1.0 - exp(-dt / (0.05 if target > level else 0.09)))
	if busy > 0.0:
		return
	var now := 0.0 if level < 0.09 else level
	if now == 0.0:
		if sent != 0.0:
			_quiet()
			sent = 0.0
		return
	if sent == 0.0 or absf(now - sent) > 0.12 or age > REFRESH:
		_send(HOLD, minf(255.0, (28.0 + now * 170.0) * k))
		sent = now
		age = 0.0


func pulse(ms: float, amp: float, hold: float = 0.14) -> void:
	busy = ms / 1000.0 + hold
	sent = 0.0
	_send(ms, minf(255.0, amp * strength()))


## Coming down: a longer, fuller push for a heavy car. v: 0 to 1.
func land(v, mass = 1100.0) -> void:
	if strength() != 0.0:
		var h := clampf(float(mass) / 1150.0, 0.6, 1.7)
		pulse(45.0 + 60.0 * float(v) * h, 90.0 + 110.0 * float(v) * sqrt(h), 0.08)


func hit(v) -> void:
	if strength() != 0.0:
		pulse(60.0 + minf(110.0, float(v) * 10.0), 140.0 + float(v) * 18.0)


## Called when driving stops, so a rumble never carries on into a menu.
func stop() -> void:
	_quiet()
	reset()


## One clear buzz for the settings screen. False means there is no vibrator.
func test() -> bool:
	return _send(450.0, minf(255.0, 255.0 * (_amount() / 6.0)))
