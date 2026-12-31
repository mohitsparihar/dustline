extends RefCounted
## Port of Dustline's src/drift.js: the Drift mode's slide controller.
## Angles follow the wheel: positive is a slide to the right.

const VNoise = preload("res://scripts/sim/noise.gd")
const G := 9.81
const HOLD := 1.0
const COAST := 0.6
const LINK := 0.25

var _car: WeakRef
var t_deep := 0.0
var t_quick := 0.0
var t_kick := 0.0
var t_sway := 0.0
var t_push := 0.0
var t_cruise := 0.0
var t_power := 0.0
var mass := 0.0
var wheelbase := 0.0
var angle := 0.0
var min_contacts := 3
var tight := 1.0
var cruise_k := 1.0
var scrub0 := 0.75
var guard := 0.0

var mode := 0
var side := 0.0
var how := ""
var time := 0.0
var on := 0.0
var aim := 0.0
var line := 0.0
var dive := 0.0
var swing := 0.0
var links := 0
var count := 0
var idle := 0.0
var coast := 0.0
var away := 0.0
var out := 0.0
var cool := 0.0
var held := 0.0
var off := 9.0
var on2 := false
var lift := false
var liftSide := 0.0
var liftT := 0.0
var stabT := 0.0
var stab := 0.0
var brk := 0.0
var brkTop := 0.0
var brkSide := 0.0
var tapT := 0.0
var tapSide := 0.0
var since := 9.0
var wSide := 0.0
var wHeld := 0.0
var flick := 0.0
var flickT := 0.0
var calm := 0.0
var fresh := false
var mu := 0.0
var loose := 0.0
var gasS := 0.0
var wheel := 0.0
var commit := 0.0

# Output of step(): extra force forward and left, extra turning force, extra pitch moment.
var ef := 0.0
var el := 0.0
var em := 0.0
var edip := 0.0


static func line_for(s: float) -> float:
	return 0.15 + (1.86 * s) / (1.0 + s * s) if s >= 0.0 else maxf(-0.3, 0.15 + 0.9 * s)


static func wheel_for(l: float) -> float:
	if l < 0.15:
		return clampf((l - 0.15) / 0.9, -0.5, 0.0)
	var y := clampf((l - 0.15) / 0.93, 0.0, 0.999)
	return (1.0 - sqrt(1.0 - y * y)) / maxf(y, 1e-6)


func _init(c) -> void:
	_car = weakref(c)
	var spec: Dictionary = c.spec
	var bhp: float = c.bhp
	mass = spec.mass
	wheelbase = spec.wheelbase
	angle = c.how.angle
	min_contacts = 2 if c.how.get("flow", 0.0) != 0.0 else 3
	tight = c.how.get("tight", 1.0); cruise_k = c.how.get("cruise", 1.0); scrub0 = c.how.get("scrub", 0.75); guard = c.how.get("guard", 0.0)
	var rear: float = spec.drive[1]
	var punch := clampf((bhp / mass - 0.09) / 0.2, 0.0, 1.0)
	var heft := clampf((mass - 1000.0) / 1000.0, -0.4, 1.0)
	t_deep = 0.62 + 0.36 * rear + 0.2 * punch - 0.12 * heft
	t_quick = clampf(0.55 + spec.hands / 11.0 - 0.25 * (spec.inertia - 1.0) - 0.12 * heft, 0.7, 1.25)
	t_kick = 0.75 + 0.5 * rear * (0.5 + 0.5 * punch)
	t_sway = 0.55 + 0.35 * (1.0 - clampf(spec.damp, 0.3, 0.8))
	t_push = 1.6 + 2.2 * punch
	t_cruise = 17.0 + 7.0 * punch
	t_power = 8.0 + 3.0 * punch if rear >= 0.5 else 0.0
	reset()


func reset() -> void:
	mode = 0; side = 0.0; how = ""; time = 0.0; on = 0.0; aim = 0.0; line = 0.0; dive = 0.0; swing = 0.0; links = 0; count = 0
	idle = 0.0; coast = 0.0; away = 0.0; out = 0.0; cool = 0.0; held = 0.0; off = 9.0; on2 = false; lift = false; liftSide = 0.0; liftT = 0.0; stabT = 0.0; stab = 0.0
	brk = 0.0; brkTop = 0.0; brkSide = 0.0; tapT = 0.0; tapSide = 0.0; since = 9.0; wSide = 0.0; wHeld = 0.0; flick = 0.0; flickT = 0.0; calm = 0.0; fresh = false
	mu = 0.0; loose = 0.0; gasS = 0.0; wheel = 0.0; commit = 0.0


