extends RefCounted
## Port of Dustline's src/physics.js. Units: SI.
## Axes: Y up, yaw 0 faces +Z, positive yaw turns LEFT.

const VNoise = preload("res://scripts/sim/noise.gd")
const Slide = preload("res://scripts/sim/drift.gd")
const Data = preload("res://scripts/sim/data.gd")

const G := 9.81
const STEP := 1.0 / 240.0
const CORNER := 0.5
const QUICK := 1.2
const GENTLE := 0.2
const LOOSE := 0.2


class Surface:
	var mu := 0.0
	var side := 0.0
	var fore := 0.0
	var tail := 0.0
	var bite := 0.0
	var roll := 0.0
	var dust := 0.0
	var loose := 0.0
	var bump := 0.0
	var grip := 0.0   # mu * handling grip * loose bonus, for this car
	var drag := 0.0   # rolling drag for this car

	func _init(d: Dictionary) -> void:
		mu = d.mu; side = d.side; fore = d.fore; tail = d.tail; bite = d.bite
		roll = d.roll; dust = d.dust; loose = d.loose; bump = d.get("bump", 0.0)


class Wheel:
	var rl := 0.0
	var rf := 0.0
	var front := false
	var w := 0.0
	var spin := 0.0
	var load := 0.0
	var comp := 0.0
	var prev := 0.0
	var has_prev := false
	var slip := 0.0
	var slide := 0.0
	var side := 0.0
	var fore := 0.0
	var h := 0.0
	var surface := "gravel"
	var sur: Surface
	var x := 0.0
	var z := 0.0
	var grounded := true
	var share := 0.0
	var tyre := 0.0
	var full := 0.0
	var d_pre := 0.0
	var d_pow := 0.0
	var d_coast := 0.0


var legacy := false
var spec: Dictionary
var how: Dictionary
var tune := 0
var bhp := 0.0
var torque := 0.0
var ground
var a := 0.0
var wheels: Array[Wheel] = []
var k := 0.0
var c := 0.0
var sag := 0.0
var Iy := 0.0
var Ip := 0.0
var Ir := 0.0
var assist := 0.5
var edge := 0.0   # Fusion's road sense, set by the run
var h_guard := 0.0
var h_ahead := 0.75
var slide: Slide = null

var x := 0.0
var y := 0.0
var z := 0.0
var yaw := 0.0
var vx := 0.0
var vz := 0.0
var vy := 0.0
var yawRate := 0.0
var spinUp := 0.0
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
var slipAngle := 0.0
var lastAngle := 0.0
var slideRate := 0.0
var helpYaw := 0.0
var tyreYaw := 0.0
var throttle := 0.0
var boost := 0.0
var flow := 0.0
var lean := 0.0
var lastHit := 0.0

# Cached spec
var mass := 0.0
var R := 0.0
var wb := 0.0
var trk := 0.0
var cg := 0.0
var redline := 0.0
var red := 0.0
var gears := PackedFloat64Array()
var drive0 := 0.0
var drive1 := 0.0
var hand_t := 0.0
var lock := 0.0
var soak := 0.0
var drag := 0.0
var hands := 0.0
var turbo := 0.0
var lag := 0.0
var loose := 0.0
var engineBrake := 0.0
var launch_r := 0.0
var travel0 := 0.0
var curve_e := PackedFloat64Array()
var curve_t := PackedFloat64Array()
var c_pre := 0.0
var c_pow := 0.0
var c_coast := 0.0
var tyre_min := 0.0
# Cached handling
var h_grip := 0.0
var h_steer := 0.0
var h_sense := 0.0
var h_catch := 0.0
var h_spin := 0.0
var h_traction := 0.0
var h_brakes := 0.0
var h_carry := 0.0
var h_flow := 0.0
var h_slide := 0.0
var h_angle := 0.0
var h_bounce := 0.0
var h_scrape := 0.0
var h_wall := 0.0
# Body box
var box_side := 0.0
var box_front := 0.0
var box_back := 0.0

var surfs := {}
var _e := PackedFloat64Array([0.0, 0.0, 0.0])
var _spin := PackedFloat64Array([0.0, 0.0, 0.0, 0.0])


