extends RefCounted
## Enhanced car materials, lamp glows and a soft contact shadow.

const Gfx = preload("res://scripts/gfx.gd")
const Data = preload("res://scripts/sim/data.gd")

static var _lamps := {}

var mat: ShaderMaterial
var tails: ShaderMaterial
var heads: ShaderMaterial
var blob: MeshInstance3D
var brake := 0.0
var lamps := 0.0


static func _find(mesh: Mesh) -> Dictionary:
	if _lamps.has(mesh): return _lamps[mesh]
	var arr := mesh.surface_get_arrays(0)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var c: PackedColorArray = arr[Mesh.ARRAY_COLOR]
	var acc := {}
	for i in v.size():
		var col := c[i]
		if col.a < 0.9: continue
		var k := ""
		if absi(col.r8 - 255) < 4 and absi(col.g8 - 0x3b) < 5 and absi(col.b8 - 0x30) < 5: k = "t"
		elif absi(col.r8 - 255) < 4 and absi(col.g8 - 0xf2) < 5 and absi(col.b8 - 0xb8) < 5: k = "h"
		if k == "" or absf(v[i].x) < 0.2: continue
		k += "l" if v[i].x > 0 else "r"
		if not acc.has(k): acc[k] = [Vector3.ZERO, 0]
		acc[k][0] += v[i]; acc[k][1] += 1
	var out := {}
	for k in acc: out[k] = acc[k][0] / acc[k][1]
	_lamps[mesh] = out
	return out


func _glow(col: Color) -> ShaderMaterial:
	var m := Gfx.mat("plus_glow")
	m.set_shader_parameter("col", col)
	m.set_shader_parameter("power", 0.0)
	return m


func apply(model, i: int, paint: int, night: bool, dim: bool) -> void:
	var info: Dictionary = Data.garage()[i]
	var p: Array = info.paints[paint if paint < info.paints.size() else 0]
	mat = Gfx.plus("car")
	mat.set_shader_parameter("paint_a", Gfx.lin(Color(p[0])))
	mat.set_shader_parameter("paint_b", Gfx.lin(Color(p[1])))
	lamps = 1.0 if night else (0.5 if dim else 0.0)
	mat.set_shader_parameter("lamps", lamps)
	var body: MeshInstance3D = model.body.get_child(0)
	body.material_override = mat
	for w in model.wheels:
		w.get_child(0).material_override = mat
	tails = _glow(Color(1.0, 0.15, 0.08))
	heads = _glow(Color(1.0, 0.9, 0.65))
	heads.set_shader_parameter("power", lamps * 0.8)
	var found := _find(body.mesh)
	for k in found:
		var head: bool = k.begins_with("h")
		if head and lamps == 0.0: continue
		var q := QuadMesh.new()
		q.size = Vector2.ONE * (1.1 if head else 0.55)
		var mi := MeshInstance3D.new()
		mi.mesh = q
		mi.material_override = heads if head else tails
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.position = found[k] + body.position + Vector3(0, 0, 0.08 if head else -0.08)
		model.body.add_child(mi)
	var S: Dictionary = Data.cars()[i]
	var pm := PlaneMesh.new()
	pm.size = Vector2(S.track + 1.0, S.wheelbase + 2.0)
	blob = MeshInstance3D.new()
	blob.mesh = pm
	var bm := Gfx.mat("plus_blob")
	bm.render_priority = -1
	blob.material_override = bm
	blob.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	blob.position = Vector3(0, 0.06, body.position.z)
	model.chassis.add_child(blob)
	update(0.0, 1.0)


func update(b: float, dt: float) -> void:
	brake = move_toward(brake, 1.0 if b > 0.1 else 0.0, dt * 10.0)
	mat.set_shader_parameter("brake", brake)
	tails.set_shader_parameter("power", brake * 0.45 + lamps * 0.3)
