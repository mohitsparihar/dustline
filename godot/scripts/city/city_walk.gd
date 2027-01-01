extends Node3D
## On foot, or rather on paws: you are the street's dog. Run, jump, bark, sniff, greet people, and bring lost pups home.

const Dog = preload("res://scripts/city/dog.gd")
const Ground = preload("res://scripts/city/city_ground.gd")
const Kit = preload("res://scripts/city/city_kit.gd")
const Route = preload("res://scripts/city/city_route.gd")
const WALK := 3.4
const RUN := 8.6
const NAMES := ["Bonda", "Chutney", "Idli", "Pepper", "Mysore Pak", "Bisi", "Ragi", "Jaggery", "Coconut", "Filter", "Dosa", "Vada"]

var game
var city
var world
var ground
var dog
var on := false
# the same names as a car, so the world and the map can follow either
var x := 0.0
var y := 0.0
var z := 0.0
var yaw := 0.0
var vx := 0.0
var vz := 0.0
var speed := 0.0
var vy := 0.0
var air := false
var boost := 0.0
var cam_yaw := 0.0
var cam_pitch := 0.24
var cam_free := 0.0
var cam_d := 4.0
var cam_at := Vector3.ZERO
var stick := Vector2.ZERO
var hurry := false
var pups: Array = []          # {node, x, z, y, found, yaw, v, name}
var home := Vector3.ZERO
var nest: Node3D
var trail := PackedVector3Array()
var near := ""                # what the action button would do now
var near_at := Vector2.ZERO
var greeted := {}
var scent: MultiMeshInstance3D
var scent_t := 0.0
var scent_line := PackedVector2Array()
var scent_find
var hearts: Array = []
var birds: Array = []
var bird_mm: MultiMeshInstance3D
var wing_mm: MultiMeshInstance3D
var bark_wait := 0.0
var _idle := 0.0
var _turn := 0.0
var _puff := 0.0


func setup(g, c, w) -> void:
	game = g; city = c; world = w
	ground = Ground.new(c); ground.extra = w.posts_near
	dog = Dog.new().build(0); add_child(dog)
	nest = Node3D.new(); add_child(nest)
	var n := Kit.Geo.new()
	n.cyl(0.95, 1.05, 0.05, 0, 0.03, 0, Color("e2452b"), 20).cyl(0.72, 0.8, 0.07, 0, 0.05, 0, Color("f6f0e0"), 20).cyl(0.5, 0.56, 0.09, 0, 0.06, 0, Color("2b8c96"), 20)
	n.box(1.3, 0.75, 0.9, 1.5, 0.42, 0, Color("c9a26b")).box(0.62, 0.5, 0.06, 1.5, 0.3, 0.45, Color("23222e")).prism(1.6, 0.42, 1.15, 1.5, 1.0, 0, Color("2f6fc0")).cyl(0.16, 0.2, 0.1, -1.1, 0.06, 0.3, Color("b9bcc0"), 12).cyl(0.13, 0.13, 0.11, -1.1, 0.065, 0.3, Color("4aa3c0"), 12)
	var mi := MeshInstance3D.new(); mi.mesh = n.done(); mi.material_override = Kit.mat("city_prop"); nest.add_child(mi)
	scent = _pool("paw", 60); bird_mm = _pool("pigeon", 40); wing_mm = _pool("wing", 80)
	visible = false


func _pool(kind: String, n: int) -> MultiMeshInstance3D:
	if kind == "paw" and not Kit._made.has("paw"):
		var g := Kit.Geo.new(); var c := Color(1, 1, 1, 0.2)
		g.cyl(0.085, 0.085, 0.02, 0, 0, -0.03, c, 10)
		for k in 4: g.cyl(0.034, 0.034, 0.02, -0.09 + k * 0.06, 0, 0.085 if k in [1, 2] else 0.05, c, 8)
		Kit._made["paw"] = g.done()
	var mm := MultiMesh.new(); mm.transform_format = MultiMesh.TRANSFORM_3D; mm.use_colors = true; mm.use_custom_data = true; mm.mesh = Kit.mesh(kind); mm.instance_count = n
	for i in n: mm.set_instance_color(i, Color.WHITE)
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new(); mi.multimesh = mm; mi.material_override = Kit.mat("city_prop"); mi.custom_aabb = AABB(Vector3(-1e5, -1e3, -1e5), Vector3(2e5, 2e3, 2e5))
	if kind == "paw": mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


