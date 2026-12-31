extends "res://scripts/sim/vehicle.gd"
## Enhanced handling. Same interface, units and axes as vehicle.gd (yaw 0 faces +Z, positive yaw turns LEFT).
## Adds load-matched springs, digressive dampers, progressive bump stops, anti-roll bars, a fuller tyre model,
## weight transfer that shapes the balance, steadier slides, and collisions and landings the body feels.

const SlidePlus = preload("res://scripts/sim/drift_plus.gd")

# Per-car character. Missing cars fall back to values worked out from their spec.
# bar: anti-roll stiffness [front, rear] as a share of the spring rate.
# bite: how much weight on the nose sharpens the front and frees the rear.
# kick: extra rotation from a sudden shift of weight (lift-off, flick).
# hold: slip angle (rad) beyond which Rally's help starts calming a growing slide.
# berm: how well the car digs into loose ground when sliding.
# grip: trim that keeps cornering grip near the faithful car's.
const CARS := {
	"titli": {"bar": [0.14, 0.16], "bite": 0.01, "kick": 0.6, "hold": 0.20, "berm": 0.8, "grip": 1.035},
	"nawab": {"bar": [0.2, 0.2], "bite": 0.08, "kick": 1.3, "hold": 0.26, "berm": 1.0, "grip": 1.03},
	"pahadi": {"bar": [0.16, 0.16], "bite": 0.02, "kick": 0.7, "hold": 0.24, "berm": 1.3, "grip": 1.03},
	"raftaar": {"bar": [0.08, 0.18], "bite": 0.02, "kick": 0.7, "hold": 0.20, "berm": 0.7, "grip": 1.02},
	"garuda": {"bar": [0.14, 0.16], "bite": 0.02, "kick": 1.2, "hold": 0.30, "berm": 1.3, "grip": 1.01},
	"mayur": {"bar": [0.16, 0.14], "bite": 0.07, "kick": 1.0, "hold": 0.30, "berm": 1.0, "grip": 1.02},
	"cheetal": {"bar": [0.2, 0.1], "bite": 0.08, "kick": 1.2, "hold": 0.32, "berm": 0.9, "grip": 1.01},
	"gajraj": {"bar": [0.22, 0.2], "bite": 0.045, "kick": 0.8, "hold": 0.22, "berm": 1.2, "grip": 1.04},
}

const SENS := 0.14        # grip lost per unit of extra load (faithful: 0.11)
const SENS_TRIM := 1.008  # makes up for the stronger load sensitivity
const CURVE_N := 160
const CURVE_S := 20.0     # table steps per unit of slip, up to 8


class Tyre:
	var curve := PackedFloat64Array()   # force per unit slip
	var iside := 0.0
	var ifore := 0.0
	var ibite := 0.0
	var berm := 0.0
	var grip := 0.0
	var drag := 0.0


class Strut extends Wheel:
	var t: Tyre
	var rest := 0.0      # static load, N
	var kk := 0.0        # spring rate
	var cc := 0.0        # damping
	var tl := 0.0        # load the tyre feels (spikes filtered)
	var vel := 0.0       # compression speed, m/s
	var stop := 0.0      # 0..1 how deep into the bump stop
	var gnow := 0.0      # grip, eased across surface changes
	var dnow := 0.0
	var bal := 1.0
	var inertia := 0.9
	var bump := 0.0      # ground roughness under the wheel, m


var plus := true

# ---- Read-only state for drawing, effects and the camera ----
var acc_f := 0.0        # forward acceleration from the tyres, m/s2 (smoothed)
var acc_l := 0.0        # leftward acceleration, m/s2
var acc_u := 0.0        # upward acceleration beyond gravity, m/s2
var acc_along := 0.0    # acceleration along the direction of travel, m/s2
var load_f := 0.5       # share of the weight on the front axle
var load_l := 0.5       # share on the left wheels
var transfer := 0.0     # -1..1, weight shifted to the nose (+) or the tail (-)
var shift_kick := 0.0   # -1..1, the sudden part of that shift
var sway := 0.0         # -1..1, weight shifted to the left (+) or right (-)
var load_total := 1.0   # total load over static weight
var contacts := 4
var rough := 0.0        # 0..1 how hard the suspension is working
var impact := 0.0       # 0..1 recent landing or bump-stop hit, fades out
var bottom := 0.0       # 0..1 deepest bump-stop engagement now
var brake_in := 0.0
var hand_in := 0.0
var steer_in := 0.0
var sliding := 0.0      # 0..1 how far into a slide the car is
var hit_v := 0.0        # strongest hit this tick, m/s
var hit_side := 0.0     # -1..1 side that was hit: +1 right, -1 left
var hit_fore := 0.0     # -1..1 end that was hit: +1 nose, -1 tail
var hit_x := 0.0        # where it happened
var hit_z := 0.0
var scrape := 0.0       # sliding speed along whatever the car touches this tick, m/s
var shifts := 0         # counts gear changes

