extends Node3D
## A car model baked from src/cars.js, posed as in src/pose.js and src/weight.js.

const Gfx = preload("res://scripts/gfx.gd")
const Pack = preload("res://scripts/sim/pack.gd")
const Data = preload("res://scripts/sim/data.gd")

const DROOP := 0.11
const BUMP := 0.09
const LEAN := 0.09
const ROLL := 0.15
const PITCH := 0.1
const DROP := 0.085
const RISE := 0.05

static var _cache := {}

var chassis := Node3D.new()
var body := Node3D.new()
var wheels: Array[Node3D] = []
var hull: MeshInstance3D

# Weight springs
var soft := 1.0
var heft := 1.0
var ww := 10.0
var wz := 0.4
var wroll := 0.0
var wpitch := 0.0
var heave := 0.0
var vr := 0.0
var vp := 0.0
var vh := 0.0
var ax := 0.0
var al := 0.0
var was_x := 0.0
var was_z := 0.0
var has_was := false

# Enhanced motion (body_motion.gd). Off keeps the original pose.
var enhanced := false
var motion = null


static func _load(id: String) -> Dictionary:
	if not _cache.has(id):
		var d: Dictionary = Pack.read("res://assets/cars/%s.dlc" % id)
		d.meshes = d.geos.map(func(g): return Gfx.mesh(g))
		d.geos = null
		d.plate_mat = Gfx.flat("flat_alpha", Color.WHITE, Gfx.texture(d.tex, true))
		_cache[id] = d
	return _cache[id]


