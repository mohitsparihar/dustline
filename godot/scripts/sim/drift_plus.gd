extends "res://scripts/sim/drift.gd"
## Drift controller for the enhanced car. Entry rules and guidance are unchanged; the held slide
## answers to weight transfer, swings with momentum and lets a little more of the tyres through.

var aim_v := 0.0
var breathe := 0.0
var zeta := 0.75


func _init(c) -> void:
	super(c)
	zeta = clampf(0.55 + 0.35 * float(c.spec.damp), 0.65, 0.82)


func reset() -> void:
	super()
	aim_v = 0.0; breathe = 0.0


func start(h: String, s: float, slip: float, pull: float) -> void:
	super(h, s, slip, pull)
	aim_v = 0.0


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
		aim_v = 0.0
		return

	var q := t_quick
	var nose: float = c.transfer
	var kick: float = c.shift_kick
	var lean_s: float = c.sway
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
		# Weight thrown forward on entry swings the tail wider; a settled, squatting car holds a touch less.
		var entry := clampf(1.0 - time / 1.2, 0.0, 1.0)
		mag *= 1.0 + (0.04 + 0.05 * entry) * maxf(kick, 0.0) + 0.03 * clampf(nose, -1.0, 1.0) + (0.05 if guard > 0.0 else 0.025)
		# The tail breathes a little through a long slide.
		breathe += (VNoise.noise(time * 1.7, count * 3.1) - 0.5 - breathe) * minf(1.0, dt * 6.0)
		mag *= 1.0 + breathe * (0.06 + 0.08 * loose)
		aim_ = side * minf(mag, 1.0) * clampf((v - 5.0) / 5.0, 0.0, 1.0)
		var lf := line_for(s) * (tight if s > 0.0 else 1.0) - 0.08 * (gas - 0.5) * t_kick + 0.01 * t_kick
		lf *= 1.0 + 0.06 * clampf(nose, 0.0, 1.0) * (1.0 - br)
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
		var throw := 1.0 + 0.15 * maxf(kick, 0.0) * entry
		k = 4.6 * q * (1.25 if time < 0.5 else 1.0) * throw
		fast = 2.7 * q * (1.15 if time < 0.5 else 1.0) * throw
		# Looser hold near the target lets the tyres be felt; firmer far from it keeps control.
		var err := clampf(absf(aim_ - slip) / 0.3, 0.0, 1.0)
		gain = 13.0 * t_sway * (0.92 + 0.18 * err)
	else:
		line_ = wheel * 0.9
		# Gather the car up smoothly, easing off as it comes straight.
		k = 3.4 * q * (0.85 + 0.3 * clampf(A / 0.4, 0.0, 1.0))
		acc = lerpf(lerpf(-1.2, clampf(along / m, 0.0, 4.0), gas), -7.0 * mu, br)
	if mode == 1:
		# Sprung target angle: carries momentum across a link and settles with a little overshoot.
		var om := 9.5 * q
		aim_v += ((aim_ - aim) * om * om - aim_v * 2.0 * zeta * om) * dt
		aim += aim_v * dt
	else:
		aim_v = 0.0
		aim += (aim_ - aim) * minf(1.0, dt * 5.0 * q)
	# The line follows once the body has leaned onto the outside wheels.
	var set_ := clampf(0.5 + lean_s * side * 1.5, 0.0, 1.0) if mode == 1 else 1.0
	line += (line_ - line) * minf(1.0, dt * (6.0 if br > 0.2 else 5.0 + 0.6 * set_))
	var ground := clampf(N / (m * G) * 1.1, 0.0, 1.0) * minf(1.0, (contacts + 0.5) / 4.0)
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
	edip = -dive * 0.03 * c.k * wheelbase * wheelbase * w
