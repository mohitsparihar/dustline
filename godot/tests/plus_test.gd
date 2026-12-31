extends SceneTree
## Enhanced handling (vehicle_plus.gd) and visible motion (body_motion.gd).
## godot --headless -s res://tests/plus_test.gd

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Track = preload("res://scripts/sim/track.gd")
const Run = preload("res://scripts/sim/run.gd")
const Keys = preload("res://scripts/sim/keys.gd")
const Saves = preload("res://scripts/saves.gd")
const Controls = preload("res://scripts/controls.gd")
const CarModel = preload("res://scripts/car_model.gd")
const Chase = preload("res://scripts/chase.gd")
const Scen = preload("res://tests/scenarios.gd")
const H := 1.0 / 60.0
const RECT := {"hand": Rect2(650, 100, 84, 70), "brake": Rect2(648, 210, 86, 164), "gas": Rect2(742, 171, 96, 203)}
const MODES := ["fusion", "drift", "flow", "arcade", "rally", "pro"]

var fails := 0
var passes := 0
var done := false
var started := false
var tracks := {}


func ok(c: bool, what: String) -> void:
	if c: passes += 1
	else: fails += 1
	print(("PASS " if c else "FAIL ") + what)


func stage(id: String) -> Dictionary:
	for s in Data.stages():
		if s.id == id: return s
	return {}


func track(id: String):
	if not tracks.has(id):
		tracks[id] = Track.load_stage(stage(id))
	tracks[id].hint = 0
	return tracks[id]


func thumbs(o := {}):
	var s := Saves.defaults()
	s.merge(o, true)
	var c = Controls.new(s)
	c.fake_tilt = 0.0
	return c


func put(c, p: String, at: float) -> void:
	var r: Rect2 = RECT[p]
	var q := Vector2(r.get_center().x, r.end.y - r.size.y * at)
	if c.fingers.has(1): c.pedal_move(1, q, RECT)
	else: c.pedal_down(1, q, RECT)


## The stand-in phone player from tests/easy_test.gd, stopping after o.dist metres.
func easy_run(id: String, mode: String, ci: int, o: Dictionary, plus: bool) -> Dictionary:
	var way: String = o.get("way", "arrows")
	var auto: bool = o.get("autoGas", true)
	var late := int(o.get("late", 18))
	var shaky: float = o.get("shaky", 0.25)
	var care: float = o.get("care", 0.6)
	var limit := int(o.get("limit", 420)) * 60
	var I = thumbs({"steerBy": way, "autoGas": auto, "steerHelp": 6})
	var T = track(id)
	var c = Sim.vehicle(mode, ci, T, 0, plus)
	c.assist = 0.5
	var r = Run.new(T, c, Sim.surfaces(mode)).begin()
	var seen := []
	var rooms := []
	var rnd := 7919
	var wob := 0.0
	var held := 0.0
	var since := 0
	var pull := 0.0
	var rest := 0.0
	var off := 0
	var sl := 0
	var n := 0
	var stop_s: float = T.start + o.get("dist", 1e9)
	var grip: float = c.grip_on(T.stage.surface)
	while r.state != "done" and r.tick <= limit and r.s < stop_s:
		n += 1
		if r.d > T.w: off += 1
		if absf(c.drift_angle()) > 0.2 and c.speed > 6: sl += 1
		T.nearest(c.x, c.z, T.hint)
		var s0: float = T.qs
		var v := maxf(3.0, c.speed)
		var p: int = T.idx(s0 + 5 + v * 0.6)
		var A := atan2(c.vl, c.vf) if v > 4 else 0.0
		seen.append(Track.wrapa(atan2(T.x[p] - c.x, T.z[p] - c.z) - c.yaw - A * 0.8) - c.yawRate * 0.1)
		if seen.size() > 60: seen.pop_front()
		if n % 30 == 0:
			rnd = (rnd * 48271) % 2147483647
			wob = (rnd / 2147483647.0 * 2 - 1) * shaky
		var e: float = -seen[maxi(0, seen.size() - 1 - late)] + wob * 0.15
		rest -= H
		if o.get("slide", false) and pull <= 0 and rest <= 0 and v > 11 and absf(A) < 0.15:
			if absf(T.k[T.idx(s0 + 6 + v * 0.35)]) > 1 / 45.0:
				pull = 0.3; rest = 3; put(I, "hand", 0.5)
		if pull > 0:
			pull -= H
			if pull <= 0: I.up(1)
		if not auto and pull <= 0:
			var in_slide: bool = c.slide != null and c.slide.mode == 1
			var lim := 60.0
			for d in range(0, 170, 4):
				lim = minf(lim, sqrt((grip * 9.81 * care) / maxf(absf(T.k[T.idx(s0 + d)]), 1e-4) + 9 * maxf(0, d - v * late / 60)))
			rooms.append(lim - v)
			if rooms.size() > 60: rooms.pop_front()
			var room: float = rooms[maxi(0, rooms.size() - 1 - late)]
			if n % 9 == 0:
				if room > (-4 if in_slide else 0): put(I, "gas", 0.75)
				elif room < -2: put(I, "brake", 0.6)
				else: I.up(1)
		since += 1
		if since > 6:
			since = 0
			if way == "arrows": held = signf(e) if absf(e) > (0.03 if held != 0 else 0.07) else 0.0
			else: held = clampf(e * 2.2 + wob * 0.4, -1, 1)
		I.x = 0.0 if o.get("idle", false) else (-held if o.get("wrong", false) else held)
		I.drift = c.slide != null; I.at = r; I.road = Keys.lean(T, c)
		var u: PackedFloat64Array = I.read(H)
		r.step(u[0], u[1], u[2], u[3])
	I.at = null
	return {"t": r.t, "off": off / 60.0, "resets": r.resets, "sliding": float(sl) / n, "done": r.s >= minf(T.finish, stop_s), "points": r.drift.total}


