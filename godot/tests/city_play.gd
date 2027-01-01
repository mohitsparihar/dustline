extends SceneTree
## Plays the city from a list of steps and saves pictures. Needs a display (xvfb-run is fine).
##   godot -s res://tests/city_play.gd -- --fresh --fixed --at=hsr --mode=dog --out=/tmp/shots --do=wait:1,key:W:2,shot:run
## Steps: wait:s  key:K:s  tap:K  shot:name  time:t  map  close  go:stop  pick:stop  car:speed:s  pup  info
var g
var out := "/tmp"

func _initialize() -> void: _go.call_deferred()

func _frames(sec: float) -> void:
	# A fixed step keeps runs alike however slow the machine draws.
	for i in maxi(1, int(sec * 30.0)):
		g._process(1.0 / 30.0)
		if i % 6 == 0: await process_frame

func _key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.keycode = k; e.physical_keycode = k; e.pressed = down; g._input(e)

func _go() -> void:
	var todo := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--do="): todo = a.substr(5)
		if a.begins_with("--out="): out = a.substr(6)
	var t0 := Time.get_ticks_msec()
	g = load("res://bengaluru.tscn").instantiate(); root.add_child(g); g.set_process(false)
	while g.busy or g.city == null: await process_frame
	print("ready ms ", Time.get_ticks_msec() - t0)
	for s in todo.split(",", false):
		var p := s.split(":")
		match p[0]:
			"wait": await _frames(float(p[1]))
			"key":
				_key(OS.find_keycode_from_string(p[1]), true); await _frames(float(p[2])); _key(OS.find_keycode_from_string(p[1]), false)
			"tap": _key(OS.find_keycode_from_string(p[1]), true); _key(OS.find_keycode_from_string(p[1]), false); await _frames(0.1)
			"time": g.set_time(p[1]); await _frames(0.1)
			"map": g.open_map(); await process_frame; await process_frame
			"zoom": g.map.zoom = float(p[1]); await process_frame
			"close": g.close_map()
			"start": g._start(p[1]); await _frames(0.2)
			"go": await g.travel(g.stop(p[1])); await _frames(0.2)
			"mark":
				for m in g.city.landmarks: if m.id == p[1]: await g.travel({"x": m.x, "z": m.z, "yaw": m.yaw, "name": m.name, "mark": m})
				await _frames(0.3)
			"pick": var q = g.stop(p[1]); g.map.choose(q); g.map.mid = Vector2(q.x, q.z); await process_frame
			"way": var q = g.stop(p[1]); g.set_goal(Vector2(q.x, q.z), q.name); await _frames(1.0)
			"pup":
				var q = g.walk.lost(); if q: g.walk.place(q.x + 1.5, q.z, 0.0); g.walk.x = q.x + 1.2; g.walk.z = q.z; g._build(q.x, q.z); await _frames(0.3)
			"home": g.walk.x = g.walk.home.x; g.walk.z = g.walk.home.z; await _frames(1.5)
			"sheet": g.pause(); await process_frame; await process_frame
			"yaw": g.walk.cam_yaw = float(p[1]); g.walk.yaw = float(p[1])
			"cam": g.walk.cam_yaw = g.walk.yaw + float(p[1]); g.walk.cam_pitch = float(p[2]); g.walk.cam_free = 99.0; await _frames(0.1)
			"info":
				for m in g.city.landmarks:
					if Vector2(m.x - g.walk.x, m.z - g.walk.z).length() < 400: print("  ", m, " bearing ", atan2(m.x - g.walk.x, m.z - g.walk.z), " cam ", g.walk.cam_yaw, " shown ", g.world.marks.has(m.id), " at ", g.walk.x, ",", g.walk.z)
				print("at ", g.here(), " y ", g.walk.y, " mode ", g.mode, " place ", g.hud.place, " / ", g.hud.note_sub, " movers ", g.traffic.movers.size(), " pups ", g.walk.found(), "/", g.walk.pups.size(), " car ", [snappedf(g.car.speed, 0.1), snappedf(g.car.y, 0.01)] if g.car else "-")
			"shot":
				await process_frame
				await RenderingServer.frame_post_draw
				root.get_texture().get_image().save_png("%s/%s.png" % [out, p[1]])
				print("shot ", p[1], " draws ", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " tris ", Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	print("done")
	quit()
