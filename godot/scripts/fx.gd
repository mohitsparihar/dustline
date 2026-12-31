extends Node3D
## Dust puffs, spray and skid marks, ported from src/fx.js.

const Gfx = preload("res://scripts/gfx.gd")
const MAX := 260
const SK := 900

var smoke := MultiMesh.new()
var marks := MultiMesh.new()
var surfaces: Dictionary
var pos := PackedVector3Array()
var vel := PackedVector3Array()
var life := PackedFloat32Array()
var span := PackedFloat32Array()
var size := PackedFloat32Array()
var next := 0
var mnext := 0
var used := 0
var last := [null, null, null, null]
var hidden := Transform3D(Basis().scaled(Vector3.ZERO), Vector3(0, -999, 0))


func _pool(mm: MultiMesh, mesh: Mesh, n: int, mat: Material) -> void:
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = n
	mm.custom_aabb = AABB(Vector3(-1e4, -1e4, -1e4), Vector3(2e4, 2e4, 2e4))
	for i in n:
		mm.set_instance_transform(i, hidden)
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func setup(dust: Color, ink: Color, surf: Dictionary) -> void:
	surfaces = surf
	var sm := Gfx.mat("dust")
	sm.set_shader_parameter("c", dust)
	sm.set_shader_parameter("k", dust.srgb_to_linear().lerp(ink.srgb_to_linear(), 0.3).linear_to_srgb())
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	_pool(smoke, quad, MAX, sm)
	pos.resize(MAX); vel.resize(MAX); life.resize(MAX); span.resize(MAX); size.resize(MAX)
	var km := Gfx.flat("flat_alpha_two", Color(ink, 0.3))
	km.render_priority = -1
	var q := PlaneMesh.new()
	q.size = Vector2.ONE
	_pool(marks, q, SK, km)


func puff(p: Vector3, v: Vector3, s: float, t: float) -> void:
	next = (next + 1) % MAX
	pos[next] = p; vel[next] = v; size[next] = s; life[next] = t; span[next] = t


func update(car, dt: float) -> void:
	var sx := cos(car.yaw) * 0.1
	var sz := -sin(car.yaw) * 0.1
	for i in 4:
		var w = car.wheels[i]
		var d: float = surfaces[w.surface].dust
		var amt: float = (minf(1.0, w.slide / 9.0) * d + (0.12 * d if car.speed > 8.0 else 0.0)) if w.grounded else 0.0
		if randf() < amt * dt * 60.0 * 0.55:
			puff(Vector3(w.x + (randf() - 0.5) * 0.4, w.h + 0.15, w.z + (randf() - 0.5) * 0.4),
				Vector3(car.vx * 0.22 + (randf() - 0.5) * 1.6, 0.7 + randf() * 1.3, car.vz * 0.22 + (randf() - 0.5) * 1.6),
				0.25 + randf() * 0.3 + amt * 0.3, 0.45 + randf() * 0.5)
		var hard: bool = w.surface == "tarmac" or w.surface == "wet" or w.surface == "track"
		if not (w.grounded and w.slide > (3.2 if hard else 1.6)):
			last[i] = null
			continue
		var p := Vector3(w.x, w.h + 0.04, w.z)
		var side := Vector3(sx, 0, sz)
		var L = last[i]
		if L == null:
			last[i] = [p, side]
			continue
		var seg: Vector3 = p - L[0]
		var run := Vector2(seg.x, seg.z).length()
		if run > 6.0:
			last[i] = [p, side]
		elif run > 0.45:
			# The strip's width runs across the car, so a slide leaves a broad mark.
			var across: Vector3 = (L[1] + side)
			marks.set_instance_transform(mnext, Transform3D(Basis(across, Vector3.UP, seg), (p + L[0]) * 0.5))
			mnext = (mnext + 1) % SK
			used = mini(SK, used + 1)
			last[i] = [p, side]
	for i in life.size():
		if life[i] <= 0.0:
			continue
		life[i] -= dt
		if life[i] <= 0.0:
			smoke.set_instance_transform(i, hidden)
			continue
		pos[i] += vel[i] * dt
		vel[i].y *= 1.0 - 1.5 * dt
		size[i] += dt * 1.5
		var s := size[i]
		smoke.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(s, s, s)), pos[i]))
		smoke.set_instance_color(i, Color(1, 1, 1, clampf(life[i] / span[i] * 1.6, 0.0, 0.7)))


func land(car, v: float) -> void:
	for w in car.wheels:
		var d: float = surfaces[w.surface].dust
		for i in roundi(7.0 * v * minf(1.0, d + 0.12)):
			var a := randf() * 6.283
			var q := 1.2 + randf() * 2.2
			puff(Vector3(w.x, w.h + 0.12, w.z), Vector3(car.vx * 0.3 + cos(a) * q, 0.5 + randf() * 1.1, car.vz * 0.3 + sin(a) * q), 0.3 + randf() * 0.35, 0.4 + randf() * 0.4)


func clear_trail() -> void:
	last = [null, null, null, null]


func clear() -> void:
	clear_trail()
	for i in used:
		marks.set_instance_transform(i, hidden)
	used = 0; mnext = 0
	for i in life.size():
		if life[i] > 0.0:
			smoke.set_instance_transform(i, hidden)
	life.fill(0.0)
