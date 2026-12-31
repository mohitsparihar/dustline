extends Node3D
## A race in progress: simulation, drawing, HUD updates, sound and vibration.

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Track = preload("res://scripts/sim/track.gd")
const Run = preload("res://scripts/sim/run.gd")
const Keys = preload("res://scripts/sim/keys.gd")
const Score = preload("res://scripts/sim/score.gd")
const Saves = preload("res://scripts/saves.gd")
const UI = preload("res://scripts/ui/ui.gd")
const Gfx = preload("res://scripts/gfx.gd")
const World = preload("res://scripts/world.gd")
const CarModel = preload("res://scripts/car_model.gd")
const Chase = preload("res://scripts/chase.gd")
const Fx = preload("res://scripts/fx.gd")
const WorldPlus = preload("res://scripts/world_plus.gd")
const FxPlus = preload("res://scripts/fx_plus.gd")
const CarPlus = preload("res://scripts/car_plus.gd")
const H := 1.0 / 60.0

var game
var hud
var save: Dictionary
var stage: Dictionary
var track
var car
var run
var world
var model
var fx
var chase := Chase.new()
var ghost = null
var chase0 = null
var preset := ""
var book_id := ""
var rich := 0
var plus := false
var dress = null
var post: ShaderMaterial
var mine := 0
var lab := false
var auto := false
var skill := 0.98
var driver = null   # optional scripted driver for demos
var surfaces: Dictionary
var acc := 0.0
var now := 0.0
var msg_t := 0.0
var thud_t := 0.0
var drift_t := 0.0
var hot := 0.0
var snap := true
var stale := false
var centred := false
var sight = null
var done_t := -1.0
var result := {}
var prev_v := Vector2.ZERO
var tele_t := 0.0
var tele_g := Vector2.ZERO
# interpolation between physics steps
var prev := PackedFloat64Array([0, 0, 0, 0])


func start(g, s: Dictionary, is_lab := false) -> void:
	game = g; hud = g.hud; save = g.save
	stage = s; lab = is_lab
	preset = save.handling
	mine = g.saves.car_now()
	surfaces = Sim.surfaces(preset)
	track = Track.load_stage(s)
	var swap := Color(0, 0, 0, 0)
	if lab and not s.mix:
		track.names = [save.labSurface]
		if s.open: track.off = save.labSurface
		swap = Color(Data.all().labColors[save.labSurface])
	rich = 0 if lab else int(save.look)
	plus = save.plus and preset != "legacy"
	book_id = Saves.book_id(preset, plus)
	if rich > 0:
		world = WorldPlus.new(); world.detail = rich
	else:
		world = World.new()
	add_child(world)
	world.build(s, swap)
	world.set_quality(save.quality)
	car = Sim.vehicle(preset, mine, track, save.setup[mine], plus)
	car.assist = save.assist / 10.0
	game.audio.prepare(car.spec)
	model = CarModel.new().build(mine, save.paint[mine], false, Color.WHITE, car.spec)
	add_child(model)
	model.enhanced = plus
	chase.enhanced = plus
	fx = FxPlus.new() if rich > 0 else Fx.new()
	add_child(fx)
	fx.setup(Color(s.colors.dust), Color(s.colors.ink), surfaces)
	if rich > 0:
		fx.dress(world.look, s, rich)
		dress = CarPlus.new()
		dress.apply(model, mine, save.paint[mine], s.night, s.weather != "" or s.fog[1] < 1500)
		var layer := CanvasLayer.new(); layer.layer = 0
		var rect := ColorRect.new(); UI.fill(rect); rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
		post = Gfx.mat("plus_post")
		rect.material = post
		layer.add_child(rect); add_child(layer)
	run = Run.new(track, car, surfaces, lab, {"count": _count, "hit": _hit, "split": _split, "drift": _award, "recover": _recovered, "wrong": func(): say("Wrong way", 0.3), "finish": _finish})
	auto = g.opts.has("auto")
	haunt()
	restart()


func records() -> Dictionary:
	return game.saves.book(book_id)


