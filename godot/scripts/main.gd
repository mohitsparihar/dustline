extends Node3D
## Dustline for Godot: screens, flow and input routing (port of src/main.js).

const Data = preload("res://scripts/sim/data.gd")
const Saves = preload("res://scripts/saves.gd")
const UI = preload("res://scripts/ui/ui.gd")
const Controls = preload("res://scripts/controls.gd")
const MapView = preload("res://scripts/ui/map_view.gd")
const GarageView = preload("res://scripts/ui/garage_view.gd")
const Hud = preload("res://scripts/ui/hud.gd")
const Sheets = preload("res://scripts/ui/sheets.gd")
const Race = preload("res://scripts/race.gd")
const Online = preload("res://scripts/online.gd")
const Friends = preload("res://scripts/friends.gd")
const Account = preload("res://scripts/account.gd")
const Progress = preload("res://scripts/progress.gd")

var opts := {}
var saves := Saves.new()
var save: Dictionary
var ctl
var audio
var haptics
var cam: Camera3D
var ui: Control
var map
var garage_view
var hud
var sheets
var wait: Control
var boot: Control
var turn: Control
var screen := "map"
var sel := -1
var sheet := ""
var resume := ""
var race = null
var waiting := false
var laptop := true
var web_phone := false
var frozen := false
var scale3d := 1.0
var ema := 16.0
var held := 0.0
var online
var friends
var account
var sync


func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1)
		opts[kv[0]] = kv[1] if kv.size() > 1 else "1"
	if OS.has_feature("web"):
		var q = JavaScriptBridge.eval("location.search")
		if q is String:
			for kv in q.trim_prefix("?").split("&", false):
				var p = kv.split("=")
				opts[p[0]] = p[1] if p.size() > 1 else "1"
	laptop = not (OS.has_feature("mobile") or opts.has("touch"))
	if OS.has_feature("web") and DisplayServer.is_touchscreen_available() and not opts.has("keys"):
		web_phone = bool(JavaScriptBridge.eval("matchMedia('(pointer: coarse)').matches"))
		laptop = not web_phone
	saves.load_from(opts.get("save", "user://dustline.json"), not laptop)
	save = saves.d
	online = Online.new(); online.name = "Online"; add_child(online)
	friends = Friends.new(); friends.name = "Friends"; friends.game = self; friends.net = online; add_child(friends)
	sync = Progress.new(); sync.game = self; sync.net = online
	account = Account.new(); account.name = "Account"; account.game = self; account.net = online; account.sync = sync; add_child(account)
	online.changed = func(): if sheet == "friends" and friends.view == "home": friends.home()
	UI.init()
	ctl = Controls.new(save)
	audio = load("res://scripts/audio.gd").new()
	add_child(audio)
	audio.setup(save)
	haptics = load("res://scripts/haptics.gd").new(save)
	UI.on_click = audio.click

	cam = Camera3D.new()
	cam.fov = 46; cam.near = 0.4; cam.far = 6500
	add_child(cam)
	var layer := CanvasLayer.new()
	add_child(layer)
	ui = Control.new(); ui.theme = UI.theme; ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	UI.fill(ui)
	layer.add_child(ui)
	hud = Hud.new(); hud.game = self; hud.ctl = ctl; hud.keys_mode = laptop
	ui.add_child(hud)
	garage_view = GarageView.new(); garage_view.game = self
	ui.add_child(garage_view)
	map = MapView.new(); map.game = self
	ui.add_child(map)
	sheets = Sheets.new(); sheets.game = self
	ui.add_child(sheets)
	wait = _cover("Unfolding the road", 44)
	turn = _cover("Turn your phone sideways to drive", 32)
	boot = _boot_cover()
	get_tree().root.size_changed.connect(_resize)
	_resize()
	apply_quality()
	go("map")
	map.paint()
	_hide_boot()
	if opts.has("look"): save.look = int(opts.look)
	if opts.has("plus"): save.plus = opts.plus == "1"
	if opts.has("car"): save.car = int(opts.car)
	if opts.has("mode"): save.handling = Data.preset(opts.mode)
	if opts.has("stage"):
		var i := stage_index(opts.stage)
		if i >= 0:
			sel = i; start(i)
	if opts.has("join"):
		friends.open(str(opts.join))
	if online.signed():
		sync.run()


func stage_index(id: String) -> int:
	if id.is_valid_int(): return int(id)
	var st: Array = Data.stages()
	for i in st.size():
		if st[i].id == id: return i
	return -1


func _cover(t: String, fs: int) -> Control:
	var c := ColorRect.new(); c.color = UI.SUN; UI.fill(c); c.visible = false
	var l := UI.label(t, UI.big, fs, UI.INK, true)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER; l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	UI.fill(l); c.add_child(l); ui.add_child(c)
	return c