func _init(spec_: Dictionary, ground_, tune_: int = 0, how_: Dictionary = {}) -> void:
	spec = spec_
	how = how_ if not how_.is_empty() else Data.handling().rally
	tune = tune_
	bhp = spec.bhp[tune]
	ground = ground_
	mass = spec.mass; R = spec.radius; wb = spec.wheelbase; trk = spec.track; cg = spec.cg
	redline = spec.redline; red = (redline * PI) / 30.0
	gears = PackedFloat64Array(spec.gears)
	drive0 = spec.drive[0]; drive1 = spec.drive[1]
	hand_t = spec.hand; lock = spec.lock; soak = spec.soak; drag = spec.drag; hands = spec.hands
	turbo = spec.turbo; lag = spec.lag; loose = spec.loose; engineBrake = spec.engineBrake
	launch_r = spec.launch; travel0 = spec.travel[0]
	for p in spec.curve:
		curve_e.append(p[0]); curve_t.append(p[1])
	var m := 0.0
	var e := 0.2
	while e <= 1.0:
		m = maxf(m, engine(e) * e)
		e += 0.005
	torque = (bhp * 745.7) / ((m * redline * PI) / 30.0)
	h_grip = how.grip; h_steer = how.steer; h_sense = how.sense; h_catch = how["catch"]; h_spin = how.spin
	h_traction = how.traction; h_brakes = how.brakes; h_carry = how.carry
	h_flow = how.get("flow", 0.0); h_slide = how.get("slide", 0.0); h_angle = how.get("angle", 0.0)
	h_guard = how.get("guard", 0.0); h_ahead = how.get("ahead", 0.75)
	h_bounce = how.bounce; h_scrape = how.scrape; h_wall = how.wall
	var S: Dictionary = Data.surfaces()
	for n in S:
		var s := Surface.new(S[n])
		s.grip = s.mu * h_grip * (1.0 + LOOSE * loose * s.loose)
		s.drag = s.roll * (1.0 - 0.7 * loose * s.loose)
		surfs[n] = s
	tyre_min = minf(spec.tyre[0], spec.tyre[1])
	var diff: Dictionary = spec.diff
	if diff.has("centre"):
		c_pre = diff.centre.preload; c_pow = diff.centre.power; c_coast = diff.centre.coast
	var front: float = spec.front
	var bias: float = spec.bias
	a = wb * (1.0 - front)
	var b := wb * front
	var t := trk / 2.0
	for i in 4:
		var w := Wheel.new()
		w.rl = t if i % 2 == 0 else -t
		w.rf = a if i < 2 else -b
		w.front = i < 2
		w.share = drive0 if w.front else drive1
		w.tyre = spec.tyre[0 if w.front else 1]
		w.full = 1.3 * mass * G * R * (bias if w.front else 1.0 - bias) * 0.5 * 1.15 * h_grip
		var dk := "front" if w.front else "rear"
		if diff.has(dk):
			w.d_pre = diff[dk].preload; w.d_pow = diff[dk].power; w.d_coast = diff[dk].coast
		wheels.append(w)
	k = (mass / 4.0) * spec.stiff
	c = 2.0 * spec.damp * sqrt((k * mass) / 4.0)
	sag = (mass * G) / (4.0 * k)
	Iy = ((mass * pow(wb * 1.55, 2.0)) / 12.0) * 1.2 * spec.inertia
	Ip = Iy * 0.95
	Ir = mass * 0.34
	var mid := wb * (0.5 - front)
	box_side = trk / 2.0 + 0.13
	box_front = mid + wb / 2.0 + 0.62
	box_back = mid - wb / 2.0 - 0.6
	if h_slide != 0.0:
		slide = Slide.new(self)
	reset(0.0, 0.0, 0.0)


func engine(e: float) -> float:
	if e > 1.03:
		return 0.0
	if e <= curve_e[0]:
		return curve_t[0]
	var n := curve_e.size()
	for i in range(1, n):
		if e <= curve_e[i]:
			var a0 := curve_e[i - 1]
			var p := curve_t[i - 1]
			return p + ((curve_t[i] - p) * (e - a0)) / (curve_e[i] - a0)
	return curve_t[n - 1]


