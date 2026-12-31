extends SceneTree
## Scripted tour for recording: godot --write-movie out.avi --fixed-fps 30 -s res://tests/demo.gd -- --fixed --save=/tmp/demo.json

var g


func _initialize() -> void:
	_go.call_deferred()


func wait(sec: float) -> void:
	for i in int(sec * 30): await process_frame


func drive(id: String, car: int, mode: String, skip: float, sec: float) -> void:
	g.save.car = car; g.save.handling = mode
	g.sel = g.stage_index(id)
	g.start(g.sel)
	var r = g.race
	r.auto = true
	if mode == "drift" or mode == "fusion": r.driver = load("res://scripts/sim/slider.gd").new()
	r.skip(skip, false)
	r.skip(1.0)
	g.hud.help_t = 0; g.hud.delta_t = 0
	await wait(sec)


func _go() -> void:
	DirAccess.remove_absolute("/tmp/demo.json")
	g = load("res://main.tscn").instantiate()
	root.add_child(g)
	g.save.quality = 1; g.save.look = 1; g.save.plus = true; g.apply_quality()
	g.sel = g.stage_index("copperleaf")
	g.to_map(); await wait(2.0)
	g.garage(); await wait(2.0)
	await drive("copperleaf", 6, "fusion", 8, 7)
	await drive("amboli", 4, "fusion", 14, 5)
	await drive("mandalpatti", 2, "fusion", 12, 5)
	await drive("khardung", 4, "fusion", 25, 4)
	await drive("ecr", 3, "rally", 20, 4)
	await drive("northwind", 6, "fusion", 18, 4)
	quit()
