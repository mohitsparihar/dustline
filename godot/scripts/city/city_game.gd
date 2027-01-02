extends Node3D
## Bengaluru free roam: its own game beside Dustline, sharing its cars, controls and look.
## Options (?name=value, or --name=value): at=hsr  mode=dog|drive  time=morning|noon|dusk|night|rain  q=0|1|2  x= z=

const Saves = preload("res://scripts/saves.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const SimData = preload("res://scripts/sim/data.gd")
const UI = preload("res://scripts/ui/ui.gd")
const Gfx = preload("res://scripts/gfx.gd")
const Controls = preload("res://scripts/controls.gd")
const Sheets = preload("res://scripts/ui/sheets.gd")
const Chase = preload("res://scripts/chase.gd")
const CarModel = preload("res://scripts/car_model.gd")
const CarPlus = preload("res://scripts/car_plus.gd")
const FxPlus = preload("res://scripts/fx_plus.gd")
const Data = preload("res://scripts/city/city_data.gd")
const World = preload("res://scripts/city/city_world.gd")
const Ground = preload("res://scripts/city/city_ground.gd")
const Traffic = preload("res://scripts/city/city_traffic.gd")
const Walk = preload("res://scripts/city/city_walk.gd")
const CityMap = preload("res://scripts/city/city_map.gd")
const CityHud = preload("res://scripts/city/city_hud.gd")
const Route = preload("res://scripts/city/city_route.gd")
const Sounds = preload("res://scripts/city/city_sounds.gd")
const H := 1.0 / 60.0
const DIARY := "user://bengaluru-city.json"

var opts := {}
var saves := Saves.new()
var save: Dictionary
var diary := {"friends": 0, "pups": 0, "seen": [], "car": 0, "time": "morning"}
var seen: Array = []
# names the shared settings sheet and controls expect
var ctl
var audio
var haptics
var account = null
var friends = null
var race = null
var resume := ""
var sheet := ""
var waiting := false
var web_phone := false
var laptop := true
var cam: Camera3D
var ui: Control
var hud
var sheets
var map
var title: Control
var boot: Control
var city
var world
var traffic
var walk
var fx
var hillside: Node3D           # the car and its dust ride on this, tilted to the ground under the car
var mode := "title"
var was := "dog"
var car = null
var model = null
var dress = null
var track                      # the ground under the car, under the name the controls use
var chase := Chase.new()
var surfaces := {}
var sounds
var now := 0.0
var clock := 0.0
var acc := 0.0
var snap := true
var prev := PackedFloat64Array([0, 0, 0, 0])
var thud := 0.0
var inp := PackedFloat64Array([0, 0, 0, 0])
var goal = null                # {p, name, home}
var route = null
var post: ShaderMaterial
var post_rect: ColorRect
var busy := true
var scale3d := 1.0
var ema := 16.0
var held := 0.0
var _place := 0.0
var _save_in := -1.0


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1); opts[kv[0]] = kv[1] if kv.size() > 1 else "1"
	if OS.has_feature("web"):
		var q = JavaScriptBridge.eval("location.search")
		if q is String:
			for kv in q.trim_prefix("?").split("&", false):
				var p = kv.split("="); opts[p[0]] = p[1] if p.size() > 1 else "1"
	laptop = not (OS.has_feature("mobile") or opts.has("touch"))
	if OS.has_feature("web") and DisplayServer.is_touchscreen_available() and not opts.has("keys"):
		web_phone = bool(JavaScriptBridge.eval("matchMedia('(pointer: coarse)').matches")); laptop = not web_phone
	# Its own settings file, so nothing here can touch Dustline's records.
	saves.load_from(opts.get("save", "user://bengaluru.json"), not laptop); save = saves.d
	if opts.has("q"): save.quality = int(opts.q)
	elif web_phone and not FileAccess.file_exists(saves.path): save.quality = 0
	_read_diary()
	UI.init()
	ctl = Controls.new(save)
	audio = load("res://scripts/audio.gd").new(); add_child(audio); audio.setup(save)
	haptics = load("res://scripts/haptics.gd").new(save)
	sounds = Sounds.new(); add_child(sounds)
	UI.on_click = audio.click
	cam = Camera3D.new(); cam.fov = 54; cam.near = 0.15; cam.far = 6500; add_child(cam)
	var pl := CanvasLayer.new(); pl.layer = 0; add_child(pl)
	post_rect = ColorRect.new(); UI.fill(post_rect); post_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE; post = Gfx.mat("plus_post"); post_rect.material = post; pl.add_child(post_rect)
	var layer := CanvasLayer.new(); add_child(layer)
	ui = Control.new(); ui.theme = UI.theme; ui.mouse_filter = Control.MOUSE_FILTER_IGNORE; UI.fill(ui); layer.add_child(ui)
	boot = _cover(); ui.add_child(boot)
	get_tree().root.size_changed.connect(_resize); _resize()
	_load.call_deferred()