func _boot_cover() -> Control:
	var c := ColorRect.new()
	c.color = UI.INK
	UI.fill(c)
	c.mouse_filter = Control.MOUSE_FILTER_STOP
	var col := UI.vbox(8)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	UI.fill(col)
	c.add_child(col)
	var logo := TextureRect.new()
	logo.texture = load("res://icon.png")
	logo.custom_minimum_size = Vector2(112, 112)
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	col.add_child(logo)
	var title := UI.label("Dustline", UI.big, 64, UI.SUN, false)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(title)
	var line := UI.label("Opening the map", UI.body, 16, Color("f1f4e6"), false)
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(line)
	var powered := UI.label("Powered by Godot", UI.body, 13, Color(1, 1, 1, 0.7), false)
	powered.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(powered)
	ui.add_child(c)
	return c


func _hide_boot() -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	if boot:
		boot.visible = false


## Lay the interface out in the same units as the original's CSS pixels.
func _resize() -> void:
	var w := get_window()
	var px := Vector2(w.size)
	if px.x < 1 or px.y < 1: return
	var k := 1.0
	if opts.has("dpr"):
		k = float(opts.dpr)
	elif OS.has_feature("mobile"):
		k = maxf(1.0, minf(px.x, px.y) / 400.0)
	elif OS.has_feature("web"):
		k = maxf(1.0, DisplayServer.screen_get_scale())
		var dpr = JavaScriptBridge.eval("window.devicePixelRatio")
		if dpr != null: k = maxf(1.0, float(dpr))
	elif px.y > 1200:
		k = px.y / 900.0
	var logical := px / k
	if logical.x > logical.y and logical.y < 360:
		logical *= 360.0 / logical.y
	w.content_scale_size = Vector2i(logical)
	turn.visible = not laptop and px.y > px.x
	apply_quality()


func apply_quality() -> void:
	var q: int = clampi(save.quality, 0, 2)
	var vp := get_viewport()
	var px := Vector2(get_window().size)
	var dpr := px.y / maxf(1.0, vp.get_visible_rect().size.y)
	# Balanced: 2 canvas pixels per CSS pixel. Large windows still drop to the budget.
	var fine: float = minf(dpr, [1.0, 2.0, 2.2][q])
	var most: float = [1.4e6, 2.2e6, 1e12][q]
	var css := px / dpr
	fine = minf(fine, maxf(sqrt(most / maxf(1.0, css.x * css.y)), minf(fine, 0.85)))
	if q == 0 and dpr <= 1.0: fine = 0.8
	fine *= scale3d
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	vp.scaling_3d_scale = clampf(fine / dpr, 0.25, 1.0)
	vp.msaa_3d = Viewport.MSAA_DISABLED if q == 0 else (Viewport.MSAA_4X if q == 2 else Viewport.MSAA_2X)
	Engine.max_fps = 0 if q == 2 else 60
	RenderingServer.global_shader_parameter_set("ink_dot", maxf(2.5, 3.1 * fine))
	if race: race.world.set_quality(q)


func _adapt(dt: float) -> void:
	var raw := dt * 1000.0
	if save.quality == 2 or raw > 250 or opts.has("fixed"): return
	ema += (raw - ema) * 0.05; held += raw
	var floor_scale := 0.5 if save.quality == 0 else 0.75  # Balanced stays near the old picture
	if held > 1200 and ema > 20 and scale3d > floor_scale:
		scale3d = maxf(floor_scale, scale3d * 0.84); held = 0; ema = 16; apply_quality()


func go(s: String) -> void:
	screen = s
	map.visible = s == "map"
	garage_view.visible = s == "garage"
	hud.visible = s == "race"
	audio.want_music = s != "race"
	if s != "race": audio.drive(null)
	get_viewport().disable_3d = s == "map"


func drop_race() -> void:
	haptics.stop()
	ctl.at = null
	if race:
		remove_child(race); race.queue_free(); race = null


func garage() -> void:
	go("garage"); drop_race(); garage_view.open(self)


func to_map() -> void:
	if friends: friends.drop()
	drop_race(); garage_view.close(); go("map"); map.pick(sel)


func _wait(cb: Callable) -> void:
	waiting = true; wait.visible = true; audio.want_music = false
	await get_tree().process_frame
	await get_tree().process_frame
	cb.call()
	waiting = false; wait.visible = false


func load_race() -> void:
	if web_phone and save.fill:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
	_wait(func(): start(maxi(0, sel)))


func load_lab(c: Dictionary) -> void:
	sheets.close(); resume = ""
	_wait(func(): _start(c, true))


func start(i: int) -> void:
	_start(Data.stages()[i], false)


func _start(s: Dictionary, lab: bool) -> void:
	drop_race(); garage_view.close()
	go("race")
	race = Race.new()
	add_child(race)
	race.start(self, s, lab)
	ema = 16; held = -2000


func restart() -> void:
	if race: race.restart()


func recover() -> void:
	if race: race.recover()


func settings() -> void:
	sheets.settings()


func touched() -> void:
	save.touched = Time.get_unix_time_from_system() * 1000.0
	saves.store()
	if online and online.signed():
		sync.run()


