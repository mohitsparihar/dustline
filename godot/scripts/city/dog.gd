extends Node3D
## A Bengaluru street dog, jointed and posed by hand in code: pricked ears that flop, a curled tail, white socks.
## The same body makes the pups, rounder and with bigger heads.

const Kit = preload("res://scripts/city/city_kit.gd")
const PALE := Color(1, 0, 1)
const NOSE := Color("1d1a26")
const COATS := [["cf8a4c", "f8ead2"], ["8a5a3c", "f0dcc0"], ["3a3440", "e9dccb"], ["efe2cc", "fbf5ea"], ["c26a3a", "f6e3c8"]]

static var _meshes := {}

var pup := false
var body := Node3D.new()
var chest := Node3D.new()
var head := Node3D.new()
var jaw := Node3D.new()
var tail: Array[Node3D] = []
var ears: Array[Node3D] = []
var legs: Array = []           # [hip, knee]
var mat: ShaderMaterial
var phase := 0.0
var wag := 0.0
var wag_t := 0.0
var sit := 0.0
var sit_to := 0.0
var bark := 0.0
var sniff := 0.0
var lean := 0.0
var air := 0.0
var look := 0.0
var blink := 2.0
var eyes: Array[Node3D] = []
var _vy := 0.0
var _ear := 0.0


static func _part(name: String, pup_ := false) -> ArrayMesh:
	var key := name + ("p" if pup_ else "")
	if _meshes.has(key): return _meshes[key]
	var g := Kit.Geo.new(); var W := Color.WHITE
	match name:
		"rump":
			g.ball(Vector3(0.155, 0.165, 0.2), 0, 0, -0.02, W, 16, 9).ball(Vector3(0.12, 0.1, 0.2), 0, -0.075, 0.1, PALE, 14, 8)
		"chest":
			g.ball(Vector3(0.165, 0.19, 0.22), 0, 0, 0, W, 16, 9).ball(Vector3(0.125, 0.15, 0.17), 0, -0.055, 0.085, PALE, 14, 8)
			g.add(_cap(0.11, 0.3), W, Transform3D(Basis(Vector3.RIGHT, 0.75), Vector3(0, 0.15, 0.17)))
			# a red thread round the neck, with a little brass bell
			g.add(_ring(0.122, 0.018), Color("e2452b"), Transform3D(Basis(Vector3.RIGHT, 0.75), Vector3(0, 0.19, 0.2))).ball(Vector3(0.028, 0.028, 0.028), 0, 0.095, 0.3, Color("f5c22e"), 8, 5)
		"head":
			g.ball(Vector3(0.135, 0.125, 0.14), 0, 0, 0, W, 18, 10).ball(Vector3(0.072, 0.06, 0.13), 0, -0.035, 0.15, PALE, 14, 8)
			g.ball(Vector3(0.05, 0.05, 0.1), 0, 0.022, 0.12, W, 12, 7).ball(Vector3(0.034, 0.026, 0.026), 0, -0.005, 0.275, NOSE, 10, 6)
			g.ball(Vector3(0.06, 0.05, 0.05), 0.072, -0.045, 0.06, PALE, 10, 6).ball(Vector3(0.06, 0.05, 0.05), -0.072, -0.045, 0.06, PALE, 10, 6)
			for s in [1, -1]: g.ball(Vector3(0.022, 0.014, 0.012), 0.062 * s, 0.078, 0.112, PALE, 8, 5)
		"eye":
			g.ball(Vector3(0.026, 0.032, 0.014), 0, 0, 0, NOSE, 12, 7).ball(Vector3(0.009, 0.01, 0.006), 0.008, 0.011, 0.012, Color("fdfbf2"), 8, 5)
		"jaw":
			g.ball(Vector3(0.048, 0.022, 0.095), 0, 0, 0.09, PALE, 12, 6).ball(Vector3(0.028, 0.008, 0.07), 0, 0.016, 0.115, Color("ef8a92"), 10, 5)
		"ear":
			var flat := Basis.from_scale(Vector3(1, 1, 0.36))
			g.cyl(0.058, 0.036, 0.11, 0, 0.05, 0, W, 12, flat).cyl(0.036, 0.022, 0.09, 0, 0.046, 0.011, Color("e8a58c"), 10, flat)
		"tip":
			g.cyl(0.036, 0.008, 0.075, 0, 0.034, 0, W, 12, Basis.from_scale(Vector3(1, 1, 0.4)))
		"thigh":
			g.add(_cap(0.06, 0.24), W, Transform3D(Basis.IDENTITY, Vector3(0, -0.085, 0)))
		"shin":
			g.add(_cap(0.036, 0.21), PALE, Transform3D(Basis.IDENTITY, Vector3(0, -0.085, 0))).ball(Vector3(0.046, 0.03, 0.062), 0, -0.172, 0.02, PALE, 10, 6)
		"tail":
			g.add(_cap(0.034, 0.14), W, Transform3D(Basis.IDENTITY, Vector3(0, 0.05, 0)))
		"tailtip":
			g.add(_cap(0.031, 0.13), PALE, Transform3D(Basis.IDENTITY, Vector3(0, 0.05, 0)))
	_meshes[key] = g.done()
	return _meshes[key]