func eager() -> float:
	if mode != 0 or cool > 0.0:
		return 0.0
	var v: float = _car.get_ref().speed
	if tapT > 0.0:
		return tapSide
	if brk > 0.0 and brk < 0.4 and v > 11.0:
		return 2.0
	if liftT > 0.0:
		return liftSide
	if lift and off < 0.6 and v > 15.0:
		return liftSide if liftSide != 0.0 else 2.0
	if flickT > 0.0 and flick != 0.0 and v > 14.0:
		return -flick
	return 0.0


func label() -> String:
	if mode != 1:
		return ""
	if dive > 0.3:
		return "Diving in"
	if swing > 0.0:
		return "Linked"
	return how if time < 1.4 else "Holding"


func knock(v: float) -> void:
	if v > 3.0 and mode != 0:
		mode = 0; on = 0.0; cool = 0.8; dive = 0.0
		forget()


func forget() -> void:
	lift = false
	liftT = 0.0; stabT = 0.0; tapT = 0.0; flickT = 0.0; flick = 0.0; stab = 0.0; commit = 0.0


func start(h: String, s: float, slip: float, pull: float) -> void:
	forget()
	mode = 1; side = s; how = h; time = 0.0; idle = 0.0; coast = 0.0; away = 0.0; swing = 0.0; links = 0
	aim = slip; line = clampf(pull, -1.0, 1.0); brk = 0.0
	count += 1


func end() -> void:
	mode = 2; out = 0.0; cool = 0.6; held = 0.0
	forget()


func watch(st: float, g: float, b: float, v: float, dt: float) -> float:
	var a := absf(st)
	var rs := signf(st) if a > 0.4 else 0.0
	cool -= dt; liftT -= dt; stabT -= dt; tapT -= dt; flickT -= dt
	since = 0.0 if b > 0.25 else since + dt
	if not on2 and g > 0.55:
		on2 = true
		if lift and off > 0.2 and off < 0.6:
			liftT = 0.35
		elif off > 0.6 and since > 2.0 and a > 0.5:
			stabT = 0.9
		lift = false; off = 0.0
	elif on2 and g < 0.25:
		on2 = false; lift = held > 0.8; liftSide = rs; held = 0.0; off = 0.0
	if on2:
		held += dt
	else:
		off += dt
		if lift and liftSide == 0.0 and a > 0.5 and off < 0.3:
			liftSide = rs
	if b > 0.25:
		lift = false
	if b > 0.3:
		if brk == 0.0:
			brkSide = 0.0; brkTop = 0.0
		brk += dt
		brkTop = maxf(brkTop, b)
		if a > 0.55:
			brkSide = rs
	elif brk != 0.0 and b < 0.15:
		if brk > 0.1 and brk < 0.4 and brkSide != 0.0 and brkTop > 0.6:
			tapT = 0.45; tapSide = brkSide
		brk = 0.0
	if a < 0.25:
		calm += dt
	if rs != 0.0 and rs == wSide:
		if a > 0.45:
			wHeld += dt
		if fresh and wHeld > 0.3 and wHeld < 0.8:
			flick = rs; flickT = 0.45
		elif wHeld >= 0.8:
			flick = 0.0
	elif rs != 0.0:
		fresh = calm > 0.8; wSide = rs; wHeld = 0.0; calm = 0.0
	elif a < 0.25 and calm > 0.3:
		wSide = 0.0; wHeld = 0.0
	return rs


func enter(st: float, g: float, hand: float, rs: float, slip: float, pull: float, contacts: int, v: float, vf: float, dt: float) -> void:
	var a := absf(st)
	if contacts < min_contacts or vf < 7.0:
		commit = 0.0
		return
	if hand > 0.5 and a > 0.2:
		start("Handbrake", signf(st), slip, pull)
		return
	if cool > 0.0 or rs == 0.0:
		commit = maxf(0.0, commit - dt)
		return
	var h := ""
	if g > 0.75 and a > 0.55 and v > 11.0 and ((tapT > 0.0 and tapSide == rs) or (brk > 0.08 and brk < 0.45 and brkTop > 0.5)):
		h = "Brake tap"
	elif g > 0.75 and a > 0.7 and flickT > 0.0 and flick == -rs and v > 14.0:
		h = "Flick"
	elif g > 0.8 and a > 0.65 and liftT > 0.0 and liftSide == rs and v > 15.0:
		h = "Lift-off"
	elif t_power != 0.0 and g > 0.9 and a > 0.5 and stabT > 0.0 and loose > 0.4 and v < t_power + 16.0 * loose and v > 8.0:
		stab += dt
		if stab > 0.5:
			h = "Power slide"
	if h != "":
		commit += dt
		if commit > 0.1:
			start(h, rs, slip, pull)
	else:
		commit = maxf(0.0, commit - dt * 0.5)


