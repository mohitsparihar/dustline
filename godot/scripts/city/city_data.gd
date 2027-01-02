extends RefCounted
## Bengaluru, baked by tools/city/bake.mjs. 1 unit is 1 metre, +X is east, +Z is south, origin on MG Road.
## Roads are edges between junctions (nodes). Everything is also listed per 200 m cell so it can be streamed.

const PATH := "res://assets/city/bengaluru.dlm"
const ONE := 1
const BRIDGE := 2
const LINK := 4
const MEDIAN := 8
const ROUND := 16
const HIGH := 32
const SEA := 900.0       # metres above the sea that count as level ground
const HILL := 1.5        # hills are drawn this much steeper than they are, or the city's gentle ones would hardly show
enum { MARKET, CBD, TECH, WORKS, GREEN, HOMES, FLATS, EDGE }

static var _kept = null

var head: Dictionary
var cell := 200.0
var x0 := 0.0
var z0 := 0.0
var nx := 0
var nz := 0
var major := 0
var names: Array
var stops: Array
var places: Array
var landmarks: Array
var lakes: Array
var parks: Array
var stations: Array
var sports: Array            # outdoor gyms and playgrounds: [x, z, yaw, 0 gym or 1 playground, park]
var pois: Array              # {name, x, z, k}: malls, hospitals, colleges and the like
var pinks: Array             # mapped pink trumpet trees
var bloom: Array             # {name, x, z, r}: where whole streets of them flower
# roads
var pts: PackedVector2Array
var ph: PackedByteArray     # height, 0.1 m
var pe: PackedInt32Array    # edge of each point
var pf: PackedByteArray     # kerb left out on the left (1) or right (2) after this point
var es: PackedInt32Array
var ea: PackedInt32Array
var eb: PackedInt32Array
var en: PackedInt32Array
var el: PackedFloat32Array
var ec: PackedByteArray
var ef: PackedByteArray
var ew: PackedByteArray
var er: PackedInt32Array    # road number, an index into names
var ep: PackedByteArray     # speed limit, 0 if the map does not say
var ek: PackedByteArray
var em: PackedByteArray
var e0: PackedByteArray
var e1: PackedByteArray
var ez: PackedByteArray
var nxz: PackedVector2Array
var nh: PackedByteArray
var nr: PackedByteArray
var nc: PackedByteArray
var nd: PackedByteArray
# per cell
var csi: PackedInt32Array
var cs: PackedInt32Array
var cni: PackedInt32Array
var cn: PackedInt32Array
var cbi: PackedInt32Array
var cti: PackedInt32Array
var bx: PackedByteArray
var bz: PackedByteArray
var by: PackedByteArray
var bw: PackedByteArray
var bd: PackedByteArray
var bf: PackedByteArray
var bs: PackedByteArray
var tx: PackedByteArray
var tz: PackedByteArray
# bus stops
var chi: PackedInt32Array
var he: PackedInt32Array    # street
var ht: PackedFloat32Array  # metres along it
var hs: PackedByteArray     # 1 on its left, 0 on its right
var hn: PackedInt32Array    # name
var hr: PackedInt32Array    # a few of the routes
var hc: PackedByteArray     # how many routes
var _halts := {}
# the lie of the land
var hlo: PackedByteArray
var hhi: PackedByteArray
var hill: PackedFloat32Array
var hill_image: Image
var hw_ := 0
var hh_ := 0
var hstep := 25.0
# shapes
var waterv: PackedVector2Array
var wateri: PackedInt32Array
var parkv: PackedVector2Array
var parki: PackedInt32Array
var runwayv: PackedVector2Array
var runwayi: PackedInt32Array
var shorev: PackedVector2Array
var shores: PackedInt32Array
var metrov: PackedVector2Array
var metros: PackedInt32Array
var metrok: PackedByteArray
var railv: PackedVector2Array
var rails: PackedInt32Array
var mapv: Array[PackedVector2Array] = []
var maps: Array[PackedInt32Array] = []
var _ai: PackedInt32Array
var _ae: PackedInt32Array


static func get_city():
	if _kept == null:
		var c = load("res://scripts/city/city_data.gd").new()
		if c._read():
			_kept = c
	return _kept


func _read() -> bool:
	var f := FileAccess.open(PATH, FileAccess.READ)
	if f == null:
		return false
	var size := f.get_32()
	var raw := f.get_buffer(f.get_length() - 4).decompress(size, FileAccess.COMPRESSION_DEFLATE)
	if raw.size() != size:
		return false
	var hl := raw.decode_u32(0)
	head = JSON.parse_string(raw.slice(4, 4 + hl).get_string_from_utf8())
	cell = head.cell; x0 = head.x0; z0 = head.z0; nx = int(head.nx); nz = int(head.nz); major = int(head.major)
	names = head.names; stops = head.stops; places = head.places; landmarks = head.landmarks
	lakes = head.lakes; parks = head.parks; stations = head.stations
	sports = head.sports; pois = head.pois; pinks = head.pinks; bloom = head.bloom
	mapv.resize(5); maps.resize(5)
	var base := 4 + hl
	for s in head.secs:
		var n: String = s[0]
		var b := raw.slice(base + int(s[2]), base + int(s[2]) + int(s[3]))
		var v
		if n in ["el", "ht"]: v = b.to_float32_array()
		elif s[1] == "Float32Array": v = b.to_vector2_array()
		elif s[1] == "Int32Array": v = b.to_int32_array()
		else: v = b
		if n.begins_with("map"):
			if n.ends_with("v"): mapv[int(n[3])] = v
			else: maps[int(n[3])] = v
		else:
			set(n, v)
	head.erase("secs")
	_join(); _land()
	for i in he.size():
		if not _halts.has(he[i]): _halts[he[i]] = PackedInt32Array()
		_halts[he[i]].append(i)
	return true