func _cover() -> Control:
	var c := ColorRect.new(); c.color = UI.SUN; UI.fill(c)
	var v := UI.vbox(4); v.alignment = BoxContainer.ALIGNMENT_CENTER; UI.fill(v); c.add_child(v)
	for t in [["Namma Bengaluru", 68, UI.big], ["Laying out twenty-five thousand kilometres of street", 17, UI.bold]]:
		var l := UI.label(t[0], t[2], t[1], UI.INK, true); l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; v.add_child(l)
	return c


func _load() -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	city = Data.get_city()
	if city == null:
		push_error("The city file is missing"); return
	world = World.new(); add_child(world); world.setup(city)
	world.set_time(opts.get("time", diary.time))
	traffic = Traffic.new(); add_child(traffic); traffic.setup(city, world); traffic.honk = _honk
	surfaces = Sim.surfaces(save.handling)
	world.game_area = area
	hillside = Node3D.new(); add_child(hillside)
	fx = FxPlus.new(); hillside.add_child(fx); fx.setup(Color("c9a878"), Color("23204a"), surfaces); fx.dress({"leaf": ["6f8f3a", "b9a24a", "e88bb4"], "leaves": 0.5}, {"weather": ""}, 1)
	walk = Walk.new(); add_child(walk); walk.setup(self, city, world)
	track = Ground.new(city); track.extra = world.posts_near
	hud = CityHud.new(); hud.game = self; hud.ctl = ctl; hud.keys_mode = laptop; ui.add_child(hud)
	var m := CityMap.new(); hud.mini = m; hud.add_child(m); m.setup(self, city, true); m.zoom = 0.5; m.show_behind_parent = true
	map = CityMap.new(); ui.add_child(map); map.setup(self, city, false)
	sheets = Sheets.new(); sheets.game = self; ui.add_child(sheets)
	apply_quality()
	var s = stop(opts.get("at", "hsr"))
	if opts.has("x") and opts.has("z"): s = {"x": float(opts.x), "z": float(opts.z), "yaw": float(opts.get("yaw", 0)), "name": "Here"}
	_settle(s)
	_title(); hud.visible = false
	ui.move_child(boot, -1)
	while not CityMap.work(city): await get_tree().process_frame
	busy = false; _process(0.016)
	await get_tree().process_frame
	boot.visible = false
	if opts.has("mode"): _start(opts.mode)


func stop(id: String) -> Dictionary:
	for s in city.stops: if s.id == id: return s
	return city.stops[0]


## Put everyone at a place and build the streets around it before showing them.
func _settle(s: Dictionary) -> void:
	_build(s.x, s.z)
	walk.place(s.x, s.z, s.yaw, s.get("exact", false)); walk.begin()
	if car: _place_car(s.x, s.z, s.yaw)
	traffic.clear()
	_place = 0.0


func _build(x: float, z: float) -> void:
	world.at = Vector2i(1 << 20, 0); world._want(x, z)
	while not world.work(200000): pass
	walk.ground._at = Vector2(INF, INF); track._at = Vector2(INF, INF)


# ---- title
func _title() -> void:
	mode = "title"
	if title: title.queue_free()
	title = Control.new(); UI.fill(title); title.mouse_filter = Control.MOUSE_FILTER_IGNORE; ui.add_child(title); ui.move_child(title, hud.get_index() + 1)
	var p := UI.panel(UI.SHEET, 26, 20, 26, 22); title.add_child(p); p.set_anchors_and_offsets_preset(Control.PRESET_CENTER_LEFT); p.offset_left = 28; p.grow_vertical = Control.GROW_DIRECTION_BOTH
	var v := UI.vbox(4); v.custom_minimum_size.x = minf(390.0, ui.size.x * 0.46); p.add_child(v)
	v.add_child(UI.title("Namma Bengaluru", 54 if ui.size.y > 480 else 40))
	v.add_child(UI.label("The whole city, from Yelahanka to Electronic City. Trot about as the street's dog, or take a car out.", UI.body, 15, UI.INK, true))
	v.add_child(UI.spacer(10))
	v.add_child(UI.go("Be the street dog", func(): _start("dog"), "start_dog"))
	v.add_child(UI.spacer(2))
	v.add_child(UI.plain("Take the car", func(): _start("drive"), "start_drive"))
	v.add_child(UI.spacer(2))
	v.add_child(UI.plain("Pick a place on the map", open_map, "start_map"))
	v.add_child(UI.spacer(8))
	v.add_child(UI.seg([["morning", "Morning"], ["noon", "Noon"], ["dusk", "Dusk"], ["night", "Night"], ["rain", "Rain"]], world.time, func(t): set_time(t); _title(), "time", true))
	if diary.friends + diary.pups + seen.size() > 0:
		v.add_child(UI.spacer(6)); v.add_child(UI.label("%d pups home, %d friends, %d of %d landmarks" % [diary.pups, diary.friends, seen.size(), city.landmarks.size()], UI.bold, 14))
	var poster_path := "res://assets/city/blender/title-poster.png"
	if ResourceLoader.exists(poster_path) and ui.size.x > 700.0: # a 3 by 4 print with a pale border, pinned in the corner
		var h := clampf(ui.size.y * 0.44, 140.0, 340.0); var print_ := UI.panel(UI.SHEET, 7, 7, 7, 7); title.add_child(print_)
		print_.mouse_filter = Control.MOUSE_FILTER_IGNORE; print_.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT); print_.grow_horizontal = Control.GROW_DIRECTION_BEGIN; print_.grow_vertical = Control.GROW_DIRECTION_BEGIN
		print_.offset_right = -22; print_.offset_bottom = -22
		var art := TextureRect.new(); art.texture = load(poster_path); art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE; art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
		art.custom_minimum_size = Vector2(h * 0.75, h); art.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS; art.mouse_filter = Control.MOUSE_FILTER_IGNORE; print_.add_child(art)


