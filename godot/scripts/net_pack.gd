extends RefCounted
## Packs runs and ghosts the same way as src/packing.js.


static func _b64(bytes: PackedByteArray) -> String:
	return Marshalls.raw_to_base64(bytes)


static func _unb64(text: String) -> PackedByteArray:
	return Marshalls.base64_to_raw(text)


static func _zig(n: int) -> int:
	return -n * 2 - 1 if n < 0 else n * 2


static func _zag(n: int) -> int:
	return -(n + 1) / 2 if n % 2 else n / 2


static func _put(o: PackedByteArray, n: int) -> void:
	while n > 127:
		o.append((n % 128) | 128)
		n = n / 128
	o.append(n)


class Reader:
	var b := PackedByteArray()
	var i := 0
	func more() -> bool:
		return i < b.size()
	func byte() -> int:
		if not more():
			return -1
		var v := b[i]
		i += 1
		return v
	func num() -> int:
		var v := 0
		var m := 1
		for k in 5:
			var c := byte()
			if c < 0:
				return -1
			v += (c & 127) * m
			if c < 128:
				return v
			m *= 128
		return -1


static func pack_inputs(log: Array) -> String:
	var o := PackedByteArray()
	var was := 0
	var i := 0
	while i < log.size():
		var a: Dictionary = log[i]
		var n := 1
		while i + n < log.size():
			var b: Dictionary = log[i + n]
			if int(b.steer) != int(a.steer) or int(b.gas) != int(a.gas) or int(b.brake) != int(a.brake) or int(b.hand) != int(a.hand):
				break
			n += 1
		_put(o, n)
		_put(o, _zig(int(a.steer) - was))
		o.append(int(a.gas))
		o.append((int(a.brake) << 1) | int(a.hand))
		was = int(a.steer)
		i += n
	return _b64(o)


static func pack_ghost(g) -> String:
	var o := PackedByteArray()
	var was := [0, 0, 0, 0]
	var unit := [100, 100, 100, 1000]
	var n: int = g.size()
	for i in n:
		var k := i % 4
		var v := int(round(float(g[i]) * unit[k]))
		_put(o, _zig(v - was[k]))
		was[k] = v
	return _b64(o)


static func unpack_ghost(text: String) -> PackedFloat32Array:
	var r := Reader.new()
	r.b = _unb64(text)
	var g := PackedFloat32Array()
	var was := [0, 0, 0, 0]
	var unit := [100.0, 100.0, 100.0, 1000.0]
	while r.more():
		var k := g.size() % 4
		var n := r.num()
		if n < 0:
			break
		was[k] += _zag(n)
		g.append(was[k] / unit[k])
	return g