static func _lock(pre: float, pw: float, co: float, dw: float, T: float) -> float:
	return clampf(dw * 90.0, -1.0, 1.0) * minf(absf(dw) * 90.0, pre + absf(T) * (pw if T >= 0.0 else co))


func reset(x_: float, z_: float, yaw_: float) -> void:
	ground.sample(x_, z_)
	x = x_; z = z_; yaw = yaw_; y = ground.gh + cg
	vx = 0.0; vz = 0.0; vy = 0.0; yawRate = 0.0; spinUp = 0.0; pitch = 0.0; roll = 0.0
	pitchRate = 0.0; rollRate = 0.0; steer = 0.0; gear = 0; shift = 0.0; rpm = 900.0; vf = 0.0; vl = 0.0; speed = 0.0
	air = 0.0; landed = 0.0; slipAngle = 0.0; lastAngle = 0.0; slideRate = 0.0; helpYaw = 0.0; tyreYaw = 0.0
	lastHit = 0.0; throttle = 0.0; boost = 0.0; flow = 0.0; lean = 0.0
	for w in wheels:
		w.w = 0.0; w.has_prev = false; w.slip = 0.0; w.slide = 0.0; w.side = 0.0; w.fore = 0.0
		w.load = 0.0; w.comp = 0.0; w.h = 0.0; w.surface = "gravel"; w.sur = surfs.gravel; w.grounded = true
	if slide:
		slide.reset()


func grip_on(name: String) -> float:
	var u: Surface = surfs[name]
	return u.grip * tyre_min


func launch(x_: float, z_: float, yaw_: float, v: float) -> void:
	reset(x_, z_, yaw_)
	vx = sin(yaw_) * v; vz = cos(yaw_) * v; speed = v; vf = v
	for w in wheels:
		w.w = v / R


func drift_angle() -> float:
	return atan2(vl, vf) if speed > 3.0 else 0.0


## input: steer -1..1 (right +), gas 0..1, brake 0..1, hand 0..1
func update(st: float, gas: float, brake: float, hand: float, dt: float) -> void:
	var n := maxi(1, roundi(dt / STEP))
	landed = 0.0
	var h := dt / n
	for i in n:
		step(st, gas, brake, hand, h)