func _start(m: String) -> void:
	if title: title.queue_free(); title = null
	map.visible = false; hud.visible = true; hud.reset(); hud.help_t = 14.0
	if web_phone and save.fill: DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
	if m == "drive": drive()
	else: be_dog()


func set_time(t: String) -> void:
	diary.time = t; world.set_time(t); _write_soon()
	if model: _dress()
	apply_quality()


# ---- changing between paws and wheels
func drive() -> void:
	if car == null:
		_make_car()
		_place_car(walk.x, walk.z, walk.cam_yaw)
	elif Vector2(car.x - walk.x, car.z - walk.z).length() > 9.0: _place_car(walk.x, walk.z, walk.cam_yaw)
	if hud: hud.say_t = 0.0
	mode = "drive"; was = mode; walk.visible = false; model.visible = true; ctl.release(); chase.reset(car); snap = true; hud.help_t = 9.0; cam.near = 0.4
	audio.prepare(car.spec)


func be_dog() -> void:
	if mode == "drive":
		if absf(car.speed) > 4.0: say("Slow down first", 1.5); return
		var l := Vector2(cos(car.yaw), -sin(car.yaw))
		var pups_near: bool = Vector2(walk.home.x - car.x, walk.home.z - car.z).length() < 500.0
		var h: float = car.y - 0.4
		if h > 2.0: say("Come down from the flyover first", 1.8); return
		walk.place(car.x + l.x * 2.2, car.z + l.y * 2.2, car.yaw)
		if not pups_near: walk.begin()
		ctl.release(); audio.drive(null); haptics.stop()
	mode = "dog"; was = mode; walk.visible = true; hud.help_t = 12.0; cam.near = 0.12
	if car: car.vx = 0.0; car.vz = 0.0


func swap() -> void:
	if mode == "dog": drive()
	else: be_dog()


func car_near(p: Vector2) -> bool:
	return car != null and mode == "dog" and Vector2(car.x, car.z).distance_to(p) < 3.2


func _make_car() -> void:
	var i := clampi(int(opts.get("car", diary.car)), 0, SimData.cars().size() - 1)
	if model: model.queue_free()
	surfaces = Sim.surfaces(save.handling)
	car = Sim.vehicle(save.handling, i, track, save.setup[i], save.plus and save.handling != "legacy")
	car.assist = save.assist / 10.0
	model = CarModel.new().build(i, save.paint[i], false, Color.WHITE, car.spec); hillside.add_child(model)
	model.enhanced = save.plus; chase.enhanced = save.plus
	_dress()


func _dress() -> void:
	dress = CarPlus.new(); var i: int = clampi(int(opts.get("car", diary.car)), 0, SimData.cars().size() - 1)
	dress.apply(model, i, save.paint[i], world.time == "night", world.time in ["rain", "dusk"])


func _place_car(x: float, z: float, yaw: float) -> void:
	var n: Dictionary = city.nearest(x, z, 5)
	if n.is_empty(): n = city.nearest(x, z)
	var e: int = n.edge; var hw: float = city.ew[e] * 0.1; var back: bool = not city.ef[e] & 1 and cos(n.yaw - yaw) < 0.0
	var w: float = n.yaw + (PI if back else 0.0); var l := Vector2(cos(w), -sin(w)); var o: float = maxf(hw - 1.7, hw * 0.4) if not city.ef[e] & 1 else hw - 2.0
	track.ref_y = n.h + 0.3; track._at = Vector2(INF, INF); track.gather(n.x, n.z)
	car.reset(n.x + l.x * o, n.z + l.y * o, w)
	chase.reset(car); snap = true; _keep()


func recover() -> void:
	if mode == "drive": _place_car(car.x, car.z, car.yaw)


# ---- every frame
func here() -> Vector2:
	return Vector2(car.x, car.z) if mode == "drive" else Vector2(walk.x, walk.z)


func heading() -> float:
	return car.yaw if mode == "drive" else walk.yaw


func pins() -> Array:
	var out: Array = []
	if goal: out.append([goal.p, UI.ROAD])
	if mode == "dog" or mode == "title":
		if walk.nest.visible: out.append([Vector2(walk.home.x, walk.home.z), UI.WATER])
		for p in walk.pups: if p.found and not p.home: out.append([Vector2(p.x, p.z), UI.SUN])
	elif car: pass
	if car and mode == "dog": out.append([Vector2(car.x, car.z), Color.WHITE])
	return out