## Put the dog on the pavement beside a place.
func place(px: float, pz: float, pyaw: float, exact := false) -> void:
	var n: Dictionary = city.nearest(px, pz)
	x = px; z = pz; yaw = pyaw; y = 0.0
	if not n.is_empty() and not exact:
		var o: float = city.ew[n.edge] * 0.1 + 1.0
		var l := Vector2(cos(n.yaw), -sin(n.yaw))
		if city.ef[n.edge] & 8 == 0 and Vector2(px - n.x, pz - n.z).dot(l) < 0.0: l = -l
		y = n.h
		if y < 1.0: x = n.x + l.x * o; z = n.z + l.y * o
	vx = 0.0; vz = 0.0; speed = 0.0; vy = 0.0; air = false
	ground.ref_y = y; ground._at = Vector2(INF, INF); ground.gather(x, z)
	for i in 4: # clear of lamp posts, trees and walls
		var q := _push(ground, Vector2(x, z), 0.35, 0.0); x = q.x; z = q.y
	ground.sample(x, z); y = ground.gh
	cam_yaw = yaw; cam_d = 4.0; cam_at = Vector3(x, y + 0.6, z); trail.clear(); scent_t = 0.0; scent_line.clear(); scent.multimesh.visible_instance_count = 0
	_birds()


func _free_spot(a: Vector2, r0: float, r1: float):
	var g = Ground.new(city); g.extra = world.posts_near
	for k in 260:
		var q := a + Vector2.from_angle(randf() * TAU) * randf_range(r0, r1 * (1.0 + k / 90.0))
		var c: Vector2i = city.cell_at(q.x, q.y)
		if not city.has(c): continue
		var id: int = city.id(c); var n: int = city.csi[id + 1] - city.csi[id]
		if n == 0: continue
		var i: int = city.cs[city.csi[id] + randi() % n]; var e: int = city.pe[i]
		if (city.ec[e] < 3 and k < 160) or city.ec[e] == 0 or city.ef[e] & (2 | 4 | 32) or city.pf[i] & 1: continue
		var d: Vector2 = city.pts[i + 1] - city.pts[i]
		if d.length() < 4.0: continue
		var l := Vector2(d.y, -d.x).normalized()
		var p: Vector2 = city.pts[i] + d * 0.5 + l * (city.ew[e] * 0.1 + 0.75)
		var f := p.distance_to(a)
		if f < r0 * 0.7 or f > r1 * (1.3 + k / 90.0): continue
		g._at = Vector2(INF, INF); g.gather(p.x, p.y)
		if _push(g, p, 0.6, 0.0).distance_to(p) < 0.05: return p
	return null