func rig(mode: String, ci: int, v := 0.0, plus := true, surf := "tarmac", height := Callable()):
	var c = Sim.vehicle(mode, ci, Sim.Ground.new(surf, height), 0, plus)
	c.assist = 0.5
	c.launch(0, 0, 0, v)
	return c


func go(c, sec: float, st := 0.0, gas := 0.0, brake := 0.0, hand := 0.0, m = null) -> void:
	for i in roundi(sec * 60.0):
		c.update(st, gas, brake, hand, H)
		if m: m.pose(c, H)


func cruise(c, sec: float, st: float, v: float, m = null) -> void:
	for i in roundi(sec * 60.0):
		c.update(st, clampf((v - c.speed) * 0.6 + 0.12, 0.0, 1.0), 0, 0, H)
		if m: m.pose(c, H)


func sane(c) -> bool:
	for v in [c.x, c.y, c.z, c.yaw, c.vx, c.vy, c.vz, c.yawRate, c.pitch, c.roll, c.rpm]:
		if not is_finite(v): return false
	return c.speed < 120.0 and absf(c.pitch) < 0.9 and absf(c.roll) < 0.9


func model(ci: int, plus := true):
	var m = CarModel.new().build(ci, 0)
	m.enhanced = plus
	return m


func _process(_d: float) -> bool:
	if not started:
		started = true
		_run()
	if not done:
		printerr("FAILED: the test aborted before finishing")
		quit(1)
	return true


func _run() -> void:
	var t0 := Time.get_ticks_msec()
	t_interface()
	t_all_drive()
	t_distinct()
	t_transfer()
	t_motion()
	t_impacts()
	t_pace()
	t_control()
	t_cost()
	print("%d passed, %d failed (%.0f s)" % [passes, fails, (Time.get_ticks_msec() - t0) / 1000.0])
	done = true
	quit(1 if fails else 0)


func t_interface() -> void:
	var g = Sim.Ground.new()
	var a = Sim.vehicle("rally", 0, g)
	var b = Sim.vehicle("rally", 0, g, 0, true)
	var same := true
	var have := {}
	for p in b.get_property_list(): have[p.name] = true
	for p in a.get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE and not have.has(p.name): same = false
	for f in a.get_script().get_script_method_list():
		if not b.has_method(f.name): same = false
	ok(same and b.plus == true and a.get("plus") == null and b.wheels.size() == 4, "enhanced car keeps the faithful car's interface")
	ok(Sim.vehicle("legacy", 0, g, 0, true).legacy, "legacy ignores plus")
	var m = CarModel.new()
	ok(m.enhanced == false, "enhanced motion is off by default")
	m.chassis.free(); m.body.free(); m.free()