func _process(dt: float) -> void:
	if busy or world == null: return
	_adapt(dt); dt = minf(dt, 0.1)
	if _save_in > 0.0:
		_save_in -= dt
		if _save_in <= 0.0: _write_diary()
	if sheet != "" or (map.visible and mode != "title"): audio.drive(null); return
	now += dt; clock += dt
	traffic.me = here(); traffic.me_y = (car.y - 0.5) if mode == "drive" else walk.y; traffic.me_r = 1.3 if mode == "drive" else 0.45
	traffic.me_v = Vector2(car.vx, car.vz) if mode == "drive" else Vector2(walk.vx, walk.vz)
	traffic.update(dt, now)
	match mode:
		"drive": _drive(dt)
		"dog":
			walk.frame(dt, now); fx_idle(dt); _pose_parked(dt)
		"title": _show(dt)
	var who = car if mode == "drive" else walk
	_climb(Vector2(who.x, who.z))
	world.update(now, cam.position, who)
	if mode != "title": _tell(dt)
	post.set_shader_parameter("t", now); post.set_shader_parameter("aspect", ui.size.x / maxf(ui.size.y, 1.0))
	post.set_shader_parameter("speed", clampf((car.speed - 22.0) / 25.0, 0.0, 1.0) if mode == "drive" else 0.0)


## The city is worked out on a flat plan. Lift the car and the camera onto the real ground, and tip the camera with the slope.
func _climb(me: Vector2) -> void:
	if car:
		var h: float = city.land(car.x, car.z); var gx: float = (city.land(car.x + 2.0, car.z) - city.land(car.x - 2.0, car.z)) / 4.0; var gz: float = (city.land(car.x, car.z + 2.0) - city.land(car.x, car.z - 2.0)) / 4.0
		hillside.transform = Transform3D(Basis(Vector3(1, gx, 0), Vector3.UP, Vector3(0, gz, 1)), Vector3(0, h - gx * car.x - gz * car.z, 0))
	var p := cam.position; var up: float = city.land(p.x, p.z); var far := Vector2(p.x, p.z).distance_to(me)
	cam.position.y = p.y + up
	if far > 0.5: cam.rotate_object_local(Vector3.RIGHT, atan2(city.land(me.x, me.y) - up, far))


## Dust from the dog's feet uses the same pool as the car's.
func fx_idle(dt: float) -> void:
	if car == null: _make_car(); _place_car(walk.home.x, walk.home.z, walk.yaw)
	fx.update(car, dt)


func _pose_parked(_dt: float) -> void:
	if model: model.visible = Vector2(car.x - walk.x, car.z - walk.z).length() < 220.0


func _show(dt: float) -> void:
	walk.visible = true
	walk.dog.sit_to = 1.0; walk.dog.position = Vector3(walk.x, walk.y + city.land(walk.x, walk.z), walk.z); walk.dog.rotation.y = walk.yaw + 0.2; walk.dog.pose(dt, 0.0, 0.0)
	walk._pups(dt, now); walk._flock(dt, now)
	var a: float = walk.yaw + sin(now * 0.12) * 0.25 + 0.35
	var at := Vector3(walk.x, walk.y + 0.62, walk.z)
	cam.position = at + Vector3(sin(a) * 2.5, 0.28, cos(a) * 2.5); cam.fov = 48
	cam.look_at(at + Vector3(cos(a), 0, -sin(a)) * (-0.75 if ui.size.x > 700 else -0.4), Vector3.UP)


func _keep() -> void:
	prev[0] = car.x; prev[1] = car.y; prev[2] = car.z; prev[3] = car.yaw


func _drive(dt: float) -> void:
	acc += dt; var n := 0
	while acc >= H - 1e-4 and n < 6: _tick(); acc -= H; n += 1
	if n >= 6: acc = 0.0
	var part := clampf(acc / H, 0.0, 1.0)
	var tx: float = car.x; var ty: float = car.y; var tz: float = car.z; var tw: float = car.yaw
	if not snap: car.x = lerpf(prev[0], tx, part); car.y = lerpf(prev[1], ty, part); car.z = lerpf(prev[2], tz, part); car.yaw = lerpf(prev[3], tw, part)
	model.pose(car, 0.0 if snap else dt); dress.update(maxf(inp[2], inp[3]), dt); snap = false
	fx.update(car, dt); track.a[0] = car.yaw
	chase.update(car, track, 0.0, dt, save.view == 1, now, cam); _clear_view()
	car.x = tx; car.y = ty; car.z = tz; car.yaw = tw
	hud.shown = ctl.ped; hud.easy_x = ctl.x; hud.wheel_deg = ctl.ang if ctl.holding else inp[0] * 105.0; hud.kmh = int(absf(car.speed) * 3.6)
	audio.drive(car)