func _part(parent: Node, mesh: Mesh, mat: Material, cast := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if cast else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func build(i: int, paint: int, ghost := false, ghost_col := Color.WHITE, spec: Dictionary = {}) -> Node3D:
	var info: Dictionary = Data.garage()[i]
	var d := _load(Data.cars()[i].id)
	if spec.is_empty():
		spec = Data.cars()[i]
	add_child(chassis)
	chassis.add_child(body)
	var mat: ShaderMaterial
	if ghost:
		mat = Gfx.flat("flat_alpha", Color(ghost_col, 0.32))
	else:
		var p: Array = info.paints[paint if paint < info.paints.size() else 0]
		mat = Gfx.mat("ink_car")
		mat.set_shader_parameter("paint_a", Gfx.lin(Color(p[0])))
		mat.set_shader_parameter("paint_b", Gfx.lin(Color(p[1])))
	_part(body, d.meshes[d.body], mat, not ghost).position.z = d.mid
	if not ghost:
		hull = _part(body, d.meshes[d.hull], Gfx.flat("flat_back", Color("17142a")), false)
		hull.position.z = d.mid
		for x in d.plates:
			_part(body, d.meshes[d.plate], d.plate_mat, false).transform = x
	for w in d.wheels:
		var piv := Node3D.new()
		piv.position = w
		chassis.add_child(piv)
		_part(piv, d.meshes[d.wheel], mat, not ghost)
		wheels.append(piv)
	var stiff: float = spec.get("stiff", 110.0)
	var mass: float = spec.get("mass", 1100.0)
	soft = clampf(110.0 / stiff, 0.65, 1.45)
	heft = clampf(mass / 1200.0, 0.6, 1.6)
	ww = 0.92 * sqrt(stiff) * clampf(1.08 - 0.08 * heft, 0.9, 1.05)
	wz = clampf(spec.get("damp", 0.6) * 0.72, 0.34, 0.5)
	return self


func _motion():
	if motion == null:
		motion = load("res://scripts/body_motion.gd").new()
	return motion


## A collision: v is the impact speed in m/s, side is +1 for the right, -1 for the left, 0 unknown.
func bump(v: float, side := 0.0) -> void:
	if enhanced:
		_motion().bump(v, side)


func land(v: float) -> void:
	if enhanced:
		_motion().land(v)
		return
	vh -= clampf(v, 0.0, 1.0) * (0.95 + 0.5 * heft)
	vp -= clampf(v, 0.0, 1.0) * 0.25 * soft


func _weight(c, lp: float, lr: float, up: bool, dt: float) -> void:
	if dt == 0.0 or not has_was:
		if not has_was:
			wpitch = clampf(lp, -PITCH, PITCH); wroll = clampf(lr, -ROLL, ROLL)
		was_x = c.vx; was_z = c.vz; has_was = true
		return
	var s := sin(c.yaw)
	var k := cos(c.yaw)
	var dx: float = (c.vx - was_x) / dt
	var dz: float = (c.vz - was_z) / dt
	var f := 1.0 - exp(-dt / 0.07)
	was_x = c.vx; was_z = c.vz
	ax += (clampf(dx * s + dz * k, -13.0, 11.0) - ax) * f
	al += (clampf(dx * k - dz * s, -13.0, 13.0) - al) * f
	var tr := lr + al * 0.0036 * soft
	var tp := lp + ax * 0.0032 * soft
	var th := (0.045 if up else 0.0) - absf(al) * 0.0012 * soft
	var W := ww * ww
	var Z := 2.0 * wz * ww
	var left := dt
	while left > 1e-6:
		var h := minf(left, 1.0 / 240.0)
		left -= h
		vr += ((tr - wroll) * W - vr * Z) * h
		vp += ((tp - wpitch) * W - vp * Z) * h
		vh += ((th - heave) * W * 1.3 - vh * Z * 1.15) * h
		wroll += vr * h; wpitch += vp * h; heave += vh * h
		if absf(wroll) > ROLL:
			wroll = signf(wroll) * ROLL; vr = 0.0
		if absf(wpitch) > PITCH:
			wpitch = signf(wpitch) * PITCH; vp = 0.0
		if heave < -DROP:
			heave = -DROP; vh = 0.0
		elif heave > RISE:
			heave = RISE; vh = 0.0


## Place the model from simulation state. dt 0 snaps into place.
func pose(c, dt := 0.0) -> void:
	if enhanced:
		_motion().pose(self, c, dt)
		return
	var S: Dictionary = c.spec
	var R: float = S.radius
	var W: Array = c.wheels
	var on := 0
	for w in W:
		if w.grounded: on += 1
	var y: float = c.y - S.cg
	var pitch := atan(c.pitch)
	var roll := atan(c.roll)
	var up := cos(roll) * cos(pitch)
	var slopeP: float = (W[0].h + W[1].h - W[2].h - W[3].h) / (2.0 * S.wheelbase)
	var slopeR: float = (W[0].h + W[2].h - W[1].h - W[3].h) / (2.0 * S.track)
	var extra := 0.65 if on == 4 else 0.0
	var leanP := clampf((c.pitch - slopeP) * extra, -LEAN, LEAN)
	var leanR := clampf((c.roll - slopeR) * extra, -LEAN, LEAN)
	var need := [0.0, 0.0, 0.0, 0.0]
	var lift := 0.0
	for i in 4:
		var w = W[i]
		var wh: float = y + ((w.rl * sin(roll) + R * cos(roll)) * cos(pitch) + w.rf * sin(pitch))
		need[i] = (w.h + R - wh) / up
		lift = maxf(lift, need[i] - BUMP)
	y += lift * up
	var k := 1.0 - exp(-dt * 22.0) if dt > 0.0 else 1.0
	if dt == 0.0:
		wroll = 0.0; wpitch = 0.0; heave = 0.0; vr = 0.0; vp = 0.0; vh = 0.0; ax = 0.0; al = 0.0; has_was = false
	_weight(c, leanP, leanR, on == 0, dt)
	position = Vector3(c.x, y, c.z)
	rotation = Vector3(0, c.yaw, 0)
	chassis.rotation = Vector3(-pitch, 0, roll)
	body.rotation = Vector3(-wpitch, 0, wroll)
	body.position.y = heave
	for i in 4:
		var w = W[i]
		var q := wheels[i]
		var travel := clampf(need[i] - lift, -DROOP, BUMP) if w.grounded else -DROOP
		q.position.y += (R + travel - q.position.y) * k
		q.rotation = Vector3(w.spin, c.steer if w.front else 0.0, 0)