func haunt() -> void:
	if ghost:
		ghost.queue_free(); ghost = null
	chase0 = null
	if lab: return
	var rival = game.friends.rival_for(stage.id, preset) if game.friends else null
	if rival and rival.g.size() >= 8:
		chase0 = rival
	var best = records().best.get(stage.id)
	if chase0 == null and best and save.chase != "pace":
		var g: PackedFloat32Array = game.saves.load_ghost(book_id, stage.id)
		if g.size() >= 8:
			chase0 = {"t": best.t, "g": g, "rate": 1.0, "splits": best.get("splits", []), "car": int(best.car), "pace": ""}
	if chase0 == null and save.ghost and track.pace != null:
		var l := Saves.stamp_times(stage, preset)
		for i in 3:
			if not best or best.t > l[i]:
				var t: float = l[i]
				chase0 = {"t": t, "g": track.pace.g, "rate": track.pace.rate / t, "splits": track.pace.splits.map(func(q): return q * t), "car": mine, "pace": Data.all().stampNames[i]}
				break
	if chase0:
		var ci: int = chase0.car if chase0.car < Data.cars().size() else 0
		ghost = CarModel.new().build(ci, 0, true, UI.SUN if chase0.pace != "" else Color.WHITE)
		ghost.visible = save.ghost
		add_child(ghost)


func restart() -> void:
	if stale:
		stale = false; haunt()
	hud.reset()
	run.begin()
	msg_t = 0.0; thud_t = 0.0; drift_t = 0.0; hot = 0.0; done_t = -1.0; acc = 0.0
	fx.clear()
	snap = true
	game.haptics.stop()
	chase.reset(car); chase.shake = 0.0
	_keep()
	if lab and save.tilt: game.ctl.centre()
	game.ctl.release()
	if save.ghost and chase0 and chase0.pace != "":
		hud.show_delta("Chase the %s car, %s" % [chase0.pace, UI.fmt(chase0.t, 0)], false, 7.0)


func recover() -> void:
	if lab: restart()
	else: run.recover(true)


func say(t: String, d: float) -> void:
	hud.msg = t; msg_t = d


func _count(n: int) -> void:
	hud.count = str(n) if n > 0 else "Go"
	game.audio.count(n <= 0)
	if n == 1 and save.tilt and not centred:
		game.ctl.centre(); game.saves.store(); centred = true
	if n <= 0: msg_t = 0.8


func _hit(v: float, kind: String) -> void:
	chase.shake = maxf(chase.shake, minf(1.0, v / 12.0))
	if plus:
		model.bump(v, car.hit_side)
		chase.bump(v, car.hit_side)
	if rich > 0 and (kind == "solid" or thud_t <= 0.0) and v > 2.0:
		fx.sparks(car, v)
	if kind == "solid":
		game.audio.thud(v)
		if v > 2.0: game.haptics.hit(v)
	elif v > 2.5 and thud_t <= 0.0:
		game.audio.thud(v); thud_t = 0.3; game.haptics.hit(v)


func _split(k: int) -> void:
	if not chase0 or chase0.splits.size() <= k: return
	var d: float = run.t - chase0.splits[k]
	hud.show_delta(("−" if d < 0 else "+") + "%.2f" % absf(d) + (" " + chase0.pace if chase0.pace != "" else ""), d >= 0, 3.0)


func _recovered(a: float) -> void:
	snap = true
	chase.reset(car); chase.dir = a
	fx.clear_trail()
	say("Go", 0.6)