## Bring the camera nearer when a wall comes between it and the car.
func _clear_view() -> void:
	if car.y > 4.0: return
	var c := Vector3(car.x, car.y + 1.0, car.z); var d := cam.position - c; var B: PackedFloat32Array = track._boxes
	for k in range(4, 13):
		var q := c + d * (k / 12.0); var i := 0
		while i < B.size():
			var u := Vector2(q.x - B[i], q.z - B[i + 1])
			if absf(u.x * B[i + 3] - u.y * B[i + 2]) < B[i + 4] + 0.25 and absf(u.x * B[i + 2] + u.y * B[i + 3]) < B[i + 5] + 0.25:
				cam.position = c + d * ((k - 1) / 12.0); return
			i += 6


func _tick() -> void:
	ctl.at = self
	ctl.drift = false
	ctl.road = {"away": 0.0, "speed": car.vf, "spin": car.yawRate, "slide": atan2(car.vl, car.vf) if car.speed > 4.0 else 0.0, "drift": false, "flow": false} if ctl.wants_road() else null
	inp = ctl.read(H)
	_keep()
	track.ref_y = car.y - car.cg; track.gather(car.x, car.z)
	car.update(inp[0], inp[1], inp[2], inp[3], H)
	track.ref_y = car.y - car.cg
	var v: float = maxf(track.solid(car), traffic.solid(car))
	thud -= H
	if v > 1.5 and thud <= 0.0:
		thud = 0.3; audio.thud(v); haptics.hit(v); chase.shake = maxf(chase.shake, minf(1.0, v / 12.0)); model.bump(v, car.get("hit_side") if car.get("hit_side") != null else 0.0)
		if v > 4.0: fx.sparks(car, v)
	haptics.update(car, H, "")
	if car.landed > 0.12 and thud <= 0.0:
		thud = 0.25; audio.land(car.landed, car.spec.mass, 0.0); model.land(car.landed); chase.land(car.landed); fx.land(car, car.landed)


# ---- what the screen says
func area(p: Vector2) -> String:
	if _spots.is_empty():
		for s in city.stops: _spots.append(Vector3(s.lx, s.lz, 0.7)); _spot_names.append(s.name)
		for s in city.places: if int(s.k) <= 2: _spots.append(Vector3(s.x, s.z, 1.0)); _spot_names.append(s.name)
	var best := -1; var bd := 9e9
	for i in _spots.size():
		var q := _spots[i]; var d := Vector2(q.x - p.x, q.y - p.y).length_squared() * q.z * q.z
		if best < 0 or d < bd: bd = d; best = i
	return _spot_names[best]


const WINDS := ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]


## Degrees clockwise from north. On the plan, north is -Z and a yaw of 0 looks south.
static func bearing(yaw: float) -> float:
	return fposmod(rad_to_deg(PI - yaw), 360.0)


static func wind(yaw: float) -> String:
	return WINDS[int(fposmod(bearing(yaw) + 22.5, 360.0) / 45.0)]


func street(e: int) -> String:
	var nm: String = city.names[city.en[e]]; var ref: String = city.names[city.er[e]]
	return nm + (" (%s)" % ref if ref != "" and not nm.contains(ref) else "") if nm != "" else ref


## The next streets that cross or leave the one you are on, in the way you are facing: [[name, metres, "left", "right" or "both sides"]]
func coming_up(n: Dictionary, yaw: float, most := 2) -> Array:
	var out := []
	if n.is_empty(): return out
	var e: int = n.edge; var on: int = city.en[e]; var a: int = city.es[e]; var s := 0.0
	for i in range(a, n.p): s += city.pts[i].distance_to(city.pts[i + 1])
	s += city.pts[n.p].distance_to(Vector2(n.x, n.z)); var fore: bool = cos(n.yaw - yaw) >= 0.0; var far: float = city.el[e] - s if fore else s
	var told := {on: true}
	for hop in 14:
		var j: int = city.eb[e] if fore else city.ea[e]; var b: int = city.es[e + 1]; a = city.es[e]
		var d: Vector2 = (city.pts[b - 1] - city.pts[b - 2]).normalized() if fore else (city.pts[a] - city.pts[a + 1]).normalized()
		var next := -1; var straight := 0.5; var here_ := {}
		for o in city.edges_at(j):
			if o == e: continue
			var away: bool = city.ea[o] == j; var q: int = city.es[o] if away else city.es[o + 1] - 1
			var r: Vector2 = (city.pts[q + (1 if away else -1)] - city.pts[q]).normalized(); var k := d.dot(r)
			if k > straight: straight = k; next = o
			if city.en[o] > 0 and not told.has(city.en[o]) and not city.ef[o] & 4:
				var side := "left" if d.cross(r) < -0.3 else ("right" if d.cross(r) > 0.3 else "ahead")
				here_[city.en[o]] = side if not here_.has(city.en[o]) or here_[city.en[o]] == side else "both sides"
		for nm in here_: told[nm] = true; out.append([city.names[nm], far, here_[nm]])
		if out.size() >= most or next < 0 or far > 1200.0: break
		e = next; fore = city.ea[e] == j; far += city.el[e]
	return out.slice(0, most)


func _side(me: Vector2, p: Vector2) -> String:
	var t := wrapf(atan2(p.x - me.x, p.y - me.y) - heading(), -PI, PI)
	return "ahead" if absf(t) < 0.7 else ("behind you" if absf(t) > 2.45 else ("to your left" if t > 0.0 else "to your right"))


