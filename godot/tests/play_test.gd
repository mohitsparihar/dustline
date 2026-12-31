extends SceneTree
## Scripted playthrough: menu -> garage -> race -> results, with real input events.
## godot --headless --fixed-fps 60 -s res://tests/play_test.gd -- --fixed --save=user://test.json [--touch]

var g
var fails := 0
var passes := 0
var touch := false


func _initialize() -> void:
	_go.call_deferred()


func ok(c: bool, what: String) -> void:
	if c: passes += 1
	else: fails += 1
	print(("PASS " if c else "FAIL ") + what)


func frames(n := 2) -> void:
	for i in n: await process_frame


func find(id: String, n: Node = null) -> Control:
	if n == null: n = g.ui
	if n is Control and not n.visible: return null
	if n.has_meta("id") and n.get_meta("id") == id: return n
	for c in n.get_children():
		var r := find(id, c)
		if r: return r
	return null


func _xf(p: Vector2) -> Vector2:
	return root.get_final_transform() * p


func press(p: Vector2, down: bool, id := 0) -> void:
	if touch:
		var e := InputEventScreenTouch.new(); e.index = id; e.position = _xf(p); e.pressed = down
		Input.parse_input_event(e)
	else:
		var e := InputEventMouseButton.new(); e.button_index = MOUSE_BUTTON_LEFT; e.position = _xf(p); e.global_position = e.position; e.pressed = down
		e.button_mask = MOUSE_BUTTON_MASK_LEFT if down else 0
		Input.parse_input_event(e)
	Input.flush_buffered_events()


func move(p: Vector2, rel: Vector2, id := 0) -> void:
	if touch:
		var e := InputEventScreenDrag.new(); e.index = id; e.position = _xf(p); e.relative = rel
		Input.parse_input_event(e)
	else:
		var e := InputEventMouseMotion.new(); e.position = _xf(p); e.global_position = e.position; e.relative = rel; e.button_mask = MOUSE_BUTTON_MASK_LEFT
		Input.parse_input_event(e)
	Input.flush_buffered_events()


func tap(p: Vector2) -> void:
	if not touch:
		var e := InputEventMouseMotion.new(); e.position = _xf(p); e.global_position = e.position
		Input.parse_input_event(e); Input.flush_buffered_events()
	await frames(1)
	press(p, true); await frames(1)
	press(p, false); await frames(2)


func click(id: String) -> void:
	var c := find(id)
	if c == null:
		ok(false, "found " + id); return
	var p := c.get_parent()
	while p:
		if p is ScrollContainer:
			p.ensure_control_visible(c); await frames(2); break
		p = p.get_parent()
	await tap(c.get_global_rect().get_center())


func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.keycode = k; e.physical_keycode = k; e.pressed = down
	Input.parse_input_event(e); Input.flush_buffered_events()


func hit(k: int) -> void:
	key(k, true); await frames(1); key(k, false); await frames(1)