## A new walk: three pups have wandered off nearby.
func begin() -> void:
	for p in pups: p.node.queue_free()
	pups.clear(); greeted.clear()
	# The kennel stands a little way along the same pavement, so it is the first thing you see.
	var n: Dictionary = city.nearest(x, z); home = Vector3(x + cos(yaw) * 3.6 + sin(yaw) * 2.5, y, z - sin(yaw) * 3.6 + cos(yaw) * 2.5); var hy := yaw
	if not n.is_empty() and n.d < 30.0:
		var d := Vector2(sin(n.yaw), cos(n.yaw)); var l := Vector2(d.y, -d.x)
		if cos(n.yaw - yaw) < 0.0: d = -d
		var side := signf((Vector2(x, z) - Vector2(n.x, n.z)).dot(l)); var o: float = city.ew[n.edge] * 0.1 + 1.25
		for k in [5.0, -5.0, 8.0, -8.0, 3.5]:
			var p: Vector2 = Vector2(n.x, n.z) + l * side * o + d * k; var m: Dictionary = city.nearest(p.x, p.y)
			if m.d > city.ew[m.edge] * 0.1 + 0.9 and m.h < 0.6 and _push(ground, p, 0.8, 0.0).distance_to(p) < 0.1:
				home = Vector3(p.x, 0.13, p.y); hy = atan2(d.x, d.y); break
	nest.position = home; nest.get_child(0).custom_aabb = AABB(Vector3(-4, city.land(home.x, home.z) - 3.0, -4), Vector3(8, 8, 8)); nest.rotation.y = hy + PI * 1.5
	nest.visible = true
	var names := NAMES.duplicate(); names.shuffle()
	for k in 3:
		var s = _free_spot(Vector2(x, z), 45.0 + k * 45.0, 110.0 + k * 60.0)
		if s == null: continue
		var d := Dog.new().build([4, 2, 1][k], true); add_child(d); d.sit_to = 1.0
		pups.append({"node": d, "x": s.x, "z": s.y, "y": 0.13, "found": false, "home": false, "yaw": randf() * TAU, "v": 0.0, "name": names[k], "cry": randf() * 4.0})
	game.say("%s, %s and %s have wandered off" % [pups[0].name, pups[1].name, pups[2].name] if pups.size() == 3 else "The pups have wandered off", 4.0)


func found() -> int:
	return pups.filter(func(p): return p.found).size()


func lost():
	var best = null; var bd := 1e18
	for p in pups:
		if p.found: continue
		var d := Vector2(p.x - x, p.z - z).length_squared()
		if d < bd: bd = d; best = p
	return best


## Push a circle out of buildings and posts.
func _push(g, p: Vector2, r: float, h: float) -> Vector2:
	for pass_ in 2:
		var B: PackedFloat32Array = g._boxes; var i := 0
		if h < 3.5:
			while i < B.size():
				var u := p - Vector2(B[i], B[i + 1]); var s := B[i + 2]; var c := B[i + 3]
				var l := u.x * c - u.y * s; var f := u.x * s + u.y * c
				var ex := B[i + 4] + r - absf(l); var ez := B[i + 5] + r - absf(f)
				if ex > 0.0 and ez > 0.0:
					if ex < ez: p += Vector2(c, -s) * signf(l) * ex
					else: p += Vector2(s, c) * signf(f) * ez
				i += 6
		var P: PackedFloat32Array = g._posts; i = 0
		while i < P.size():
			if h < P[i + 3]:
				var u := p - Vector2(P[i], P[i + 1]); var d := u.length(); var m := P[i + 2] + r
				if d < m: p += (u / d if d > 0.01 else Vector2.RIGHT) * (m - d)
			i += 4
	return p


