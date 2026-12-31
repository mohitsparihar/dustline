extends RefCounted
## Legacy 3.3 vehicle model, ported from src/legacy/physics33.js. Units: SI.
## Axes: Y up, yaw 0 faces +Z, positive yaw turns LEFT. "L" is the car's left.
##
## ground: an Object with func sample(x: float, z: float) -> void that fills
## ground.gh (float height) and ground.gs (String surface).

const G := 9.81
const STEP := 1.0 / 240.0
const GRIP := 1.95 # everything grips a little better than real life, so corners flow

# mu: peak grip, peak: slip at peak, tail: grip kept when fully sliding, roll: rolling drag, loose: how much ground clearance and big tyres help
const _SURFACES := {
	"track": { "mu": 1.1, "peak": 0.13, "tail": 0.8, "roll": 0.011, "dust": 0.05, "loose": 0.0 },
	"tarmac": { "mu": 0.98, "peak": 0.145, "tail": 0.83, "roll": 0.012, "dust": 0.1, "loose": 0.0 },
	"wet": { "mu": 0.86, "peak": 0.16, "tail": 0.84, "roll": 0.013, "dust": 0.2, "loose": 0.22, "bump": 0.004 },
	"broken": { "mu": 0.82, "peak": 0.18, "tail": 0.85, "roll": 0.018, "dust": 0.35, "loose": 0.3, "bump": 0.018 },
	"mud": { "mu": 0.6, "peak": 0.3, "tail": 0.9, "roll": 0.042, "dust": 0.9, "loose": 1.0, "bump": 0.03 },
	"sand": { "mu": 0.66, "peak": 0.3, "tail": 0.9, "roll": 0.04, "dust": 1.2, "loose": 1.0, "bump": 0.018 },
	"gravel": { "mu": 0.8, "peak": 0.24, "tail": 0.86, "roll": 0.02, "dust": 1.0, "loose": 0.5 },
	"snow": { "mu": 0.55, "peak": 0.28, "tail": 0.88, "roll": 0.024, "dust": 0.8, "loose": 0.6 },
	"ice": { "mu": 0.34, "peak": 0.2, "tail": 0.84, "roll": 0.012, "dust": 0.25, "loose": 0.0 },
	"grass": { "mu": 0.55, "peak": 0.24, "tail": 0.86, "roll": 0.05, "dust": 0.6, "loose": 0.7, "bump": 0.03 },
	"rough": { "mu": 0.62, "peak": 0.32, "tail": 0.86, "roll": 0.075, "dust": 1.1, "loose": 1.0, "bump": 0.055 },
	"drift": { "mu": 0.42, "peak": 0.34, "tail": 0.88, "roll": 0.1, "dust": 1.2, "loose": 1.0, "bump": 0.03 },
	"dune": { "mu": 0.52, "peak": 0.36, "tail": 0.9, "roll": 0.11, "dust": 1.4, "loose": 1.0, "bump": 0.045 },
}