func _award(e: Dictionary) -> void:
	if not save.points: return
	if e.type == "bank":
		var sub := ""
		if e.links: sub = ("%d links" % e.links if e.links > 1 else "Linked") + ", "
		sub += "streak x%d" % e.streak if e.streak > 1 else "clean slide"
		hud.drift_kind = "bank"; hud.drift_a = "+" + UI.num(e.points); hud.drift_b = sub
		var goals := Saves.drift_targets(stage, preset)
		var tot: int = run.drift.total
		var n := Score.stamps_for(goals, tot)
		var had := maxi(Score.stamps_for(goals, tot - e.points), Score.stamps_for(goals, records().drift.get(stage.id, 0)))
		if n > had:
			hud.drift_a = Data.all().driftNames[n - 1] + " stamp"
			hud.drift_b = "+%s, %s in all" % [UI.num(e.points), UI.num(tot)]
			game.audio.score(7); drift_t = 2.2
		else:
			game.audio.score(e.streak); drift_t = 1.3
	else:
		hud.drift_kind = "lost"; hud.drift_a = e.why; hud.drift_b = "Streak lost"; drift_t = 1.1


func _draw_drift(dt: float) -> void:
	var d = run.drift
	if not save.points:
		hud.points = ""; hud.drift_a = ""; return
	hud.points = UI.num(d.total) if d.total > 0 or d.streak > 1 else ""
	hud.streak = "x%d" % d.streak if d.streak > 1 else ""
	var val: int = d.value()
	if d.time > 0.35 and val >= 100:
		drift_t = 0.0
		hud.drift_kind = ""; hud.drift_a = UI.num(val)
		var lb: String = car.slide.label() if car.slide else ""
		if lb != "": hud.drift_b = lb + (", x%d" % d.streak if d.streak > 1 else "")
		else: hud.drift_b = "x%d" % d.streak if d.streak > 1 else "Sliding"
	elif drift_t > 0.0:
		drift_t -= dt
	else:
		hud.drift_a = ""


static func stamp_news(times: Array, t: float) -> String:
	var names: Array = Data.all().stampNames
	for i in times.size():
		if t > times[i]:
			var d := "%.2f" % (t - times[i])
			return "%s stamp earned. %s is %s s away." % [names[i - 1], names[i], d] if i > 0 else "%s stamp missed by %s s." % [names[0], d]
	return "All three time stamps are yours."


func _finish() -> void:
	var id: String = stage.id
	var book := records()
	var old = book.best.get(id)
	var t: float = run.t
	var better: bool = old == null or t < old.t
	game.haptics.stop()
	var pts: int = run.drift.total
	var was: float = book.drift.get(id, 0)
	if save.points and pts > was:
		book.drift[id] = pts
	if better:
		book.best[id] = {"t": snappedf(t, 0.001), "car": mine, "tune": car.tune, "preset": preset, "splits": run.splits.duplicate()}
		game.saves.save_ghost(book_id, id, run.rec)
		stale = true
	elif chase0 and chase0.pace != "":
		stale = true
	game.saves.store()
	if game.friends and not lab:
		game.friends.finished(id, preset, mine, run, plus)
	if game.account and game.online and game.online.signed():
		game.sync.run()
	var line := "First time recorded. Your ghost is waiting." if old == null else ("New best, %.2f s quicker." % (old.t - t) if better else "%.2f s off your best." % (t - old.t))
	var dl := ""
	if save.points:
		dl = "[b]%s drift points.[/b] " % UI.num(pts)
		if pts > was: dl += "New best, up %s." % UI.num(pts - was) if was > 0 else "Your first score here."
		else: dl += "Your best is %s." % UI.num(was) if pts > 0 else "Hold a slide to score."
		if run.drift.longest > 0.5:
			dl += " Longest slide %.1f s%s." % [run.drift.longest, ", best streak x%d" % run.drift.best if run.drift.best > 1 else ""]
	result = {"head": "%s in the %s, %d bhp, %s" % [stage.name, Data.garage()[mine].name, car.bhp, Data.presets()[preset].name + (" (classic)" if not plus and preset != "legacy" else "")],
		"t": t, "line": line + " " + stamp_news(Saves.stamp_times(stage, preset), t), "drift": dl, "pts": pts}
	done_t = 1.3


func _keep() -> void:
	prev[0] = car.x; prev[1] = car.y; prev[2] = car.z; prev[3] = car.yaw


