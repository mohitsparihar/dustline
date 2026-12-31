extends "res://scripts/fx.gd"
## Enhanced effects: billowing dust and tyre smoke, spray, sparks, gravel chips and leaves kicked up by the car.

const BITS := 160
const PUFF := 180

var bits := MultiMesh.new()
var tint: Array[Color] = []
var seed_ := PackedFloat32Array()
var grow := PackedFloat32Array()
var alpha := PackedFloat32Array()
var dust_col := Color.WHITE
var wet := false
var leaf_cols: Array[Color] = []
var leaf_rate := 0.0
var bpos := PackedVector3Array()
var bvel := PackedVector3Array()
var blife := PackedFloat32Array()
var bkind := PackedFloat32Array()
var bfloor := PackedFloat32Array()
var bnext := 0
var alive := 0
var budget := 1.0


func setup(dust: Color, ink: Color, surf: Dictionary) -> void:
	surfaces = surf
	dust_col = dust
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	smoke.use_custom_data = true
	_pool(smoke, quad, PUFF, Gfx.plus("smoke"))
	pos.resize(PUFF); vel.resize(PUFF); life.resize(PUFF); span.resize(PUFF); size.resize(PUFF)
	seed_.resize(PUFF); grow.resize(PUFF); alpha.resize(PUFF); tint.resize(PUFF)
	var km := Gfx.flat("flat_alpha_two", Color(ink, 0.28))
	km.render_priority = -1
	var q := PlaneMesh.new()
	q.size = Vector2.ONE
	_pool(marks, q, SK, km)
	bits.use_custom_data = true
	var bq := QuadMesh.new(); bq.size = Vector2.ONE
	_pool(bits, bq, BITS, Gfx.mat("plus_bit"))
	bpos.resize(BITS); bvel.resize(BITS); blife.resize(BITS); bkind.resize(BITS); bfloor.resize(BITS)


func dress(look: Dictionary, s: Dictionary, detail: int) -> void:
	wet = s.weather == "rain"
	for c in look.leaf: leaf_cols.append(Color(c))
	leaf_rate = look.leaves if not leaf_cols.is_empty() else 0.0
	budget = 1.0 if detail >= 2 else 0.7


func emit(p: Vector3, v: Vector3, s: float, t: float, col: Color, a: float, g: float) -> void:
	next = (next + 1) % PUFF
	pos[next] = p; vel[next] = v; size[next] = s; life[next] = t; span[next] = t
	tint[next] = col; alpha[next] = a; grow[next] = g; seed_[next] = randf()


func puff(p: Vector3, v: Vector3, s: float, t: float) -> void:
	emit(p, v, s * 1.6, t * 1.5, dust_col, 0.55, 2.2)


func bit(p: Vector3, v: Vector3, col: Color, kind: float, t: float, floor_y: float) -> void:
	bnext = (bnext + 1) % BITS
	if blife[bnext] <= 0.0: alive += 1
	bpos[bnext] = p; bvel[bnext] = v; bkind[bnext] = kind; blife[bnext] = t; bfloor[bnext] = floor_y
	bits.set_instance_color(bnext, col)
	bits.set_instance_custom_data(bnext, Color(kind, 0, 0, 0))


func sparks(car, v: float) -> void:
	var n := mini(24, int(4 + v * 2.5))
	if v < 1.0: n = 1
	var side := 1.0 if car.vl > 0.0 else -1.0
	var lx := cos(car.yaw); var lz := -sin(car.yaw)
	var at := Vector3(car.x + lx * side * 0.8 + sin(car.yaw) * 0.8, car.y - 0.1, car.z + lz * side * 0.8 + cos(car.yaw) * 0.8)
	if car.get("plus"): at = Vector3(car.hit_x, car.y - 0.1, car.hit_z)
	for i in n:
		var sp := Vector3(car.vx, 0, car.vz) * randf_range(0.3, 0.9) + Vector3(randf_range(-4, 4), randf_range(1, 5), randf_range(-4, 4))
		bit(at, sp, Color(1.0, randf_range(0.55, 0.85), 0.25), 1.0, randf_range(0.2, 0.5), car.y - 0.6)
	for i in (3 if v >= 1.0 else 0):
		emit(at, Vector3(car.vx * 0.3, 1, car.vz * 0.3), 0.6, 0.7, Color(0.8, 0.8, 0.82), 0.4, 2.0)