# stiff: spring rate per kg (low = soft and floaty), damp: damping ratio, hands: steering quickness,
# turbo: share of torque that arrives late, lag: seconds to arrive, loose: ability on sand, mud and snow, pitch: engine note
const _CARS := [
	{
		"id": "titli", "mass": 690.0, "wheelbase": 2.18, "track": 1.24, "cg": 0.55, "front": 0.62, "radius": 0.27, "bhp": [70.0, 85.0, 105.0], "redline": 6600.0, "gears": [11.0, 19.0, 29.0, 42.0], "drive": [1.0, 0.0], "brake": 1700.0, "bias": 0.64, "hand": 1500.0, "lock": 0.66,
		"inertia": 0.88, "grip": [1.05, 1.07], "steady": 1.0, "ang": 0.3, "tail": 0.07, "soak": 0.6, "drag": 0.33, "stiff": 100.0, "damp": 0.42, "hands": 6.2, "turbo": 0.0, "lag": 0.1, "loose": 0.1, "pitch": 1.18,
	},
	{
		"id": "nawab", "mass": 1180.0, "wheelbase": 2.46, "track": 1.38, "cg": 0.6, "front": 0.53, "radius": 0.33, "bhp": [100.0, 130.0, 165.0], "redline": 5200.0, "gears": [12.0, 21.0, 32.0, 46.0], "drive": [0.0, 1.0], "brake": 2300.0, "bias": 0.6, "hand": 2500.0, "lock": 0.7,
		"inertia": 1.12, "grip": [0.95, 0.93], "steady": 0.3, "ang": 0.62, "tail": 0.14, "soak": 0.7, "drag": 0.5, "stiff": 66.0, "damp": 0.34, "hands": 3.3, "turbo": 0.0, "lag": 0.1, "loose": 0.3, "pitch": 0.72,
	},
	{
		"id": "pahadi", "mass": 1420.0, "wheelbase": 2.4, "track": 1.5, "cg": 0.66, "front": 0.52, "radius": 0.38, "bhp": [140.0, 175.0, 215.0], "redline": 4300.0, "gears": [10.0, 17.0, 26.0, 36.0, 47.0], "drive": [0.5, 0.5], "brake": 3400.0, "bias": 0.58, "hand": 2900.0, "lock": 0.62,
		"inertia": 1.05, "grip": [0.93, 0.96], "steady": 0.5, "ang": 0.42, "tail": 0.13, "soak": 0.22, "drag": 0.72, "stiff": 84.0, "damp": 0.5, "hands": 3.8, "turbo": 0.25, "lag": 0.3, "loose": 1.0, "pitch": 0.6,
	},
	{
		"id": "raftaar", "mass": 1090.0, "wheelbase": 2.56, "track": 1.52, "cg": 0.47, "front": 0.61, "radius": 0.31, "bhp": [180.0, 220.0, 265.0], "redline": 6500.0, "gears": [15.0, 25.0, 36.0, 49.0, 64.0], "drive": [1.0, 0.0], "brake": 3500.0, "bias": 0.64, "hand": 2300.0, "lock": 0.6,
		"inertia": 0.95, "grip": [1.1, 1.08], "steady": 0.9, "ang": 0.32, "tail": 0.1, "soak": 1.0, "drag": 0.36, "stiff": 185.0, "damp": 0.72, "hands": 7.0, "turbo": 0.35, "lag": 0.35, "loose": 0.0, "pitch": 1.0,
	},
	{
		"id": "garuda", "mass": 1160.0, "wheelbase": 2.5, "track": 1.52, "cg": 0.44, "front": 0.52, "radius": 0.32, "bhp": [300.0, 360.0, 420.0], "redline": 7000.0, "gears": [16.0, 26.0, 38.0, 52.0, 68.0], "drive": [0.34, 0.66], "brake": 3600.0, "bias": 0.6, "hand": 2900.0, "lock": 0.7,
		"inertia": 0.96, "grip": [1.09, 1.02], "steady": 0.4, "ang": 0.66, "tail": 0.18, "soak": 0.6, "drag": 0.42, "stiff": 150.0, "damp": 0.62, "hands": 6.6, "turbo": 0.5, "lag": 0.55, "loose": 0.6, "pitch": 0.86,
	},
]


## The five 3.3 cars, with the original key names. Each call returns a fresh copy.
static func cars() -> Array:
	return _CARS.duplicate(true)


## Surfaces keyed by name, with the original key names. Each call returns a fresh copy.
static func surfaces() -> Dictionary:
	return _SURFACES.duplicate(true)