func frame(dt: float, now: float) -> void:
	dt = minf(dt, 0.05)
	var ctl = game.ctl
	var mv := stick
	if mv == Vector2.ZERO:
		mv = Vector2(float(ctl.held(KEY_RIGHT, KEY_D)) - float(ctl.held(KEY_LEFT, KEY_A)), float(ctl.held(KEY_UP, KEY_W)) - float(ctl.held(KEY_DOWN, KEY_S)))
	if mv.length() > 1.0: mv = mv.normalized()
	var run: bool = hurry or ctl.held(KEY_SHIFT)
	boost = maxf(0.0, boost - dt); bark_wait -= dt
	var top := (RUN if run else WALK) * (1.25 if boost > 0.0 else 1.0) * mv.length()
	var want := cam_yaw - atan2(mv.x, mv.y)
	var turn := 0.0
	if mv.length() > 0.08:
		var d := wrapf(want - yaw, -PI, PI); var most := lerpf(9.0, 4.6, clampf(speed / RUN, 0, 1)) * dt
		turn = clampf(d, -most, most); yaw += turn; _idle = 0.0
		if absf(d) > 1.9: top *= 0.35
		dog.sit_to = 0.0
	else:
		_idle += dt
		if _idle > 2.2: dog.sit_to = 1.0
	_turn = lerpf(_turn, turn / maxf(dt, 0.001), 1.0 - exp(-dt * 10.0))
	speed = move_toward(speed, top, dt * (13.0 if top > speed else 17.0))
	var from := Vector2(x, z); var to := from + Vector2(sin(yaw), cos(yaw)) * speed * dt
	ground.ref_y = y; ground.gather(to.x, to.y)
	to = _push(ground, to, 0.28, y)
	for m in game.traffic.movers:
		if m.foot or absf(m.pos.y - y) > 1.6: continue
		var u := to - Vector2(m.pos.x, m.pos.z); var hl: float = game.traffic.LEN[m.kind] * 0.5; var w: float = game.traffic.WIDE[m.kind]
		var f := u.dot(m.fwd); var l := u.cross(m.fwd)
		if absf(f) < hl + 0.3 and absf(l) < w + 0.3 and y - m.pos.y < 1.0:
			if hl + 0.3 - absf(f) < w + 0.3 - absf(l): to += m.fwd * signf(f) * (hl + 0.3 - absf(f))
			else: to += Vector2(m.fwd.y, -m.fwd.x) * signf(l) * (w + 0.3 - absf(l))
	ground.sample(to.x, to.y)
	if ground.gh < y - 1.4 and not air: # no jumping off flyovers
		to = from; speed = 0.0; ground.sample(to.x, to.y)
	vx = (to.x - from.x) / maxf(dt, 0.001); vz = (to.y - from.y) / maxf(dt, 0.001)
	speed = minf(speed, Vector2(vx, vz).length() + 0.6)
	x = to.x; z = to.y
	if air:
		vy -= 17.0 * dt; y += vy * dt
		if y <= ground.gh and vy < 0.0:
			y = ground.gh; air = false
			_dust(5)
	else: y = lerpf(y, ground.gh, 1.0 - exp(-dt * 22.0))
	dog.air = move_toward(dog.air, 1.0 if air else 0.0, dt * 7.0)
	dog.position = Vector3(x, y + city.land(x, z), z); dog.rotation.y = yaw
	dog.pose(dt, Vector2(vx, vz).length(), _turn)
	if speed > 6.0 and not air:
		_puff -= dt
		if _puff < 0.0: _puff = 0.13; _dust(1)
	if trail.is_empty() or trail[trail.size() - 1].distance_squared_to(Vector3(x, y, z)) > 0.1:
		trail.append(Vector3(x, y, z))
		if trail.size() > 90: trail = trail.slice(30)
	_pups(dt, now); _near(); _flock(dt, now); _scent(dt, now); _hearts(dt); _camera(dt)


func _dust(n: int) -> void:
	for k in n: game.fx.puff(Vector3(x - sin(yaw) * 0.3 + randf_range(-0.2, 0.2), y + 0.06, z - cos(yaw) * 0.3 + randf_range(-0.2, 0.2)), Vector3(-vx * 0.1, 0.5, -vz * 0.1), 0.16, 0.45)