func update(car, dt: float) -> void:
	if dt <= 0.0: return
	var sx := cos(car.yaw) * 0.11
	var sz := -sin(car.yaw) * 0.11
	var cv := Vector3(car.vx, 0, car.vz)
	var rate := dt * 60.0 * budget
	for i in 4:
		var w = car.wheels[i]
		var d: float = surfaces[w.surface].dust
		var hard: bool = w.surface == "tarmac" or w.surface == "track"
		var p := Vector3(w.x, w.h, w.z)
		if w.grounded:
			var slide := minf(1.0, w.slide / 9.0)
			var jit := Vector3(randf() - 0.5, 0, randf() - 0.5)
			if hard:
				# Tyre smoke, mostly from the rear.
				var sl: float = maxf(w.slide, car.sliding * 7.0 if car.get("plus") else 0.0)
				if sl > 3.0 and randf() < minf(1.0, sl / 9.0) * rate * (0.3 if w.front else 0.9):
					emit(p + Vector3(0, 0.3, 0), cv * 0.15 + jit * 1.5 + Vector3(0, 0.6, 0), 1.15, randf_range(1.3, 2.1), Color(0.93, 0.93, 0.95), 0.72, 3.0)
			elif w.surface == "wet" or (wet and d < 0.5):
				if car.speed > 10.0 and not w.front and randf() < rate * 0.35:
					emit(p + Vector3(0, 0.25, 0), cv * 0.55 + jit + Vector3(0, 1.0, 0), 0.7, 0.7, Color(0.82, 0.88, 0.95), 0.42, 2.6)
			else:
				var amt: float = slide * d + (0.12 * d if car.speed > 8.0 else 0.0)
				if randf() < amt * rate * 0.5:
					var puff_col := dust_col
					if w.surface == "snow" or w.surface == "ice": puff_col = dust_col.lightened(0.12)
					elif w.surface == "sand" or w.surface == "dune": puff_col = dust_col.darkened(0.16)
					emit(p + jit * 0.4 + Vector3(0, 0.3, 0), cv * 0.25 + jit * 2.0 + Vector3(0, 0.8 + randf(), 0), 1.1 + amt * 0.85, randf_range(1.1, 1.9), puff_col, 0.7, 2.7)
				if slide > 0.3 and not w.front and randf() < slide * rate * 0.25:
					bit(p + Vector3(0, 0.1, 0), cv * 0.4 + jit * 4.0 + Vector3(0, randf_range(2, 4.5), 0), dust_col.darkened(0.35), 2.0, 0.7, w.h)
		if not (w.grounded and w.slide > (3.2 if hard or w.surface == "wet" else 1.6)):
			last[i] = null
			continue
		var q := p + Vector3(0, 0.04, 0)
		var side := Vector3(sx, 0, sz)
		var L = last[i]
		if L == null:
			last[i] = [q, side]
			continue
		var seg: Vector3 = q - L[0]
		var run := Vector2(seg.x, seg.z).length()
		if run > 6.0:
			last[i] = [q, side]
		elif run > 0.45:
			marks.set_instance_transform(mnext, Transform3D(Basis(L[1] + side, Vector3.UP, seg), (q + L[0]) * 0.5))
			mnext = (mnext + 1) % SK
			used = mini(SK, used + 1)
			last[i] = [q, side]
	if car.get("plus") and car.scrape > 6.0 and randf() < 0.6:
		sparks(car, 0.5)
	# Leaves lifted in the wake.
	if leaf_rate > 0.0 and car.speed > 9.0 and randf() < leaf_rate * rate * 0.22 * minf(1.5, car.speed / 20.0):
		var w = car.wheels[2 + randi() % 2]
		var out := Vector3(sx, 0, sz) * (8.0 if w.rl > 0 else -8.0)
		var at := Vector3(w.x, w.h + 0.1, w.z) + out * randf_range(0.5, 3.0)
		bit(at, cv * randf_range(0.35, 0.6) - out * 1.5 + Vector3(randf_range(-1, 1), randf_range(1.5, 3.5), randf_range(-1, 1)), leaf_cols[randi() % leaf_cols.size()], 0.0, randf_range(1.0, 1.8), w.h)
	for i in PUFF:
		if life[i] <= 0.0: continue
		life[i] -= dt
		if life[i] <= 0.0:
			smoke.set_instance_transform(i, hidden)
			continue
		pos[i] += vel[i] * dt
		vel[i] *= 1.0 - minf(1.0, 2.2 * dt)
		vel[i].y += 0.5 * dt
		size[i] += dt * grow[i]
		var u := 1.0 - life[i] / span[i]
		var s := size[i]
		smoke.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(s, s, s)), pos[i]))
		var c := tint[i]
		c.a = alpha[i] * minf(1.0, u * 8.0) * (1.0 - u * u)
		smoke.set_instance_color(i, c)
		smoke.set_instance_custom_data(i, Color(seed_[i], u * 1.5, 0, 0))
	if alive <= 0: return
	for i in BITS:
		if blife[i] <= 0.0: continue
		blife[i] -= dt
		if blife[i] <= 0.0:
			bits.set_instance_transform(i, hidden); alive -= 1
			continue
		var k := bkind[i]
		var b: Basis
		if k == 0.0:
			bvel[i] *= 1.0 - minf(1.0, 1.8 * dt)
			bvel[i].y -= 2.5 * dt
			bvel[i].x += sin(blife[i] * 7.0 + i) * 4.0 * dt
			var sc := minf(1.0, blife[i] * 4.0)
			b = Basis.from_euler(Vector3(blife[i] * 8.0 + i, blife[i] * 5.0, i)).scaled(Vector3(0.16, 0.1, 0.15) * sc)
		else:
			bvel[i].y -= 9.8 * dt
			if k == 1.0:
				var dir := bvel[i].normalized()
				var up := dir.cross(Vector3.UP if absf(dir.y) < 0.95 else Vector3.RIGHT).normalized()
				b = Basis(dir * (0.15 + bvel[i].length() * 0.025), up * 0.035, dir.cross(up))
			else:
				b = Basis.from_euler(Vector3(i, blife[i] * 10.0, 0)).scaled(Vector3.ONE * 0.06)
		bpos[i] += bvel[i] * dt
		if bpos[i].y < bfloor[i] and k != 0.0:
			bpos[i].y = bfloor[i]; bvel[i].y *= -0.3; bvel[i] *= 0.6
		bits.set_instance_transform(i, Transform3D(b, bpos[i]))


func land(car, v: float) -> void:
	for w in car.wheels:
		var d: float = surfaces[w.surface].dust
		for i in roundi(4.0 * v * minf(1.0, d + 0.2)):
			var a := randf() * TAU
			var q := 1.5 + randf() * 2.5
			emit(Vector3(w.x, w.h + 0.2, w.z), Vector3(car.vx * 0.3 + cos(a) * q, 0.6, car.vz * 0.3 + sin(a) * q), 0.7, 0.9, dust_col, 0.5, 2.4)


func clear() -> void:
	super.clear()
	for i in BITS:
		bits.set_instance_transform(i, hidden)
	blife.fill(0.0)
	alive = 0
