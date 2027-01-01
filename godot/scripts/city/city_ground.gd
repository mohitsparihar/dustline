extends RefCounted
## The ground under a car in the city: road decks at any height, kerbs, and everything solid.
## It answers the same questions as Track, so the same cars, camera and controls work here.

const KERB := 0.13
const WALK := [2.2, 2.2, 2.2, 2.2, 2.2, 1.2, 1.2]

var city
var gh := 0.0
var gs := "tarmac"
var ref_y := 0.0            # which level the car is on: a deck well above it is a roof, not a road
var off := "grass"
# enough of Track for the camera and the steering helps
var w := 6.0
var n := 1
var hint := 0
var start := 0.0
var length := 1.0
var x := PackedFloat64Array([0.0])
var y := PackedFloat64Array([0.0])
var z := PackedFloat64Array([0.0])
var a := PackedFloat64Array([0.0])
var k := PackedFloat64Array([0.0])
var flags := PackedByteArray([0])
var names := ["tarmac"]
var qs := 0.0
var qi := 0
var qd := 0.0
var qh := 0.0
var qleft := 0.0

# what is near the car
var _at := Vector2(INF, INF)
var _n := 0
var _ax := PackedFloat32Array()
var _az := PackedFloat32Array()
var _dx := PackedFloat32Array()
var _dz := PackedFloat32Array()
var _il := PackedFloat32Array()
var _hw := PackedFloat32Array()
var _ha := PackedFloat32Array()
var _hd := PackedFloat32Array()
var _wk := PackedFloat32Array()
var _ed := PackedInt32Array()
var _jx := PackedFloat32Array()
var _jz := PackedFloat32Array()
var _jr := PackedFloat32Array()
var _jh := PackedFloat32Array()
var _boxes := PackedFloat32Array()    # x z sin cos half_w half_d
var extra: Callable                    # posts, trunks and pillars near a point: [x, z, r, top, ...]
var _posts := PackedFloat32Array()


func _init(c) -> void:
	city = c


func gather(px: float, pz: float) -> void:
	var p := Vector2(px, pz)
	if p.distance_squared_to(_at) < 64.0:
		return
	_at = p
	const R := 26.0
	_ax.clear(); _az.clear(); _dx.clear(); _dz.clear(); _il.clear(); _hw.clear(); _ha.clear(); _hd.clear(); _wk.clear(); _ed.clear()
	_jx.clear(); _jz.clear(); _jr.clear(); _jh.clear(); _boxes.clear()
	var pts: PackedVector2Array = city.pts
	var lo: Vector2i = city.cell_at(px - 56.0, pz - 56.0)
	var hi: Vector2i = city.cell_at(px + 56.0, pz + 56.0)
	for cx in range(lo.x, hi.x + 1):
		for cz in range(lo.y, hi.y + 1):
			var c := Vector2i(cx, cz)
			if not city.has(c): continue
			var id: int = city.id(c)
			for q in range(city.csi[id], city.csi[id + 1]):
				var i: int = city.cs[q]
				var e: int = city.pe[i]
				var A := pts[i]
				var d := pts[i + 1] - A
				var t := clampf((p - A).dot(d) / maxf(d.length_squared(), 0.01), 0.0, 1.0)
				var hw: float = city.ew[e] * 0.1
				if p.distance_to(A + d * t) > R + hw: continue
				_ax.append(A.x); _az.append(A.y); _dx.append(d.x); _dz.append(d.y); _il.append(1.0 / maxf(d.length_squared(), 0.01))
				_hw.append(hw); _ha.append(city.ph[i] * 0.1); _hd.append((city.ph[i + 1] - city.ph[i]) * 0.1); _wk.append(WALK[city.ec[e]]); _ed.append(e)
			for q in range(city.cni[id], city.cni[id + 1]):
				var i: int = city.cn[q]
				var r: float = city.nr[i] * 0.1
				var o: Vector2 = city.nxz[i]
				if r > 0.0 and o.distance_to(p) < R + r:
					_jx.append(o.x); _jz.append(o.y); _jr.append(r); _jh.append(city.nh[i] * 0.1)
			var org: Vector2 = city.corner(c)
			var u: float = city.cell / 255.0
			for q in range(city.cbi[id], city.cbi[id + 1]):
				var o := org + Vector2(city.bx[q], city.bz[q]) * u
				var hx: float = city.bw[q] * 0.125
				var hz: float = city.bd[q] * 0.125
				if o.distance_to(p) < R + hx + hz:
					var yaw: float = city.by[q] * TAU / 256.0
					_boxes.append_array(PackedFloat32Array([o.x, o.y, sin(yaw), cos(yaw), hx, hz]))
	_n = _ax.size()
	_posts = extra.call(p, R) if extra.is_valid() else PackedFloat32Array()