func t_all_drive() -> void:
	var bad := []
	for mode in MODES:
		for ci in 8:
			var c = rig(mode, ci, 0.0, true, "tarmac" if ci % 2 == 0 else "gravel")
			go(c, 2.5, 0, 1)
			var v1: float = c.speed
			go(c, 1.0, 0.6, 0.7)
			var turned: float = c.yaw
			go(c, 0.3, -0.8, 0.5, 0, 1)
			go(c, 0.8, -0.6, 0.8)
			var v2: float = c.speed
			go(c, 0.6, 0, 0, 1)
			if not (sane(c) and v1 > 4.0 and turned < -0.1 and c.speed < v2):
				bad.append("%s/%d" % [mode, ci])
	ok(bad.is_empty(), "all 8 cars drive, turn and brake in all 6 modes %s" % [bad])
	bad = []
	for mode in ["drift", "fusion"]:
		for ci in 8:
			for how in ["Handbrake", "Brake tap", "Lift-off", "Flick"]:
				var E: Array = Scen.ENTRIES[how]
				var c = rig(mode, ci, E[0])
				for s in E[1]:
					go(c, s[0], s[1][0], s[1][1], s[1][2], s[1][3])
				if c.slide.mode != 1 or c.slide.how != how: bad.append("%s/%d/%s" % [mode, ci, how])
	ok(bad.is_empty(), "every drift entry works %s" % [bad])
	var c = rig("fusion", 4, 20)
	go(c, 0.3, 1, 1, 0, 1); go(c, 4, 0.7, 1)
	ok(c.slide.mode == 1 and absf(c.drift_angle()) > 0.3, "a Fusion slide holds (%.0f deg)" % rad_to_deg(absf(c.drift_angle())))
	go(c, 3, 0, 0)
	ok(c.slide.mode == 0 and absf(c.drift_angle()) < 0.08, "and straightens when let go")


func t_distinct() -> void:
	var sig := []
	for ci in 8:
		var c = rig("rally", ci)
		go(c, 4, 0, 1)
		var v4: float = c.speed
		c = rig("rally", ci, 18)
		var m = model(ci)
		cruise(c, 1.5, 0.7, 18, m)
		var yr: float = absf(c.yawRate)
		var lean: float = absf(m.wroll)
		m.free()
		c = rig("rally", ci, 20, true, "gravel")
		go(c, 2.0, 1.0, 0.8)
		var sl: float = absf(c.drift_angle())
		c = rig("fusion", ci, 20)
		go(c, 0.3, 1, 1, 0, 1); go(c, 1.5, 0.7, 1)
		sig.append([v4 / 2.0, yr / 0.04, lean / 0.01, sl / 0.08, absf(c.drift_angle()) / 0.04])
	var least := 1e9
	for i in 8:
		for j in range(i + 1, 8):
			var d := 0.0
			for k in sig[i].size(): d += pow(sig[i][k] - sig[j][k], 2)
			least = minf(least, sqrt(d))
	ok(least > 1.0, "all eight cars stay distinct (closest pair %.2f apart)" % least)


## Heading gained in the second after a change of pedal mid-corner.
func _turned(mode: String, ci: int, gas: float, brake: float, plus: bool) -> float:
	var c = rig(mode, ci, 18, plus)
	cruise(c, 1.4, 0.5, 18)
	var y0: float = c.yaw
	go(c, 0.8, 0.5, gas, brake)
	return absf(c.yaw - y0)


