extends RefCounted
## Port of src/input.js: steering wheel, phone tilt, pedals and keyboard.

const Keys = preload("res://scripts/sim/keys.gd")
const Easy = preload("res://scripts/sim/easy.gd")
const PEDALS := ["gas", "brake", "hand"]

var save: Dictionary
var keys := {}
var want := {"gas": 0.0, "brake": 0.0, "hand": 0.0}
var ped := {"gas": 0.0, "brake": 0.0, "hand": 0.0}
var steer_key := 0.0
var fingers := {}   # touch id -> [pedal, amount]
var flt := 0.0
var ang := 0.0
var steer := 0.0
var hands := Keys.new()
var road = null
var easy := Easy.new()
var at = null      # the run being driven, for the easy ways of steering
var x := 0.0       # what the thumb or buttons ask for
var x0 := 0.0
var pad_mid := 0.0
var drift := false
var typing := false
var holding := false
var hold_id := -1
var hold_a := NAN
var fake_tilt := NAN   # for tests
var tilt_f := NAN
var out := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])


var web := false


func _init(s: Dictionary) -> void:
	save = s
	if OS.has_feature("web"):
		web = true
		# Same reading of the browser's motion sensor as Dustline's web.js.
		JavaScriptBridge.eval("""(function(){var apple=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),side=null;window.dlTilt=null;
addEventListener('orientationchange',function(){side=null});
addEventListener('devicemotion',function(e){var g=e.accelerationIncludingGravity;if(!g||g.x===null)return;var x=g.x,y=g.y,z=g.z,a=(screen.orientation&&screen.orientation.angle)||window.orientation||0;
if(apple){x=-x;y=-y;z=-z;if(side===null&&Math.abs(x)>3)side=x>0?90:270;if(side!==null)a=side;}
var s=a===90?-y:(a===270||a===-90)?y:x,m=Math.hypot(x,y,z)||9.8;window.dlTilt=Math.asin(Math.max(-1,Math.min(1,-s/m)))*180/Math.PI;});})()""")


static func is_drive_key(k: int) -> bool:
	return k in [KEY_LEFT, KEY_RIGHT, KEY_UP, KEY_DOWN, KEY_W, KEY_A, KEY_S, KEY_D, KEY_SPACE]


func key(k: int, down: bool) -> void:
	keys[k] = down
	if down and is_drive_key(k):
		typing = true


func held(a: int, b := -1) -> bool:
	return keys.get(a, false) or keys.get(b, false)


func release() -> void:
	keys = {}; fingers = {}
	_apply()
	holding = false; hold_id = -1; x = 0.0


func way() -> String:
	return Easy.way_of(save)


func simple() -> bool:
	return way() in ["thumb", "arrows"]


func wants_road() -> bool:
	return typing or simple() or save.get("autoGas", false)


func lock() -> float:
	return 185.0 - save.wheelSens * 13.0


func tilt_range() -> float:
	return 50.0 - save.tiltSens * 4.0


# ---- wheel and pedals
static func _at(p: Vector2, c: Vector2) -> float:
	var d := p - c
	return NAN if d.length() < 16.0 else atan2(d.x, -d.y)


## Buttons: whichever half of the pad the thumb is on. Thumb: how far it has moved from where it landed.
func _across(px: float) -> void:
	if way() == "arrows":
		x = -1.0 if px < pad_mid else 1.0
	else:
		x = clampf((px - x0) / 62.0, -1.0, 1.0)
		if absf(px - x0) > 62.0:
			x0 = px - x * 62.0


func wheel_down(id: int, p: Vector2, c: Vector2, mid := 0.0) -> void:
	typing = false
	if simple():
		holding = true; hold_id = id; x0 = p.x; pad_mid = mid
		_across(p.x)
		return
	if holding: return
	holding = true; hold_id = id; hold_a = _at(p, c)
	ang = steer * lock()


func wheel_move(id: int, p: Vector2, c: Vector2) -> void:
	if not holding or id != hold_id: return
	if simple():
		_across(p.x)
		return
	var a := _at(p, c)
	if is_nan(a): return
	if not is_nan(hold_a):
		var d := a - hold_a
		d = atan2(sin(d), cos(d))
		ang = clampf(ang + rad_to_deg(d), -lock(), lock())
	hold_a = a


func _press(name: String, r: Rect2, y: float) -> float:
	if name == "hand" or not save.analog: return 1.0
	var u := clampf((r.end.y - r.size.y * 0.08 - y) / (r.size.y * 0.76 * (0.55 if drift else 1.0)), 0.0, 1.0)
	return 0.06 + 0.94 * pow(u, 1.25)


static func _hit(rects: Dictionary, p: Vector2) -> String:
	for n in ["hand", "brake", "gas"]:
		if rects.has(n) and rects[n].grow(8).has_point(p): return n
	return ""


