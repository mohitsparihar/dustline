extends SceneTree
## Each driving mode starts on a road and the car moves under power.
## godot --headless --fixed-fps 60 -s res://tests/modes_test.gd

const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Saves = preload("res://scripts/saves.gd")

var fails := 0
var passes := 0


func ok(c: bool, what: String) -> void:
	if c: passes += 1
	else: fails += 1
	print(("PASS " if c else "FAIL ") + what)


func _initialize() -> void:
	_go.call_deferred()


func _go() -> void:
	var H := Data.handling()
	ok(Sim.modes() == ["easy", "medium", "hard"], "menus offer Easy, Medium and Hard")
	ok(Data.all().defaultPreset == "medium", "Medium is the default mode")
	ok(H.easy.steer > H.medium.steer and H.medium.steer > H.hard.steer, "steering help falls from Easy to Hard")
	ok(H.easy.guard > 0.0 and H.medium.guard > 0.0 and H.hard.get("guard", 0.0) == 0.0, "road help is on for Easy and Medium, off for Hard")
	ok(H.easy.grip > H.medium.grip and H.medium.grip > H.hard.grip, "grip falls from Easy to Hard")
	ok(H.hard.slide > H.medium.slide and H.easy.get("slide", 0.0) == 0.0, "Hard allows the most slide")
	var fusion: Dictionary = H.fusion
	var same := true
	for k in fusion:
		if k == "name":
			continue
		same = same and H.medium.get(k) == fusion[k]
	ok(same, "Medium matches the previous Fusion drive")
	ok(Saves.book_id("easy", true) == "easy+" and Saves.book_id("medium", true) == "medium+" and Saves.book_id("hard", false) == "hard", "each mode keeps its own records")
	ok(Saves.book_id("fusion", true) == "medium+" and Saves.book_id("arcade", true) == "easy+" and Saves.book_id("pro", true) == "hard+", "old records map onto the three modes")

	DirAccess.remove_absolute("user://modes.json")
	var g = load("res://main.tscn").instantiate()
	root.add_child(g)
	await process_frame
	g.frozen = true
	ok(g.save.plus, "enhanced car is the default")
	ok(g.save.handling == "medium", "a new game starts on Medium")

	var stage := 0
	for i in Data.stages().size():
		if Data.stages()[i].id == "munnar":
			stage = i
	for mode in Sim.modes():
		g.save.handling = mode
		g.save.plus = true
		g.start(stage)
		var r = g.race
		ok(r != null and r.preset == mode and r.plus and r.book_id == mode + "+", "%s starts with the enhanced car" % mode)
		r.skip(3.4, false)
		ok(r.run.state == "run", "%s countdown finishes" % mode)
		var s0: float = r.run.s
		for k in 180:
			r.run.step(0.0, 1.0, 0.0, 0.0)
		ok(r.car.speed > 8.0 and r.run.s > s0 + 15.0 and is_finite(r.car.y), "%s drives (%.0f km/h, %.0f m)" % [mode, r.car.speed * 3.6, r.run.s - s0])
		g.to_map()
		await process_frame

	# Old Fusion save opens as Medium and keeps that time.
	var w := FileAccess.open("user://modes-old.json", FileAccess.WRITE)
	w.store_string('{"handling":"fusion","plus":true,"books":{"fusion+":{"best":{"munnar":{"t":150.0,"car":0,"tune":0,"preset":"fusion","splits":[]}},"drift":{}}}}')
	w.close()
	var s = Saves.new()
	s.load_from("user://modes-old.json")
	ok(s.d.handling == "medium" and s.book("medium+").best.has("munnar"), "a Fusion save opens as Medium with its record")
	DirAccess.remove_absolute("user://modes-old.json")

	print("%d passed, %d failed" % [passes, fails])
	quit(1 if fails else 0)