func step(ist: float, igas: float, ibrake: float, ihand: float, dt: float) -> void:
	var sy := sin(yaw)
	var cy := cos(yaw)
	vf = vx * sy + vz * cy
	vl = vx * cy - vz * sy
	speed = sqrt(vx * vx + vz * vz)

	var ask := clampf(assist * 2.0, 0.0, 2.0)
	var follow := minf(1.0, h_steer * ask) * (0.5 if ihand > 0.2 else 1.0)
	var w0 := wheels[0]
	var w1 := wheels[1]
	var w2 := wheels[2]
	var w3 := wheels[3]
	var fs := w0.sur
	var nose := atan2(vl + yawRate * a, maxf(absf(vf), 1.5))
	var rolling := clampf((vf - 2.0) / 5.0, 0.0, 1.0)
	var bend := atan((wb * fs.mu * h_grip * G) / maxf(vf * vf, 6.0))
	var limit := minf(lock, bend * (1.0 - follow) + atan(fs.side) * 1.2)
	var into := absf(nose) * (1.0 - follow) * clampf((absf(slipAngle) - 0.05) / 0.15, 0.0, 1.0) if -ist * nose > 0.0 else 0.0
	var angle := atan2(vl, vf) if speed > 3.0 else 0.0
	var change := angle - lastAngle
	change = atan2(sin(change), cos(change))
	lastAngle = angle
	slideRate += (change / dt - slideRate) * minf(1.0, dt / 0.03)
	var early := clampf(slideRate * h_sense * ask * clampf(absf(slideRate) / QUICK, GENTLE, 1.0), -0.5, 0.5) * (0.3 if ihand > 0.2 else 1.0)
	var target := clampf(-ist * (lock * (1.0 - rolling) + (limit + into) * rolling) + (nose * follow + early) * rolling, -lock, lock)
	if slide and slide.on > 0.0:
		target += (clampf(nose * 0.9 - ist * 0.12, -lock, lock) - target) * slide.on * rolling
	var rate := hands * 1.2 * dt
	steer += clampf(target - steer, -rate, rate)

	var gas := igas
	var brake := ibrake
	var reverse := false
	if brake > 0.1 and gas < 0.1 and vf < 0.8:
		reverse = true; gas = brake * 0.6; brake = 0.0
	elif gas > 0.1 and vf < -1.0:
		if speed < 5.0:
			brake = maxf(brake, gas)
		gas = 0.0
	throttle = gas

	var av := absf(vf)
	if shift > 0.0:
		shift -= dt
	elif gear < gears.size() - 1 and gas > 0.05 and absf(slipAngle) < 0.26 and av > gears[gear] * (0.67 + 0.26 * gas):
		gear += 1; shift = 0.13
	elif gear > 0 and av < gears[gear - 1] * (0.45 + 0.25 * gas):
		gear -= 1; shift = 0.09
	var ratio := (red * R) / gears[0 if reverse else gear]
	var wf := (w0.w + w1.w) / 2.0
	var wr := (w2.w + w3.w) / 2.0
	var driven := absf(wf * drive0 + wr * drive1)
	var er := (driven * ratio) / red
	var idle := 0.13 + gas * (launch_r - 0.13)
	rpm += (maxf(er, idle) * redline - rpm) * minf(1.0, dt * 22.0)
	var T := 0.0
	if shift <= 0.0:
		var e := maxf(er, idle)
		var cv := engine(e)
		boost += (gas * minf(1.0, e * 1.7) - boost) * minf(1.0, dt / lag)
		T = gas * torque * (1.0 - turbo + turbo * boost) * cv * ratio * 0.9
		T *= 1.0 - minf(1.0, h_traction * ask) * clampf((spinUp - 1.5) / 2.0, 0.0, 0.85)
		if gas < 0.2 and er > 0.18:
			T -= (1.0 - gas * 5.0) * (1.0 - 0.8 * brake) * signf(vf) * torque * engineBrake * er * ratio
	if reverse:
		T = -absf(T)
	var viscC := _lock(c_pre, c_pow, c_coast, wf - wr, T) if (drive0 != 0.0 and drive1 != 0.0 and ihand < 0.2) else 0.0

	# Suspension per corner
	var N := 0.0
	var mp := 0.0
	var mr := 0.0
	var contacts := 0
	var deep := 0.0
	var maxload := mass * G * 4.5
	for w in wheels:
		w.x = x + cy * w.rl + sy * w.rf
		w.z = z - sy * w.rl + cy * w.rf
		ground.sample(w.x, w.z)
		var gs: String = ground.gs
		if gs != w.surface:
			w.surface = gs
			w.sur = surfs[gs]
		var gh: float = ground.gh
		w.h = gh
		var bp := w.sur.bump
		if bp != 0.0:
			gh = gh + bp * soak * (VNoise.noise(w.x * 0.8, w.z * 0.8) * 2.0 - 1.0)
		var body := y - cg + w.rf * pitch + w.rl * roll
		var comp := gh + sag - body
		var v := clampf((comp - w.prev) / dt, -9.0, 9.0) if w.has_prev else 0.0
		w.prev = comp; w.has_prev = true; w.comp = comp
		var f := k * comp + c * v * (0.85 if v > 0.0 else 1.35) if comp > 0.0 else 0.0
		var past := comp - sag - travel0
		if past > -0.02:
			f += k * 14.0 * maxf(0.0, past + 0.02) + c * 3.0 * maxf(0.0, v)
		if past > deep:
			deep = past
		w.load = clampf(f, 0.0, maxload)
		w.grounded = w.load > 0.0
		if w.grounded:
			contacts += 1
		N += w.load; mp += w.load * w.rf; mr += w.load * w.rl
	if contacts == 0:
		air += dt
	else:
		if air > 0.18:
			landed = maxf(landed, minf(1.0, -vy / 5.0))
		air = 0.0
	var sf := clampf((w0.h + w1.h - w2.h - w3.h) / (2.0 * wb), -0.7, 0.7)
	var sl := clampf((w0.h + w2.h - w1.h - w3.h) / (2.0 * trk), -0.7, 0.7)

	if deep > 0.03:
		y += deep - 0.03
		for w in wheels:
			w.prev -= deep - 0.03
			w.comp = w.prev
		vy = maxf(vy, sf * vf + sl * vl)
		pitchRate *= 0.6; rollRate *= 0.6

	# Tyres
	var FF := 0.0
	var FL := 0.0
	var MZ := 0.0
	var up := 0.0
	_spin[0] = w0.w; _spin[1] = w1.w; _spin[2] = w2.w; _spin[3] = w3.w
	var N0 := (mass * G) / 4.0
	var fcd := cos(steer)
	var fsd := sin(steer)
	var bpow := pow(brake, 1.2)
	var bhelp := minf(1.0, h_brakes * ask)
	for i in 4:
		var w := wheels[i]
		var sur := w.sur
		var cd := fcd if w.front else 1.0
		var sd := fsd if w.front else 0.0
		var pf := vf - yawRate * w.rl
		var pl := vl + yawRate * w.rf
		var lf := pf * cd + pl * sd
		var ll := -pf * sd + pl * cd
		var mate := _spin[i ^ 1]
		var share := w.share
		var I := 0.9 + (0.7 if share != 0.0 else 0.0)
		var wr_ := w.w * R
		var den := maxf(maxf(absf(lf), absf(wr_)), 2.6)
		var kx := (wr_ - lf) / den
		var ky := -ll / den
		w.side += (ky - w.side) * minf(1.0, (den * dt) / sur.bite)
		var nx := kx / sur.fore
		var ny := w.side / sur.side
		var sx := sqrt(nx * nx + ny * ny)
		var mu := sur.grip * w.tyre * clampf(1.0 - 0.11 * (w.load / N0 - 1.0), 0.7, 1.1)
		var tc: float
		if sx <= 1.0:
			tc = (2.0 * sx) / (1.0 + sx * sx)
		else:
			var tt := minf(1.0, (sx - 1.0) / 5.0)
			tc = 1.0 - (1.0 - sur.tail) * tt * tt * (3.0 - 2.0 * tt)
		var per := (mu * w.load * tc) / sx if sx > 1e-6 else mu * w.load * 2.0
		var fx := per * nx
		var fy := per * ny
		w.fore = nx; w.slip = sx
		w.slide = sqrt((wr_ - lf) * (wr_ - lf) + ll * ll)
		if share != 0.0 and nx > up:
			up = nx
		var K := per / sur.fore / den
		var TA := T * share * (1.0 if w.front else 1.0 - ihand)
		var visc := _lock(w.d_pre, w.d_pow, w.d_coast, w.w - mate, TA) / 2.0 if share != 0.0 else 0.0
		var Td := TA / 2.0 - visc - (viscC if w.front else -viscC) / 2.0
		var J := I + dt * R * R * K
		w.w += (dt * (Td - fx * R)) / J
		var ease_ := 1.0 - bhelp * clampf((-nx - 1.0) / 0.7, 0.0, 1.0) if nx < -1.0 else 1.0
		var Tb := bpow * w.full * ease_ + (0.0 if w.front else ihand * hand_t) + sur.drag * w.load * R
		w.w = signf(w.w) * maxf(0.0, absf(w.w) - (dt * Tb) / J)
		w.spin += w.w * dt
		var bf := fx * cd - fy * sd
		var bl := fx * sd + fy * cd
		var dg := sur.drag * w.load * clampf(lf, -1.0, 1.0) * 0.7 if w.grounded else 0.0
		FF += bf - dg; FL += bl
		MZ += w.rf * bl - w.rl * (bf - dg)

	# Body
	var adrag := drag * speed
	spinUp = up
	if h_carry != 0.0 and speed > 5.0 and gas > 0.15 and brake == 0.0 and contacts > 0:
		var push := maxf(0.0, -(FF * vf + FL * vl) / speed) * h_carry * minf(1.0, gas * 1.4)
		FF += (push * vf) / speed
		FL += (push * vl) / speed
	if h_flow != 0.0:
		_drift(ist, ihand, gas, brake, FF, FL, fs, contacts, minf(1.0, h_flow * ask) * (1.0 - slide.on if slide else 1.0), dt)
		FF += _e[0]; FL += _e[1]; MZ += _e[2]
	var dip := 0.0
	var held := 0.0
	if slide:
		var most := minf(1.0, h_slide * ask)
		slide.step(self, ist, igas, ibrake, ihand, FF, FL, MZ, fs.grip, fs.loose, contacts, N, sf, sl, most, dt)
		FF += slide.ef; FL += slide.el; MZ += slide.em; dip = slide.edip
		held = slide.on * most
	var ax := (FF - N * sf) / mass
	var al := (FL - N * sl) / mass
	vx += (ax * sy + al * cy - (adrag * vx) / mass) * dt
	vz += (ax * cy - al * sy - (adrag * vz) / mass) * dt
	vy += (N / mass - G) * dt
	var slip := angle
	var A := absf(slip)
	var free_ := 0.0 if (ihand > 0.2 or contacts == 0) else minf(1.0, speed / 8.0)
	var spin_k := clampf((A - 0.75) / 0.5, 0.0, 1.0)
	var help1 := free_ * ask * (h_spin * 5.0 * spin_k + h_catch * 7.0 * clampf(A - 0.12 - 0.35 * absf(ist), 0.0, 1.0))
	var damp := free_ * ask * (h_spin * spin_k + h_catch * 1.2 * clampf(A * 2.0, 0.0, 1.0)) * yawRate
	slipAngle = slip
	helpYaw = signf(slip) * help1 - damp
	if held != 0.0:
		helpYaw *= 1.0 - held
	tyreYaw = MZ / Iy
	yawRate += (tyreYaw + helpYaw) * dt
	pitchRate += ((mp + FF * cg * 0.85) / Ip) * dt
	if dip != 0.0:
		pitchRate += (dip / Ip) * dt
	rollRate += ((mr + FL * cg * 0.8) / Ir) * dt
	if contacts == 0:
		pitchRate *= 1.0 - 1.2 * dt; rollRate *= 1.0 - 1.2 * dt
	if ihand > 0.5 and speed < 0.25 and contacts > 1 and sqrt(sf * sf + sl * sl) < w2.sur.mu * h_grip * 0.7:
		vx = 0.0; vz = 0.0; yawRate = 0.0
	x += vx * dt; z += vz * dt; y += vy * dt
	yaw += yawRate * dt
	pitch = clampf(pitch + pitchRate * dt, -1.0, 1.0)
	if absf(pitch) == 1.0:
		pitchRate = 0.0
	roll = clampf(roll + rollRate * dt, -1.0, 1.0)
	if absf(roll) == 1.0:
		rollRate = 0.0