func _pups(dt: float, now: float) -> void:
	var line := 0
	for p in pups:
		var d: Dictionary = p; var q := Vector2(d.x, d.z); var f := q.distance_to(Vector2(x, z))
		if not d.found:
			d.cry -= dt
			if f < 3.2: join(d)
			if d.cry < 0.0:
				d.cry = randf_range(3.0, 6.0); d.node.bark = 1.0
				if f < 70.0: game.sound("yip", clampf(1.0 - f / 70.0, 0.05, 1.0) * 0.8, randf_range(0.95, 1.2))
			if f < 20.0: d.yaw = lerp_angle(d.yaw, atan2(x - d.x, z - d.z), dt * 4.0)
			d.v = 0.0
		else:
			var goal := Vector3(x, y, z); line += 1
			var i := trail.size() - 1 - line * 3
			if d.home: goal = home + Vector3(cos(line * 2.1) * 0.55, 0, sin(line * 2.1) * 0.55)
			elif i >= 0: goal = trail[i]
			var u := Vector2(goal.x, goal.z) - q; var l := u.length()
			var top := clampf((l - (0.15 if d.home else 0.5)) * 3.2, 0.0, 13.0)
			if f > 45.0 and not d.home: q = Vector2(goal.x, goal.z); d.y = goal.y; u = Vector2.ZERO
			d.v = move_toward(d.v, top, dt * 26.0)
			if l > 0.05 and d.v > 0.05: d.yaw = lerp_angle(d.yaw, atan2(u.x, u.y), 1.0 - exp(-dt * 11.0)); q += u / l * minf(d.v * dt, l)
			d.x = q.x; d.z = q.y; d.y = lerpf(d.y, goal.y, 1.0 - exp(-dt * 12.0)); d.node.sit_to = 1.0 if d.v < 0.2 else 0.0
		d.node.visible = f < 160.0
		if not d.node.visible: continue
		var hop := absf(sin(now * 7.0)) * 0.05 if not d.found and f < 25.0 else 0.0
		d.node.position = Vector3(d.x, d.y + hop + city.land(d.x, d.z), d.z); d.node.rotation.y = d.yaw; d.node.pose(dt, d.v, 0.0)
	if pups.size() > 0 and found() == pups.size() and not pups[0].home and Vector2(home.x - x, home.z - z).length() < 4.5:
		for p in pups: p.home = true; p.node.wag_t = 6.0; _love(Vector3(p.x, 0.6, p.z), 4)
		game.pups_home(pups.size())


func join(d: Dictionary) -> void:
	d.found = true; d.node.sit_to = 0.0; d.node.wag_t = 3.0
	_love(Vector3(d.x, 0.5, d.z), 5); game.sound("yip", 0.9, 1.25); game.sound("chime", 0.7, 1.0 + 0.12 * found())
	var left := pups.size() - found()
	game.say("%s is following you" % d.name + (". Take them home" if left == 0 else ""), 2.6)
	scent_t = 0.0
	if left == 0: game.set_goal(Vector2(home.x, home.z), "Home", true)


func bark_now() -> void:
	if bark_wait > 0.0: return
	bark_wait = 0.38; dog.bark = 1.0; game.sound("bark", 1.0, randf_range(0.94, 1.08))
	for b in birds: if not b.up and Vector2(b.p.x - x, b.p.z - z).length() < 14.0: _fly(b)
	for p in pups:
		if not p.found and Vector2(p.x - x, p.z - z).length() < 16.0: join(p)
	for m in game.traffic.movers:
		if m.foot and Vector2(m.pos.x - x, m.pos.z - z).length() < 6.0: m.hold = 1.6


func jump() -> void:
	if not air: air = true; vy = 6.2; y += 0.02; _dust(3); _idle = 0.0


## Follow your nose: paw prints lead along the streets to the nearest lost pup, or home when they are all with you.
func sniff() -> void:
	dog.sniff = 0.9; game.sound("sniff", 0.7)
	var p = lost()
	if pups.is_empty(): return
	var to := Vector2(p.x, p.z) if p else Vector2(home.x, home.z)
	scent_line.clear(); scent_t = 14.0
	scent_find = Route.new(city, Vector2(x, z), to, true)


func _scent(dt: float, now: float) -> void:
	var mm := scent.multimesh
	if scent_find:
		if scent_find.step(3000):
			if scent_find.found: scent_line = scent_find.line
			scent_find = null
	scent_t -= dt
	if scent_t <= 0.0 or scent_line.size() < 2:
		mm.visible_instance_count = 0; return
	var n := 0; var run := 0.0; var next := 1.0
	for i in scent_line.size() - 1:
		var a := scent_line[i]; var b := scent_line[i + 1]; var l := a.distance_to(b)
		while run + l >= next and n < 60:
			var p := a.lerp(b, (next - run) / l); var d := (b - a) / l
			next += 1.15
			if p.distance_squared_to(Vector2(x, z)) > 2500.0: continue
			var side := Vector2(d.y, -d.x) * (0.13 if n % 2 == 0 else -0.13)
			var s := 1.15 + 0.3 * sin(now * 5.0 - n * 0.5)
			mm.set_instance_transform(n, Transform3D(Basis(Vector3.UP, atan2(d.x, d.y)).scaled(Vector3(s, 0.35, s) * clampf(scent_t, 0.01, 1.0)), Vector3(p.x + side.x, 0.17, p.y + side.y)))
			mm.set_instance_custom_data(n, Color("ffc52e")); n += 1
		run += l
	mm.visible_instance_count = n


