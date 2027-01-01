extends SceneTree
## Checks the Bengaluru free roam without drawing it.
##   godot --headless -s res://tests/city_test.gd -- --fresh --fixed --save=user://citytest.json
var g
var fails := 0
var passes := 0

func _initialize() -> void: _go.call_deferred()

func ok(c: bool, what: String) -> void:
	if c: passes += 1
	else: fails += 1
	print(("PASS " if c else "FAIL ") + what)

func run(sec: float) -> void:
	for i in maxi(1, int(sec * 60.0)):
		g._process(1.0 / 60.0)
		if i % 30 == 0: await process_frame

func key(k: int, down: bool) -> void:
	var e := InputEventKey.new(); e.keycode = k; e.physical_keycode = k; e.pressed = down; g._input(e)

func me() -> Vector2: return Vector2(g.walk.x, g.walk.z)

func path(a: String, b: String):
	var p: Dictionary = g.stop(a); var q: Dictionary = g.stop(b)
	var r = preload("res://scripts/city/city_route.gd").new(g.city, Vector2(p.x, p.z), Vector2(q.x, q.z))
	var n := 0
	while not r.step(20000) and n < 4000: n += 1
	return r

func _go() -> void:
	g = load("res://bengaluru.tscn").instantiate(); root.add_child(g); g.set_process(false)
	while g.busy or g.city == null: await process_frame
	var c = g.city
	ok(c.stops.size() >= 40 and c.landmarks.size() == 16, "%d places and %d landmarks" % [c.stops.size(), c.landmarks.size()])
	for id in ["hsr", "ecity", "bellandur", "marathahalli"]: ok(not g.stop(id).is_empty() and g.stop(id).id == id, id + " is in the city")

	# Every place can be visited, has streets and houses round it, and leaves you on open ground.
	var bad := []; var poor := []
	for s in c.stops:
		await g.travel(s); await run(0.1)
		var n: Dictionary = c.nearest(g.walk.x, g.walk.z)
		if n.is_empty() or n.d > 25.0 or me().distance_to(Vector2(s.x, s.z)) > 30.0: bad.append(s.id)
		g.walk.ground.gather(g.walk.x, g.walk.z)
		if g.walk._push(g.walk.ground, me(), 0.2, 0.0).distance_to(me()) > 0.05: bad.append(s.id + " inside something")
		var k: Vector2i = c.cell_at(s.x, s.z); var houses := 0
		for i in range(-1, 2):
			for j in range(-1, 2):
				if c.has(k + Vector2i(i, j)): var q: int = c.id(k + Vector2i(i, j)); houses += c.cbi[q + 1] - c.cbi[q]
		if houses < 40: poor.append("%s %d" % [s.id, houses])
	ok(bad.is_empty(), "all places can be visited %s" % [bad])
	ok(poor.is_empty(), "all places are built up %s" % [poor])
	bad.clear()
	for m in c.landmarks:
		await g.travel({"x": m.x, "z": m.z, "yaw": m.yaw, "name": m.name, "mark": m}); await run(0.1)
		if not g.world.marks.has(m.id): bad.append(m.id)
		g.walk.ground.gather(g.walk.x, g.walk.z)
		if g.walk._push(g.walk.ground, me(), 0.2, 0.0).distance_to(me()) > 0.05: bad.append(m.id + " inside something")
		if g.walk.pups.is_empty(): bad.append(m.id + " no pups")
	ok(bad.is_empty(), "all landmarks can be visited %s" % [bad])

	for r in [["hsr", "ecity"], ["ecity", "mg"], ["bellandur", "marathahalli"], ["hebbal", "hsr"]]:
		var p = path(r[0], r[1]); var l := me()
		ok(p.found and p.line.size() > 10, "a way from %s to %s, %.1f km" % [r[0], r[1], p.metres / 1000.0])

	# The dog
	await g.travel(g.stop("hsr")); g._start("dog"); await run(0.3)
	ok(g.mode == "dog" and g.walk.pups.size() == 3, "three pups are lost")
	var a := me(); key(KEY_W, true); await run(1.5); key(KEY_W, false)
	var walked := me().distance_to(a); ok(walked > 2.5, "the dog walks, %.1f m" % walked)
	await run(0.5); a = me(); key(KEY_SHIFT, true); key(KEY_W, true); await run(1.5); key(KEY_W, false); key(KEY_SHIFT, false)
	ok(me().distance_to(a) > walked * 1.2, "and runs faster, %.1f m" % me().distance_to(a))
	key(KEY_SPACE, true); await run(0.15); key(KEY_SPACE, false); ok(g.walk.y > g.walk.ground.gh + 0.3, "jumps"); await run(1.2); ok(not g.walk.air, "and lands")
	g.walk.sniff(); await run(0.5); ok(g.walk.scent_line.size() > 1, "sniffing finds a trail")
	var spots := []
	for p in g.walk.pups:
		g.walk.ground.gather(p.x, p.z)
		if g.walk._push(g.walk.ground, Vector2(p.x, p.z), 0.15, 0.0).distance_to(Vector2(p.x, p.z)) > 0.05: spots.append(p.name)
	ok(spots.is_empty(), "no pup is stuck in a wall %s" % [spots])
	for i in 3:
		var q = g.walk.lost(); g.walk.x = q.x + 5.0; g.walk.z = q.z; g.walk.bark_wait = 0.0; await run(0.1); key(KEY_F, true); await run(0.1); key(KEY_F, false); await run(0.3)
		ok(g.walk.found() == i + 1, "a bark calls pup %d" % (i + 1))
	g.walk.x = g.walk.home.x + 1.0; g.walk.z = g.walk.home.z; await run(2.0)
	ok(g.diary.pups == 3 and g.walk.pups[0].home, "the pups get home")

	# The traffic
	var left := 0; var all := 0
	await run(3.0)
	for m in g.traffic.movers:
		if m.foot or m.turn.size() > 0 or c.ef[m.e] & 1: continue
		all += 1; left += int(m.off > 0.0)
	ok(all > 5 and left == all, "traffic keeps to the left, %d of %d" % [left, all])

	# The car
	g._start("drive"); g.recover(); g.traffic.want = 0; g.traffic.people = 0; g.traffic.clear(); await run(0.4); a = Vector2(g.car.x, g.car.z); key(KEY_W, true); await run(3.0)
	ok(Vector2(g.car.x, g.car.z).distance_to(a) > 15.0, "the car drives, %.0f m" % Vector2(g.car.x, g.car.z).distance_to(a)); key(KEY_W, false)
	ok(absf(g.car.y) < 30.0 and not is_nan(g.car.x), "and stays on the ground")
	g.set_goal(Vector2(g.stop("ecity").x, g.stop("ecity").z), "Electronic City"); await run(4.0); ok(g.map.goal_line.size() > 10, "the map shows a way while driving")
	for t in ["noon", "dusk", "night", "rain", "morning"]: g.set_time(t); await run(0.05)
	ok(g.world.time == "morning", "every time of day loads")
	g.open_map(); await run(0.1); ok(g.map.visible, "the map opens"); g.close_map()
	g._write_diary(); ok(g.diary.pups == 3, "progress is kept")
	print("%d passed, %d failed" % [passes, fails]); quit(1 if fails else 0)