# ---- setup ----
var _w: Array[Strut] = []
var _tyres := {}
var _ready := false
var _front := 0.5
var _barf := 0.0
var _barr := 0.0
var _bite := 0.0
var _kick := 0.0
var _hold := 0.25
var _calm := 0.0
var _sustain := 0.0
var _inv_m := 0.0
var _inv_w := 0.0
var _inv_q := 0.0
var _maxload := 0.0
var _arm_p := 0.0
var _arm_r := 0.0
var _cap_r := 0.0
var _stop0 := 0.0
var _own := 1.0
var _quick := 1.0
var _awd := false
var _top := 0
var _settle := 0.0
var _slow := 0.0
var _lean_v := 0.0
var _knock := 0.0
var _keep := 0.0
var _keep_s := 0.0
var _hand_t := 9.0
var _sl: SlidePlus = null
var _raw_f := 0.0
var _raw_l := 0.0
var _raw_u := 0.0
var _raw_a := 0.0
var _rough := 0.0


func _init(spec_: Dictionary, ground_, tune_: int = 0, how_: Dictionary = {}) -> void:
	super(spec_, ground_, tune_, how_)
	_front = spec.front
	var rear_drive := drive1
	_sustain = 0.035 * drive1
	var P: Dictionary = CARS.get(spec.get("id", ""), {"bar": [0.18, 0.14], "bite": 0.03 + 0.03 * rear_drive, "kick": 1.0, "hold": 0.22 + 0.08 * rear_drive, "berm": 0.8 + 0.5 * loose, "grip": 1.0})
	var trim: float = P.grip * SENS_TRIM
	_bite = P.bite * (0.5 if h_catch != 0.0 else 1.0); _kick = P.kick; _hold = P.hold
	_inv_m = 1.0 / mass; _inv_w = 1.0 / (mass * G); _inv_q = 4.0 * _inv_w
	_maxload = mass * G * 4.5
	_awd = drive0 != 0.0 and drive1 != 0.0
	_top = gears.size() - 1
	_arm_p = cg * 0.88
	_arm_r = cg * 0.8
	_cap_r = mass * G * trk * 0.42
	_stop0 = travel0 * 0.55
	_own = (0.78 + 0.32 * drive1 + 0.35 * clampf(bhp / mass - 0.13, 0.0, 0.25))
	_quick = clampf(hands / 5.5, 0.7, 1.2)
	# Rally-style help only where the mode offers some and has no slide controller of its own.
	_calm = 0.0 if (h_flow != 0.0 or h_catch != 0.0) else minf(1.0, h_spin / 0.6)

	for n in surfs:
		var s: Surface = surfs[n]
		var t := Tyre.new()
		t.iside = 1.0 / s.side; t.ifore = 1.0 / s.fore; t.ibite = 1.0 / s.bite
		t.grip = s.grip * lerpf(trim, 1.0 + (trim - 1.0) * 0.6, minf(1.0, s.loose * 1.6)); t.drag = s.drag
		t.berm = s.loose * P.berm
		# Tarmac lets go sooner after the peak; loose ground keeps a broad, forgiving shoulder.
		var width := 1.7 + 2.2 * s.loose
		var drop := (1.0 - s.tail) * (1.12 - 0.2 * s.loose)
		t.curve.resize(CURVE_N + 2)
		for i in CURVE_N + 2:
			var sx := i / CURVE_S
			var per := 2.0 / (1.0 + sx * sx)
			if sx > 1.0:
				var u := (sx - 1.0) / width
				var u2 := u * u
				per = (1.0 - drop * u2 / (1.0 + u2)) / sx
			t.curve[i] = per
		_tyres[n] = t

	var old := wheels.duplicate()
	wheels.clear()
	for i in 4:
		var o: Wheel = old[i]
		var w := Strut.new()
		w.rl = o.rl; w.rf = o.rf; w.front = o.front; w.share = o.share; w.tyre = o.tyre; w.full = o.full
		w.d_pre = o.d_pre; w.d_pow = o.d_pow; w.d_coast = o.d_coast
		var part := _front if w.front else 1.0 - _front
		w.rest = mass * G * part * 0.5
		# Each axle's springs carry its own share of the weight, so the car sits level.
		var sc := lerpf(1.0, part * 2.0, 0.5)
		w.kk = k * sc
		w.cc = c * sqrt(sc * part * 2.0)
		w.inertia = 0.9 + (0.7 if w.share != 0.0 else 0.0)
		_w.append(w)
		wheels.append(w)
	_barf = P.bar[0] * _w[0].kk
	_barr = P.bar[1] * _w[2].kk
	if slide:
		_sl = SlidePlus.new(self)
		slide = _sl
	_ready = true
	reset(0.0, 0.0, 0.0)