func t_transfer() -> void:
	var good := true
	var worst := 1.0
	for ci in 8:
		var c = rig("rally", ci, 25)
		go(c, 0.5, 0, 0.2)
		var rest: float = c.load_f
		go(c, 0.5, 0, 0, 1)
		worst = minf(worst, c.load_f - rest)
		good = good and c.load_f > rest + 0.1 and c.transfer > 0.3 and c.pitch < -0.01
		c = rig("rally", ci, 20)
		cruise(c, 1.0, -0.7, 20)   # turning left loads the right
		good = good and c.load_l < 0.4 and c.sway < -0.2 and c.roll > 0.01
		c = rig("rally", ci, 5)
		go(c, 0.6, 0, 1)
		good = good and c.transfer < -0.1
	ok(good, "weight moves forward under braking (at least +%.0f%%), outward in bends, back under power" % (worst * 100))
	# The same car with the transfer effect switched off.
	var gain := 0.0
	for ci in [1, 5, 6]:
		var r := []
		for on in [false, true]:
			var c = rig("rally", ci, 18)
			if not on: c._bite = 0.0
			cruise(c, 1.4, 0.6, 18)
			var y0: float = c.yaw
			go(c, 0.7, 0.6, 0, 0.3)
			r.append(absf(c.yaw - y0))
		gain += r[1] / r[0] / 3.0
	ok(gain > 1.01, "weight on the nose tightens the line in Rally (x%.3f)" % gain)
	var f := _turned("fusion", 4, 0, 0.4, true) / _turned("fusion", 4, 0, 0.4, false)
	ok(f > 1.01, "trail braking turns in harder in Fusion (x%.3f)" % f)


func t_motion() -> void:
	var good := true
	var planted := true
	var line := ""
	for ci in 8:
		var m = model(ci)
		var c = rig("rally", ci, 20)
		go(c, 0.3, 0, 0.3, 0, 0, m)
		cruise(c, 0.8, -0.8, 20, m)
		var roll: float = m.wroll
		for i in 4:
			var p: Vector3 = m.transform * m.chassis.transform * m.wheels[i].position
			planted = planted and absf(p.y - c.R) < 0.02
			planted = planted and m.motion.travel[i] < m.motion.up_max * 1.2 and m.motion.travel[i] > -m.motion.down_max * 1.2
		c = rig("rally", ci, 28); m.pose(c, 0.0)
		go(c, 0.3, 0, 0.3, 0, 0, m); go(c, 0.4, 0, 0, 1, 0, m)
		var dive: float = m.wpitch
		c = rig("rally", ci, 3); m.pose(c, 0.0)
		go(c, 0.3, 0, 0, 0, 0, m); go(c, 0.4, 0, 1, 0, 0, m)
		var squat: float = m.wpitch
		c = rig("rally", ci, 0); m.pose(c, 0.0)
		go(c, 0.2, 0, 0, 0, 0, m)
		m.land(0.8)
		var low := 0.0
		for i in 20:
			go(c, H, 0, 0, 0, 0, m); low = minf(low, m.heave)
		go(c, 2.0, 0, 0, 0, 0, m)
		var settled: bool = absf(m.heave) < 0.01 and absf(m.wpitch) < 0.01
		m.bump(10.0, 1.0)
		var rock := 0.0
		for i in 20:
			go(c, H, 0, 0, 0, 0, m); rock = maxf(rock, m.wroll)
		go(c, 2.0, 0, 0, 0, 0, m)
		settled = settled and absf(m.wroll) < 0.01
		var one: bool = roll > 0.04 and roll < 0.25 and dive < -0.03 and squat > 0.015 and low < -0.03 and rock > 0.02 and settled
		if not one: print("  car %d: roll %.3f dive %.3f squat %.3f land %.3f bump %.3f settled %s" % [ci, roll, dive, squat, low, rock, settled])
		good = good and one
		line += " %.1f/%.1f/%.1f" % [rad_to_deg(roll), rad_to_deg(-dive), rad_to_deg(squat)]
		m.free()
	ok(good, "body rolls, dives, squats, drops on landing, rocks on a hit and settles")
	print("  roll/dive/squat deg:" + line)
	ok(planted, "wheels stay on the ground and in their arches")
	# Road texture, and the other cars the motion may be asked to draw.
	var r := []
	for s in ["tarmac", "rough"]:
		var m = model(3)
		var c = rig("rally", 3, 20, true, s)
		go(c, 1.0, 0, 0.4, 0, 0, m)
		r.append(m.motion.rumble)
		m.free()
	ok(r[1] > r[0] + 0.3, "rough ground shakes the car more than tarmac")
	good = true
	for mode in ["rally", "fusion", "legacy"]:
		var m = model(1)
		var c = rig(mode, 1, 15, false)
		go(c, 1.0, 0.6, 0.6, 0, 0, m)
		m.bump(8.0); m.land(0.5)
		go(c, 0.5, 0, 0, 1, 0, m)
		good = good and m.body.transform.origin.is_finite() and absf(m.wroll) < 0.3
		m.free()
	ok(good, "motion also draws the faithful and legacy cars")
	# Off: bump does nothing and pose is the original.
	var a = model(2, false)
	var b = model(2, false)
	var c = rig("rally", 2, 20, false)
	b.bump(10.0, 1.0)
	for i in 30:
		c.update(0.5, 0.5, 0, 0, H); a.pose(c, H); b.pose(c, H)
	ok(a.motion == null and b.motion == null and a.body.transform == b.body.transform, "with enhanced off, bump() and pose() are unchanged")
	a.free(); b.free()


