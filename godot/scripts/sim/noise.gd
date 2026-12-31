extends RefCounted
## Port of Dustline's src/noise.js, with the same 32-bit integer hashing.


static func _h2(x: int, y: int) -> float:
	var n: int = ((x * 374761393) + (y * 668265263)) & 0xFFFFFFFF
	n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
	return float(n ^ (n >> 16)) / 4294967296.0


static func noise(x: float, y: float) -> float:
	var xf := floorf(x)
	var yf := floorf(y)
	var xi := int(xf)
	var yi := int(yf)
	var f := x - xf
	var g := y - yf
	var u := f * f * (3.0 - 2.0 * f)
	var v := g * g * (3.0 - 2.0 * g)
	var a := _h2(xi, yi)
	var b := _h2(xi + 1, yi)
	var c := _h2(xi, yi + 1)
	var d := _h2(xi + 1, yi + 1)
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


static func fbm(x: float, y: float) -> float:
	return (noise(x, y) * 0.55 + noise(x * 2.1 + 9.0, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 5.0) * 0.15) * 2.0 - 1.0