func reset(x_: float, z_: float, yaw_: float) -> void:
	super(x_, z_, yaw_)
	if not _ready:
		return
	acc_f = 0.0; acc_l = 0.0; acc_u = 0.0; acc_along = 0.0
	_raw_f = 0.0; _raw_l = 0.0; _raw_u = 0.0; _raw_a = 0.0
	load_f = _front; load_l = 0.5; transfer = 0.0; shift_kick = 0.0; sway = 0.0; load_total = 1.0
	contacts = 4; rough = 0.0; impact = 0.0; bottom = 0.0; _rough = 0.0
	brake_in = 0.0; hand_in = 0.0; steer_in = 0.0; sliding = 0.0
	hit_v = 0.0; hit_side = 0.0; hit_fore = 0.0; scrape = 0.0; hit_x = x_; hit_z = z_
	_settle = 0.0; _slow = 0.0; _lean_v = 0.0; _knock = 0.0; _keep = 0.0; _keep_s = 0.0; _hand_t = 9.0
	var t: Tyre = _tyres.gravel
	for w in _w:
		w.t = t; w.tl = w.rest; w.vel = 0.0; w.stop = 0.0; w.gnow = 0.0; w.dnow = t.drag; w.bal = 1.0; w.bump = 0.0


## Fusion's road sense while gripping, called by run.gd: notes when the car is about to run off the road.
func sense_road(track) -> void:
	_keep = 0.0
	if speed < 8.0 or vf < 4.0:
		return
	track.nearest(x + vx * 0.6, z + vz * 0.6, track.hint, 24)
	var over: float = absf(track.qleft) - (track.w - 0.5)
	if over <= 0.0 or over > 5.0:
		return
	var i: int = track.qi
	# Only while travelling roughly along the road.
	if (vx * track.sa[i] + vz * track.ca[i]) / speed < 0.6:
		return
	_keep = signf(track.qleft) * minf(1.0, over / 2.5)


## Suspension travel of wheel i, 0..1: 0 fully extended, 0.5 at rest, 1 fully compressed.
func travel_of(i: int) -> float:
	return clampf(0.5 + (_w[i].comp - sag) / (2.0 * travel0), 0.0, 1.0)


func update(st: float, gas: float, brake: float, hand: float, dt: float) -> void:
	var n := maxi(1, roundi(dt / STEP))
	landed = 0.0; hit_v = 0.0; scrape = 0.0
	steer_in = st; hand_in = hand
	var h := dt / n
	_raw_f = 0.0; _raw_l = 0.0; _raw_u = 0.0; _raw_a = 0.0
	for i in n:
		step(st, gas, brake, hand, h)
	var q := 1.0 / n
	var f := 1.0 - exp(-dt / 0.05)
	acc_f += (_raw_f * q - acc_f) * f
	acc_l += (_raw_l * q - acc_l) * f
	acc_u += (_raw_u * q - acc_u) * f
	acc_along += (_raw_a * q - acc_along) * f
	rough += (minf(1.0, _rough) - rough) * (1.0 - exp(-dt / (0.04 if _rough > rough else 0.25)))
	impact = maxf(0.0, impact - dt * 1.8)
	var A := absf(slipAngle)
	var want := clampf((A - 0.1) / 0.3, 0.0, 1.0) * clampf((speed - 4.0) / 5.0, 0.0, 1.0)
	sliding += (want - sliding) * (1.0 - exp(-dt / 0.12))