func t_impacts() -> void:
	var good := true
	var sides := true
	for mode in ["fusion", "rally", "pro"]:
		for ci in [0, 4, 7]:
			for off in [-1.0, -0.4, 0.0, 0.7]:
				var c = rig(mode, ci, 25)
				var hit := 0.0
				var spin := 0.0
				for i in 150:
					c.update(0, 0.3, 0, 0, H)
					var v: float = c.collide(off, 10.0, 0.5)
					if v > hit:
						hit = v
						if absf(off) > 0.6 and signf(c.hit_side) != -signf(off): sides = false
						if off == 0.0 and c.hit_fore < 0.5: sides = false
					spin = maxf(spin, absf(c.yawRate))
				good = good and hit > 5.0 and spin < 8.0 and sane(c)
	ok(good, "head-on and off-centre collisions stay stable")
	var c = rig("rally", 4, 15)
	c.contact(c.box_side, 0.0, -1.0, 0.0, 0.01)
	c.vx = 8.0
	c.contact(c.box_side, 0.0, -1.0, 0.0, 0.01)
	ok(sides and c.hit_side < -0.5 and c.hit_v > 5.0, "hits report which side and end were struck")
	good = true
	for ci in 8:
		c = rig("rally", ci, 22, true, "tarmac", func(_x, z): return pow((z - 20) / 14, 2) * 1.6 if z > 20 and z < 34 else 0.0)
		var landed := 0.0
		for i in 300:
			c.update(0, 0.4, 0, 0, H)
			landed = maxf(landed, c.landed)
			good = good and sane(c)
		good = good and landed > 0.2 and c.contacts == 4 and absf(c.vy) < 0.1 and absf(c.yaw) < 0.1
		# Dropped crooked from 3 m.
		c = rig("fusion", ci, 15)
		c.y += 3.0; c.pitch = 0.3; c.roll = -0.25
		go(c, 3.0, 0, 0.3)
		good = good and sane(c) and c.contacts == 4 and absf(c.roll) < 0.05 and absf(c.pitch) < 0.05
	ok(good, "jumps and crooked drops land and settle on all four wheels")


func auto_run(id: String, mode: String, ci: int, plus: bool, dist: float) -> Dictionary:
	var T = track(id)
	var c = Sim.vehicle(mode, ci, T, 0, plus)
	var r = Run.new(T, c, Sim.surfaces(mode)).begin()
	var m = model(ci) if plus and id == "zuluk" else null
	var drawn := true
	var cam: Camera3D = null
	var ch = Chase.new()
	if m:
		cam = Camera3D.new(); root.add_child(cam); ch.enhanced = true; ch.reset(c); ch.bump(6.0, 1.0)
	while r.state != "done" and r.s < T.start + dist and r.tick < 9000:
		var u: PackedFloat64Array = T.autopilot(c, 0.85)
		r.step(u[0], u[1], u[2], u[3])
		if m:
			if c.landed > 0.12: m.land(c.landed)
			m.pose(c, H)
			ch.update(c, T, r.s, H, false, r.t, cam)
			drawn = drawn and absf(m.wroll) < 0.4 and absf(m.wpitch) < 0.3 and absf(m.heave) < 0.4 and cam.position.is_finite() and cam.fov < 70.0
	if m:
		m.free(); cam.free()
	return {"t": r.t, "done": r.s >= T.start + dist or r.state == "done", "drawn": drawn}