func setting_changed(k: String) -> void:
	if k == "steerBy":
		save.tilt = save.steerBy == "tilt"
		if not ctl.simple(): save.autoGas = false
	if k == "steerBy" or k == "autoGas":
		ctl.release()
	if k == "handling":
		touched()
	else:
		saves.store()
	if race:
		race.run.help(save.assist / 10.0)
		if race.ghost: race.ghost.visible = save.ghost
	if k == "sound" or k == "music": audio.levels()
	if k == "quality" or k == "look":
		scale3d = 1.0; apply_quality()
	if screen == "map" and (k == "handling" or k == "points" or k == "plus"):
		map.paint()


func pause() -> void:
	if not race or sheet != "" or race.run.state == "done": return
	audio.drive(null)
	var b: VBoxContainer = sheets.open("pause")
	b.add_child(UI.title("Paused"))
	sheets.text("%s, %s" % [race.stage.name, UI.fmt(race.run.t)])
	sheets.row([UI.go("Keep driving", shut, "close"), UI.plain("Restart stage", func(): sheets.close(); restart(), "restart"),
		UI.plain("Settings", settings, "pause_settings"), UI.plain("Leave stage", func(): sheets.close(); to_map(), "quit")])


func show_result(r) -> void:
	var R: Dictionary = r.result
	var b: VBoxContainer = sheets.open("result")
	sheets.text(R.head)
	var big := UI.label(UI.fmt(R.t, 2), UI.big, 76, UI.ROAD)
	big.set_meta("id", "result_time")
	var trim := MarginContainer.new()
	trim.add_theme_constant_override("margin_top", -8); trim.add_theme_constant_override("margin_bottom", -10)
	trim.add_child(big)
	b.add_child(trim)
	sheets.text(R.line)
	if R.drift != "":
		b.add_child(UI.spacer(4)); b.add_child(UI.rich(R.drift))
	b.add_child(UI.spacer(8))
	var both := UI.flow(22, 8)
	both.add_child(map.stamps(r.stage, r.preset, R.t, 72, 13))
	if save.points:
		var t: Control = map.tickets(r.stage, r.preset, R.pts, Vector2(78, 44), 13, false)
		t.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		both.add_child(t)
	b.add_child(both)
	if friends:
		var standing: String = friends.standing_text()
		if standing != "":
			sheets.hint(standing)
		sheets.row([UI.plain("Friends", board_here, "result_board")])
	sheets.row([UI.go("Run it again", func(): sheets.close(); restart(), "restart"), UI.plain("Change car", func(): sheets.close(); garage(), "car"),
		UI.plain("Back to map", func(): sheets.close(); to_map(), "quit")])


func account_home() -> void:
	account.home()


func friends_home() -> void:
	friends.open()


func board_here() -> void:
	if sel >= 0:
		friends.board(Data.stages()[sel].id)
	else:
		friends.home()


func drive_stage(id: String) -> void:
	var i := stage_index(id)
	if i >= 0:
		sel = i
		start(i)


func signed() -> void:
	if screen == "map":
		map.paint()


func cloud_changed(_names: Array) -> void:
	if screen == "map":
		map.paint()
	elif screen == "garage":
		garage_view.open(self)


func shut() -> void:
	if account: account.hide_google()
	if sheet == "settings" and resume == "pause":
		sheets.close(); resume = ""; pause()
	elif sheet == "licences" and resume == "settings":
		resume = ""; settings()
	else:
		sheets.close()


func back() -> bool:
	if waiting: return true
	if sheet == "result":
		sheets.close(); to_map()
	elif sheet != "": shut()
	elif screen == "race": pause()
	elif screen == "garage": to_map()
	elif sel >= 0: map.pick(-1)
	else: return false
	return true


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		if not back(): get_tree().quit()
	elif what == NOTIFICATION_APPLICATION_RESUMED:
		if audio: audio.pause(false)
	elif what == NOTIFICATION_APPLICATION_FOCUS_OUT or what == NOTIFICATION_APPLICATION_PAUSED:
		if ctl: ctl.release()
		if race and not opts.has("fixed") and (OS.has_feature("mobile") or what == NOTIFICATION_APPLICATION_PAUSED):
			pause()
		if what == NOTIFICATION_APPLICATION_PAUSED and audio: audio.pause(true)


func _input(e: InputEvent) -> void:
	if e is InputEventKey and not e.echo:
		var k: int = e.physical_keycode if e.physical_keycode != 0 else e.keycode
		ctl.key(k, e.pressed)
		if not e.pressed: return
		if screen == "race" and sheet == "" and Controls.is_drive_key(k):
			hud.keys_mode = true
			get_viewport().set_input_as_handled()
		elif k == KEY_ESCAPE:
			back(); get_viewport().set_input_as_handled()
		elif k == KEY_R and race and sheet == "":
			restart()
		elif k == KEY_T and sheet == "":
			recover()


func _process(dt: float) -> void:
	if screen == "race" and race and not waiting and not frozen and (sheet == "" or sheet == "result"):
		_adapt(dt)
		race.frame(dt)


func _exit_tree() -> void:
	UI.on_click = Callable()
	if audio and audio.is_inside_tree():
		audio._silence()
		for p in audio.find_children("*", "AudioStreamPlayer", true, false):
			p.stop(); p.stream = null