func step(ist: float, igas: float, ibrake: float, ihand: float, dt: float) -> void:
	var sy := sin(yaw)
	var cy := cos(yaw)
	vf = vx * sy + vz * cy
	vl = vx * cy - vz * sy
	speed = sqrt(vx * vx + vz * vz)

	var ask := clampf(assist * 2.0, 0.0, 2.0)
	var pulling := ihand > 0.2
	var follow := minf(1.0, h_steer * ask) * (0.5 if pulling else 1.0)
	var w0 := _w[0]
	var w1 := _w[1]
	var w2 := _w[2]
	var w3 := _w[3]
	var fs := w0.sur
	var nose := atan2(vl + yawRate * a, maxf(absf(vf), 1.5))
	var rolling := clampf((vf - 2.0) / 5.0, 0.0, 1.0)
	var bend := atan((wb * fs.mu * h_grip * G) / maxf(vf * vf, 6.0))
	var limit := minf(lock, bend * (1.0 - follow) + atan(fs.side) * 1.2)
	var into := absf(nose) * (1.0 - follow) * clampf((absf(slipAngle) - 0.05) / 0.15, 0.0, 1.0) if -ist * nose > 0.0 else 0.0
	var angle := atan2(vl, vf) if speed > 3.0 else 0.0
	var change := angle - lastAngle
	if change > PI: change -= TAU
	elif change < -PI: change += TAU
	lastAngle = angle
	slideRate += (change / dt - slideRate) * minf(1.0, dt / 0.03)
	var early := clampf(slideRate * h_sense * ask * clampf(absf(slideRate) / QUICK, GENTLE, 1.0), -0.5, 0.5) * (0.3 if pulling else 1.0)
	var target := clampf(-ist * (lock * (1.0 - rolling) + (limit + into) * rolling) + (nose * follow + early) * rolling, -lock, lock)
	if _sl and _sl.on > 0.0:
		target += (clampf(nose * 0.9 - ist * 0.12, -lock, lock) - target) * _sl.on * rolling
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
	brake_in = brake

	var av := absf(vf)
	if shift > 0.0:
		shift -= dt
	elif gear < _top and gas > 0.05 and absf(slipAngle) < 0.26 and av > gears[gear] * (0.67 + 0.26 * gas):
		gear += 1; shift = 0.13; shifts += 1
	elif gear > 0 and av < gears[gear - 1] * (0.45 + 0.25 * gas):
		gear -= 1; shift = 0.09
	var ratio := (red * R) / gears[0 if reverse else gear]
	var wf := (w0.w + w1.w) * 0.5
	var wr := (w2.w + w3.w) * 0.5
	var driven := absf(wf * drive0 + wr * drive1)
	var er := (driven * ratio) / red
	var idle := 0.13 + gas * (launch_r - 0.13)
	var e := maxf(er, idle)
	rpm += (e * redline - rpm) * minf(1.0, dt * 22.0)
	var T := 0.0
	if shift <= 0.0:
		var cv := engine(e)
		boost += (gas * minf(1.0, e * 1.7) - boost) * minf(1.0, dt / lag)
		T = gas * torque * (1.0 - turbo + turbo * boost) * cv * ratio * 0.9
		if spinUp > 1.5:
			T *= 1.0 - minf(1.0, h_traction * ask) * clampf((spinUp - 1.5) / 2.0, 0.0, 0.85)
		if gas < 0.2 and er > 0.18:
			T -= (1.0 - gas * 5.0) * (1.0 - 0.8 * brake) * signf(vf) * torque * engineBrake * er * ratio
	if reverse:
		T = -absf(T)
	var viscC := _lock(c_pre, c_pow, c_coast, wf - wr, T) if (_awd and ihand < 0.2) else 0.0

	# ---- Suspension ----
	var deep := 0.0
	var shake := 0.0
	var most_stop := 0.0
	var idt := 1.0 / dt
	var settle_k := 1.0 + 1.2 * _settle
	var base := y - cg - sag
	for w in _w:
		w.x = x + cy * w.rl + sy * w.rf
		w.z = z - sy * w.rl + cy * w.rf
		ground.sample(w.x, w.z)
		var gs: String = ground.gs
		if gs != w.surface:
			w.surface = gs
			w.sur = surfs[gs]
			w.t = _tyres[gs]
		var gh: float = ground.gh
		w.h = gh
		var bp := w.sur.bump
		if bp != 0.0:
			w.bump = bp * soak * (VNoise.noise(w.x * 0.8, w.z * 0.8) * 2.0 - 1.0)
			gh += w.bump
		else:
			w.bump = 0.0
		var comp := gh - (base + w.rf * pitch + w.rl * roll)
		var v := clampf((comp - w.prev) * idt, -9.0, 9.0) if w.has_prev else 0.0
		w.prev = comp; w.has_prev = true; w.comp = comp
		w.vel = v
		var d := comp - sag
		var f := w.rest + w.kk * d
		w.stop = 0.0
		if f > 0.0:
			# Digressive damper: firm for slow body motion, giving way to sharp bumps.
			var dv := v if absf(v) < 0.6 else signf(v) * (0.6 + (absf(v) - 0.6) * 0.6)
			f += w.cc * dv * (0.9 if v > 0.0 else 1.35) * settle_k
			if d > _stop0:
				# Progressive bump stop, then a hard one at the end of travel.
				var s := (d - _stop0) / (travel0 - _stop0)
				w.stop = minf(1.0, s)
				f += w.kk * travel0 * 0.35 * s * s + w.cc * 1.2 * s * maxf(0.0, v)
				var past := d - travel0
				if past > -0.02:
					f += k * 14.0 * maxf(0.0, past + 0.02) + c * 3.0 * maxf(0.0, v)
				if past > deep:
					deep = past
				if w.stop > most_stop:
					most_stop = w.stop
			shake += absf(v)
		else:
			f = 0.0
		w.load = f
	# Anti-roll bars move load across each axle.
	if w0.load > 0.0 and w1.load > 0.0:
		var b := clampf((w0.comp - w1.comp) * _barf, -w0.load, w1.load)
		w0.load += b; w1.load -= b
	if w2.load > 0.0 and w3.load > 0.0:
		var b := clampf((w2.comp - w3.comp) * _barr, -w2.load, w3.load)
		w2.load += b; w3.load -= b
	var N := 0.0
	var mp := 0.0
	var mr := 0.0
	var on := 0
	for w in _w:
		var f := clampf(w.load, 0.0, _maxload)
		w.load = f
		w.grounded = f > 0.0
		if f > 0.0:
			on += 1
			N += f; mp += f * w.rf; mr += f * w.rl
			# The tyre's own give takes the edge off load spikes.
			w.tl += (minf(f, w.rest * 3.2) - w.tl) * 0.45
		else:
			w.tl = 0.0
	bottom = most_stop
	_rough = shake * 0.35
	var sf := clampf((w0.h + w1.h - w2.h - w3.h) / (2.0 * wb), -0.7, 0.7)
	var sl := clampf((w0.h + w2.h - w1.h - w3.h) / (2.0 * trk), -0.7, 0.7)
	var closing := sf * vf + sl * vl - vy
	if on == 0:
		air += dt
	else:
		if air > 0.18:
			landed = maxf(landed, minf(1.0, maxf(-vy, closing * 0.8) / 5.0))
		if air > 0.1:
			var hitk := clampf(closing / 6.0, 0.0, 1.0)
			_settle = maxf(_settle, hitk)
			impact = maxf(impact, hitk)
		air = 0.0
	contacts = on
	if _settle > 0.0:
		_settle = maxf(0.0, _settle - dt * 1.6)
	if most_stop > 0.6 and closing > 2.0:
		impact = maxf(impact, minf(1.0, (closing - 2.0) / 5.0) * most_stop)

	if deep > 0.03:
		y += deep - 0.03
		for w in _w:
			w.prev -= deep - 0.03
			w.comp = w.prev
		vy = maxf(vy, sf * vf + sl * vl)
		pitchRate *= 0.6; rollRate *= 0.6

	# ---- Weight transfer ----
	var lt := N * _inv_w
	load_total += (lt - load_total) * 0.08
	if lt > 0.3:
		var iN := 1.0 / N
		load_f += ((w0.load + w1.load) * iN - load_f) * 0.06
		load_l += ((w0.load + w2.load) * iN - load_l) * 0.06
	else:
		load_f += (_front - load_f) * 0.03
		load_l += (0.5 - load_l) * 0.03
	transfer = clampf((load_f - _front) * 3.6, -1.0, 1.0)
	sway = clampf((load_l - 0.5) * 2.5, -1.0, 1.0)
	_slow += (transfer - _slow) * (dt / 0.45)
	shift_kick = clampf((transfer - _slow) * 2.6 * _kick, -1.0, 1.0)

	# Weight on the nose: the front bites and the rear comes free. Weight on the tail plants the rear.
	var A := absf(angle)
	var moving := clampf((vf - 5.0) / 6.0, 0.0, 1.0)
	var shift_w := (minf(transfer, 0.4) * 0.5 + shift_kick * 1.0) * moving
	if shift_w > 0.0:
		shift_w *= (1.0 - clampf((A - _hold * 0.7) / 0.2, 0.0, 1.0)) * (1.0 - 0.6 * minf(1.0, brake * 2.5))   # never feeds a slide that is already big
	else:
		shift_w = 0.0 if shift_w < 0.0 and drive1 > 0.5 else shift_w * 0.25
	var bf_ := 1.0 + _bite * shift_w
	var br_ := 1.0 - _bite * 1.3 * shift_w
	# Once sliding on the power, the driven rear tyres give up a little side grip, which sustains the slide.
	if drive1 > 0.0 and A > 0.15 and gas > 0.3:
		br_ -= _sustain * clampf((A - 0.15) / 0.15, 0.0, 1.0) * (1.0 - clampf((A - 0.6) / 0.25, 0.0, 1.0)) * gas
	w0.bal = bf_; w1.bal = bf_; w2.bal = br_; w3.bal = br_

	# ---- Tyres ----
	var FF := 0.0
	var FL := 0.0
	var MZ := 0.0
	var up := 0.0
	_spin[0] = w0.w; _spin[1] = w1.w; _spin[2] = w2.w; _spin[3] = w3.w
	var fcd := cos(steer)
	var fsd := sin(steer)
	var bpow := pow(brake, 1.2) if brake > 0.0 else 0.0
	var bhelp := minf(1.0, h_brakes * ask)
	var Tf := T * drive0
	var Tr := T * drive1 * (1.0 - ihand)
	var Th := ihand * hand_t
	var RR := dt * R * R
	# Brake help also moves braking effort forward as the rear goes light.
	var ebb := bhelp * clampf(transfer, 0.0, 1.0)
	var bF := bpow * (1.0 + 0.04 * ebb)
	var bR := bpow * (1.0 - 0.25 * ebb)
	var ease_g := minf(1.0, (speed + 2.0) * dt / 0.6)
	for i in 4:
		var w := _w[i]
		var t := w.t
		var front := w.front
		var cd := fcd if front else 1.0
		var sd := fsd if front else 0.0
		var pf := vf - yawRate * w.rl
		var pl := vl + yawRate * w.rf
		var lf := pf * cd + pl * sd
		var ll := pl * cd - pf * sd
		var wr_ := w.w * R
		var den := maxf(maxf(absf(lf), absf(wr_)), 2.6)
		var iden := 1.0 / den
		var ld := w.tl
		var q := ld * _inv_q - 1.0
		if w.gnow == 0.0:
			w.gnow = t.grip; w.dnow = t.drag
		elif w.gnow != t.grip:
			w.gnow += (t.grip - w.gnow) * ease_g
			w.dnow += (t.drag - w.dnow) * ease_g
			if absf(w.gnow - t.grip) < 0.002:
				w.gnow = t.grip; w.dnow = t.drag
		# A loaded tyre takes a little longer to build force and peaks at a little more slip.
		var qc := clampf(q, -0.8, 1.5)
		w.side += (-ll * iden - w.side) * minf(1.0, den * dt * t.ibite * (1.0 - 0.15 * qc))
		var nx := (wr_ - lf) * iden * t.ifore
		var ny := w.side * t.iside * (1.0 - 0.08 * qc)
		var sx := sqrt(nx * nx + ny * ny)
		var mu := w.gnow * w.tyre * w.bal * clampf(1.0 - SENS * q, 0.7, 1.12)
		if w.stop > 0.5:
			mu *= 1.0 - 0.08 * (w.stop - 0.5)
		var cap := mu * ld
		var per: float
		if sx < 8.0:
			var fi := sx * CURVE_S
			var j := int(fi)
			per = t.curve[j] + (t.curve[j + 1] - t.curve[j]) * (fi - j)
		else:
			per = t.curve[CURVE_N] * 8.0 / sx
		per *= cap
		var fx := per * nx
		var fy := per * ny
		# Loose ground piles up against a sliding tyre.
		if t.berm > 0.0 and sx > 1.0:
			var dig := minf(1.0, (sx - 1.0) * 0.4) * t.berm * (0.06 if front else 0.045) * ld
			fy += dig * (ny / sx)
		w.fore = nx; w.slip = sx
		w.slide = sqrt((wr_ - lf) * (wr_ - lf) + ll * ll)
		var TA := Tf if front else Tr
		var Td := TA * 0.5 - (viscC if front else -viscC) * 0.5
		if w.share != 0.0:
			if nx > up:
				up = nx
			Td -= _lock(w.d_pre, w.d_pow, w.d_coast, w.w - _spin[i ^ 1], TA) * 0.5
		var J := w.inertia + RR * per * t.ifore * iden
		var nw := w.w + (dt * (Td - fx * R)) / J
		var Tb := w.dnow * ld * R
		if bpow > 0.0:
			Tb += (bF if front else bR) * w.full * (1.0 - bhelp * clampf((-nx - 1.0) / 0.7, 0.0, 1.0) if nx < -1.0 else 1.0)
		if not front:
			Tb += Th
		var cut := (dt * Tb) / J
		w.w = maxf(0.0, nw - cut) if nw > 0.0 else minf(0.0, nw + cut)
		w.spin += w.w * dt
		if ld > 0.0:
			var bf := fx * cd - fy * sd - w.dnow * ld * clampf(lf, -1.0, 1.0) * 0.7
			var bl := fx * sd + fy * cd
			FF += bf; FL += bl
			MZ += w.rf * bl - w.rl * bf

	# ---- Body ----
	var adrag := drag * speed
	spinUp = up
	if h_carry != 0.0 and speed > 5.0 and gas > 0.15 and brake == 0.0 and on > 0:
		var push := maxf(0.0, -(FF * vf + FL * vl) / speed) * h_carry * minf(1.0, gas * 1.4)
		FF += (push * vf) / speed
		FL += (push * vl) / speed
	if _keep != 0.0 or _keep_s != 0.0:
		# A light nudge back toward the road, across the direction of travel.
		var goal := _keep if (not pulling and (_sl == null or (_sl.mode == 0 and _sl.cool < 0.2))) else 0.0
		_keep_s += (goal - _keep_s) * minf(1.0, dt * 5.0)
		if absf(_keep_s) < 1e-3 and goal == 0.0:
			_keep_s = 0.0
		elif on > 1 and speed > 6.0:
			var nudge := -_keep_s * 0.14 * fs.mu * h_grip * G * mass * minf(1.0, h_flow * ask)
			FF -= nudge * vl / speed
			FL += nudge * vf / speed
	if h_flow != 0.0:
		_drift(ist, ihand, gas, brake, FF, FL, fs, on, minf(1.0, h_flow * ask) * (1.0 - _sl.on if _sl else 1.0), dt)
		FF += _e[0]; FL += _e[1]; MZ += _e[2]
	var dip := 0.0
	var held := 0.0
	if _sl:
		var most := minf(1.0, h_slide * ask)
		_sl.step(self, ist, igas, ibrake, ihand, FF, FL, MZ, fs.grip, fs.loose, on, N, sf, sl, most, dt)
		FF += _sl.ef; FL += _sl.el; MZ += _sl.em; dip = _sl.edip
		held = _sl.on * most
	var ax := (FF - N * sf) * _inv_m
	var al := (FL - N * sl) * _inv_m
	vx += (ax * sy + al * cy - adrag * vx * _inv_m) * dt
	vz += (ax * cy - al * sy - adrag * vz * _inv_m) * dt
	var au := N * _inv_m - G
	vy += au * dt
	_raw_f += FF * _inv_m; _raw_l += FL * _inv_m; _raw_u += au
	if speed > 2.0:
		_raw_a += (FF * vf + FL * vl) / speed * _inv_m

	var free_ := 0.0 if (pulling or on == 0) else minf(1.0, speed / 8.0)
	var spin_k := clampf((A - 0.75) / 0.5, 0.0, 1.0)
	var help1 := free_ * ask * (h_spin * 5.0 * spin_k + h_catch * 7.0 * clampf(A - 0.12 - 0.35 * absf(ist), 0.0, 1.0))
	var damp := free_ * ask * (h_spin * spin_k + h_catch * 1.2 * clampf(A * 2.0, 0.0, 1.0)) * yawRate
	slipAngle = angle
	helpYaw = signf(angle) * help1 - damp
	_hand_t = 0.0 if pulling else _hand_t + dt
	if _calm > 0.0 and free_ > 0.0 and A > _hold and vf > 0.0:
		# Calm a slide that is running away, and leave a steady one alone.
		var grow := slideRate * signf(angle)
		var zone := clampf((A - _hold) / 0.3, 0.0, 1.0) * clampf((_hand_t - 0.15) / 0.5, 0.0, 1.0)
		var g := _calm * minf(ask, 1.5) * free_ * zone
		helpYaw += signf(angle) * g * (clampf(grow - 0.2, 0.0, 3.0) * 2.0 + clampf(A - 0.62, 0.0, 0.5) * 5.0)
	if held != 0.0:
		helpYaw *= 1.0 - held
	if _knock > 0.0:
		_knock = maxf(0.0, _knock - dt * 2.0)
		if on > 0:
			helpYaw -= yawRate * 1.5 * _knock * minf(1.0, ask) * (1.0 if h_spin > 0.0 else 0.0)
	tyreYaw = MZ / Iy
	yawRate += (tyreYaw + helpYaw) * dt

	# Weight transfer along the car; across it, capped so hard assisted turns stay on four wheels.
	var mroll := clampf(FL * _arm_r, -_cap_r, _cap_r)
	pitchRate += ((mp + FF * _arm_p + dip) / Ip) * dt
	rollRate += ((mr + mroll) / Ir) * dt
	if on == 0:
		# In the air the nose eases toward the flight path; gas lifts it a touch, brake drops it.
		var aim := clampf(vy / maxf(speed, 8.0) * 0.5, -0.25, 0.25) + 0.06 * gas - 0.08 * brake
		pitchRate += ((aim - pitch) * 2.5 - pitchRate * 1.6) * dt
		rollRate += ((clampf(sl, -0.3, 0.3) - roll) * 2.5 - rollRate * 1.8) * dt
		yawRate *= 1.0 - 0.4 * dt
	else:
		var lean_r := roll - sl
		if absf(lean_r) > 0.16:
			rollRate -= ((lean_r - signf(lean_r) * 0.16) * 120.0 + rollRate * 6.0) * dt
		if _settle > 0.0:
			pitchRate -= pitchRate * 3.0 * _settle * dt
			rollRate -= rollRate * 3.0 * _settle * dt
	if ihand > 0.5 and speed < 0.25 and on > 1 and sqrt(sf * sf + sl * sl) < w2.sur.mu * h_grip * 0.7:
		vx = 0.0; vz = 0.0; yawRate = 0.0
	x += vx * dt; z += vz * dt; y += vy * dt
	yaw += yawRate * dt
	pitch = clampf(pitch + pitchRate * dt, -1.0, 1.0)
	if absf(pitch) == 1.0:
		pitchRate = 0.0
	roll = clampf(roll + rollRate * dt, -1.0, 1.0)
	if absf(roll) == 1.0:
		rollRate = 0.0


