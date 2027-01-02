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

	var lost := []
	for n in g.world.Kit.BLENDER:
		var m = g.world.Kit._from_blender(n)
		if m == null or m.surface_get_array_index_len(0) < 300 or m.surface_get_arrays(0)[Mesh.ARRAY_COLOR].size() == 0: lost.append(n)
	ok(lost.is_empty(), "every Blender model loads, with its colours %s" % [lost])

	# Knowing where you are
	var mg: Dictionary = g.stop("mg"); var hs: Dictionary = g.stop("hsr")
	ok(absi(c.metres_up(mg.x, mg.z) - 920) < 12, "MG Road is %d m above the sea" % c.metres_up(mg.x, mg.z))
	var lo := 9999; var hi := 0
	for s in c.stops: var m: int = c.metres_up(s.x, s.z); lo = mini(lo, m); hi = maxi(hi, m)
	ok(hi - lo > 60 and lo > 690 and hi < 980, "the city has high and low ground, %d to %d m" % [lo, hi])
	ok(g.wind(PI) == "north" and g.wind(0.0) == "south" and g.wind(PI / 2) == "east" and g.wind(-PI / 2) == "west", "the compass is right")
	for id in ["hsr", "ecity", "bellandur", "marathahalli", "mg"]: ok(g.area(Vector2(g.stop(id).lx, g.stop(id).lz)) == g.stop(id).name, "%s is called %s" % [id, g.stop(id).name])
	ok(c.he.size() > 4000 and c.sports.size() > 500 and c.pois.size() > 500 and c.bloom.size() > 5, "%d bus stops, %d gyms and playgrounds, %d places to steer by" % [c.he.size(), c.sports.size(), c.pois.size()])
	var wrong := 0
	for h in c.he.size():
		var e: int = c.he[h]
		if c.ht[h] < 0.0 or c.ht[h] > c.el[e] or c.names[c.hn[h]] == "" or c.names[c.hr[h]] == "" or (c.ef[e] & 1 and c.hs[h] == 0): wrong += 1
	ok(wrong == 0, "every bus stop is on a street, on the left, with a name and routes")

	# Every place can be visited, has streets and houses round it, and leaves you on open ground.
	var bad := []; var poor := []; var under := []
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
		if g.cam.position.y < c.land(g.cam.position.x, g.cam.position.z) + 0.05: under.append(s.id)
		if absf(g.walk.dog.position.y - c.land(g.walk.x, g.walk.z) - g.walk.y) > 0.2: under.append(s.id + " dog")
		if houses < 40: poor.append("%s %d" % [s.id, houses])
	ok(bad.is_empty(), "all places can be visited %s" % [bad])
	ok(under.is_empty(), "the dog and the camera are on the ground everywhere %s" % [under])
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

	# What the screen says
	await g.travel(hs); await run(0.6)
	ok(g.hud.place == "HSR Layout" and g.hud.note_sub != "" and g.hud.facing != "" and g.hud.height > 850, "the card reads: %s, %s, facing %s, %d m" % [g.hud.place, g.hud.note_sub, g.hud.facing, g.hud.height])
	ok(g.hud.ahead.size() > 0 and g.hud.close != "", "and says what is next: %s / %s" % [g.hud.ahead, g.hud.close])
	var n_: Dictionary = c.nearest(g.walk.x, g.walk.z); var f_: Array = g.coming_up(n_, g.walk.yaw); var b_: Array = g.coming_up(n_, g.walk.yaw + PI)
	ok(f_ != b_, "looking the other way gives other streets")
	ok(g.hud.mini._lane_names(200.0).size() > 2 and g.map._mains().size() > 2000, "the maps have street names to write")

	# The traffic
	var left := 0; var all := 0
	await run(3.0)
	for m in g.traffic.movers:
		if m.foot or m.turn.size() > 0 or c.ef[m.e] & 1: continue
		all += 1; left += int(m.off > 0.0)
	ok(all > 5 and left == all, "traffic keeps to the left, %d of %d" % [left, all])

	var at := -1 # a bus calls at a stop
	for h in c.he.size(): if c.ht[h] > 60.0 and c.hs[h] == 1 and c.ec[c.he[h]] <= 4: at = h; break
	var q_: Array = c.along(c.he[at], c.ht[at]); await g.travel({"x": q_[0].x, "z": q_[0].y, "yaw": 0.0, "name": "stop"}); g.traffic.want = 0; g.traffic.people = 0; g.traffic.clear(); g.traffic.me = q_[0]; g.traffic.me_y = 99.0
	var bus = g.traffic.Mover.new(); bus.kind = "bus"; bus.e = c.he[at]; bus.dir = 1; bus.s = c.ht[at] - 30.0; bus.v = 8.0; g.traffic._offset(bus); g.traffic._at(bus); g.traffic.movers.append(bus); g.traffic._first = false
	var stood := false
	for i in 480:
		g.traffic.update(1.0 / 60.0, i / 60.0)
		if bus.hold > 0.0 and absf(bus.s - c.ht[at]) < 3.0: stood = true
	ok(stood and bus.last == at and bus.route != "", "a %s bus calls at %s" % [bus.route, c.names[c.hn[at]]]); g.apply_quality()

	# The car
	g._start("drive"); g.recover(); g.traffic.want = 0; g.traffic.people = 0; g.traffic.clear(); await run(0.4); a = Vector2(g.car.x, g.car.z); key(KEY_W, true); await run(3.0)
	ok(Vector2(g.car.x, g.car.z).distance_to(a) > 15.0, "the car drives, %.0f m" % Vector2(g.car.x, g.car.z).distance_to(a)); key(KEY_W, false)
	ok(absf(g.car.y) < 30.0 and not is_nan(g.car.x), "and stays on the ground")
	ok(absf((g.hillside.transform * Vector3(g.car.x, g.car.y, g.car.z)).y - g.car.y - c.land(g.car.x, g.car.z)) < 0.05, "which goes up and down")
	g.set_goal(Vector2(g.stop("ecity").x, g.stop("ecity").z), "Electronic City"); await run(4.0); ok(g.map.goal_line.size() > 10, "the map shows a way while driving")
	for t in ["noon", "dusk", "night", "rain", "morning"]: g.set_time(t); await run(0.05)
	ok(g.world.time == "morning", "every time of day loads")
	g.open_map(); await run(0.1); ok(g.map.visible, "the map opens"); g.close_map()
	g._write_diary(); ok(g.diary.pups == 3, "progress is kept")
	print("%d passed, %d failed" % [passes, fails]); quit(1 if fails else 0)