func _near() -> void:
	near = ""
	var me := Vector2(x, z)
	var best := 2.3
	for m in game.traffic.movers:
		if m.foot:
			var d := Vector2(m.pos.x, m.pos.z).distance_to(me)
			if d < best and not greeted.has(m.get_instance_id()): best = d; near = "hello"; near_at = Vector2(m.pos.x, m.pos.z)
	var f = world.find("folk", me, best)
	if f != null and not greeted.has(f): near = "hello"; near_at = f
	var s = world.find("stall", me, 2.6)
	if s != null and boost <= 0.0: near = "snack"; near_at = s
	if game.car_near(me): near = "car" if near == "" else near


func act() -> void:
	match near:
		"hello":
			greeted[near_at] = true
			for m in game.traffic.movers:
				if m.foot and Vector2(m.pos.x, m.pos.z).distance_to(near_at) < 0.1: greeted[m.get_instance_id()] = true; m.hold = 2.5; m.yaw = atan2(x - m.pos.x, z - m.pos.z)
			dog.sit_to = 1.0; _idle = 3.0; speed = 0.0; dog.wag_t = 3.0; yaw = atan2(near_at.x - x, near_at.y - z)
			_love(Vector3(x, y + 0.9, z), 6); game.sound("chime", 0.8, 1.15); game.made_friend()
		"snack":
			boost = 9.0; dog.sniff = 0.5; dog.wag_t = 4.0; game.sound("chime", 0.8, 0.85); game.say("A biscuit! You can run faster for a while", 2.2); _love(Vector3(near_at.x, 1.5, near_at.y), 3)
		"car": game.drive()
		_: bark_now()


func _love(p: Vector3, n: int) -> void:
	for k in n: hearts.append([p + Vector3(randf_range(-0.4, 0.4), randf_range(0, 0.3), randf_range(-0.4, 0.4)), randf_range(0.8, 1.5), randf_range(0.6, 1.2)])


func _hearts(dt: float) -> void:
	for h in hearts: h[0].y += dt * h[2]; h[1] -= dt
	hearts = hearts.filter(func(h): return h[1] > 0.0)


# ---- pigeons
func _birds() -> void:
	birds.clear()
	for k in 5:
		var s = _free_spot(Vector2(x, z), 12.0 + k * 9.0, 40.0 + k * 14.0)
		if s == null: continue
		for q in 7: birds.append({"p": Vector3(s.x + randf_range(-1.3, 1.3), 0.13, s.y + randf_range(-1.3, 1.3)), "yaw": randf() * TAU, "up": false, "v": Vector3.ZERO, "t": randf() * 5.0})


func _fly(b: Dictionary) -> void:
	if b.up: return
	b.up = true; b.t = 0.0
	var a := atan2(b.p.x - x, b.p.z - z) + randf_range(-0.7, 0.7)
	b.v = Vector3(sin(a) * randf_range(4, 7), randf_range(4, 6.5), cos(a) * randf_range(4, 7)); b.yaw = a