# Math.imul hash from src/noise.js. Every step is kept to the low 32 bits, which is
# exactly what the JS bitwise operators see (the sum of the two products may exceed
# 32 bits in JS, but `^` and `>>>` truncate it).
static func _h2(hx: int, hy: int) -> float:
	var n := (((hx & 0xFFFFFFFF) * 374761393) + ((hy & 0xFFFFFFFF) * 668265263)) & 0xFFFFFFFF
	n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
	return float((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967296.0


## Value noise in 0..1, ported from src/noise.js.
static func noise(nx: float, ny: float) -> float:
	var fx := floorf(nx)
	var fy := floorf(ny)
	var xi := int(fx)
	var yi := int(fy)
	var f := nx - fx
	var g := ny - fy
	var u := f * f * (3.0 - 2.0 * f)
	var v := g * g * (3.0 - 2.0 * g)
	var na := _h2(xi, yi)
	var nb := _h2(xi + 1, yi)
	var nc := _h2(xi, yi + 1)
	var nd := _h2(xi + 1, yi + 1)
	return na + (nb - na) * u + (nc - na) * v + (na - nb - nc + nd) * u * v


class _Surface:
	extends RefCounted
	var mu := 0.0
	var peak := 0.0
	var tail := 0.0
	var roll := 0.0
	var loose := 0.0
	var bump := 0.0
	# Per-car terms that depend only on the surface and the spec.
	var best := 0.0
	var loose_grip := 0.0
	var loose_tail := 0.0
	var drag := 0.0


class Wheel:
	extends RefCounted
	var rl := 0.0
	var rf := 0.0
	var front := false
	var w := 0.0
	var spin := 0.0
	@warning_ignore("shadowed_global_identifier")
	var load := 0.0
	var comp := 0.0
	var prev = null
	var slip := 0.0
	var slide := 0.0
	var h := 0.0
	var surface := "gravel"
	var x := 0.0
	var z := 0.0
	var grounded := true
	# Cached per-wheel values.
	var _sur: _Surface
	var _key := "gravel"
	var _share := 0.0
	var _inertia := 0.0
	var _grip := 0.0
	var _brake := 0.0


var spec: Dictionary
var tune := 0
var bhp := 0.0
var torque := 0.0
var ground: Object
var a := 0.0
var wheels: Array = []
var k := 0.0
var c := 0.0
var sag := 0.0
var Iy := 0.0
var Ip := 0.0
var Ir := 0.0
var assist := 0.5

var x := 0.0
var y := 0.0
var z := 0.0
var yaw := 0.0
var vx := 0.0
var vy := 0.0
var vz := 0.0
var yawRate := 0.0
var pitch := 0.0
var roll := 0.0
var pitchRate := 0.0
var rollRate := 0.0
var steer := 0.0
var gear := 0
var shift := 0.0
var rpm := 900.0
var vf := 0.0
var vl := 0.0
var speed := 0.0
var air := 0.0
var landed := 0.0
var throttle := 0.0
var boost := 0.0
var shiftW := 0.0

# Shared interface with the newer physics. None of these feed back into the simulation.
var legacy := true
var slide = null
var how = null
var slipAngle := 0.0

# Spec values cached for speed.
var _mass := 0.0
var _wheelbase := 0.0
var _track := 0.0
var _cg := 0.0
var _radius := 0.0
var _redline := 0.0
var _red := 0.0
var _gears := PackedFloat64Array()
var _top_gear := 0
var _drive_f := 0.0
var _drive_r := 0.0
var _awd := false
var _brake := 0.0
var _hand := 0.0
var _lock := 0.0
var _steady := 0.0
var _ang := 0.0
var _tail := 0.0
var _soak := 0.0
var _drag := 0.0
var _hands := 0.0
var _turbo := 0.0
var _lag := 0.0
var _loose := 0.0
var _max_load := 0.0
var _n0 := 0.0
var _w0: Wheel
var _w1: Wheel
var _w2: Wheel
var _w3: Wheel
var _surfaces := {}


@warning_ignore("shadowed_variable")
func _init(spec: Dictionary, ground: Object, tune: int = 0) -> void:
	self.spec = spec
	self.tune = tune
	bhp = spec.bhp[tune]
	_mass = spec.mass
	_wheelbase = spec.wheelbase
	_track = spec.track
	_cg = spec.cg
	_radius = spec.radius
	_redline = spec.redline
	_red = (_redline * PI) / 30.0
	for g in spec.gears:
		_gears.append(float(g))
	_top_gear = _gears.size() - 1
	_drive_f = spec.drive[0]
	_drive_r = spec.drive[1]
	_awd = _drive_f != 0.0 and _drive_r != 0.0
	_hand = spec.hand
	_lock = spec.lock
	_steady = spec.steady
	_ang = spec.ang
	_tail = spec.tail
	_soak = spec.soak
	_drag = spec.drag
	_hands = spec.hands
	_turbo = spec.turbo
	_lag = spec.lag
	_loose = spec.loose
	_max_load = _mass * G * 1.6
	_n0 = (_mass * G) / 4.0

	for key in _SURFACES:
		var d: Dictionary = _SURFACES[key]
		var s := _Surface.new()
		s.mu = d.mu
		s.peak = d.peak
		s.tail = d.tail
		s.roll = d.roll
		s.loose = d.loose
		s.bump = d.get("bump", 0.0)
		s.best = atan(s.peak) * 1.15 + 0.03
		s.loose_grip = 1.0 + 0.3 * _loose * s.loose
		s.loose_tail = 0.1 + _tail * s.loose
		s.drag = s.roll * (1.0 - 0.7 * _loose * s.loose)
		_surfaces[key] = s

	torque = (bhp * 745.7) / (0.85 * (_redline * PI) / 30.0) # peak torque that yields this power near the redline
	self.ground = ground
	var front: float = spec.front
	a = _wheelbase * (1.0 - front)
	var b := _wheelbase * front
	var t := _track / 2.0
	_brake = spec.brake
	var bias: float = spec.bias
	for i in 4:
		var w := Wheel.new()
		w.rl = t if i % 2 == 0 else -t
		w.rf = a if i < 2 else -b
		w.front = i < 2
		w._sur = _surfaces[w.surface]
		w._share = _drive_f if w.front else _drive_r
		w._inertia = 0.9 + (0.7 if w._share != 0.0 else 0.0)
		w._grip = spec.grip[0 if w.front else 1]
		w._brake = bias if w.front else 1.0 - bias
		wheels.append(w)
	_w0 = wheels[0]
	_w1 = wheels[1]
	_w2 = wheels[2]
	_w3 = wheels[3]
	var stiff: float = spec.stiff
	var damp: float = spec.damp
	var inertia: float = spec.inertia
	k = (_mass / 4.0) * stiff
	c = 2.0 * damp * sqrt((k * _mass) / 4.0)
	sag = (_mass * G) / (4.0 * k)
	var span := _wheelbase * 1.55
	Iy = ((_mass * (span * span)) / 12.0) * 1.2 * inertia
	Ip = Iy * 0.95
	Ir = _mass * 0.34
	assist = 0.5
	reset(0.0, 0.0, 0.0)


func reset(px: float, pz: float, pyaw: float) -> void:
	ground.sample(px, pz)
	x = px
	z = pz
	yaw = pyaw
	y = ground.gh + _cg
	vx = 0.0
	vz = 0.0
	vy = 0.0
	yawRate = 0.0
	pitch = 0.0
	roll = 0.0
	pitchRate = 0.0
	rollRate = 0.0
	steer = 0.0
	gear = 0
	shift = 0.0
	rpm = 900.0
	vf = 0.0
	vl = 0.0
	speed = 0.0
	air = 0.0
	landed = 0.0
	throttle = 0.0
	boost = 0.0
	shiftW = 0.0
	slipAngle = 0.0
	for w: Wheel in wheels:
		w.w = 0.0
		w.prev = null
		w.slip = 0.0


## Put the car down already rolling, so a reset does not cost a standing start.
func launch(px: float, pz: float, pyaw: float, v: float) -> void:
	reset(px, pz, pyaw)
	vx = sin(pyaw) * v
	vz = cos(pyaw) * v
	speed = v
	vf = v
	for w: Wheel in wheels:
		w.w = v / _radius


## Input: steer -1..1 (right +), gas 0..1, brake 0..1, hand 0..1.
@warning_ignore("shadowed_variable")
func update(steer: float, gas: float, brake: float, hand: float, dt: float) -> void:
	var n := maxi(1, roundi(dt / STEP))
	landed = 0.0
	var h := dt / n
	for i in n:
		step(steer, gas, brake, hand, h)


func step(in_steer: float, in_gas: float, in_brake: float, hand: float, dt: float) -> void:
	var R := _radius
	var sy := sin(yaw)
	var cy := cos(yaw)
	var f_v := vx * sy + vz * cy
	var l_v := vx * cy - vz * sy
	vf = f_v
	vl = l_v
	speed = sqrt(vx * vx + vz * vz)
	var w0 := _w0
	var w1 := _w1
	var w2 := _w2
	var w3 := _w3

	# Steering asks for cornering force, not a wheel angle. The front wheels follow the direction the nose is
	# travelling and the player adds slip up to the tyres' best angle, so full steering always gives the tightest
	# turn the surface allows, and the wheels unwind by themselves when the tail comes round.
	var nose := atan2(l_v + yawRate * a, maxf(absf(f_v), 1.5))
	if w0.surface != w0._key:
		w0._key = w0.surface
		w0._sur = _surfaces[w0._key]
	var best := w0._sur.best
	var follow := (0.72 + 0.28 * assist) * (0.6 if hand > 0.2 else 1.0)
	var rolling := clampf((f_v - 2.0) / 5.0, 0.0, 1.0) # plain steering when parking or reversing
	var target := clampf(-in_steer * (_lock * (1.0 - rolling) + best * rolling) + nose * follow * rolling, -_lock, _lock)
	var rate := _hands * 1.3 * dt
	steer += clampf(target - steer, -rate, rate)

	# Pedals; brake becomes reverse once stopped.
	var gas := in_gas
	var brake := in_brake
	var reverse := false
	if brake > 0.1 and gas < 0.1 and f_v < 0.8:
		reverse = true
		gas = brake * 0.6
		brake = 0.0
	elif gas > 0.1 and f_v < -1.0:
		if speed < 5.0:
			brake = maxf(brake, gas)
		gas = 0.0 # at speed, roll and let the nose swing round
	throttle = gas

	# Gearbox follows road speed, so wheelspin does not cause hunting.
	var av := absf(f_v)
	if shift > 0.0:
		shift -= dt
	elif gear < _top_gear and gas > 0.05 and av > _gears[gear] * (0.67 + 0.26 * gas):
		gear += 1
		shift = 0.13
	elif gear > 0 and av < _gears[gear - 1] * (0.45 + 0.25 * gas):
		gear -= 1
		shift = 0.09
	var ratio := (_red * R) / _gears[0 if reverse else gear]
	var wf := (w0.w + w1.w) / 2.0
	var wr := (w2.w + w3.w) / 2.0
	var driven := absf(wf * _drive_f + wr * _drive_r)
	var er := (driven * ratio) / _red
	var idle := 0.13 + gas * 0.27
	var e := maxf(er, idle)
	rpm += (e * _redline - rpm) * minf(1.0, dt * 22.0)
	var T := 0.0
	if shift <= 0.0:
		var de := e - 0.66
		var curve := 0.0 if e > 1.03 else 1.0 - 0.55 * (de * de) / 0.44
		boost += (gas * minf(1.0, e * 1.7) - boost) * minf(1.0, dt / _lag)
		T = gas * torque * (1.0 - _turbo + _turbo * boost) * curve * ratio * 0.9
		if gas < 0.2 and er > 0.18:
			T -= (1.0 - gas * 5.0) * signf(f_v) * torque * 0.22 * er * ratio
	if reverse:
		T = -absf(T)
	var visc_c := clampf((wf - wr) * 55.0, -900.0, 900.0) * (0.0 if hand > 0.2 else 1.0) if _awd else 0.0

	# Suspension per corner
	var N := 0.0
	var mp := 0.0
	var mr := 0.0
	var contacts := 0
	var base := y - _cg
	for i in 4:
		var w: Wheel = wheels[i]
		w.x = x + cy * w.rl + sy * w.rf
		w.z = z - sy * w.rl + cy * w.rf
		ground.sample(w.x, w.z)
		var gh: float = ground.gh
		var gs: String = ground.gs
		w.surface = gs
		if gs != w._key:
			w._key = gs
			w._sur = _surfaces[gs]
		# Loose and broken ground is bumpy; long soft suspension hides most of it.
		var bp := w._sur.bump
		w.h = gh
		if bp != 0.0:
			gh = gh + bp * _soak * (noise(w.x * 0.8, w.z * 0.8) * 2.0 - 1.0)
		var body := base + w.rf * pitch + w.rl * roll
		var comp := gh + sag - body
		var v := 0.0 if w.prev == null else clampf((comp - float(w.prev)) / dt, -3.5, 3.5)
		w.prev = comp
		w.comp = comp
		var f := k * comp + c * v if comp > 0.0 else 0.0
		if comp > sag + 0.09:
			f += k * 5.0 * (comp - sag - 0.09)
		var ld := clampf(f, 0.0, _max_load)
		w.load = ld
		w.grounded = ld > 0.0
		if ld > 0.0:
			contacts += 1
		N += ld
		mp += ld * w.rf
		mr += ld * w.rl
	if contacts == 0:
		air += dt
	else:
		if air > 0.18:
			landed = maxf(landed, minf(1.0, -vy / 5.0))
		air = 0.0
	var sf := clampf((w0.h + w1.h - w2.h - w3.h) / (2.0 * _wheelbase), -0.7, 0.7)
	var sl := clampf((w0.h + w2.h - w1.h - w3.h) / (2.0 * _track), -0.7, 0.7)

	# Slide target: grows with speed, steering and looseness. Lifting off or braking throws weight forward and adds more.
	var loose := w2._sur.loose
	var slip := atan2(l_v, f_v) if speed > 3.0 else 0.0
	slipAngle = slip
	shiftW += ((1.0 if gas < 0.1 else 0.0) - shiftW) * minf(1.0, dt * 5.0)
	var want_slide := in_steer * _ang * (0.22 + 0.78 * loose) * clampf((speed - 7.0) / 17.0, 0.0, 1.0) * (0.85 + 0.35 * shiftW)
	var want_abs := absf(want_slide)
	var want_sign := signf(want_slide)
	var short := clampf((want_abs - slip * want_sign) / 0.25, 0.0, 1.0) * minf(1.0, want_abs / 0.12) if want_slide != 0.0 else 0.0

	# Travelling backwards at speed: tyres skate and the nose is pulled round, like a J-turn.
	var abs_slip := absf(slip)
	var back := clampf((abs_slip - 1.35) / 0.5, 0.0, 1.0) if speed > 4.0 and in_gas > 0.1 and hand < 0.2 else 0.0

	# Tyres
	var FF := 0.0
	var FL := 0.0
	var MZ := 0.0
	# Wheel speeds before this step, so left and right are treated alike.
	var spin0 := w0.w
	var spin1 := w1.w
	var spin2 := w2.w
	var spin3 := w3.w
	var cd := cos(steer)
	var sd := sin(steer)
	var grip_now := GRIP * (1.0 - 0.8 * back)
	var braking := brake * _brake
	for i in 4:
		var w: Wheel
		var mate: float
		match i:
			0:
				w = w0
				mate = spin1
			1:
				w = w1
				mate = spin0
			2:
				w = w2
				mate = spin3
			_:
				w = w3
				mate = spin2
		var sur := w._sur
		var front := w.front
		if i == 2:
			cd = 1.0
			sd = 0.0
		var ww := w.w
		var ld := w.load
		var pf := f_v - yawRate * w.rl
		var pl := l_v + yawRate * w.rf
		var lf := pf * cd + pl * sd
		var ll := -pf * sd + pl * cd
		var share := w._share
		var wr_v := ww * R
		var den := maxf(maxf(absf(lf), absf(wr_v)), 2.6)
		var sx := (wr_v - lf) / den
		var sl2 := -ll / den
		var s := sqrt(sx * sx + sl2 * sl2)
		var peak := sur.peak
		var tx := s / peak
		var mu := grip_now * sur.mu * sur.loose_grip * (1.0 if front else 1.0 - sur.loose_tail * short) * w._grip * clampf(1.0 - 0.09 * (ld / _n0 - 1.0), 0.75, 1.08)
		var tc := (2.0 * tx) / (1.0 + tx * tx)
		if tx > 1.0:
			tc = sur.tail + (1.0 - sur.tail) * tc
		var F := mu * ld * tc
		var fx := 0.0
		var fy := 0.0
		# Wheel spin, solved semi-implicitly because tyre stiffness is high at low speed.
		var K := 0.0
		if s > 1e-6:
			fx = (F * sx) / s
			fy = (F * sl2) / s
			K = F / s / den
		else:
			K = (mu * ld * 2.0) / peak / den
		w.slip = s
		var ds := wr_v - lf
		w.slide = sqrt(ds * ds + ll * ll)
		var visc := clampf((ww - mate) * 45.0, -700.0, 700.0) if share != 0.0 else 0.0
		var Td := (T * share) / 2.0 - visc - (visc_c if front else -visc_c) / 2.0
		var J := w._inertia + dt * R * R * K
		ww += (dt * (Td - fx * R)) / J
		var sdrag := sur.drag
		var Tb := braking * w._brake / 2.0 * 2.1 + (0.0 if front else hand * _hand) + sdrag * ld * R
		ww = signf(ww) * maxf(0.0, absf(ww) - (dt * Tb) / J)
		w.w = ww
		w.spin += ww * dt
		var bf := fx * cd - fy * sd
		var bl := fx * sd + fy * cd
		var tdrag := sdrag * ld * clampf(lf, -1.0, 1.0) * 0.7 if w.grounded else 0.0
		FF += bf - tdrag
		FL += bl
		MZ += w.rf * bl - w.rl * (bf - tdrag)

	# Body
	var drag := _drag * speed
	# Carry: on the gas, part of the speed that sideways tyres would scrub off is kept.
	var push := 0.0
	if speed > 5.0 and gas > 0.15 and brake == 0.0 and contacts > 0:
		push = maxf(0.0, -(FF * f_v + FL * l_v) / speed) * 0.6 * minf(1.0, gas * 1.4)
	var sp5 := maxf(5.0, speed)
	FF += (push * f_v) / sp5
	FL += (push * l_v) / sp5
	var ax := (FF - N * sf) / _mass
	var al := (FL - N * sl) / _mass
	vx += (ax * sy + al * cy - (drag * vx) / _mass) * dt
	vz += (ax * cy - al * sy - (drag * vz) / _mass) * dt
	vy += (N / _mass - G) * dt
	# Beyond the slide the player asked for, the car straightens itself toward where it is travelling. This catches
	# spins and swings a backwards car round instead of leaving it to scrub to a halt.
	var aligned := want_abs if maxf(0.0, slip * want_sign) > 0.0 else 0.0
	var over := maxf(0.0, abs_slip - aligned - 0.1)
	var hold := 0.0 if hand > 0.2 or contacts == 0 else 1.0
	var right := hold * signf(slip) * minf(1.1, over) * (2.0 + 9.0 * assist) * minf(1.0, speed / 8.0) * (1.0 + 1.2 * back)
	var calm := _steady * (1.0 - minf(1.0, absf(in_steer) * 3.0)) * minf(1.0, speed / 25.0) * hold * 3.0
	var damp := (calm + assist * (0.5 + 5.0 * hold * minf(1.0, over * 2.0))) * yawRate * Iy * (1.0 if contacts > 0 else 0.0)
	yawRate += ((MZ - damp) / Iy + right) * dt
	pitchRate += ((mp + FF * _cg * 0.62) / Ip) * dt
	rollRate += ((mr + FL * _cg * 0.55) / Ir) * dt
	if contacts == 0:
		pitchRate *= 1.0 - 1.2 * dt
		rollRate *= 1.0 - 1.2 * dt
	x += vx * dt
	z += vz * dt
	y += vy * dt
	yaw += yawRate * dt
	const TILT := 1.0 # about 45 degrees; stop there instead of storing up spin against the limit
	pitch = clampf(pitch + pitchRate * dt, -TILT, TILT)
	if absf(pitch) == TILT:
		pitchRate = 0.0
	roll = clampf(roll + rollRate * dt, -TILT, TILT)
	if absf(roll) == TILT:
		rollRate = 0.0


## Push out of a solid circle. Returns impact speed.
func collide(cx: float, cz: float, r: float) -> float:
	var hit := 0.0
	var half := _wheelbase * 0.42
	var sy := sin(yaw)
	var cy := cos(yaw)
	var need := r + 0.85
	for i in 2:
		var o := half if i == 0 else -half
		var px := x + sy * o
		var pz := z + cy * o
		var dx := px - cx
		var dz := pz - cz
		var d := sqrt(dx * dx + dz * dz)
		if d == 0.0:
			d = 1e-3
		if d >= need:
			continue
		var nx := dx / d
		var nz := dz / d
		x += nx * (need - d)
		z += nz * (need - d)
		var vn := vx * nx + vz * nz
		if vn < 0.0:
			vx -= nx * vn * 1.15
			vz -= nz * vn * 1.15
			yawRate += clampf((nx * cy - nz * sy) * signf(o) * -vn * 0.05, -0.9, 0.9)
			hit = maxf(hit, -vn)
	return hit


func drift_angle() -> float:
	return atan2(vl, vf) if speed > 3.0 else 0.0
