extends Control
## The garage: choose a car, its paint and its power.

const UI = preload("res://scripts/ui/ui.gd")
const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const Gfx = preload("res://scripts/gfx.gd")
const CarModel = preload("res://scripts/car_model.gd")
const CarPlus = preload("res://scripts/car_plus.gd")
const WorldPlus = preload("res://scripts/world_plus.gd")

var game
var scene: Node3D
var car: Node3D
var card: PanelContainer
var nav: VBoxContainer
var spin := 0.6
var drag := false
var laying := false


class Swatch extends Control:
	var a: Color
	var b: Color
	var on := false

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		draw_rect(r, a)
		# linear-gradient(135deg, a 58%, b 0)
		var L := size.x + size.y
		var k := L * 0.58
		draw_colored_polygon(PackedVector2Array([Vector2(size.x, k - size.x), size, Vector2(k - size.y, size.y)]), b)
		draw_rect(r.grow(-1), Color("23204a"), false, 2)
		if on:
			draw_rect(r.grow(3.5), Color("e2452b"), false, 3)


func _ready() -> void:
	UI.fill(self)
	mouse_filter = MOUSE_FILTER_STOP
	var back := UI.plain("Back to map", func(): game.back(), "back")
	back.position = Vector2(20, 16)
	add_child(back)
	card = UI.panel(UI.SHEET, 18, 18)
	card.clip_contents = true
	add_child(card)
	nav = UI.vbox(14)
	nav.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(nav)
	resized.connect(_layout)
	nav.minimum_size_changed.connect(_layout)


func _cyl(st: SurfaceTool, r: float, h: float, y: float, col: Color) -> void:
	st.set_color(col)
	for i in 48:
		var a := TAU * i / 48.0
		var b := TAU * (i + 1) / 48.0
		var p := Vector3(sin(a) * r, y + h / 2, cos(a) * r)
		var q := Vector3(sin(b) * r, y + h / 2, cos(b) * r)
		var dn := Vector3(0, -h, 0)
		for v in [Vector3(0, y + h / 2, 0), q, p, p, q, q + dn, p, q + dn, p + dn]:
			st.add_vertex(v)


func open(root: Node3D) -> void:
	if not scene:
		scene = Node3D.new()
		root.add_child(scene)
		var env := Gfx.environment()
		env.background_mode = Environment.BG_COLOR
		env.background_color = Color("3a9aa0")
		var we := WorldEnvironment.new(); we.environment = env
		scene.add_child(we)
		var sun := Gfx.sun(Vector3(5, 9, 6), 16.0)
		sun.shadow_normal_bias = 1.0
		scene.add_child(sun)
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		_cyl(st, 3.1, 0.16, -0.08, Color("ffc52e"))
		_cyl(st, 60, 0.1, -0.2, Color("3a9aa0"))
		var mi := MeshInstance3D.new()
		mi.mesh = st.commit()
		mi.material_override = Gfx.mat("ink")
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		scene.add_child(mi)
	scene.visible = true
	scene.process_mode = PROCESS_MODE_INHERIT
	Gfx.ink(Color("23204a"), Color.WHITE, Color.WHITE, Vector2(1e5, 2e5))
	WorldPlus.set_globals({"colors": {"sky": "#8fc8d0", "sun": "#fff4e0"}}, Vector3(5, 9, 6).normalized(), false)
	var cam: Camera3D = game.cam
	cam.fov = 46
	cam.look_at_from_position(Vector3(1.55, 2.5, 8.6), Vector3(1.55, 0.42, 0))
	show_card()


func close() -> void:
	if scene:
		scene.queue_free()
		scene = null; car = null


func _nav_height() -> float:
	var h := nav.get_combined_minimum_size().y
	for row in nav.get_children():
		if row is Control:
			h = maxf(h, row.position.y + row.size.y)
			for item in row.get_children():
				if item is Control:
					h = maxf(h, row.position.y + item.position.y + item.size.y)
	return h


func _layout() -> void:
	if not card or laying: return
	laying = true
	var w := minf(310.0, size.x * 0.4)
	card.position = Vector2(size.x - 20 - w, 16)
	card.size = Vector2(w, size.y - 30)
	var nav_w := size.x - 20.0 - minf(340.0, size.x * 0.44)
	nav.size.x = nav_w
	var need := _nav_height()
	nav.size = Vector2(nav_w, need)
	# Keep every car button above the bottom edge, including a wrapped last row.
	nav.position = Vector2(20, maxf(68.0, size.y - 14.0 - need))
	laying = false


