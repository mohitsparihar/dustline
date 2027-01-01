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
			"at": g.walk.place(float(p[1]), float(p[2]), float(p[3]), true); g._build(g.walk.x, g.walk.z); g.walk.cam_yaw = float(p[3]); g.traffic.clear(); await _frames(0.3)
			"see": # the nearest bus stop, gym, pink trees or steep street, from a little way off
				var c = g.city; var me: Vector2 = g.here(); var best = null; var bd := 9e9
				if p[1] == "halt":
					for h in c.he.size():
						var q = c.along(c.he[h], c.ht[h]); var d: float = q[0].distance_to(me)
						if c.hc[h] >= 3 and c.ec[c.he[h]] <= 4 and d < bd: bd = d; var l = Vector2(q[1].y, -q[1].x) * (1.0 if c.hs[h] else -1.0); best = [q[0] - l * 5.0 - q[1] * 5.0, atan2(l.x * 5 + q[1].x * 3, l.y * 5 + q[1].y * 3)]
				elif p[1] == "gym":
					for q in c.sports:
						var d := Vector2(q[0], q[1]).distance_to(me)
						if int(q[3]) == 0 and d < bd: bd = d; best = [Vector2(q[0], q[1]) + Vector2(sin(q[2]), cos(q[2])) * 12.0, q[2] + PI]
				elif p[1] == "guide":
					for t in g.world.find_children("*", "Label3D", true, false):
						var d := Vector2(t.position.x, t.position.z).distance_to(me)
						if absf(t.pixel_size - 0.0088) < 0.00005 and d < bd: bd = d; var f := Vector2(sin(t.rotation.y), cos(t.rotation.y)); best = [Vector2(t.position.x, t.position.z) + f * 15.0, t.rotation.y + PI]
				elif p[1] == "sign":
					for t in g.world.find_children("*", "Label3D", true, false):
						var d := Vector2(t.position.x, t.position.z).distance_to(me)
						if absf(t.pixel_size - 0.0066) < 0.00005 and t.visibility_range_end == 85.0 and d < bd: bd = d; var f := Vector2(sin(t.rotation.y), cos(t.rotation.y)); best = [Vector2(t.position.x, t.position.z) + f * 3.5, t.rotation.y + PI]
				elif p[1] == "hill":
					for i in range(0, c.major, 3):
						if c.el[i] < 250 or c.ef[i] & 38: continue
						var a: Vector2 = c.pts[c.es[i]]; var b: Vector2 = c.pts[c.es[i + 1] - 1]; var d: float = a.distance_to(me) * 0.02 - absf(c.land(a.x, a.y) - c.land(b.x, b.y)) / a.distance_to(b) * 3000.0
						if d < bd: bd = d; var t: Vector2 = c.pts[c.es[i] + 1] - a; best = [a + t * 0.3, atan2(t.x, t.y)]
				g.walk.place(best[0].x, best[0].y, best[1], true); g._build(g.walk.x, g.walk.z); g.walk.cam_yaw = best[1]; g.traffic.clear(); await _frames(0.3)
				print("see ", p[1], " at ", best, " in ", g.area(best[0]))
			"count": # what the scene is made of
				var n := {}
				for m in g.world.find_children("*", "MultiMeshInstance3D", true, false):
					if not m.is_visible_in_tree(): continue
					var k = g.world.Kit._made.find_key(m.multimesh.mesh); var t: int = m.multimesh.mesh.surface_get_array_index_len(0) / 3
					if not n.has(k): n[k] = [0, t]
					n[k][0] += m.multimesh.instance_count
				for k in n: print("  ", k, " ", n[k][0], " x ", n[k][1], " = ", n[k][0] * n[k][1])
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