## The best-known thing close by, to steer by: [name, metres, point]
func close_by(me: Vector2) -> Array:
	var best := []; var bd := 950.0
	for l in [[city.landmarks, 0.45], [city.stations, 0.75], [city.lakes, 0.8], [city.pois, 1.0]]:
		for s in l[0]:
			var d: float = Vector2(s.x - me.x, s.z - me.y).length() * l[1]
			if d < bd: bd = d; best = [s.name + (" metro station" if s.has("up") or l[0] == city.stations else ""), Vector2(s.x - me.x, s.z - me.y).length(), Vector2(s.x, s.z)]
	return best


static func far_text(m: float) -> String:
	return "%.1f km" % (m / 1000.0) if m > 950.0 else "%d m" % (maxi(1, roundi(m / 10.0)) * 10)


var _spots := PackedVector3Array()
var _spot_names := PackedStringArray()
var _told := ""


func _tell(dt: float) -> void:
	_place -= dt
	var me := here()
	if _place <= 0.0:
		_place = 0.4
		var n: Dictionary = city.nearest(me.x, me.y, 9, maxf(0.0, traffic.me_y))
		var on: bool = not n.is_empty() and n.d < 40.0
		hud.place = area(me); hud.note_sub = street(n.edge) if on else ""
		if on and hud.note_sub == "": hud.note_sub = "A lane with no name on the map"
		if not on: for s in city.parks: if Vector2(s.x, s.z).distance_to(me) < s.r * 0.6: hud.note_sub = s.name
		hud.facing = wind(heading()); hud.height = city.metres_up(me.x, me.y); hud.limit = city.ep[n.edge] if on and mode == "drive" else 0
		hud.ahead = coming_up(n, heading()) if on else []
		var c := close_by(me); hud.close = "" if c.is_empty() else "%s, %s %s" % [c[0], far_text(c[1]), _side(me, c[2])]
		if hud.place != _told:
			if _told != "" and hud.say_t <= 0.0: hud.enter(hud.place)
			_told = hud.place
		for s in city.landmarks:
			if not seen.has(s.id) and Vector2(s.x, s.z).distance_to(me) < maxf(s.w, s.d) * 0.6 + 45.0:
				seen.append(s.id); _write_soon(); sounds.play("chime", 0.9, 0.8); say("You found %s" % s.name, 3.5)
	hud.tip = {"hello": "Say hello", "snack": "Beg for a biscuit", "car": "Get in the car"}.get(walk.near, "") if mode == "dog" else ""
	if mode == "dog":
		var f: int = walk.found(); var n: int = walk.pups.size()
		hud.line = "Find the pups. Bark to call, sniff to track" if f < n else ("Take them home" if n > 0 and not walk.pups[0].home else "Free to roam")
		hud.bits = [["paw", "%d of %d pups" % [f, n]], ["heart", "%d friends" % diary.friends]]
	else:
		hud.line = ""; hud.bits = [["star", "%d of %d landmarks" % [seen.size(), city.landmarks.size()]]]
	if route:
		if route.step():
			if route.found: map.goal_line = route.line; hud.mini.goal_line = route.line
			else: say("No way through to there", 2.0)
			route = null
	hud.way = NAN
	if goal:
		var d: float = me.distance_to(goal.p)
		if d < (9.0 if mode == "dog" else 24.0):
			if not goal.home: say("You are at %s" % goal.name, 2.5); sounds.play("chime", 0.8)
			set_goal(null, "")
		else:
			var to: Vector2 = _ahead(me) - me
			hud.way = wrapf(atan2(-cam.global_basis.z.x, -cam.global_basis.z.z) - atan2(to.x, to.y), -PI, PI)
			hud.way_text = "%s, %s" % [goal.name, "%.1f km" % (d / 1000.0) if d > 950.0 else "%d m" % int(d)]
	hud.tick(dt)


## A point a little further along the route, to aim the arrow at. Asks for a new route when the old one is left behind.
func _ahead(me: Vector2) -> Vector2:
	var L: PackedVector2Array = map.goal_line
	if L.size() < 2: return goal.p
	var bi := 0; var bd := 1e18
	for i in L.size():
		var d := L[i].distance_squared_to(me)
		if d < bd: bd = d; bi = i
	if bd > 22500.0 and route == null: _find()
	var i := bi
	while i < L.size() - 1 and L[i].distance_to(me) < 28.0: i += 1
	return L[i]


func say(t: String, d: float) -> void:
	if hud: hud.say = t; hud.say_t = d


func set_goal(p, name_: String, home := false) -> void:
	map.goal_line = PackedVector2Array(); hud.mini.goal_line = PackedVector2Array(); route = null
	goal = null if p == null else {"p": p, "name": name_, "home": home}
	if goal: _find()


func _find() -> void:
	route = Route.new(city, here(), goal.p, mode == "dog" and here().distance_to(goal.p) < 1500.0)