func show_card() -> void:
	var save: Dictionary = game.save
	var i: int = game.saves.car_now()
	var c: Dictionary = Data.garage()[i]
	var S: Dictionary = Data.cars()[i]
	var tune: int = save.setup[i]
	var w := minf(310.0, size.x * 0.4)
	var small := size.y <= 420
	UI.clear(card)
	var v := UI.vbox(0)
	card.add_child(v)
	v.add_child(UI.title(c.name, 34 if small else 42))
	v.add_child(UI.spacer(4))
	v.add_child(UI.label(c.line, UI.body, 14 if small else 15, UI.INK, true))
	v.add_child(UI.spacer(6 if small else 10))
	v.add_child(UI.rule())
	v.add_child(UI.spacer(6))
	var drive := "four" if S.drive[0] > 0 and S.drive[1] > 0 else ("front" if S.drive[0] > 0 else "rear")
	v.add_child(UI.label("%d bhp, %d kg, %s-wheel drive" % [S.bhp[tune], S.mass, drive], UI.bold, 14 if small else 15, UI.INK, true))
	v.add_child(UI.spacer(6 if small else 10))
	var names := ["Grip", "Stability", "Rough roads"]
	for k in 3:
		var h := UI.hbox(0)
		h.custom_minimum_size.y = 21 if small else 26
		var l := UI.label(names[k]); l.custom_minimum_size.x = 92
		h.add_child(l)
		var bar := Control.new()
		bar.size_flags_horizontal = SIZE_EXPAND_FILL
		bar.mouse_filter = MOUSE_FILTER_IGNORE
		var f: float = c.stats[k] * 0.2
		bar.draw.connect(func():
			var y := bar.size.y / 2.0 - 4.5
			bar.draw_rect(Rect2(0, y, bar.size.x * f, 9), UI.INK)
			bar.draw_rect(Rect2(bar.size.x * f, y, bar.size.x * (1 - f), 9), Color(UI.INK, 0.15)))
		h.add_child(bar)
		v.add_child(h)
	v.add_child(UI.spacer(8))
	v.add_child(UI.seg([[0, "Stock"], [1, "Tuned"], [2, "Rally"]], tune, func(k): save.setup[i] = k; game.touched(); show_card(), "tune", true, UI.bold))
	v.add_child(UI.spacer(6, true))
	var st: Dictionary = Data.stages()[maxi(0, game.sel)]
	var fs := int(minf(26.0, (w - 58.0) / ((st.name.length() + 6) * 0.44)))
	var g := UI.go("Drive " + st.name, game.load_race, "drive", fs)
	UI.style(g, UI.ROAD, Color.WHITE, 0, UI.INK, 3, 10, 8, UI.INK, UI.big, fs)
	g.clip_text = true
	v.add_child(g)

	UI.clear(nav)
	var paints := UI.hbox(8)
	paints.mouse_filter = MOUSE_FILTER_IGNORE
	for k in c.paints.size():
		var b := UI.button("", func(): save.paint[i] = k; game.touched(); show_card(), "paint_%d" % k)
		UI.style(b, Color(0, 0, 0, 0), UI.INK, 0, UI.INK, 3, 0, 0, Color(0, 0, 0, 0))
		b.custom_minimum_size = Vector2(46, 44)
		var sw := Swatch.new()
		sw.a = Color(c.paints[k][0]); sw.b = Color(c.paints[k][1]); sw.on = save.paint[i] == k
		sw.mouse_filter = MOUSE_FILTER_IGNORE
		UI.fill(sw)
		b.add_child(sw)
		paints.add_child(b)
	nav.add_child(paints)
	var cars := UI.flow(8)
	cars.mouse_filter = MOUSE_FILTER_IGNORE
	for k in Sim.car_count(save.handling):
		cars.add_child(UI.plain(Data.garage()[k].short, func(): save.car = k; game.touched(); show_card(), "car_%d" % k, k == i))
	nav.add_child(cars)
	_layout()
	_layout.call_deferred()
	if car: car.queue_free()
	car = CarModel.new().build(i, save.paint[i])
	car.rotation.y = spin
	if save.look > 0:
		CarPlus.new().apply(car, i, save.paint[i], false, false)
	scene.add_child(car)


func _process(dt: float) -> void:
	if not visible or not car or game.sheet != "":
		return
	if not drag: spin += dt * 0.35
	car.rotation.y = spin


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		drag = e.pressed
	elif e is InputEventMouseMotion and drag:
		spin += e.relative.x * 0.01
