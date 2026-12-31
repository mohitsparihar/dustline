extends SceneTree
## Draw calls, triangles and script cost at fixed points. godot --resolution 1280x720 -s res://tests/perf.gd -- --fixed --save=/tmp/perf.json [--look=N]

func _initialize() -> void:
	_go.call_deferred()

func _go() -> void:
	DirAccess.remove_absolute("/tmp/perf.json")
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	g.save.quality = int(g.opts.get("q", "1")); g.apply_quality()
	var tot := [0.0, 0.0, 0.0, 0.0]
	var ids := ["munnar", "delhi", "khardung", "sam", "zuluk", "ecr", "copperleaf", "northwind"]
	for id in ids:
		g.save.car = 4; g.save.handling = "flow"
		var t0 := Time.get_ticks_msec()
		g.start(g.stage_index(id)); g.frozen = true
		var load_ms := Time.get_ticks_msec() - t0
		g.race.auto = true
		g.race.skip(14)
		var dc := 0.0; var tri := 0.0; var cost := 0.0
		for k in 4:
			var a := Time.get_ticks_usec()
			for i in 30: g.race.frame(1 / 60.0)
			cost += (Time.get_ticks_usec() - a) / 30000.0
			for i in 3: await process_frame
			dc += RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
			tri += RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
		print("%-11s draws %4d  tris %7d  script %.2f ms  load %d ms" % [id, dc / 4, tri / 4, cost / 4, load_ms])
		tot[0] += dc / 4; tot[1] += tri / 4; tot[2] += cost / 4; tot[3] += load_ms
	var n := ids.size()
	print("%-11s draws %4d  tris %7d  script %.2f ms  load %d ms" % ["average", tot[0] / n, tot[1] / n, tot[2] / n, tot[3] / n])
	quit()