func made_friend() -> void:
	diary.friends += 1; say(["Good dog!", "Such a good dog!", "Who's a good dog?", "Hello, you"][randi() % 4], 1.8); _write_soon()


func pups_home(n: int) -> void:
	diary.pups += n; _write_soon(); set_goal(null, ""); say("All home. What a good dog!", 4.0)
	for k in 3: get_tree().create_timer(0.16 * k).timeout.connect(sounds.play.bind("chime", 0.9, 1.0 + k * 0.25))
	get_tree().create_timer(9.0).timeout.connect(func():
		if mode == "dog" and walk.pups.size() > 0 and walk.pups[0].home: walk.begin())


func sound(n: String, g := 1.0, p := 1.0) -> void:
	if save.sound: sounds.play(n, g, p)


func _honk(m) -> void:
	var d := Vector2(m.pos.x, m.pos.z).distance_to(here())
	sound("horn", clampf(1.0 - d / 40.0, 0.1, 1.0) * 0.5, {"bus": 0.62, "truck": 0.68, "auto": 1.25, "bike": 1.4}.get(m.kind, 1.0))


func paw(k: String) -> void:
	match k:
		"act": walk.act()
		"jump": walk.jump()
		"bark": walk.bark_now()
		"sniff": walk.sniff()


# ---- map and sheets
func open_map() -> void:
	ctl.release(); map.open()
	if mode == "title": map.whole()


func close_map() -> void:
	map.visible = false


func travel(p: Dictionary) -> void:
	boot.visible = true; busy = true; audio.drive(null)
	await get_tree().process_frame
	await get_tree().process_frame
	var far := Vector2(p.x, p.z)
	if p.has("mark"): # stand back far enough to see a landmark
		far += Vector2(sin(p.yaw), cos(p.yaw)) * (p.mark.d * 0.5 + 16.0 + p.mark.w * 0.42)
	_settle({"x": far.x, "z": far.y, "yaw": p.yaw + (PI if p.has("mark") else 0.0), "exact": p.has("mark")})
	if p.has("mark"): walk.yaw = atan2(p.x - walk.x, p.z - walk.z); walk.cam_yaw = walk.yaw
	set_goal(null, ""); close_map(); hud.place = ""
	if mode == "title": hud.visible = false
	boot.visible = false; busy = false
	if mode != "title": say(p.name, 2.5)


func pause() -> void:
	if sheet != "" or mode == "title": return
	audio.drive(null)
	var b: VBoxContainer = sheets.open("pause"); b.add_child(UI.title("Paused"))
	sheets.text("%d pups home, %d friends made, %d of %d landmarks found." % [diary.pups, diary.friends, seen.size(), city.landmarks.size()])
	b.add_child(UI.spacer(10))
	b.add_child(UI.seg([["morning", "Morning"], ["noon", "Noon"], ["dusk", "Dusk"], ["night", "Night"], ["rain", "Rain"]], world.time, func(t): set_time(t); sheets.close(); pause(), "ptime"))
	b.add_child(UI.spacer(8)); b.add_child(UI.label("Car", UI.bold, 14))
	var f := UI.flow(6); b.add_child(f); var G: Array = SimData.garage()
	for i in SimData.cars().size():
		f.add_child(UI.plain(G[i].name, func(): _pick_car(i), "car_%d" % i, i == int(diary.car)))
	sheets.row([UI.go("Carry on", shut, "close"), UI.plain("Map", func(): sheets.close(); open_map(), "pmap"), UI.plain("Settings", func(): sheets.settings(), "pause_settings"), UI.plain("Title", func(): sheets.close(); _leave(), "quit")])
	sheets.hint("Streets, lakes, parks, gyms and metro lines © OpenStreetMap contributors. Bus stops and routes: Vonter/bmtc-gtfs by Vivek Matthew. Both under the Open Database Licence. Ground heights: Terrain Tiles by Mapzen, from SRTM data courtesy of the U.S. Geological Survey. Signals, benches and bins: KayKit City Builder Bits by Kay Lousberg, CC0. Buildings, people and vehicles are imagined, and hills are drawn half as steep again.")


func _leave() -> void:
	audio.drive(null); haptics.stop()
	if mode == "drive": walk.place(car.x, car.z, car.yaw)
	hud.visible = false; _title()


func _pick_car(i: int) -> void:
	diary.car = i; _write_soon(); opts.erase("car")
	if car:
		var x: float = car.x; var z: float = car.z; var w: float = car.yaw
		_make_car(); _place_car(x, z, w); audio.prepare(car.spec)
		model.visible = true
	sheets.close(); pause()


func shut() -> void:
	if sheet == "settings" and resume == "pause": sheets.close(); resume = ""; pause()
	elif sheet == "licences" and resume == "settings": resume = ""; sheets.settings()
	else: sheets.close()


func touched() -> void: saves.store()
func load_lab(_c) -> void: pass


