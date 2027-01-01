extends RefCounted
## Bengaluru's landmarks, simplified into Dustline's shapes. The front of each faces +Z.

const Kit = preload("res://scripts/city/city_kit.gd")
const STONE := Color("d8cdb9")
const PALE := Color("efe7d6")
const GLASS := Color("22304a")
const RED := Color("b5432f")


static func build(id: String) -> ArrayMesh:
	var g := Kit.Geo.new()
	match id:
		"vidhana":
			g.box(118, 1.6, 62, 0, 0.8, 0, Color("bdb29d"))
			g.box(108, 15, 30, 0, 9, -8, STONE)
			for s in [1, -1]:
				g.box(24, 19, 40, 43 * s, 11, -4, STONE).box(26, 1.2, 42, 43 * s, 20.8, -4, PALE).dome(5, 9, 43 * s, 21.4, -4, PALE, 12).cyl(5.4, 5.4, 2, 43 * s, 22, -4, STONE, 12)
				for k in 5: g.box(1.1, 13, 0.5, (34 + k * 4.5) * s, 9, 16.2, PALE)
			g.box(34, 22, 36, 0, 12.5, -2, STONE).box(38, 1.4, 40, 0, 24, -2, PALE).box(26, 6, 26, 0, 27, -4, STONE)
			for k in 12: g.cyl(0.9, 0.8, 15, -15.4 + k * 2.8, 9.5, 17.5, PALE, 8)
			g.box(36, 2, 5, 0, 17.8, 17, PALE).prism(20, 5, 3, 0, 21.2, 18, PALE)
			for k in 9: g.box(40 - k * 1.4, 0.45, 1.6, 0, 1.8 - k * 0.2, 20.4 + k * 1.4, Color("cfc4af"))
			g.cyl(9, 9, 5, 0, 32.4, -4, STONE, 16).dome(9.4, 17, 0, 34.8, -4, PALE, 18).cyl(1, 0.2, 6, 0, 46, -4, Color("e0b23c"), 8)
			for s in [[1, 1], [1, -1], [-1, 1], [-1, -1]]: g.cyl(2.2, 2.2, 4, 12 * s[0], 31.8, -4 + 12 * s[1], STONE, 10).dome(2.5, 5, 12 * s[0], 33.6, -4 + 12 * s[1], PALE, 10)
			for f in 3:
				for k in 24: g.box(1.7, 2.6, 0.3, -52 + k * 4.52, 5.5 + f * 4.6, 7.2, GLASS)
		"highcourt":
			g.box(90, 1, 26, 0, 0.5, 0, Color("bdb29d")).box(86, 11, 18, 0, 6.4, -2, RED).box(88, 1, 20, 0, 12.2, -2, PALE)
			for k in 22: g.cyl(0.6, 0.6, 9.4, -42 + k * 4, 5.7, 9.4, PALE, 8)
			g.box(88, 1.6, 4, 0, 11, 9, RED).prism(18, 5, 5, 0, 15, 8.6, RED)
			for f in 2:
				for k in 20: g.box(1.6, 2.4, 0.3, -40 + k * 4.2, 3.6 + f * 4.6, 7.2, GLASS)
		"palace":
			var w := Color("b9a98f")
			g.box(56, 12, 22, 0, 6, -6, w).box(57, 0.8, 23, 0, 12.2, -6, PALE)
			for t in [[-24, 8, 5.5, 21], [-9, 8, 4.5, 24], [9, 8, 4.5, 24], [24, 8, 5.5, 21], [-27, -16, 4, 18], [27, -16, 4, 18]]:
				g.cyl(t[2], t[2] * 0.95, t[3], t[0], t[3] * 0.5, t[1], w, 12).cyl(t[2] * 1.12, t[2] * 1.12, 1.2, t[0], t[3], t[1], PALE, 12)
				for k in 8: g.box(1, 1.4, 0.7, t[0] + sin(k * 0.785) * t[2], t[3] + 1.2, t[1] + cos(k * 0.785) * t[2], w, k * 0.785)
				for f in 3: g.box(1.3, 2.8, 0.4, t[0], 4 + f * 5.2, t[1] + t[2] * 0.98, GLASS)
			for k in 11: g.box(2.2, 4, 0.3, -20 + k * 4, 4.5, 5.2, GLASS)
			for k in 24: g.box(1.2, 1.4, 0.7, -27 + k * 2.35, 13.2, 5.2, w)
			g.box(8, 8, 3, 0, 4, 6.5, PALE).box(4.5, 6, 0.3, 0, 3, 8.1, Color("5b3a2c"))
		"glasshouse":
			var fr := Color("f4f1e6"); var gl := Color("8fb9b4")
			for t in [[56, 15], [20, 32]]:
				g.box(t[0], 6, t[1], 0, 3, 0, gl).prism(t[0] * 1.02, 4.5, t[1] * 1.02, 0, 8.2, 0, gl, 0.0)
				for k in int(t[0] / 3.5) + 1: g.box(0.25, 6.2, t[1] + 0.3, -t[0] / 2.0 + k * 3.5, 3.1, 0, fr)
				for y in [0.3, 3.0, 6.1]: g.box(t[0] + 0.4, 0.3, t[1] + 0.4, 0, y, 0, fr)
			g.cyl(7, 7, 4, 0, 11.5, 0, gl, 8).cyl(7.4, 0.3, 5, 0, 16, 0, fr, 8).cyl(0.2, 0.1, 3, 0, 19.5, 0, Color("e0b23c"), 6)
		"lalbaghrock":
			var r := Color("a79484")
			g.ball(Vector3(24, 7.5, 19), 0, 0, 0, r, 14, 6).ball(Vector3(14, 6, 12), 13, 0, 8, r.darkened(0.06), 11, 5).ball(Vector3(12, 5, 14), -14, 0, -6, r.lightened(0.06), 11, 5)
			for q in [[1, 1], [1, -1], [-1, 1], [-1, -1]]: g.cyl(0.35, 0.3, 3.2, q[0] * 2.0, 8.8, q[1] * 2.0, PALE, 6)
			g.box(5.4, 0.6, 5.4, 0, 10.6, 0, PALE).cyl(2.4, 1.9, 2, 0, 11.8, 0, STONE, 8).dome(1.8, 3, 0, 12.6, 0, PALE, 10).cyl(0.2, 0.05, 1.6, 0, 14.6, 0, Color("e0b23c"), 6)
		"iskcon":
			g.box(50, 7, 46, 0, 3.5, 0, Color("c9b79c"))
			for k in 8: g.box(18, 0.9, 1.6, 0, 6.6 - k * 0.85, 23.5 + k * 1.4, PALE)
			g.box(38, 8, 32, 0, 11, -3, PALE)
			for t in [[0, -8, 1.35], [-13, 4, 0.9], [13, 4, 0.9], [0, 8, 0.8]]:
				var s: float = t[2]
				for k in 7: g.box((9 - k * 1.05) * s, 3.2 * s, (9 - k * 1.05) * s, t[0], 15 + (1.6 + k * 3.1) * s, t[1], PALE if k % 2 == 0 else Color("f6dd9c"))
				g.cyl(1.1 * s, 0.1, 3.5 * s, t[0], 15 + 24 * s, t[1], Color("e0b23c"), 8)
			g.box(38, 5, 0.4, 0, 11, 13.2, Color("2b8c96")).box(44, 0.8, 38, 0, 15.2, -3, Color("e0b23c"))
		"basilica":
			var w := Color("efe9da")
			g.box(13, 12, 40, 0, 6, -2, w).prism(14.5, 7, 41, 0, 15.5, -2, Color("a5503c")).box(24, 11, 9, 0, 5.5, -12, w).prism(25, 5, 9.6, 0, 13.5, -12, Color("a5503c"))
			g.box(7, 24, 7, 0, 12, 19, w).cyl(5.2, 0.1, 17, 0, 32.5, 19, w, 4, Basis(Vector3.UP, PI / 4)).box(0.3, 2.6, 0.3, 0, 42, 19, Color("e0b23c")).box(1.5, 0.3, 0.3, 0, 42.4, 19, Color("e0b23c"))
			for s in [1, -1]: g.cyl(1.3, 1.3, 15, 6 * s, 7.5, 18, w, 8).cyl(1.6, 0.1, 6, 6 * s, 18, 18, w, 8)
			g.cyl(2.2, 2.2, 0.3, 0, 16, 22.6, Color("2b6ca8"), 12, Basis(Vector3.RIGHT, PI / 2)).prism(3, 1.6, 0.3, 0, 6.6, 22.6, GLASS).box(3, 5.8, 0.3, 0, 2.9, 22.6, GLASS)
			for k in 7:
				for s in [1, -1]: g.box(0.3, 6, 1.5, 6.6 * s, 6, 12 - k * 4.4, Color("c0562f") if k % 2 == 0 else Color("2b6ca8"))
		"ubcity":
			_tower(g, -12, -4, 26, 24, 74, Color("b9a58e"), 19); _tower(g, 16, 2, 20, 22, 56, Color("c6b49c"), 14); _tower(g, 2, 20, 46, 10, 15, Color("b9a58e"), 4)
			g.box(18, 8, 16, -12, 78, -4, Color("a89478")).cyl(9, 0.3, 14, -12, 89, -4, Color("6f8f8c"), 4, Basis(Vector3.UP, PI / 4)).cyl(0.3, 0.1, 10, -12, 100, -4, PALE, 6)
		"stadium":
			for k in 26:
				var a := TAU * k / 26.0
				var x := sin(a) * 64; var z := cos(a) * 54; var t := atan2(x / 64, z / 54)
				g.box(16.5, 7, 9, x, 4.5, z, Color("d7d2c4"), t).box(16.5, 5.5, 8, x * 1.1, 11, z * 1.1, [Color("2f6fc0"), Color("e2452b"), Color("f5c22e")][k % 3], t, 0.25).box(16.8, 0.5, 15, x * 1.1, 17.5, z * 1.1, CREAMY, t, -0.12).box(0.7, 17, 0.7, x * 1.18, 8.5, z * 1.18, Color("8b8f98"), t)
			g.cyl(56, 56, 0.3, 0, 0.3, 0, Color("6fa84e"), 30).box(3, 0.1, 20, 0, 0.5, 0, Color("cdb98a"))
			for q in [[1, 1], [1, -1], [-1, 1], [-1, -1]]: g.cyl(0.9, 0.6, 44, 62 * q[0], 22, 54 * q[1], Color("8b8f98"), 6).box(9, 6, 1, 62 * q[0], 46, 54 * q[1], Color("fff7d8", 0.2), atan2(-q[0], -q[1]))
		"wtc":
			_tower(g, 0, 0, 34, 30, 118, Color("7f93a3"), 30); g.box(26, 7, 22, 0, 121, 0, Color("667a8b")).box(0.5, 16, 0.5, 0, 132, 0, PALE)
			for s in [1, -1]: g.box(2, 120, 31, 16.5 * s, 60, 0, PALE)
			g.box(46, 9, 36, 0, 4.5, 0, Color("9aa7b0"))
		"bulltemple":
			g.box(20, 6, 26, 0, 3, -2, Color("cbb896")).box(22, 0.8, 28, 0, 6.3, -2, PALE)
			for k in 6: g.cyl(0.5, 0.5, 5.5, -7.5 + k * 3, 2.8, 12.4, PALE, 8)
			for k in 6: g.box(13 - k * 1.7, 2.3, 7 - k * 0.8, 0, 7.8 + k * 2.2, 8, [Color("e9c46a"), Color("2b8c96"), Color("e2452b"), Color("f6f0e0"), Color("57a845"), Color("e9c46a")][k])
			for s in [1, 0, -1]: g.cyl(0.5, 0.05, 1.6, s * 1.6, 21.4, 8, Color("e0b23c"), 6)
			var b := Color("4a4550")
			g.ball(Vector3(2.6, 2, 3.6), 0, 2.2, 20, b, 10, 6).ball(Vector3(1.3, 1.5, 1.5), 0, 4.0, 23, b, 9, 5).ball(Vector3(1.1, 1.1, 1.2), 0, 4.6, 19, b, 8, 4).box(6.5, 0.8, 9, 0, 0.4, 20.5, PALE)
			for s in [1, -1]: g.cyl(0.25, 0.05, 1.4, 0.7 * s, 5.6, 23, PALE, 6)
		"townhall":
			g.box(34, 11, 26, 0, 7, -3, Color("e4dcc8")).box(36, 1.2, 28, 0, 13, -3, PALE)
			for k in 8: g.cyl(0.95, 0.85, 10.5, -12.6 + k * 3.6, 7.2, 12.6, PALE, 10)
			g.box(29, 1.8, 5, 0, 13, 12, PALE).prism(29, 5.5, 5, 0, 16.6, 12, Color("e4dcc8"))
			for k in 9: g.box(30, 0.25, 1, 0, 1.9 - k * 0.22, 14.8 + k * 0.8, Color("cfc4af"))
			for k in 6: g.box(0.3, 6, 2, 17.1, 7, 6 - k * 4, GLASS).box(0.3, 6, 2, -17.1, 7, 6 - k * 4, GLASS)
		"infosys":
			g.cyl(30, 0.4, 27, 0, 15.5, 0, Color("3d6178"), 4, Basis(Vector3.UP, PI / 4)).box(46, 2, 46, 0, 1, 0, PALE)
			for k in 8:
				var h := 2.0 + k * 3.3; var r := 21.3 * (1.0 - (h - 2.0) / 27.0)
				g.box(r * 2 + 0.3, 0.3, 0.35, 0, h, r, PALE).box(r * 2 + 0.3, 0.3, 0.35, 0, h, -r, PALE).box(0.35, 0.3, r * 2 + 0.3, r, h, 0, PALE).box(0.35, 0.3, r * 2 + 0.3, -r, h, 0, PALE)
			g.box(12, 5, 6, 0, 3, 22, GLASS)
		"planetarium":
			g.cyl(16, 16, 5, 0, 2.5, 0, PALE, 20).dome(12, 21, 0, 5, 0, Color("e9eef0"), 22).cyl(13, 13, 1.4, 0, 5.4, 0, Color("2b8c96"), 22).box(14, 5, 10, 0, 2.5, 15, STONE).box(8, 3.4, 0.3, 0, 2, 20.1, GLASS)
		"airport":
			g.box(240, 13, 46, 0, 6.5, -6, Color("55758c"))
			for k in 31: g.box(0.5, 13, 1, -120 + k * 8, 6.5, 17.4, PALE)
			for k in 12: g.box(20.5, 0.9, 66, -110 + k * 20, 17 + sin(k * 1.1) * 1.6, 0, Color("eef0ec"), 0.0, 0.05)
			for k in 12: g.cyl(0.9, 0.7, 16, -110 + k * 20, 8, 26, PALE, 8)
			g.box(244, 0.5, 14, 0, 5.4, 30, Color("a9adb2")).cyl(4, 3, 44, 92, 22, -46, PALE, 10).cyl(7, 8, 6, 92, 47, -46, GLASS, 10).cyl(8.4, 7, 1, 92, 50.5, -46, PALE, 10)
		"phoenix":
			g.box(90, 18, 52, 0, 9, -2, Color("d9c7ac")).box(92, 1.4, 54, 0, 18.6, -2, PALE).box(26, 23, 6, 0, 11.5, 25, Color("b5432f")).box(18, 14, 0.5, 0, 9, 28.2, GLASS)
			for k in 4: g.box(13, 7, 0.5, (-36 + k * 9) if k < 2 else (18 + (k - 2) * 18), 10, 24.3, [Color("e2452b"), Color("2b8c96"), Color("f5c22e"), Color("7a4a8c")][k])
			g.cyl(11, 11, 4, 0, 21, -4, Color("8fb9b4"), 14).dome(11, 9, 0, 23, -4, Color("8fb9b4"), 14)
	return g.done()


const CREAMY := Color("f6f0e0")


static func _tower(g, x: float, z: float, w: float, d: float, h: float, col: Color, floors: int) -> void:
	g.box(w, h, d, x, h / 2, z, col)
	for f in floors:
		var y := (f + 0.55) * h / floors
		g.box(w * 0.86, h / floors * 0.55, d + 0.3, x, y, z, GLASS).box(w + 0.3, h / floors * 0.55, d * 0.82, x, y, z, GLASS)
	g.box(w * 1.03, 1, d * 1.03, x, h, z, col.lightened(0.2))