## Flow handling.
func _drift(st: float, hand: float, gas: float, brake: float, FF: float, FL: float, sur: Surface, contacts: int, most: float, dt: float) -> void:
	var own := (0.78 + 0.32 * drive1 + 0.35 * clampf(bhp / mass - 0.13, 0.0, 0.25)) * (1.0 + 0.2 * sur.loose)
	var quick := clampf(hands / 5.5, 0.7, 1.2)
	var v := speed
	var m := mass
	var turn := absf(st)
	var slip := atan2(vl, vf) if v > 3.0 else 0.0
	var A := absf(slip)
	var wants := 0.0
	if v > 7.0 and vf > 0.0:
		wants = maxf(maxf(1.0 if hand > 0.2 else 0.0, clampf((turn - 0.1) / 0.25, 0.0, 1.0) * minf(1.0, gas * 3.0)), clampf((A - 0.05) / 0.1, 0.0, 1.0))
	flow += (wants - flow) * minf(1.0, dt / (0.22 if wants > flow else 0.5))
	var deep := clampf((turn - 0.25) / 0.7, 0.0, 1.0)
	var aim := signf(st) * h_angle * own * deep * (0.45 + 0.4 * gas + 0.15 * hand) * (1.0 - 0.5 * minf(1.0, brake)) * clampf((v - 6.0) / 6.0, 0.0, 1.0)
	lean += (aim - lean) * minf(1.0, (dt * quick) / 0.11)
	if v < 5.0 or contacts == 0 or A > 1.4:
		_e[0] = 0.0; _e[1] = 0.0; _e[2] = 0.0
		return
	var on := flow * most * (contacts / 4.0) * clampf((v - 5.0) / 4.0, 0.0, 1.0)
	var limit := sur.mu * h_grip * G * m
	var pull := (-FF * vl + FL * vf) / v
	var add := (clampf(pull + ((-2.0 * st) / (1.0 + turn * turn) * limit * 0.95 - pull) * (0.65 + 0.25 * turn * turn), -limit, limit) - pull) * on
	var path := (pull + add) / (m * v)
	var rate := clampf(path - 4.2 * quick * (lean - slip), -2.6, 2.6)
	var twist := clampf((rate - yawRate) * 9.0 - tyreYaw * 0.35, -14.0, 14.0) * on
	_e[0] = (-add * vl) / v
	_e[1] = (add * vf) / v
	_e[2] = twist * Iy