static func _cap(r: float, h: float) -> CapsuleMesh:
	var m := CapsuleMesh.new(); m.radius = r; m.height = h; m.radial_segments = 12; m.rings = 4
	return m


static func _ring(r: float, w: float) -> TorusMesh:
	var m := TorusMesh.new(); m.inner_radius = r - w; m.outer_radius = r + w; m.rings = 18; m.ring_segments = 7
	return m


func _add(to: Node3D, mesh: String, at := Vector3.ZERO) -> Node3D:
	var n := Node3D.new(); n.position = at; to.add_child(n)
	if mesh != "":
		var mi := MeshInstance3D.new(); mi.mesh = _part(mesh); mi.material_override = mat; n.add_child(mi)
	return n


func build(coat := 0, as_pup := false) -> Node3D:
	pup = as_pup
	mat = Kit.mat("city_soft").duplicate()
	mat.set_shader_parameter("coat", Color(COATS[coat][0])); mat.set_shader_parameter("pale", Color(COATS[coat][1]))
	add_child(body)
	_add(body, "rump", Vector3(0, 0, -0.2))
	chest = _add(body, "chest", Vector3(0, 0.015, 0.14))
	var mid := MeshInstance3D.new(); mid.mesh = _cap(0.145, 0.5); mid.rotation.x = PI / 2; mid.position = Vector3(0, 0, -0.03)
	var g := Kit.Geo.new(); g.add(_cap(0.143, 0.52), Color.WHITE, Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 0, -0.03)))
	if not _meshes.has("mid"): _meshes["mid"] = g.done()
	mid.free()
	var mm := MeshInstance3D.new(); mm.mesh = _meshes["mid"]; mm.material_override = mat; body.add_child(mm)
	head = _add(chest, "head", Vector3(0, 0.3, 0.29))
	jaw = _add(head, "jaw", Vector3(0, -0.075, 0.08))
	for s in [1.0, -1.0]:
		var e := _add(head, "eye", Vector3(0.064 * s, 0.032, 0.118)); e.rotation.y = 0.42 * s; e.rotation.x = -0.1; eyes.append(e)
		var ear := _add(head, "ear", Vector3(0.082 * s, 0.085, -0.02)); ear.rotation = Vector3(-0.1, 0.35 * s, -0.28 * s); ears.append(ear)
		ears.append(_add(ear, "tip", Vector3(0, 0.1, 0)))
	var t: Node3D = body
	for k in 5:
		t = _add(t, "tail" if k < 3 else "tailtip", Vector3(0, 0.08, -0.36) if k == 0 else Vector3(0, 0.1, 0)); tail.append(t)
	for q in [[0.095, 0.17], [-0.095, 0.17], [0.09, -0.27], [-0.09, -0.27]]:
		var hip := _add(body, "thigh", Vector3(q[0], -0.07, q[1])); legs.append([hip, _add(hip, "shin", Vector3(0, -0.185, 0))])
	if pup:
		scale = Vector3.ONE * 0.5
		head.scale = Vector3.ONE * 1.32
		for l in legs: l[0].scale = Vector3(1.15, 0.86, 1.15)
	return self