func sample(px: float, pz: float) -> void:
	var best := -1.0
	var on := false
	var top := ref_y + 1.1
	var walk := -1.0
	for i in _n:
		var ux := px - _ax[i]
		var uz := pz - _az[i]
		var t := (ux * _dx[i] + uz * _dz[i]) * _il[i]
		t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
		var ox := ux - _dx[i] * t
		var oz := uz - _dz[i] * t
		var d := ox * ox + oz * oz
		var hw := _hw[i]
		var o := hw + _wk[i]
		if d > o * o: continue
		var h := _ha[i] + _hd[i] * t
		if h > top: continue
		if d <= hw * hw:
			if h > best: best = h
			on = true
		elif h < 0.6:
			walk = maxf(walk, h + KERB * minf(1.0, (sqrt(d) - hw) / 0.3))
	for i in _jx.size():
		var ux := px - _jx[i]
		var uz := pz - _jz[i]
		if ux * ux + uz * uz < _jr[i] * _jr[i] and _jh[i] <= top:
			on = true
			if _jh[i] > best: best = _jh[i]
	if on:
		gh = best; gs = "tarmac"
	elif walk >= 0.0:
		gh = walk; gs = "tarmac"
	else:
		gh = 0.0; gs = off


func peek(px: float, pz: float) -> float:
	sample(px, pz)
	return gh


func idx(_s: float) -> int:
	return 0


func nearest(_px: float, _pz: float, _h := -1, _span := 14) -> void:
	qs = 0.0; qi = 0; qleft = 0.0; qd = 0.0; qh = gh


func edge(_c, _ahead := 0.75) -> float:
	return 0.0


## Keep the car inside parapets and out of buildings, posts and walls. Returns the hardest hit in m/s.
func solid(car) -> float:
	var hit := 0.0
	var bs: float = car.box_side
	for c in 4:
		var l := bs if c % 2 == 0 else -bs
		var f: float = car.box_front if c < 2 else car.box_back
		var sy := sin(car.yaw)
		var cy := cos(car.yaw)
		var px: float = car.x + l * cy + f * sy
		var pz: float = car.z - l * sy + f * cy
		if ref_y > 1.4:
			hit = maxf(hit, _parapet(car, l, f, px, pz))
			if ref_y > 3.5: continue
		var i := 0
		while i < _boxes.size():
			var ux := px - _boxes[i]
			var uz := pz - _boxes[i + 1]
			var s := _boxes[i + 2]
			var k_ := _boxes[i + 3]
			var bl := ux * k_ - uz * s
			var bf := ux * s + uz * k_
			var ex := _boxes[i + 4] - absf(bl)
			var ez := _boxes[i + 5] - absf(bf)
			i += 6
			if ex <= 0.0 or ez <= 0.0: continue
			var nx := 0.0
			var nz := 0.0
			if ex < ez:
				var g := signf(bl)
				nx = k_ * g; nz = -s * g
			else:
				var g := signf(bf)
				nx = s * g; nz = k_ * g
			hit = maxf(hit, car.contact(l, f, nx, nz, minf(minf(ex, ez), 1.5)))
	var j := 0
	while j < _posts.size():
		if ref_y < _posts[j + 3]:
			hit = maxf(hit, car.collide(_posts[j], _posts[j + 1], _posts[j + 2]))
		j += 4
	return hit


func _parapet(car, l: float, f: float, px: float, pz: float) -> float:
	var over := 1e9
	var bx := 0.0
	var bz := 0.0
	var bh := 0.0
	for i in _n:
		var ux := px - _ax[i]
		var uz := pz - _az[i]
		var t := clampf((ux * _dx[i] + uz * _dz[i]) * _il[i], 0.0, 1.0)
		var h := _ha[i] + _hd[i] * t
		if absf(h - ref_y) > 1.8: continue
		var ox := ux - _dx[i] * t
		var oz := uz - _dz[i] * t
		var d := sqrt(ox * ox + oz * oz)
		var o := d - _hw[i] + 0.35
		if o < over:
			over = o; bx = -ox / maxf(d, 0.01); bz = -oz / maxf(d, 0.01); bh = h
	for i in _jx.size():
		if absf(_jh[i] - ref_y) < 1.8 and Vector2(px - _jx[i], pz - _jz[i]).length() < _jr[i]:
			return 0.0
	if over <= 0.0 or over > 3.0 or bh < 1.0:
		return 0.0
	return car.contact(l, f, bx, bz, over)
