extends RefCounted
## Finds a way through the streets, a little each frame. Long trips keep to the bigger roads away from either end.

const KMH := [75.0, 60.0, 45.0, 38.0, 32.0, 20.0, 12.0]

var city
var goal := Vector2.ZERO
var foot := false
var done := false
var found := false
var line := PackedVector2Array()
var metres := 0.0
var _from := {}
var _cost := {}
var _heap: Array = []
var _start := Vector2.ZERO
var _last := -1
var _ends := {}


func _init(c, a: Vector2, b: Vector2, on_foot := false) -> void:
	city = c; foot = on_foot; _start = a; goal = b
	var na: Dictionary = c.nearest(a.x, a.y); var nb: Dictionary = c.nearest(b.x, b.y)
	if na.is_empty() or nb.is_empty():
		done = true; return
	_ends = {city.ea[nb.edge]: true, city.eb[nb.edge]: true}
	for n in [city.ea[na.edge], city.eb[na.edge]]:
		_cost[n] = a.distance_to(city.nxz[n]) * 0.1
		_push(_cost[n] + _guess(n), n)


func _guess(n: int) -> float:
	return city.nxz[n].distance_to(goal) * (1.0 if foot else 3.6 / 75.0)


func _push(f: float, n: int) -> void:
	_heap.append([f, n])
	var i := _heap.size() - 1
	while i > 0:
		var p := (i - 1) >> 1
		if _heap[p][0] <= _heap[i][0]: break
		var t = _heap[p]; _heap[p] = _heap[i]; _heap[i] = t; i = p


func _pop() -> Array:
	var top = _heap[0]; var end = _heap.pop_back()
	if not _heap.is_empty():
		_heap[0] = end
		var i := 0
		while true:
			var l := i * 2 + 1
			if l >= _heap.size(): break
			if l + 1 < _heap.size() and _heap[l + 1][0] < _heap[l][0]: l += 1
			if _heap[i][0] <= _heap[l][0]: break
			var t = _heap[l]; _heap[l] = _heap[i]; _heap[i] = t; i = l
	return top


func step(usec := 2500) -> bool:
	var t0 := Time.get_ticks_usec(); var n := 0
	while not done:
		if _heap.is_empty():
			done = true; break
		var q := _pop(); var a: int = q[1]
		if q[0] > _cost[a] + _guess(a) + 0.001: continue
		if _ends.has(a):
			_last = a; done = true; found = true; _trace(); break
		var pa: Vector2 = city.nxz[a]
		var near := foot or pa.distance_squared_to(_start) < 810000.0 or pa.distance_squared_to(goal) < 810000.0
		for e in city.edges_at(a):
			var cls: int = city.ec[e]
			if cls > 4 and not near: continue
			var fwd: bool = city.ea[e] == a
			if not fwd and city.ef[e] & 1 and not foot: continue
			var b: int = city.eb[e] if fwd else city.ea[e]
			var c: float = _cost[a] + city.el[e] * (1.0 if foot else 3.6 / KMH[cls]) + (0.0 if foot else 1.5)
			if c < _cost.get(b, INF):
				_cost[b] = c; _from[b] = [a, e]; _push(c + _guess(b), b)
		n += 1
		if n % 32 == 0 and Time.get_ticks_usec() - t0 > usec: break
	return done


func _trace() -> void:
	var parts: Array = []; var n := _last
	while _from.has(n):
		var f: Array = _from[n]; var e: int = f[1]
		var p: PackedVector2Array = city.pts.slice(city.es[e], city.es[e + 1])
		if city.ea[e] != f[0]: p.reverse()
		parts.push_front(p); n = f[0]
	line.append(_start)
	for p in parts: line.append_array(p)
	line.append(goal)
	for i in line.size() - 1: metres += line[i].distance_to(line[i + 1])
	_from.clear(); _cost.clear(); _heap.clear()