## Flow handling, with a sprung slide angle and a line that answers to weight transfer.
func _drift(st: float, hand: float, gas: float, brake: float, FF: float, FL: float, sur: Surface, on_: int, most: float, dt: float) -> void:
	var own := _own * (1.0 + 0.2 * sur.loose)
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
	var aim := signf(st) * h_angle * own * deep * (0.45 + 0.4 * gas + 0.15 * hand) * (1.0 - 0.35 * minf(1.0, brake)) * clampf((v - 6.0) / 6.0, 0.0, 1.0)
	# A sudden shift forward swings the tail out a little further.
	var kick := maxf(0.0, shift_kick)
	var nose_w := clampf(maxf(transfer, 0.0) * 1.2 + kick * 0.6, 0.0, 1.0)
	aim *= 1.0 + 0.08 * kick + 0.08 * maxf(0.0, transfer)
	# Sprung target: the tail carries momentum through a change of direction and settles with a hint of overshoot.
	var om := 11.5 * _quick
	_lean_v += ((aim - lean) * om * om - _lean_v * 2.0 * 0.78 * om) * dt
	lean += _lean_v * dt
	if v < 5.0 or on_ == 0 or A > 1.4:
		_e[0] = 0.0; _e[1] = 0.0; _e[2] = 0.0
		return
	var on := flow * most * minf(1.0, (on_ + 0.5) / 4.0) * clampf((v - 5.0) / 4.0, 0.0, 1.0)
	var limit := sur.mu * h_grip * G * m
	var pull := (-FF * vl + FL * vf) / v
	# Nose-heavy tightens the line; squatting under power opens it very slightly.
	var bendk := 1.0 + 0.12 * nose_w
	var ask := (-2.0 * st) / (1.0 + turn * turn) * limit * 0.95 * bendk
	var add := (clampf(pull + (ask - pull) * (0.67 + 0.25 * turn * turn), -limit * (1.0 + 0.08 * nose_w), limit * (1.0 + 0.08 * nose_w)) - pull) * on
	var path := (pull + add) / (m * v)
	var rate := clampf(path - 4.2 * _quick * (lean - slip), -2.6, 2.6)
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
	var vn := (vx + yawRate * rz) * nx + (vz - yawRate * rx) * nz
	if vn >= 0.0:
		return 0.0
	var hit := -vn
	var rn := rz * nx - rx * nz
	# Bodywork gives in a hard hit, so it bounces back less than a light knock.
	var bounce := h_bounce * lerpf(1.15, 0.6, clampf((hit - 2.0) / 12.0, 0.0, 1.0))
	var jn := ((1.0 + bounce) * hit) / (1.0 / m + (rn * rn) / Iy)
	var jx := nx * jn
	var jz := nz * jn
	var yr0 := yawRate
	vx += jx / m; vz += jz / m; yawRate += (rz * jx - rx * jz) / Iy
	var tx := -nz
	var tz := nx
	var vt := (vx + yawRate * rz) * tx + (vz - yawRate * rx) * tz
	var rt := rz * tx - rx * tz
	# A glancing blow slides along; a square one bites.
	var glance := clampf(absf(vt) / (absf(vt) + hit + 0.01), 0.0, 1.0)
	var most := h_scrape * lerpf(1.1, 0.8, glance) * jn
	var jt := clampf(-vt / (1.0 / m + (rt * rt) / Iy), -most, most)
	var fx := tx * jt
	var fz := tz * jt
	vx += fx / m; vz += fz / m; yawRate += (rz * fx - rx * fz) / Iy
	# Keep an off-centre hit from whirling the car round.
	var dyr := yawRate - yr0
	var cap := 3.2 if h_spin > 0.0 else 4.5
	if absf(dyr) > cap * 0.5:
		var over := absf(dyr) - cap * 0.5
		yawRate = yr0 + signf(dyr) * (cap * 0.5 + over / (1.0 + over / (cap * 0.5)))
	speed = sqrt(vx * vx + vz * vz)
	lastHit = hit
	scrape = maxf(scrape, absf(vt))
	# The push, in the car's frame.
	var pf := ((jx + fx) * sy + (jz + fz) * cy) / m
	var pl := ((jx + fx) * cy - (jz + fz) * sy) / m
	if hit >= hit_v:
		hit_v = hit
		var nl := nx * cy - nz * sy
		var nf := nx * sy + nz * cy
		var mid := (box_front + box_back) * 0.5
		var half := (box_front - box_back) * 0.5
		hit_side = clampf(-(0.6 * -nl + 0.4 * left / box_side) * 1.25, -1.0, 1.0)
		hit_fore = clampf((0.6 * -nf + 0.4 * (fwd - mid) / half) * 1.25, -1.0, 1.0)
		hit_x = x + rx; hit_z = z + rz
	if hit > 1.5:
		# The body rocks on its springs, away from the push.
		pitchRate = clampf(pitchRate + clampf(pf, -10.0, 10.0) * 0.05, -2.0, 2.0)
		rollRate = clampf(rollRate + clampf(pl, -10.0, 10.0) * 0.08, -2.5, 2.5)
		_knock = maxf(_knock, minf(1.0, hit / 8.0))
	if slide:
		slide.knock(hit)
	return hit