func simulate() -> void:
	var ctl = game.ctl
	var u: PackedFloat64Array
	if auto:
		u = driver.drive(run) if driver else track.autopilot(car, skill)
	else:
		ctl.drift = car.slide != null
		ctl.at = run
		ctl.road = Keys.lean(track, car) if ctl.wants_road() else null
		u = ctl.read(H)
	thud_t -= H
	if run.state == "count":
		car.rpm += (ctl.read(0.0)[1] * 5200.0 - car.rpm) * 0.05
	_keep()
	run.step(u[0], u[1], u[2], u[3])
	if snap: _keep()
	if run.state == "run":
		game.haptics.update(car, H, "" if stage.off == stage.surface else stage.off)
		hud.need = run.stuck > 0.6 or run.wrong > 0.6 or run.d > track.w + 5.0
	if car.landed > 0.12 and thud_t <= 0.0:
		var v: float = car.landed
		var m: float = car.spec.mass
		thud_t = 0.25
		game.haptics.land(v, m)
		game.audio.land(v, m, 1.0 if surfaces[car.wheels[2].surface].dust > 0.5 else 0.0)
		model.land(v); chase.land(v); fx.land(car, v)
		chase.shake = maxf(chase.shake, v * 0.15)
	if msg_t > 0.0:
		msg_t -= H
		if msg_t <= 0.0:
			hud.msg = ""; hud.count = ""
	if save.tele:
		var a := (Vector2(car.vx, car.vz) - prev_v) / H
		prev_v = Vector2(car.vx, car.vz)
		var s := sin(car.yaw); var c := cos(car.yaw)
		tele_g = tele_g.lerp(Vector2(a.x * s + a.y * c, a.x * c - a.y * s) / 9.81, 0.1)


func frame(dt: float) -> void:
	acc += minf(dt, 0.1)
	var n := 0
	while acc >= H - 1e-4 and n < 6:
		simulate(); acc -= H; n += 1
	if n >= 6: acc = 0.0
	present(dt, 1.0 if game.sheet == "result" else clampf(acc / H, 0.0, 1.0))
	if done_t >= 0.0:
		done_t -= dt
		if done_t < 0.0 and run.state == "done":
			game.audio.drive(null)
			game.show_result(self)


## Advance without drawing every frame (tests and screenshots).
func skip(sec: float, draw := true) -> void:
	for i in int(sec * 60):
		simulate()
		if draw and i % 2 == 0: present(H * 2, 1.0)
	if not draw:
		snap = true; chase.reset(car)
		present(H, 1.0)


