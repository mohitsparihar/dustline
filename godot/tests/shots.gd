extends SceneTree
## Renders screenshots for comparison. godot --resolution 1280x720 -s res://tests/shots.gd -- --fixed --save=/tmp/s.json --out=/tmp/shots --jobs=map,stage:munnar:12

var g
var out := "/tmp/shots"


func _initialize() -> void:
	_go.call_deferred()


func frames(n := 3) -> void:
	for i in n: await process_frame


func shot(name: String) -> void:
	await frames(4)
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/g_%s.png" % [out, name])
	print("shot ", name)


func settle() -> void:
	g.map.unfold_t = 2.0; g.map.unfold.queue_redraw()
	g.map.flap_t = 1.0 if g.sel >= 0 else 0.0
	if g.map.target >= 0: g.map.scroll = g.map.target; g.map.target = -1.0
	g.map._layout()


func _go() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--save="): DirAccess.remove_absolute(a.substr(7))
	g = load("res://main.tscn").instantiate()
	root.add_child(g)
	out = g.opts.get("out", out)
	DirAccess.make_dir_recursive_absolute(out)
	g.save.quality = int(g.opts.get("q", "2")); g.apply_quality()
	await frames(3)
	for j in String(g.opts.get("jobs", "map")).split(","):
		var p := j.split(":")
		match p[0]:
			"map":
				g.sheets.close(); g.save.car = 0; g.save.page = "india"; g.sel = -1; g.to_map(); settle(); await shot("map")
				g.map.pick(11); settle(); await shot("map2")
				g.garage(); await frames(2); g.garage_view.drag = true; g.garage_view.spin = 1.0; g.garage_view.car.rotation.y = 1.0; await shot("garage")
				g.garage_view.drag = false
				g.to_map(); g.map._page("japan"); settle(); await shot("japan")
				g.settings(); await shot("set1")
				g.sheets.tab = "drive"; g.settings(); await shot("set2")
				g.sheets.tab = "more"; g.settings(); await shot("set3")
				g.sheets.close()
			"stage":
				g.save.car = int(p[3]) if p.size() > 3 else 4
				if p.size() > 4:
					g.save.handling = p[4]; g.save.steerBy = "tilt"; g.setting_changed("steerBy")
				g.sel = g.stage_index(p[1]); g.start(g.sel); g.frozen = true; g.race.auto = true
				g.race.skip(float(p[2]))
				if g.opts.has("nohelp"): g.hud.help_t = 0; g.hud.fade.help = 0.0; g.hud.tick(0.0)
				else: g.hud.help_t = 5.0; g.hud.tick(1.0)
				await shot(p[1])
			"slide":
				g.save.car = 4; g.save.handling = "fusion"
				g.sel = g.stage_index(p[1]); g.start(g.sel); g.frozen = true; g.race.auto = true
				g.race.driver = load("res://scripts/sim/slider.gd").new()
				g.race.skip(float(p[2]), false)
				var n := 0
				while n < 1500 and not (n > 60 and g.race.car.slide.mode == 1 and g.race.car.slide.time > 1.0):
					g.race.skip(0.1); n += 6
				g.hud.help_t = 0; g.hud.fade.help = 0.0; g.hud.tick(0.0)
				await shot(p[1] + "_slide")
				g.save.handling = "rally"
			"easy":
				g.save.car = 4; g.save.handling = "fusion"; g.save.steerBy = p[1]; g.save.autoGas = p[2] == "1"; g.setting_changed("steerBy")
				g.sel = g.stage_index("munnar"); g.start(g.sel); g.frozen = true; g.race.auto = true
				g.race.skip(12)
				await shot("easy_" + p[1])
				g.pause(); g.sheets.tab = "steer"; g.settings(); await shot("easy_set")
				g.sheets.tab = "drive"; g.settings(); await shot("easy_drive")
				g.sheets.close(); g.resume = ""
			"end":
				g.save.car = 4; g.sel = g.stage_index(p[1]); g.start(g.sel); g.frozen = true; g.race.auto = true
				g.race.skip(10); g.pause(); await shot("pause"); g.shut()
				while g.race.run.state != "done": g.race.skip(5)
				g.show_result(g.race); await shot("result"); g.sheets.close()
			"off":
				g.save.car = 4; g.sel = g.stage_index(p[1]); g.start(g.sel); g.frozen = true; g.race.auto = true
				g.race.skip(8)
				var c = g.race.car
				c.x += cos(c.yaw) * 12; c.z -= sin(c.yaw) * 12
				g.race.auto = false; g.race.skip(0.3); await shot("off")
	quit()