func _apply() -> void:
	for n in PEDALS:
		var v := 0.0
		for f in fingers.values():
			if f[0] == n: v = maxf(v, f[1])
		want[n] = v


func pedal_down(id: int, p: Vector2, rects: Dictionary) -> bool:
	var n := _hit(rects, p)
	if n == "": return false
	typing = false
	fingers[id] = [n, _press(n, rects[n], p.y)]
	_apply()
	return true


func pedal_move(id: int, p: Vector2, rects: Dictionary) -> void:
	if not fingers.has(id): return
	var n := _hit(rects, p)
	if n == "": n = fingers[id][0]
	fingers[id] = [n, _press(n, rects[n], p.y)]
	_apply()


func up(id: int) -> void:
	if holding and id == hold_id:
		holding = false; hold_id = -1; x = 0.0
	if fingers.erase(id):
		_apply()


# ---- tilt
## Degrees the phone is turned like a steering wheel, right positive, or NAN without a sensor.
func sense() -> float:
	if not is_nan(fake_tilt): return fake_tilt
	if web:
		var t = JavaScriptBridge.eval("window.dlTilt")
		return NAN if t == null else float(t)
	var g := Input.get_gravity()
	var k := 1.0
	if g.length() < 1.0:
		g = Input.get_accelerometer(); k = 0.35
	var m := g.length()
	if m < 1.0: return NAN
	# Godot reports gravity in screen axes, pointing down: turning clockwise moves it toward +x.
	var a := rad_to_deg(asin(clampf(g.x / m, -1.0, 1.0)))
	tilt_f = a if is_nan(tilt_f) else tilt_f + (a - tilt_f) * k
	return tilt_f


func has_tilt() -> bool:
	return not is_nan(sense())


func centre() -> void:
	var v := sense()
	if not is_nan(v):
		save.tiltCentre = v; flt = 0.0


func tilt_steer(dt: float) -> float:
	var v := sense()
	if is_nan(v): return 0.0
	var a := clampf(v - save.tiltCentre, -80.0, 80.0)
	flt += (a - flt) * (1.0 - exp(-dt / (save.tiltSmooth * 0.022)) if save.tiltSmooth else 1.0)
	var d: float = save.tiltDead
	var m := maxf(0.0, absf(flt) - d) / maxf(4.0, tilt_range() - d)
	return signf(flt) * pow(minf(1.0, m), 1.2)


func _curve() -> float:
	return signf(ang) * pow(absf(ang / lock()), 1.2)


func read(dt: float) -> PackedFloat64Array:
	var L := held(KEY_LEFT, KEY_A)
	var R := held(KEY_RIGHT, KEY_D)
	var G := held(KEY_UP, KEY_W)
	var B := held(KEY_DOWN, KEY_S)
	var H := 1.0 if held(KEY_SPACE) else 0.0
	if typing:
		var r = road if (save.keyHelp and H == 0.0 and road != null and road.speed > -1.0) else null
		hands.update(L, R, G, B, r, dt)
		steer = hands.steer
		ped.gas = hands.gas; ped.brake = hands.brake; ped.hand = H
	else:
		var w := (1.0 if R else 0.0) - (1.0 if L else 0.0)
		steer_key += clampf(w - steer_key, -dt * 5.0, dt * 5.0)
		var tilt := tilt_steer(dt) if save.tilt else 0.0
		var v: float
		if holding:
			v = _curve()
		else:
			ang -= clampf(ang, -dt * 520.0, dt * 520.0)
			v = tilt if save.tilt and has_tilt() else _curve()
		if simple():
			var arrows := way() == "arrows"
			var far := x if arrows else signf(x) * pow(absf(x), 1.3)
			var hand: bool = want.hand > 0.0
			if dt > 0.0 and at != null:
				v = easy.turn(far, road, save.get("steerHelp", 6) / 10.0, dt, arrows, hand, Easy.bend_ahead(at.track, at.car) if hand else 0.0)
			else:
				v = easy.steer
		steer = clampf(v + steer_key, -1.0, 1.0)
		var rate: float = 1e3 if save.pedal >= 10 else maxf(7.0 if drift else 0.0, 1.2 + save.pedal * 1.1)
		ped.gas += clampf((1.0 if G else want.gas) - ped.gas, -dt * 14.0, dt * rate)
		ped.brake += clampf((1.0 if B else want.brake) - ped.brake, -dt * 14.0, dt * rate)
		ped.hand = 1.0 if H > 0.0 else want.hand
		if save.get("autoGas", false) and at != null and dt > 0.0:
			easy.pedals(at.track, at.car, dt, ped.brake, ped.hand, road)
			out[0] = steer; out[1] = easy.gas; out[2] = easy.brake; out[3] = ped.hand
			return out
	out[0] = steer; out[1] = ped.gas; out[2] = ped.brake; out[3] = ped.hand
	return out