func present(dt: float, part := 1.0) -> void:
	now += dt
	# Draw between the last two physics states, then put the true state back.
	var tx: float = car.x; var ty: float = car.y; var tz: float = car.z; var tw: float = car.yaw
	if not snap and part < 1.0:
		car.x = lerpf(prev[0], tx, part); car.y = lerpf(prev[1], ty, part); car.z = lerpf(prev[2], tz, part); car.yaw = lerpf(prev[3], tw, part)
	model.pose(car, 0.0 if snap else dt)
	if rich > 0:
		world.stream(run.s, snap)
		dress.update(maxf(run.inp[2], run.inp[3] if run.state == "run" else 0.0), dt)
		post.set_shader_parameter("speed", clampf((car.speed - 22.0) / 25.0, 0.0, 1.0))
		post.set_shader_parameter("t", now)
		var vs: Vector2 = game.ui.size
		post.set_shader_parameter("aspect", vs.x / maxf(vs.y, 1.0))
	snap = false
	fx.update(car, dt)
	chase.update(car, track, run.s, dt, save.view == 1, now, game.cam)
	world.update(now, game.cam.position, car)
	car.x = tx; car.y = ty; car.z = tz; car.yaw = tw

	var ctl = game.ctl
	hud.auto = auto
	if auto:
		hud.shown.gas = run.inp[1]; hud.shown.brake = run.inp[2]; hud.shown.hand = run.inp[3]
	else:
		hud.shown = ctl.ped
	hud.easy_x = run.inp[0] if auto else ctl.x
	hud.wheel_deg = ctl.ang if ctl.holding else run.inp[0] * 105.0

	if ghost and chase0:
		var G: PackedFloat32Array = chase0.g
		var f := minf(G.size() / 4.0 - 1.001, (run.t - (1.0 - part) * H) * 10.0 * chase0.rate)
		var i := maxi(0, int(f))
		var u := f - i
		var o := i * 4
		if o + 7 < G.size():
			ghost.position = Vector3(G[o], G[o + 1], G[o + 2]).lerp(Vector3(G[o + 4], G[o + 5], G[o + 6]), u)
			ghost.rotation.y = lerpf(G[o + 3], G[o + 7], u)
			var d := Vector2(G[o + 4] - G[o], G[o + 6] - G[o + 2]).length()
			if d > 0.3:
				ghost.chassis.rotation.x += (-atan2(G[o + 5] - G[o + 1], d) - ghost.chassis.rotation.x) * 0.15
	game.audio.drive(null if game.sheet != "" else car)

	tele_t -= dt
	if save.tele:
		if tele_t <= 0.0:
			tele_t = 0.1; hud.tele = _telemetry()
	else:
		hud.tele = ""

	var back: float = track.way_back(car) if run.state == "run" and not lab else NAN
	hud.wayback = NAN if is_nan(back) else -(back + car.yaw - chase.dir)
	hud.place = ""
	if run.state == "run" and not lab:
		for p in stage.sights:
			var at: float = p[0] * track.length
			if run.s > at - 110.0 and run.s < at + 10.0:
				hud.place = p[1]; break
	_draw_drift(dt)
	hud.time = UI.fmt(run.t)
	hud.kmh = roundi(car.speed * 3.6)
	var n = track.next_note(run.s)
	var away: float = n.s - run.s if n else 999.0
	if n and away < maxf(130.0, car.speed * 5.0) and run.state != "done" and not lab:
		hud.note = n
		hot = 0.35 if run.state == "run" and track.too_fast(car, run.s) else maxf(0.0, hot - dt)
		hud.note_hot = hot > 0.0
		var m := maxi(10, roundi(away / 10.0) * 10)
		if hot > 0.0: hud.note_sub = "Brake" + (", %d m" % m if away > 6.0 else "")
		else: hud.note_sub = "%d m" % m if away > 6.0 else "Now"
	else:
		hud.note = null
	hud.tick(dt)


func _telemetry() -> String:
	var R: float = car.spec.radius
	var s := "%s, %s, %d bhp\n%d km/h  gear %d  %d rpm\nsteer %d°  gas %d%%\nslide %d°  turn %d°/s\nforward %.2f g  side %.2f g\npitch %d°  roll %d°\n%d fps\n" % [
		Data.presets()[preset].name, Data.garage()[mine].short, car.bhp, car.speed * 3.6, car.gear + 1, car.rpm, -rad_to_deg(car.steer), car.throttle * 100,
		rad_to_deg(car.drift_angle()), -rad_to_deg(car.yawRate), tele_g.x, -tele_g.y, rad_to_deg(atan(car.pitch)), -rad_to_deg(atan(car.roll)), Engine.get_frames_per_second()]
	var nm := ["FL", "FR", "RL", "RR"]
	for i in 4:
		var w = car.wheels[i]
		var d: float = car.steer if w.front else 0.0
		var pf: float = car.vf - car.yawRate * w.rl
		var pl: float = car.vl + car.yawRate * w.rf
		var lf := pf * cos(d) + pl * sin(d)
		var ll := -pf * sin(d) + pl * cos(d)
		var mv := Vector2(lf, ll).length() > 0.5
		s += "\n%s %5d N  angle %3d°  slip %3d%%  travel %3d cm%s" % [nm[i], w.load, -rad_to_deg(atan2(ll, absf(lf))) if mv else 0,
			(w.w * R - lf) / maxf(maxf(absf(lf), absf(w.w * R)), 2.6) * 100 if mv else 0, (w.comp - car.sag) * 100, "" if w.grounded else "  (air)"]
	return s