func _flock(dt: float, now: float) -> void:
	var n := 0; var wn := 0; var gone := 0
	for b in birds:
		b.t += dt
		var d := Vector2(b.p.x - x, b.p.z - z).length()
		if b.up:
			b.p += b.v * dt; b.v.y = maxf(1.2, b.v.y - dt * 1.5)
			if b.t > 7.0: gone += 1; continue
		else:
			if d < 1.2 + speed * 0.45:
				_fly(b)
				if randf() < 0.3: game.sound("flap", 0.5, randf_range(0.9, 1.2))
			if fmod(b.t, 3.0) < dt: b.yaw += randf_range(-1.2, 1.2)
			if fmod(b.t, 3.0) > 2.3: b.p += Vector3(sin(b.yaw), 0, cos(b.yaw)) * dt * 0.35
			if d > 110.0: gone += 1
		if n >= 40: continue
		var peck := 0.45 * maxf(0.0, sin(now * 6.0 + b.yaw * 3.0)) if not b.up else -0.25
		bird_mm.multimesh.set_instance_transform(n, Transform3D(Basis.from_euler(Vector3(peck, b.yaw, 0)), b.p))
		bird_mm.multimesh.set_instance_custom_data(n, Color(0.62, 0.66, 0.74) if n % 4 else Color(0.85, 0.83, 0.8)); n += 1
		if b.up:
			for s in [1.0, -1.0]:
				var w := sin(now * 34.0 + b.yaw) * 0.95
				wing_mm.multimesh.set_instance_transform(wn, Transform3D(Basis.from_euler(Vector3(0, b.yaw, 0)) * Basis(Vector3.BACK, w * s) * Basis.from_scale(Vector3(s, 1, 1)), b.p + Vector3(0, 0.16, 0)))
				wing_mm.multimesh.set_instance_custom_data(wn, Color(0.5, 0.54, 0.64)); wn += 1
	bird_mm.multimesh.visible_instance_count = n; wing_mm.multimesh.visible_instance_count = wn
	if birds.is_empty() or gone > birds.size() * 0.7: _birds()


# ---- camera
func turn_camera(d: Vector2) -> void:
	cam_yaw = wrapf(cam_yaw - d.x * 0.0052, -PI, PI); cam_pitch = clampf(cam_pitch + d.y * 0.004, -0.12, 1.1); cam_free = 2.5


func _camera(dt: float) -> void:
	cam_free -= dt
	if cam_free < 0.0 and speed > 0.8:
		var d := wrapf(yaw - cam_yaw, -PI, PI)
		if absf(d) < 2.5: cam_yaw += d * (1.0 - exp(-dt * (0.6 + speed * 0.17)))
		cam_pitch = lerpf(cam_pitch, 0.24, 1.0 - exp(-dt * 0.8))
	cam_at = cam_at.lerp(Vector3(x, y + 0.62, z), 1.0 - exp(-dt * 13.0))
	if cam_at.distance_squared_to(Vector3(x, y + 0.62, z)) > 9.0: cam_at = Vector3(x, y + 0.62, z)
	var want := 3.7 + speed * 0.17
	var back := Vector3(-sin(cam_yaw) * cos(cam_pitch), sin(cam_pitch), -cos(cam_yaw) * cos(cam_pitch))
	# Come closer rather than look through a wall.
	var B: PackedFloat32Array = ground._boxes
	var k := 0.6
	while k < want:
		var q := cam_at + back * (k + 0.35); var i := 0; var inside := false
		while i < B.size() and not inside:
			var u := Vector2(q.x - B[i], q.z - B[i + 1])
			inside = absf(u.x * B[i + 3] - u.y * B[i + 2]) < B[i + 4] + 0.12 and absf(u.x * B[i + 2] + u.y * B[i + 3]) < B[i + 5] + 0.12
			i += 6
		if inside: want = k; break
		k += 0.3
	cam_d = lerpf(cam_d, want, 1.0 - exp(-dt * (14.0 if want < cam_d else 3.0)))
	var p := cam_at + back * cam_d
	p.y = maxf(p.y, y + 0.25)
	game.cam.position = p; game.cam.look_at(cam_at + Vector3(0, 0.12, 0) + Vector3(sin(cam_yaw), 0, cos(cam_yaw)) * 0.8, Vector3.UP)
	game.cam.fov = lerpf(game.cam.fov, 54.0 + clampf(speed - 4.0, 0.0, 6.0) * 1.3, 1.0 - exp(-dt * 4.0))