func _go() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--save="): DirAccess.remove_absolute(a.substr(7))
		if a == "--touch": touch = true
	root.size = Vector2i(1280, 720)
	g = load("res://main.tscn").instantiate()
	root.add_child(g)
	await frames(5)
	ok(g.screen == "map" and g.ui.size.x >= 800, "opens on the map (%s)" % g.ui.size)
	if touch: ok(g.save.handling == "medium" and g.save.steerBy == "thumb" and not g.save.autoGas, "new phone player starts with Medium and thumb steering")
	else: ok(g.save.handling == "medium", "Medium is the default handling")
	ok(g.map.here.size() == 20, "20 roads on the India page")

	# scroll the map by dragging
	var y: float = g.map.size.y * 0.98
	press(Vector2(600, y), true); await frames(1)
	for i in 10:
		move(Vector2(600 - (i + 1) * 30, y), Vector2(-30, 0)); await frames(1)
	press(Vector2(300, y), false); await frames(2)
	ok(g.map.scroll > 200, "dragging scrolls the map")
	g.map.scroll = 0; g.map.vel = 0; await frames(2)

	await click("page_japan")
	ok(g.map.here.size() == 11 and g.save.page == "japan", "Japan switch shows 11 roads")
	await click("page_india")
	ok(g.map.here.size() == 20, "back to India")

	# settings
	await click("friends")
	ok(g.sheet == "friends", "Friends opens the friends screen")
	ok(find("fr_name") != null or find("fr_join") != null, "Friends asks for a nickname or shows groups")
	await click("close")
	await click("account")
	ok(g.sheet == "account", "Sign in opens the account screen")
	await click("close")
	await click("settings")
	ok(g.sheet == "settings", "settings open")
	if touch:
		ok(find("set_steerBy_0") != null and find("slide_wheelSens") == null, "steering choice shown")
		await click("set_autoGas_1")
		ok(g.save.autoGas, "automatic gas chosen")
		await click("set_steerBy_1")
		ok(g.save.steerBy == "arrows" and g.save.autoGas, "button steering chosen")
		await click("set_steerBy_2")
		ok(g.save.steerBy == "tilt" and g.save.tilt and not g.save.autoGas, "tilt chosen, automatic gas off")
	else:
		ok(find("set_steerBy_0") == null, "no thumb steering choice on a laptop")
	var s := find("slide_wheelSens")
	g.sheets.sc.ensure_control_visible(s); await frames(2)
	await tap(s.get_global_rect().position + Vector2(s.size.x - 16, s.size.y / 2))
	ok(g.save.wheelSens >= 9, "slider changes wheel sensitivity")
	g.save.wheelSens = 5
	await click("tab_drive")
	await click("set_handling_1")
	ok(g.save.handling == "medium", "handling set to Medium")
	ok(g.save.plus, "enhanced physics on by default")
	await click("set_plus_1")
	ok(not g.save.plus, "classic physics can be chosen")
	await click("set_plus_0")
	await click("set_view_1")
	ok(g.save.view == 1, "high camera chosen")
	await click("set_view_0")
	await click("tab_more")
	await click("set_look_0")
	ok(g.save.look == 0, "classic graphics can be chosen")
	await click("set_look_1")
	await click("set_quality_0")
	ok(g.save.quality == 0, "picture quality changes")
	await click("close")
	ok(g.sheet == "", "settings close")

	# garage
	await click("pin_mumbai")
	ok(g.sel == 11, "stage picked")
	await frames(40)
	var choose := find("garage")
	ok(choose != null and choose.get_global_rect().end.y <= g.ui.size.y + 1.0, "Choose a car stays on screen")
	root.size = Vector2i(568, 320)
	await frames(10)
	g.map.pick(g.sel)
	await frames(30)
	choose = find("garage")
	var cr: Rect2 = choose.get_global_rect() if choose else Rect2()
	ok(choose != null and cr.position.y >= 0.0 and cr.end.y <= g.ui.size.y + 1.0 and cr.position.x >= 0.0 and cr.end.x <= g.ui.size.x + 1.0, "Choose a car stays on a short phone screen (%s)" % g.ui.size)
	root.size = Vector2i(1280, 720)
	await frames(8)
	g.map.pick(g.sel)
	await frames(20)
	await click("garage")
	ok(g.screen == "garage", "garage opens")
	root.size = Vector2i(568, 320)
	await frames(10)
	var last := find("car_7")
	var lr: Rect2 = last.get_global_rect() if last else Rect2()
	ok(last != null and lr.position.y >= 0.0 and lr.end.y <= g.ui.size.y + 1.0 and lr.end.x <= g.ui.size.x + 1.0, "every car stays on a short phone screen (%s)" % g.ui.size)
	root.size = Vector2i(1280, 720)
	await frames(8)
	await click("car_4")
	ok(g.save.car == 4, "car chosen")
	await click("paint_1")
	ok(g.save.paint[4] == 1, "paint chosen")
	await click("tune_2")
	ok(g.save.setup[4] == 2, "Rally power chosen")
	await click("drive")
	await frames(6)
	ok(g.screen == "race" and g.race != null, "race loads")
	if g.race == null: quit(1); return
	var r = g.race
	ok(r.car.bhp == 420 and r.preset == "medium", "race uses chosen car, power and handling")
	ok(r.chase0 != null and r.chase0.pace == "Home" and g.hud.delta.begins_with("Chase the Home car"), "pace car offered")
	await frames(10)
	ok(r.run.state == "count" and g.hud.count == "3", "countdown shows")
	r.skip(3.3, false)
	ok(r.run.state == "run", "race starts")

	# drive by hand
	if touch:
		var pr: Dictionary = g.hud.pedal_rects()
		var gas: Rect2 = pr.gas
		press(Vector2(gas.get_center().x, gas.end.y - gas.size.y * 0.4), true, 1)
		await frames(20)
		var half_hi := 0.95 if r.car.slide != null else 0.6
		ok(r.run.inp[1] > 0.2 and r.run.inp[1] < half_hi, "analog gas pedal, half pressed (%.2f)" % r.run.inp[1])
		move(Vector2(gas.get_center().x, gas.position.y + 5), Vector2(0, -50), 1)
		await frames(90)
		ok(r.run.inp[1] > 0.95 and r.car.speed > 3, "full gas moves the car")
		var c: Vector2 = g.hud.wheel_rect().get_center()
		press(c + Vector2(0, -60), true, 2); await frames(1)
		for i in 10:
			move(c + Vector2(0, -60).rotated(0.1 * (i + 1)), Vector2(5, 2), 2); await frames(1)
		ok(r.run.inp[0] > 0.2, "wheel steers right (%.2f)" % r.run.inp[0])
		press(c, false, 2)
		press(pr.hand.get_center(), true, 3); await frames(2)
		ok(r.run.inp[3] == 1.0, "handbrake")
		press(pr.hand.get_center(), false, 3)
		move(pr.brake.get_center(), Vector2(-100, 0), 1); await frames(10)
		ok(r.run.inp[2] > 0.2 and r.run.inp[1] == 0.0, "thumb slides from gas to brake")
		press(pr.brake.get_center(), false, 1); await frames(5)
		g.ctl.fake_tilt = 0.0; g.ctl.centre(); g.ctl.fake_tilt = 15.0
		await frames(30)
		ok(r.run.inp[0] > 0.2, "tilt steers (%.2f)" % r.run.inp[0])
		g.ctl.fake_tilt = NAN
		await tap(g.hud.reset_rect().get_center())
	else:
		key(KEY_UP, true); await frames(120)
		ok(r.car.speed > 5 and g.hud.keys_mode, "Up arrow accelerates")
		key(KEY_RIGHT, true); await frames(15)
		ok(r.run.inp[0] > 0.2, "Right arrow steers")
		key(KEY_RIGHT, false); key(KEY_A, true); await frames(20)
		ok(r.run.inp[0] < -0.2, "A steers left")
		key(KEY_A, false); key(KEY_SPACE, true); await frames(2)
		ok(r.run.inp[3] == 1.0, "Space is the handbrake")
		key(KEY_SPACE, false); key(KEY_UP, false)
		key(KEY_S, true); await frames(10)
		ok(r.run.inp[2] > 0.2, "S brakes")
		key(KEY_S, false)
		await hit(KEY_T)
	ok(r.run.resets >= 1, "reset puts the car back")

	if touch:
		await tap(g.hud.pause_rect().get_center())
		await click("pause_settings")
		await click("tab_steer")
		await click("set_steerBy_0")
		await click("set_autoGas_1")
		await click("close"); await click("close")
		ok(not g.hud.pedal_rects().has("gas"), "gas pedal hidden with automatic gas")
		await frames(90)
		ok(r.run.inp[1] > 0.3 and r.car.speed > 3, "automatic gas drives")
		var tp: Vector2 = g.hud.tray_rect().get_center()
		press(tp, true, 2); await frames(1)
		move(tp + Vector2(60, 0), Vector2(60, 0), 2); await frames(15)
		ok(r.run.inp[0] > 0.3 and g.hud.easy_x > 0.9, "thumb steers right (%.2f)" % r.run.inp[0])
		press(tp, false, 2)
		g.save.steerBy = "arrows"; g.setting_changed("steerBy")
		var lp: Vector2 = g.hud.way_rects()[0].get_center()
		press(lp, true, 2); await frames(20)
		ok(r.run.inp[0] < -0.05, "left button steers left (%.2f)" % r.run.inp[0])
		press(lp, false, 2)
		var hp: Vector2 = g.hud.pedal_rects().hand.get_center()
		press(hp, true, 3); await frames(3)
		ok(r.run.inp[3] == 1.0, "Drift button")
		press(hp, false, 3)
		g.save.steerBy = "tilt"; g.setting_changed("steerBy")

	# pause
	if touch: await tap(g.hud.pause_rect().get_center())
	else: await hit(KEY_ESCAPE)
	ok(g.sheet == "pause", "pause opens")
	var t0: float = r.run.t
	await frames(10)
	ok(r.run.t == t0, "clock stops while paused")
	await click("pause_settings")
	ok(g.sheet == "settings", "settings from pause")
	await click("close")
	ok(g.sheet == "pause", "back to pause")
	await click("close")
	ok(g.sheet == "", "resume")

	# finish with the automatic driver
	r.auto = true
	var seen := {}
	while r.run.state != "done" and r.run.tick < 30000:
		r.simulate()
		if r.run.tick % 6 == 0:
			r.present(0.1)
			if r.hud.note != null: seen.note = true
			if r.hud.place != "": seen.place = true
			if r.hud.drift_a != "": seen.drift = true
			if r.hud.delta.ends_with(" Home"): seen.split = true
	ok(r.run.state == "done", "stage finished in %.1f s" % r.run.t)
	for k in ["note", "place", "drift", "split"]:
		ok(seen.has(k), "HUD showed " + k)
	await frames(90)
	ok(g.sheet == "result", "results shown")
	ok(r.rich == 1 and r.plus, "race runs with enhanced graphics and physics")
	var book: Dictionary = g.saves.book("medium+")
	ok(not g.saves.book("medium").best.has("mumbai"), "enhanced records kept apart from classic")
	ok(book.best.has("mumbai") and book.drift.get("mumbai", 0) > 0, "time and drift points saved")
	ok(not g.saves.book("easy+").best.has("mumbai") and not g.saves.book("hard+").best.has("mumbai"), "records kept per handling mode")
	await click("restart")
	ok(r.run.state == "count" and r.chase0.pace == "", "restart chases own ghost")
	if not touch:
		r.skip(4, false); await hit(KEY_R)
		ok(r.run.state == "count", "R restarts")
	r.skip(4, false)
	g.pause(); await frames(2)
	await click("quit")
	await frames(3)
	ok(g.screen == "map" and g.race == null, "back on the map")
	var again = load("res://scripts/saves.gd").new()
	again.load_from(g.saves.path)
	ok(again.book("medium+").best.has("mumbai") and again.d.car == 4 and again.load_ghost("medium+", "mumbai").size() > 100, "save and ghost survive a reload")
	print("%d passed, %d failed" % [passes, fails])
	quit(1 if fails else 0)