func contact(left: float, fwd: float, nx: float, nz: float, depth: float) -> float:
	x += nx * depth; z += nz * depth
	var m := mass
	var sy := sin(yaw)
	var cy := cos(yaw)
	var rx := left * cy + fwd * sy
	var rz := -left * sy + fwd * cy
	var pvx := vx + yawRate * rz
	var pvz := vz - yawRate * rx
	var vn := pvx * nx + pvz * nz
	if vn >= 0.0:
		return 0.0
	var rn := rz * nx - rx * nz
	var jn := (-(1.0 + h_bounce) * vn) / (1.0 / m + (rn * rn) / Iy)
	var jx := nx * jn
	var jz := nz * jn
	vx += jx / m; vz += jz / m; yawRate += (rz * jx - rx * jz) / Iy
	var tx := -nz
	var tz := nx
	var vt := (vx + yawRate * rz) * tx + (vz - yawRate * rx) * tz
	var rt := rz * tx - rx * tz
	var most := h_scrape * jn
	var jt := clampf(-vt / (1.0 / m + (rt * rt) / Iy), -most, most)
	jx = tx * jt; jz = tz * jt
	vx += jx / m; vz += jz / m; yawRate += (rz * jx - rx * jz) / Iy
	speed = sqrt(vx * vx + vz * vz)
	lastHit = -vn
	if slide:
		slide.knock(-vn)
	return -vn