## v: speed over the ground. turn: how hard it is turning. Call every frame.
func pose(dt: float, v: float, turn := 0.0) -> void:
	var size := 0.5 if pup else 1.0
	var run := clampf((v / size - 3.2) / 4.0, 0.0, 1.0); var go := clampf(v / size / 0.8, 0.0, 1.0)
	phase += v / size * dt * lerpf(5.0, 2.9, run)
	sit = lerpf(sit, sit_to if v < 0.3 else 0.0, 1.0 - exp(-dt * 7.0))
	lean = lerpf(lean, clampf(turn * 0.14, -0.3, 0.3), 1.0 - exp(-dt * 7.0))
	bark = maxf(0.0, bark - dt * 4.0); sniff = maxf(0.0, sniff - dt)
	var amp := lerpf(0.42, 0.95, run) * go
	var s := sin(phase); var breathe := sin(Time.get_ticks_msec() * 0.0032 + (1.7 if pup else 0.0))
	# trot moves diagonal pairs; a gallop gathers front and back
	var off := [0.0, PI - run * (PI - 0.5), PI - run * 0.35, run * -0.35 + run * PI + (0.5 if run > 0.5 else 0.0) * run]
	var y := 0.43 - sit * 0.075 + (absf(s) * 0.03 * (1.0 - run) + (sin(phase + 0.6) * 0.5 + 0.5) * 0.09 * run) * go + breathe * 0.003
	body.position.y = y
	body.rotation = Vector3(-sit * 0.62 + sin(phase + 0.4) * 0.13 * run * go - air * 0.25, 0.0, -lean)
	for i in 4:
		var hip: Node3D = legs[i][0]; var knee: Node3D = legs[i][1]; var front := i < 2
		var a: float = phase + off[i]
		var h := sin(a) * amp; var k := maxf(0.0, cos(a)) * amp * (1.25 if front else 1.1)
		if air > 0.05:
			h = lerpf(h, -0.9 if front else 0.85, air); k = lerpf(k, 0.9 if front else 0.35, air)
		if front:
			hip.rotation.x = h + sit * 0.62; knee.rotation.x = k + 0.02
		else:
			hip.rotation.x = h + 0.12 - sit * 0.75; knee.rotation.x = -k * 0.6 - 0.2 + sit * 1.35
	var down := clampf(sniff * 3.0, 0.0, 1.0)
	look = lerpf(look, turn * 0.25, 1.0 - exp(-dt * 6.0))
	head.rotation = Vector3(sit * 0.62 + down * 0.95 - bark * 0.45 + sin(phase * 2.0 + 0.5) * 0.05 * go + breathe * 0.015 - 0.04, clampf(look, -0.5, 0.5) + down * sin(Time.get_ticks_msec() * 0.012) * 0.16, sit * sin(Time.get_ticks_msec() * 0.0006) * 0.22)
	head.position.y = 0.3 - down * 0.14; head.position.z = 0.29 + down * 0.05
	jaw.rotation.x = 0.08 + bark * 0.55 + run * 0.28 + (0.13 + 0.07 * sin(Time.get_ticks_msec() * 0.013)) * (1.0 if v > 2.0 or sit > 0.5 else 0.0)
	wag = lerpf(wag, 1.0 if sit_to > 0.5 or bark > 0.0 or wag_t > 0.0 else 0.35, 1.0 - exp(-dt * 4.0)); wag_t -= dt
	var w := sin(Time.get_ticks_msec() * 0.001 * lerpf(6.0, 19.0, wag)) * (0.12 + 0.3 * wag)
	for k in tail.size():
		tail[k].rotation = Vector3((-0.75 + run * -0.55 + sit * 0.2 if k == 0 else 0.5 - run * 0.34), 0.0, w * (1.0 if k < 2 else 0.5))
	_vy = lerpf(_vy, v / size, 1.0 - exp(-dt * 5.0))
	_ear = sin(phase * 2.0 - 0.8) * 0.16 * go
	for k in 2:
		ears[k * 2].rotation.x = -0.1 - run * 0.75 + _ear - bark * 0.3
		ears[k * 2 + 1].rotation.x = 0.55 + _ear * 2.2 - run * 0.9 + (0.35 if pup else 0.0)
	blink -= dt
	if blink < 0.0: blink = randf_range(1.5, 5.0)
	for e in eyes: e.scale.y = 0.12 if blink < 0.1 else 1.0