func setting_changed(k: String) -> void:
	if k == "steerBy":
		save.tilt = save.steerBy == "tilt"
		if not ctl.simple(): save.autoGas = false
	if k in ["steerBy", "autoGas"]: ctl.release()
	save.autoGas = false # automatic gas follows a race track, and there is none here
	saves.store()
	if k in ["sound", "music"]: audio.levels()
	if k in ["quality", "look"]: scale3d = 1.0; apply_quality()
	if car and k == "assist": car.assist = save.assist / 10.0
	if car and k in ["handling", "plus"]:
		var x: float = car.x; var z: float = car.z; var w: float = car.yaw
		_make_car(); _place_car(x, z, w)


func _unhandled_key_input(_e: InputEvent) -> void: pass


func _input(e: InputEvent) -> void:
	if busy or hud == null or not (e is InputEventKey) or e.echo: return
	var k: int = e.physical_keycode if e.physical_keycode != 0 else e.keycode
	if sheet == "" and not map.visible: ctl.key(k, e.pressed)
	elif not e.pressed: ctl.key(k, false)
	if not e.pressed: return
	if k == KEY_ESCAPE:
		if map.visible: close_map()
		elif sheet != "": shut()
		else: pause()
		get_viewport().set_input_as_handled(); return
	if mode == "title" or sheet != "": return
	if k == KEY_M:
		if map.visible: close_map()
		else: open_map()
		return
	if map.visible: return
	hud.keys_mode = true
	match k:
		KEY_C: swap()
		KEY_T: recover()
		KEY_V: if mode == "drive": save.view = 1 - save.view; saves.store()
		KEY_H: hud.help_t = 12.0
	if mode == "dog":
		match k:
			KEY_SPACE: walk.jump()
			KEY_E, KEY_ENTER: walk.act()
			KEY_F: walk.bark_now()
			KEY_Q: walk.sniff()
	if Controls.is_drive_key(k): get_viewport().set_input_as_handled()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		if ctl: ctl.release()
		if _save_in > 0.0: _write_diary()
	elif what == NOTIFICATION_WM_CLOSE_REQUEST and _save_in > 0.0: _write_diary()


# ---- picture size and keeping up
func _resize() -> void:
	var w := get_window(); var px := Vector2(w.size)
	if px.x < 1 or px.y < 1: return
	var k := 1.0
	if opts.has("dpr"): k = float(opts.dpr)
	elif OS.has_feature("web"):
		var dpr = JavaScriptBridge.eval("window.devicePixelRatio"); k = maxf(1.0, float(dpr) if dpr != null else 1.0)
	elif px.y > 1200: k = px.y / 900.0
	var logical := px / k
	if logical.x > logical.y and logical.y < 360: logical *= 360.0 / logical.y
	w.content_scale_size = Vector2i(logical)
	apply_quality()


func apply_quality() -> void:
	var q: int = clampi(save.quality, 0, 2); var vp := get_viewport(); var px := Vector2(get_window().size); var dpr := px.y / maxf(1.0, vp.get_visible_rect().size.y)
	var fine: float = minf(dpr, [1.0, 1.6, 2.2][q]); var css := px / dpr
	fine = minf(fine, maxf(sqrt([1.2e6, 2.0e6, 1e12][q] / maxf(1.0, css.x * css.y)), minf(fine, 0.8)))
	fine *= scale3d
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR; vp.scaling_3d_scale = clampf(fine / dpr, 0.25, 1.0)
	vp.msaa_3d = Viewport.MSAA_DISABLED if q == 0 else (Viewport.MSAA_4X if q == 2 else Viewport.MSAA_2X)
	Engine.max_fps = 0 if q == 2 else 60
	RenderingServer.global_shader_parameter_set("ink_dot", maxf(2.2, 2.7 * fine))
	if post_rect: post_rect.visible = q > 0
	if world:
		world.set_quality(q); traffic.want = [34, 62, 90][q]; traffic.people = [18, 34, 50][q]


func _adapt(dt: float) -> void:
	var raw := dt * 1000.0
	if save.quality == 2 or raw > 250 or opts.has("fixed"): return
	ema += (raw - ema) * 0.05; held += raw
	if held > 1500 and ema > 21 and scale3d > 0.6: scale3d = maxf(0.6, scale3d * 0.86); held = 0; ema = 16; apply_quality()


# ---- what the city remembers
func _read_diary() -> void:
	if opts.has("fresh") or not FileAccess.file_exists(DIARY): return
	var d = JSON.parse_string(FileAccess.get_file_as_string(DIARY))
	if not d is Dictionary: return
	for k in ["friends", "pups", "car"]: if d.get(k) is float: diary[k] = int(d[k])
	if d.get("time") in World.TIMES: diary.time = d.time
	if d.get("seen") is Array: seen = d.seen


func _write_soon() -> void: _save_in = 1.5


func _write_diary() -> void:
	_save_in = -1.0
	if opts.has("fresh"): return
	diary.seen = seen
	var f := FileAccess.open(DIARY, FileAccess.WRITE)
	if f: f.store_string(JSON.stringify(diary))


func _exit_tree() -> void:
	UI.on_click = Callable()
	if audio:
		audio._silence()
		for p in audio.find_children("*", "AudioStreamPlayer", true, false): p.stop(); p.stream = null