## Heights come every 100 m; draw a smooth surface through them, every 25 m.
func _land() -> void:
	var w := nx * 2; var h := nz * 2
	var v := PackedFloat32Array(); v.resize(w * h)
	for i in v.size(): v[i] = (hlo[i] + hhi[i] * 256) * 0.05 - SEA
	hill_image = Image.create_from_data(w, h, false, Image.FORMAT_RF, v.to_byte_array())
	hill_image.resize(w * 4, h * 4, Image.INTERPOLATE_CUBIC)
	hill = hill_image.get_data().to_float32_array(); hw_ = w * 4; hh_ = h * 4; hstep = cell / 8.0
	hlo.clear(); hhi.clear()


## How far the ground is drawn above the flat plan here. The same sum as land() in city.gdshaderinc.
func land(x: float, z: float) -> float:
	var u := (x - x0) / hstep - 0.5; var v := (z - z0) / hstep - 0.5
	var i := clampi(floori(u), 0, hw_ - 2); var j := clampi(floori(v), 0, hh_ - 2); var k := j * hw_ + i
	var f := clampf(u - i, 0.0, 1.0); var g := clampf(v - j, 0.0, 1.0)
	return lerpf(lerpf(hill[k], hill[k + 1], f), lerpf(hill[k + hw_], hill[k + hw_ + 1], f), g) * HILL


func metres_up(x: float, z: float) -> int:
	return roundi(SEA + land(x, z) / HILL)


func halts_on(e: int) -> PackedInt32Array:
	return _halts.get(e, PackedInt32Array())


## The point s metres along street e: [place, direction]
func along(e: int, s: float) -> Array:
	var i := es[e]; var last := es[e + 1] - 2
	while i < last:
		var l := pts[i].distance_to(pts[i + 1])
		if s <= l: break
		s -= l; i += 1
	var d := (pts[i + 1] - pts[i]).normalized()
	return [pts[i] + d * s, d]


func cell_at(x: float, z: float) -> Vector2i:
	return Vector2i(floori((x - x0) / cell), floori((z - z0) / cell))


func has(c: Vector2i) -> bool:
	return c.x >= 0 and c.y >= 0 and c.x < nx and c.y < nz


func id(c: Vector2i) -> int:
	return c.y * nx + c.x


func corner(c: Vector2i) -> Vector2:
	return Vector2(x0 + c.x * cell, z0 + c.y * cell)


## Streets meeting at a junction. The list is made once, when the city is read.
func edges_at(n: int) -> PackedInt32Array:
	return _ae.slice(_ai[n], _ai[n + 1])


func _join() -> void:
	_ai.resize(nxz.size() + 1); _ai.fill(0)
	var m := ea.size()
	for e in m:
		_ai[ea[e] + 1] += 1
		if eb[e] != ea[e]: _ai[eb[e] + 1] += 1
	for i in nxz.size(): _ai[i + 1] += _ai[i]
	var at := _ai.duplicate()
	_ae.resize(_ai[nxz.size()])
	for e in m:
		var a := ea[e]; var b := eb[e]
		_ae[at[a]] = e; at[a] += 1
		if b != a: _ae[at[b]] = e; at[b] += 1


## Nearest road to a point: {edge, p (point index), t, d, x, z, yaw, h, s}
func nearest(x: float, z: float, most_cls := 9, y := NAN) -> Dictionary:
	var c := cell_at(x, z)
	var bd_ := 1e18
	var out := {}
	for r in 3:
		for i in range(-r, r + 1):
			for j in range(-r, r + 1):
				if maxi(absi(i), absi(j)) != r: continue
				var q := c + Vector2i(i, j)
				if not has(q): continue
				for k in range(csi[id(q)], csi[id(q) + 1]):
					var p := cs[k]
					var e := pe[p]
					if ec[e] > most_cls: continue
					var a := pts[p]
					var d := pts[p + 1] - a
					var t := clampf(((x - a.x) * d.x + (z - a.y) * d.y) / maxf(d.length_squared(), 0.01), 0.0, 1.0)
					var w := a + d * t
					var l := Vector2(x, z).distance_squared_to(w)
					if not is_nan(y):
						l += pow(absf(lerpf(ph[p], ph[p + 1], t) * 0.1 - y) * 4.0, 2.0)
					if l < bd_:
						bd_ = l
						out = {"edge": e, "p": p, "t": t, "d": Vector2(x, z).distance_to(w), "x": w.x, "z": w.y, "yaw": atan2(d.x, d.y), "h": lerpf(ph[p], ph[p + 1], t) * 0.1}
		if r >= 1 and bd_ < pow((r - 0.3) * cell, 2.0): break
	return out