func t_pace() -> void:
	var jobs := [["munnar", "fusion", 0], ["spiti", "drift", 4], ["zuluk", "flow", 2], ["delhi", "arcade", 5], ["mandalpatti", "rally", 1], ["kolli", "pro", 6], ["khardung", "rally", 7], ["gata", "fusion", 3]]
	var sum := 0.0
	var worst := 0.0
	var fin := true
	var drawn := true
	var line := ""
	for j in jobs:
		var a := auto_run(j[0], j[1], j[2], false, 700.0)
		var b := auto_run(j[0], j[1], j[2], true, 700.0)
		var q: float = b.t / a.t
		sum += q; worst = maxf(worst, absf(q - 1.0)); fin = fin and b.done; drawn = drawn and b.drawn
		line += " %s/%s %.3f" % [j[0], j[1], q]
	ok(fin and absf(sum / jobs.size() - 1.0) < 0.03 and worst < 0.06, "autopilot pace near faithful: mean %.3f, worst %.1f%%" % [sum / jobs.size(), worst * 100])
	print(" " + line)
	ok(drawn, "motion and enhanced camera stay steady on a real road")


func t_control() -> void:
	var hard := {"way": "thumb", "autoGas": false, "care": 0.95, "late": 22, "shaky": 0.35, "dist": 1000, "limit": 120}
	var slide := {"way": "thumb", "slide": true, "dist": 1000, "limit": 120}
	var arrows := {"way": "arrows", "slide": true, "dist": 1000, "limit": 120}
	var jobs := [["munnar", "fusion", 0, hard], ["zuluk", "fusion", 4, hard], ["spiti", "fusion", 1, hard], ["khardung", "fusion", 2, hard],
		["mandalpatti", "fusion", 7, hard], ["kolli", "fusion", 3, hard], ["zojila", "fusion", 6, hard], ["gata", "fusion", 5, hard],
		["sela", "fusion", 0, hard], ["sohra", "fusion", 1, hard], ["nandi", "fusion", 3, hard], ["stonespire", "fusion", 4, hard],
		["munnar", "fusion", 4, slide], ["spiti", "fusion", 6, slide], ["copperleaf", "fusion", 3, slide], ["amboli", "fusion", 1, arrows],
		["wayfarer", "fusion", 5, slide], ["valparai", "drift", 6, slide]]
	var tot := [{"off": 0.0, "resets": 0, "points": 0, "done": 0, "t": 0.0}, {"off": 0.0, "resets": 0, "points": 0, "done": 0, "t": 0.0}]
	for j in jobs:
		for k in 2:
			var r := easy_run(j[0], j[1], j[2], j[3], k == 1)
			for f in ["off", "resets", "points", "t"]: tot[k][f] += r[f]
			tot[k].done += 1 if r.done else 0
	var a: Dictionary = tot[0]
	var b: Dictionary = tot[1]
	print("  thumb driver, %d runs: off-road %.1f s -> %.1f s, resets %d -> %d, points %d -> %d, time x%.3f" % [jobs.size(), a.off, b.off, a.resets, b.resets, a.points, b.points, b.t / a.t])
	ok(b.done >= a.done, "thumb driver finishes (%d/%d, faithful %d)" % [b.done, jobs.size(), a.done])
	ok(b.resets <= a.resets, "resets no worse in aggregate (%d, faithful %d)" % [b.resets, a.resets])
	ok(b.off <= a.off, "off-road time no worse in aggregate (%.1f s, faithful %.1f s)" % [b.off, a.off])
	var q := float(b.points) / maxf(1.0, a.points)
	ok(q > 0.8 and q < 1.3, "drift points stay close (x%.2f)" % q)


func t_cost() -> void:
	var best := [1e18, 1e18]
	for rep in 3:
		for k in 2:
			var us := 0
			for mode in ["rally", "fusion"]:
				var c = rig(mode, 4, 20, k == 1, "broken")
				var t0 := Time.get_ticks_usec()
				for i in 240:
					c.update(sin(i * 0.05) * 0.7, 0.8, 0, 1.0 if i % 120 < 10 else 0.0, H)
				us += Time.get_ticks_usec() - t0
			best[k] = minf(best[k], us / 480.0)
	ok(best[1] < best[0] * 1.6, "script cost %.0f -> %.0f us per tick (x%.2f)" % [best[0], best[1], best[1] / best[0]])