func keep(st: float, g: float, b: float, hand: float, contacts: int, v: float, dt: float) -> void:
	var s := st * side
	var braking := b > 0.25
	var pulling := hand > 0.5
	time += dt
	swing = maxf(0.0, swing - dt)
	if g < 0.15 and not braking and not pulling:
		coast += dt * (1.8 if s < -0.35 else 1.0)
	else:
		coast = maxf(0.0, coast - dt * 2.0)
	if s > 0.15 or braking or pulling:
		idle = 0.0
	else:
		idle += dt
	if s < -0.55:
		away += dt
	else:
		away = maxf(0.0, away - dt * 2.0)
	if away > LINK and (g > 0.4 or pulling) and contacts >= 2 and swing <= 0.3:
		side = -side; away = 0.0; idle = 0.0; coast = 0.0; swing = 0.9; links += 1
		return
	if (braking and away > LINK * 1.5) or coast > COAST or idle > HOLD or v < 5.5:
		end()


func step(c, st: float, g: float, br: float, hand: float, FF: float, FL: float, MZ: float, mu_: float, loose_: float, contacts: int, N: float, sf: float, sl: float, most: float, dt: float) -> void:
	ef = 0.0; el = 0.0; em = 0.0; edip = 0.0
	var m := mass
	var v: float = c.speed
	var vf: float = c.vf
	var vl: float = c.vl
	if mu == 0.0:
		mu = mu_; loose = loose_
	mu += (mu_ - mu) * minf(1.0, dt * 6.0)
	loose += (loose_ - loose) * minf(1.0, dt * 5.0)
	var slip := atan2(vl, vf) if v > 3.0 else 0.0
	var A := absf(slip)
	var lim := mu * G
	var pull := (-FF * vl + FL * vf) / v if v > 1.0 else 0.0
	var along := (FF * vf + FL * vl) / v if v > 1.0 else 0.0
	var rs := watch(st, g, br, v, dt)
	gasS += (g - gasS) * minf(1.0, dt * 8.0)
	wheel += (st - wheel) * minf(1.0, dt * 14.0)
	if most <= 0.0:
		if mode != 0:
			mode = 0; on = 0.0
		return
	if mode == 1:
		keep(st, g, br, hand, contacts, v, dt)
	else:
		if mode == 2:
			out += dt
			if (A < 0.06 and out > 0.2) or out > 1.3 or v < 4.0:
				mode = 0
		enter(st, g, hand, rs, slip, -pull / (m * lim), contacts, v, vf, dt)
	var want := 1.0 if mode != 0 else 0.0
	on += clampf(want - on, -dt * 3.0, dt * 7.0)
	dive += clampf((br if mode == 1 else 0.0) - dive, -dt * 4.0, dt * 5.0)
	if on <= 0.0 or v < 4.0 or contacts < 2 or A > 1.5:
		return

	var q := t_quick
	var top := minf(angle * t_deep * (1.0 + 0.18 * loose), 0.95)
	var gas := gasS
	var aim_ := 0.0
	var line_ := 0.0
	var acc := 0.0
	var k := 3.4 * q
	var fast := 1.8 * q
	var gain := 10.0
	if mode == 1:
		var s := wheel * side
		var inn := clampf(s, 0.0, 1.0)
		var outw := clampf(-s * 2.2, 0.0, 1.0)
		var sf1 := lerpf(0.62, 1.0, inn) if s >= 0.0 else lerpf(0.62, 0.38, outw)
		var gf := 1.0 - 0.4 * t_kick * (1.0 - gas)
		var mag := top * sf1 * gf
		mag = lerpf(mag, maxf(mag, top * maxf(sf1, 0.72) * 1.1), br) + 0.12 * hand
		mag *= 1.0 - 0.45 * clampf((idle - HOLD * 0.5) / (HOLD * 0.5), 0.0, 1.0)
		mag *= 1.0 - 0.3 * clampf(coast / COAST, 0.0, 1.0)
		mag *= 1.0 + (VNoise.noise(c.x * 0.09, c.z * 0.09) - 0.5) * (0.1 + 0.14 * loose) * (1.3 - t_sway * 0.5)
		aim_ = side * minf(mag, 1.0) * clampf((v - 5.0) / 5.0, 0.0, 1.0)
		var lf := line_for(s) * (tight if s > 0.0 else 1.0) - 0.06 * (gas - 0.5) * t_kick
		lf = lerpf(lf, maxf(lf, 0.55) + 0.5, br) + 0.05 * hand
		line_ = side * lf
		if swing > 0.0:
			line_ *= clampf((slip * side) / 0.3 + 0.35, 0.0, 1.0)
		var lean: float = c.edge * guard
		if lean != 0.0:
			line_ = clampf(line_ + lean, -1.35, 1.35)
		var cruise := t_cruise * clampf(sqrt(mu / 1.3), 0.65, 1.05) * lerpf(1.15, 0.85, inn) * lerpf(0.7, 1.0, gas) * cruise_k
		var scrub := clampf((inn - scrub0) / 0.25, 0.0, 1.0) * clampf((v - 11.0) / 8.0, 0.0, 1.0)
		var drive := clampf((cruise - v) * 0.45 + 0.4, -3.5, t_push) - 1.5 * clampf(A - 0.45, 0.0, 0.5) - 2.0 * scrub - 2.5 * absf(lean)
		acc = lerpf(lerpf(-2.6, drive, minf(1.0, gas * 1.3)), -5.5 * clampf(mu / 1.2, 0.5, 1.1), br) - 2.5 * hand
		k = 4.6 * q * (1.25 if time < 0.5 else 1.0)
		fast = 2.7 * q * (1.15 if time < 0.5 else 1.0)
		gain = 13.0 * t_sway
	else:
		line_ = wheel * 0.9
		acc = lerpf(lerpf(-1.2, clampf(along / m, 0.0, 4.0), gas), -7.0 * mu, br)
	aim += (aim_ - aim) * minf(1.0, dt * ((7.0 if mode == 1 else 5.0) * q))
	line += (line_ - line) * minf(1.0, dt * (6.0 if br > 0.2 else 5.0))
	var ground := clampf(N / (m * G), 0.0, 1.0) * (contacts / 4.0)
	var w := on * most * ground
	var turn := v * (1.35 + 0.5 * br)
	var lat := clampf(line * lim, -turn, turn)
	var hill := (N * (sf * vf + sl * vl)) / v / m
	var hillL := (N * (-sf * vl + sl * vf)) / v / m
	var share := 0.95 if mode == 1 else 0.75
	var dL := ((-lat + hillL * 0.6) * m - pull) * share * w
	var dA := ((acc + hill * 0.6) * m - along) * share * w
	var path := (pull + dL - hillL * m) / (m * maxf(v, 4.0))
	var rate := clampf(path - clampf((aim - slip) * k, -fast, fast), -3.4, 3.4)
	var Iy: float = c.Iy
	var twist := (clampf((rate - c.yawRate) * gain, -16.0, 16.0) - (MZ / Iy) * (0.7 if mode == 1 else 0.9)) * w
	ef = (dA * vf - dL * vl) / v
	el = (dA * vl + dL * vf) / v
	em = twist * Iy
	edip = -dive * 0.024 * c.k * wheelbase * wheelbase * w


