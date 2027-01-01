extends SceneTree
## Pictures of the city. godot --resolution 1280x720 -s res://tests/city_shots.gd -- --out=/tmp/shots --at=hsr,mg --time=morning
const Data = preload("res://scripts/city/city_data.gd")
const World = preload("res://scripts/city/city_world.gd")

class Car:
	var x := 0.0; var y := 0.0; var z := 0.0; var yaw := 0.0; var vx := 0.0; var vz := 0.0; var speed := 0.0

func _initialize() -> void: _go.call_deferred()

func _go() -> void:
	var o := {"out": "/tmp/shots", "at": "mg", "time": "morning", "q": "2", "up": "4.2"}
	for a in OS.get_cmdline_user_args():
		var kv := a.trim_prefix("--").split("=", true, 1); o[kv[0]] = kv[1] if kv.size() > 1 else "1"
	var t0 := Time.get_ticks_msec()
	var city = Data.get_city()
	print("load ms ", Time.get_ticks_msec() - t0)
	var w = World.new(); root.add_child(w); t0 = Time.get_ticks_msec(); w.setup(city); print("setup ms ", Time.get_ticks_msec() - t0)
	w.set_quality(int(o.q))
	RenderingServer.global_shader_parameter_set("ink_dot", 3.1)
	var cam := Camera3D.new(); cam.fov = 55; cam.near = 0.4; cam.far = 6500; root.add_child(cam)
	for id in String(o.at).split(","):
		for tm in String(o.time).split(","):
			w.set_time(tm)
			var c := Car.new(); var p = null
			for s in city.stops: if s.id == id: p = s
			if p == null:
				for s in city.landmarks: if s.id == id: p = {"x": s.x + sin(s.yaw) * maxf(s.w, 50) * 1.15, "z": s.z + cos(s.yaw) * maxf(s.w, 50) * 1.15, "yaw": s.yaw + PI}
			c.x = p.x; c.z = p.z; c.yaw = p.yaw
			var n = city.nearest(c.x, c.z); c.y = n.h
			var up := float(o.up)
			cam.position = Vector3(c.x - sin(c.yaw) * 9, c.y + up, c.z - cos(c.yaw) * 9); cam.look_at(Vector3(c.x + sin(c.yaw) * 12, c.y + 1.5 + (up - 4.2) * 0.25, c.z + cos(c.yaw) * 12))
			t0 = Time.get_ticks_msec(); w.at = Vector2i(1 << 20, 0); w.update(3.0, cam.position, c)
			while not w.work(1000000): pass
			print(id, " cells ms ", Time.get_ticks_msec() - t0)
			for i in 3: await process_frame
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/%s_%s.png" % [o.out, id, tm])
			print("draws ", Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), " tris ", Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	quit()
