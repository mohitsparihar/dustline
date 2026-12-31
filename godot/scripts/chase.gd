extends RefCounted
## Port of Dustline's src/camera.js, plus the 3.3 camera kept for Legacy handling.

const FOLLOW := 6.6
const MAX_TURN := 1.6
const MAX_LOOK := 0.19

var dir := 0.0
var rate := 0.0
var look := 0.0
var tip := 0.0
var slope := 0.0
var y := 0.0
var has_y := false
var fov := 46.0
var push := 0.0
var v := 0.0
var has_v := false
var dip := 0.0
var vd := 0.0
var shake := 0.0
var pos := Vector3.ZERO
var at := Vector3.ZERO

# Optional extra feel. Off keeps the original camera.
var enhanced := false
var _kick := 0.0      # sprung distance offset, m
var _vkick := 0.0
var _swing := 0.0     # sideways offset, m
var _vswing := 0.0
var _widen := 0.0     # extra field of view, degrees
var _rumble := 0.0
var _lift := 0.0
var _pvx := 0.0
var _pvz := 0.0
var _gl := 0.0
var _gf := 0.0


static func wrapa(a: float) -> float:
	return atan2(sin(a), cos(a))


func reset(c) -> void:
	dir = c.yaw; rate = 0.0; look = 0.0; tip = 0.0; slope = 0.0; has_y = false
	fov = 46.0; push = 0.0; has_v = false; dip = 0.0; vd = 0.0
	_kick = 0.0; _vkick = 0.0; _swing = 0.0; _vswing = 0.0; _widen = 0.0; _rumble = 0.0; _lift = 0.0
	_pvx = c.vx; _pvz = c.vz; _gl = 0.0; _gf = 0.0


func land(k: float) -> void:
	vd -= 3.2 * minf(k, 1.0)


## A collision, for the enhanced camera. v in m/s, side +1 right, -1 left.
func bump(v: float, side := 0.0) -> void:
	if not enhanced:
		return
	var k := clampf(v / 12.0, 0.0, 1.0)
	_vkick -= k * 4.0 * (1.0 - 0.6 * absf(side))
	_vswing -= side * k * 3.0


func _e(r: float, dt: float) -> float:
	return 1.0 - exp(-dt * r)


func update(c, T, s: float, dt: float, high: bool, now: float, cam: Camera3D) -> void:
	shake *= exp(-dt * 6.0)
	var k := shake * 0.35
	if c.legacy:
		_legacy(c, T, s, dt, high)
	else:
		var sp: float = c.speed
		var travel: float = c.yaw + atan2(c.vl, c.vf) if sp > 3.0 else c.yaw
		var ahead := wrapa(T.a[T.idx(s + 10.0 + sp * 0.8)] - travel)
		var rise: float = T.y[T.idx(s + 16.0 + sp * 0.16)] - T.y[T.idx(s)]
		var backing: bool = c.vf < 0.0 and sp < 8.0
		var w := 0.0 if backing else clampf((sp - 2.0) / 4.0, 0.0, 1.0)
		var slide := atan2(c.vl, c.vf) if sp > 1.0 else 0.0
		var want: float = c.yaw + slide * w
		var x := wrapa(dir - want)
		var t := (rate + FOLLOW * x) * dt
		var e := exp(-FOLLOW * dt)
		var nx := (x + t) * e
		rate = (rate - FOLLOW * t) * e
		var turn := wrapa(nx - x)
		var most := MAX_TURN * dt
		if absf(turn) > most:
			turn = signf(turn) * most; rate = signf(turn) * MAX_TURN
		dir = wrapa(dir + turn)
		var sv := minf(1.0, sp / 36.0)
		var lk := clampf(ahead * 0.3, -MAX_LOOK, MAX_LOOK) * clampf(sp / 12.0, 0.0, 1.0) * (1.0 - 0.6 * minf(1.0, absf(slide) / 0.6))
		look += (lk - look) * _e(2.6, dt)
		var pull := 0.0 if (not has_v or dt <= 0.0) else clampf((sp - v) / dt, -12.0, 9.0)
		v = sp; has_v = true
		push += (pull * (0.085 if pull > 0.0 else 0.075) - push) * _e(3.2, dt)
		vd += (-dip * 150.0 - vd * 15.0) * dt
		dip = clampf(dip + vd * dt, -0.3, 0.1)
		var D := (12.0 + sv * 4.5 if high else 8.8 + sv * 3.0) + push
		var H := 6.6 + sv * 1.6 if high else 3.6 + sv * 0.9
		var px: float = c.x - sin(dir) * D
		var pz: float = c.z - cos(dir) * D
		var fl: float = T.peek(px, pz) + (2.4 if high else 1.6)
		var ty: float = c.y + H
		y = y + (ty - y) * _e(5.0, dt) if has_y else ty
		has_y = true
		y = maxf(y, fl)
		slope += (rise * 0.6 - slope) * _e(3.0, dt)
		var ah := 1.6 + sv * 3.6 if high else 7.0 + sv * 6.0
		var a := dir + look
		fov += ((44.0 if high else 46.0) + 11.0 * clampf((sp - 10.0) / 45.0, 0.0, 1.0) - fov) * _e(3.0, dt)
		tip += (clampf(c.yawRate * sp * 0.0022, -0.035, 0.035) - tip) * _e(4.0, dt)
		pos = Vector3(px, maxf(y + dip, fl), pz)
		at = Vector3(c.x + sin(a) * ah, c.y + (0.5 if high else 0.9 + slope), c.z + cos(a) * ah)
		if enhanced:
			_feel(c, dt, high, fl)
			k += _rumble * 0.025
	cam.position = pos + Vector3(sin(now * 61.0) * k, sin(now * 77.0) * k, 0)
	cam.look_at(at, Vector3.UP)
	cam.rotate_object_local(Vector3.BACK, tip)
	cam.fov = fov + _widen if enhanced and not c.legacy else fov