## How the automatic driver handles a slide. Fills u = [steer, gas, brake, hand].
func guide(speed: float, err: float, look: float, bend: float, room: float, u: PackedFloat64Array) -> void:
	var v := maxf(speed, 4.0)
	var need := ((-2.0 * sin(err)) / look) * v * v / (mu * G)
	var rel := need * side
	var b := -bend * side
	u[0] = 0.0; u[1] = 0.0; u[2] = 0.0; u[3] = 0.0
	if absf(b) < 0.01 and absf(rel) < 0.5:
		return
	if rel < -0.3 and b < -0.012:
		u[0] = -side * 0.8; u[1] = 0.8
		return
	if rel < -0.3:
		u[0] = -side * 0.5
		return
	if rel > 1.15 and v > 9.0:
		u[0] = side; u[2] = 0.8
		return
	u[0] = wheel_for(rel) * side
	u[1] = 0.9 if room > 0.0 else 0.45


func calm_input(u: PackedFloat64Array) -> void:
	var a := absf(u[0])
	var rs := signf(u[0])
	if a > 0.45 and u[1] > 0.55 and ((tapT > -0.05 and tapSide == rs) or (brk > 0.0 and brk < 0.5) or (flickT > -0.05 and flick == -rs) or (liftT > -0.05 and liftSide == rs) or lift or (stabT > -0.05 and a > 0.7) or (not on2 and off > 0.25 and a > 0.7)):
		u[0] = rs * 0.45