func collide(cx: float, cz: float, r: float) -> float:
	var sy := sin(yaw)
	var cy := cos(yaw)
	var dx := cx - x
	var dz := cz - z
	var l := dx * cy - dz * sy
	var f := dx * sy + dz * cy
	if absf(l) > box_side + r or f > box_front + r or f < box_back - r:
		return 0.0
	var cl := clampf(l, -box_side + CORNER, box_side - CORNER)
	var cf := clampf(f, box_back + CORNER, box_front - CORNER)
	var d := sqrt((l - cl) * (l - cl) + (f - cf) * (f - cf))
	if d >= r + CORNER:
		return 0.0
	var nl: float
	var nf: float
	var depth: float
	var pl := cl
	var pf := cf
	if d > 1e-6:
		nl = (cl - l) / d; nf = (cf - f) / d; depth = r + CORNER - d
		pl = cl - nl * CORNER; pf = cf - nf * CORNER
	else:
		var side := box_side - absf(l)
		var ahead := f > (box_front + box_back) / 2.0
		var fore := box_front - f if ahead else f - box_back
		if fore < side:
			var s := 1.0 if ahead else -1.0
			nl = 0.0; nf = -s; depth = fore + r; pf = box_front if s > 0.0 else box_back
		else:
			var s := signf(l) if l != 0.0 else 1.0
			nl = -s; nf = 0.0; depth = side + r; pl = s * box_side
	return contact(pl, pf, nl * cy + nf * sy, -nl * sy + nf * cy, depth)