## Subtle additions: the camera hangs back on a spring under power, swings a little wide in bends,
## widens in a slide, floats up over jumps and trembles on rough ground.
func _feel(c, dt: float, high: bool, fl: float) -> void:
	var h := minf(dt, 0.05)
	if h <= 0.0:
		return
	var sd := sin(dir)
	var cd := cos(dir)
	var gf: float
	var gl: float
	var slide_k: float
	var rough := 0.0
	if c.get("plus") == true:
		var sy := sin(c.yaw)
		var cy := cos(c.yaw)
		var wx: float = c.acc_f * sy + c.acc_l * cy
		var wz: float = c.acc_f * cy - c.acc_l * sy
		gf = wx * sd + wz * cd; gl = wx * cd - wz * sd
		slide_k = c.sliding
		rough = clampf((c.rough - 0.12) * 1.5, 0.0, 1.0) * clampf(c.speed / 15.0, 0.0, 1.0)
	else:
		var ax: float = (c.vx - _pvx) / h
		var az: float = (c.vz - _pvz) / h
		gf = ax * sd + az * cd; gl = ax * cd - az * sd
		slide_k = clampf((absf(c.drift_angle()) - 0.1) / 0.3, 0.0, 1.0) if c.speed > 6.0 else 0.0
	_pvx = c.vx; _pvz = c.vz
	var f := _e(6.0, h)
	_gf += (clampf(gf, -12.0, 10.0) - _gf) * f
	_gl += (clampf(gl, -14.0, 14.0) - _gl) * f
	var amt := 0.6 if high else 1.0
	_vkick += ((_gf * 0.04 * amt - _kick) * 30.0 - _vkick * 8.0) * h
	_kick = clampf(_kick + _vkick * h, -0.6, 0.6)
	_vswing += ((-_gl * 0.035 * amt - _swing) * 20.0 - _vswing * 8.0) * h
	_swing = clampf(_swing + _vswing * h, -0.7, 0.7)
	_widen += ((slide_k * 2.5 + clampf(_gf, 0.0, 8.0) * 0.15) * amt - _widen) * _e(2.5, h)
	_rumble += (minf(1.0, rough) - _rumble) * _e(8.0, h)
	_lift += ((0.5 if c.air > 0.25 else 0.0) * amt - _lift) * _e(2.0, h)
	pos += Vector3(-sd * _kick + cd * _swing, _lift, -cd * _kick - sd * _swing)
	pos.y = maxf(pos.y, fl)
	at += Vector3(cd * _swing * 0.3, 0.0, -sd * _swing * 0.3)


func _legacy(c, T, s: float, dt: float, high: bool) -> void:
	var sp: float = c.speed
	var mv: float = c.yaw + c.drift_angle() * 0.72 if sp > 4.0 and c.vf > 0.0 else c.yaw
	dir += wrapa(mv - dir) * _e(3.6, dt)
	var sv := minf(1.0, sp / 36.0)
	var D := 12.0 + sv * 4.5 if high else 8.6 + sv * 3.0
	var H := 6.6 + sv * 1.6 if high else 3.5 + sv * 0.9
	var sx := sin(dir)
	var cz := cos(dir)
	var tx: float = c.x - sx * D
	var tz: float = c.z - cz * D
	var ty := maxf(c.y + H, T.peek(tx, tz) + (2.4 if high else 1.7))
	y = y + (ty - y) * _e(5.0, dt) if has_y else ty
	has_y = true
	pos = Vector3(tx, y, tz)
	var ah := 1.6 + sv * 3.6 if high else 7.0 + sv * 6.0
	var sl: float = T.y[T.idx(s + ah + 8.0)] - T.y[T.idx(s)]
	slope += (sl * 0.6 - slope) * _e(3.0, dt)
	at = Vector3(c.x + sx * ah, c.y + (0.5 if high else 0.9 + slope), c.z + cz * ah)
	fov += ((44.0 if high else 46.0) + 11.0 * clampf((sp - 10.0) / 45.0, 0.0, 1.0) - fov) * _e(3.0, dt)
	tip += (clampf(c.yawRate * sp * 0.0022, -0.035, 0.035) - tip) * _e(4.0, dt)
