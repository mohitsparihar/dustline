extends Control
## The folding road map menu.

const UI = preload("res://scripts/ui/ui.gd")
const Data = preload("res://scripts/sim/data.gd")
const Saves = preload("res://scripts/saves.gd")

var game
var view: Control
var wide: Control
var paper: ColorRect
var routes: Control
var pins: Control
var legend: PanelContainer
var flap: PanelContainer
var flap_box: VBoxContainer
var flap_actions: HBoxContainer
var unfold: Control
var page: Dictionary
var here: Array = []
var spots := {}
var scroll := 0.0
var target := -1.0
var vel := 0.0
var drag := false
var dragged := false
var drag_x := 0.0
var flap_t := 0.0
var unfold_t := 0.0
var map_w := 0.0


func _ready() -> void:
	UI.fill(self)
	mouse_filter = MOUSE_FILTER_STOP
	view = Control.new(); view.clip_contents = true; view.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(view)
	wide = Control.new(); wide.mouse_filter = MOUSE_FILTER_IGNORE
	view.add_child(wide)
	paper = ColorRect.new(); paper.mouse_filter = MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new(); m.shader = load("res://shaders/map.gdshader")
	paper.material = m
	wide.add_child(paper)
	routes = Control.new(); routes.mouse_filter = MOUSE_FILTER_IGNORE
	routes.draw.connect(_draw_routes)
	wide.add_child(routes)
	pins = Control.new(); pins.mouse_filter = MOUSE_FILTER_IGNORE
	wide.add_child(pins)
	legend = UI.panel(UI.INK, 18, 16, 18, 18)
	legend.position = Vector2(20, 16)
	flap = UI.panel(UI.SHEET, 22, 12, 20, 14, 0)
	flap.clip_contents = true
	add_child(flap)
	# Keep Choose a car on screen. Stage details scroll above it on a short phone.
	var col := UI.vbox(8)
	flap.add_child(col)
	var sc := ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.size_flags_vertical = SIZE_EXPAND_FILL
	col.add_child(sc)
	flap_box = UI.vbox(0)
	flap_box.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.add_child(flap_box)
	flap_actions = UI.hbox(8)
	flap_actions.size_flags_horizontal = SIZE_EXPAND_FILL
	col.add_child(flap_actions)
	unfold = Control.new(); unfold.mouse_filter = MOUSE_FILTER_IGNORE
	unfold.draw.connect(_draw_unfold)
	add_child(unfold)
	add_child(legend)
	resized.connect(func(): if is_node_ready() and visible: paint())


func flap_w() -> float:
	# Leave the title card, including Sign in and Friends, uncovered.
	return minf(minf(330.0, size.x * 0.42), maxf(180.0, size.x - 282.0))


func view_w() -> float:
	return size.x - (flap_w() if game.sel >= 0 else 0.0)


func paint() -> void:
	if size.x < 10:
		return
	var stages: Array = Data.stages()
	var pages: Array = Data.all().pages
	var save: Dictionary = game.save
	if game.sel >= 0:
		save.page = stages[game.sel].page
	page = pages[0]
	for p in pages:
		if p.id == save.page: page = p
	here = range(stages.size()).filter(func(i): return stages[i].page == page.id)
	map_w = maxf(size.x, page.width)
	wide.size = Vector2(map_w, size.y)
	paper.size = wide.size
	routes.size = wide.size
	var m: ShaderMaterial = paper.material
	m.set_shader_parameter("size", wide.size)
	for i in 6:
		var c := Color(page.paper[i])
		if i == 3 or i == 4: m.set_shader_parameter("k%d" % i, Vector4(c.r, c.g, c.b, c.a))
		else: m.set_shader_parameter("k%d" % i, Vector3(c.r, c.g, c.b))
	_legend(pages)
	_pins(stages)
	_flap()
	routes.queue_redraw()
	_layout()


func _legend(pages: Array) -> void:
	UI.clear(legend)
	var small := size.y <= 440
	var s: StyleBoxFlat = legend.get_theme_stylebox("panel")
	s.content_margin_left = 14 if small else 18; s.content_margin_right = s.content_margin_left
	s.content_margin_top = 10 if small else 16; s.content_margin_bottom = 12 if small else 18
	_place_legend()
	legend.custom_minimum_size.x = 250
	var v := UI.vbox(0)
	legend.add_child(v)
	var t := UI.label("Dustline", UI.big, 44 if small else 62, UI.SUN)
	v.add_child(t)
	if pages.size() > 1:
		v.add_child(UI.spacer(4))
		var h := UI.hbox(-2)
		for p in pages:
			var on: bool = p.id == page.id
			var b := UI.button(p.label, _page.bind(p.id), "page_" + p.id)
			UI.style(b, UI.SUN if on else Color(0, 0, 0, 0), UI.INK if on else UI.SHEET, 2, UI.SUN if on else UI.SHEET, 0, 8, 4, Color(UI.SUN, 0.6))
			b.custom_minimum_size.y = 36 if small else 40
			b.size_flags_horizontal = SIZE_EXPAND_FILL
			h.add_child(b)
		v.add_child(h)
	v.add_child(UI.spacer(8))
	v.add_child(UI.label(page.about, UI.body, 13 if small else 15, UI.SHEET, true))
	v.add_child(UI.spacer(8 if small else 13))
	var nav := UI.flow(6 if small else 8)
	var account_label := "Account" if game.online and game.online.signed() else "Sign in"
	for e in [[account_label, game.account_home, "account"], ["Friends", game.friends_home, "friends"], ["Settings", game.settings, "settings"]]:
		var b := UI.plain(e[0], e[1], e[2])
		UI.style(b, UI.SHEET, UI.INK, 2, UI.SHEET, 3, 10 if small else 14, 4)
		b.custom_minimum_size.y = 38 if small else 44
		nav.add_child(b)
	v.add_child(nav)
	legend.size = Vector2(250, 0)
	legend.reset_size.call_deferred()


func _page(id: String) -> void:
	if id == page.id:
		return
	game.save.page = id
	game.saves.store()
	scroll = 0.0; target = -1.0; vel = 0.0
	pick(-1)


func _shape(s: Dictionary) -> Dictionary:
	var sh: Array = s.shape
	var lo := Vector2(INF, INF)
	var hi := -lo
	for i in range(0, sh.size(), 2):
		lo = lo.min(Vector2(sh[i], sh[i + 1])); hi = hi.max(Vector2(sh[i], sh[i + 1]))
	var few: bool = page.rows < 3
	var ext := (hi - lo).max(Vector2.ONE)
	var k := minf((120.0 if few else 92.0) / ext.x, size.y * (0.3 if few else 0.22) / ext.y)
	var c := Vector2(s.spot[0], s.spot[1] * size.y)
	var mid := (lo + hi) / 2.0
	var pts := PackedVector2Array()
	for i in range(0, sh.size(), 2):
		pts.append(c - (Vector2(sh[i], sh[i + 1]) - mid) * k)
	return {"pts": pts, "x": c.x + ext.x * k / 2.0 + 14.0, "y": c.y, "cx": c.x + 60.0}


func _pins(stages: Array) -> void:
	UI.clear(pins)
	spots = {}
	var book: Dictionary = game.saves.now_book()
	var fresh: bool = game.saves.new_here()
	for i in here:
		var s: Dictionary = stages[i]
		var sp := _shape(s)
		spots[i] = sp
		var b := UI.button("", func(): if not dragged: pick(-1 if game.sel == i else i), "pin_" + s.id)
		UI.style(b, UI.SUN if game.sel == i else UI.SHEET, UI.INK, 2, UI.INK, 3, 0, 0, UI.SUN if game.sel == i else UI.SHEET)
		b.mouse_filter = MOUSE_FILTER_PASS
		var v := UI.vbox(0); v.mouse_filter = MOUSE_FILTER_IGNORE
		v.position = Vector2(13, 6)
		v.add_child(UI.label(s.name, UI.big, 22))
		var h := UI.hbox(6); h.mouse_filter = MOUSE_FILTER_IGNORE
		h.add_child(UI.level(int(s.level), Data.all().levels[int(s.level)]))
		var best = book.best.get(s.id)
		h.add_child(UI.label("Best " + UI.fmt(best.t) if best else s.surfaceName, UI.body, 13))
		v.add_child(h)
		b.add_child(v)
		pins.add_child(b)
		var ms := v.get_combined_minimum_size()
		b.size = Vector2(ms.x + 26, maxf(44, ms.y + 13))
		b.position = Vector2(sp.x, sp.y - b.size.y / 2.0)
		if s.id == Data.all().start and fresh:
			var tag := UI.panel(UI.INK, 9, 3, 9, 2)
			tag.mouse_filter = MOUSE_FILTER_IGNORE
			tag.add_child(UI.label("Start here", UI.bold, 13, Color.WHITE))
			b.add_child(tag)
			tag.position = Vector2(0, -tag.get_combined_minimum_size().y + 1)


func _draw_routes() -> void:
	for i in here:
		var p: PackedVector2Array = spots[i].pts
		routes.draw_polyline(p, UI.INK, 8.0, true)
		routes.draw_polyline(p, UI.SUN if game.sel == i else UI.ROAD, 4.4, true)
		for e in [[p[0], UI.SHEET], [p[p.size() - 1], UI.INK]]:
			routes.draw_circle(e[0], 7.2, UI.INK, true, -1, true)
			routes.draw_circle(e[0], 4.8, e[1], true, -1, true)


func stamps(s: Dictionary, mode: String, t: float, sz: float, fs: int) -> HBoxContainer:
	var h := UI.hbox(9)
	var times := Saves.stamp_times(s, mode)
	for i in 3:
		h.add_child(UI.stamp(Data.all().stampNames[i], UI.fmt(times[i], 0), t > 0.0 and t <= times[i], false, Vector2(sz, sz), fs))
	return h


func tickets(s: Dictionary, mode: String, pts: float, sz: Vector2, fs: int, expand: bool) -> HBoxContainer:
	var h := UI.hbox(9)
	var tg := Saves.drift_targets(s, mode)
	for i in 3:
		var c := UI.stamp(Data.all().driftNames[i], UI.num(tg[i]), pts >= tg[i], true, sz, fs)
		if expand: c.size_flags_horizontal = SIZE_EXPAND_FILL
		h.add_child(c)
	return h


func _flap() -> void:
	if game.sel < 0:
		return
	UI.clear(flap_box)
	UI.clear(flap_actions)
	var s: Dictionary = Data.stages()[game.sel]
	var mode: String = game.save.handling
	var book: Dictionary = game.saves.now_book()
	var b = book.best.get(s.id)
	var dp: float = book.drift.get(s.id, 0)
	var lv := int(s.level)
	flap_box.add_child(UI.title(s.name, 33))
	flap_box.add_child(UI.spacer(4))
	var txt := "%s, %s. %s" % [s.road, s.region, "A tough place to begin: try an Easy road first." if game.saves.new_here() and lv > 2 else s.place]
	var fg := "#23204a" if lv == 2 else "#ffffff"
	flap_box.add_child(UI.rich("[font_size=12][bgcolor=#%s][color=%s][b] %s [/b][/color][/bgcolor][/font_size] %s" % [UI.LEVEL_BG[lv].to_html(false), fg, Data.all().levels[lv], txt], 14))
	flap_box.add_child(UI.spacer(6))
	flap_box.add_child(UI.rule())
	flap_box.add_child(UI.spacer(6))
	for r in [[s.surfaceName, "%.1f km" % s.km], ["Best time", UI.fmt(b.t, 2) if b else "Not driven yet"], ["Best drift", UI.num(dp) if dp > 0 else "No points yet"]]:
		var h := UI.hbox(16)
		var l := UI.label(r[0]); l.size_flags_horizontal = SIZE_EXPAND_FILL
		h.add_child(l); h.add_child(UI.label(r[1], UI.bold))
		flap_box.add_child(h)
	flap_box.add_child(UI.spacer(7))
	flap_box.add_child(stamps(s, mode, b.t if b else 0.0, 56, 12))
	if game.save.points:
		flap_box.add_child(UI.spacer(7))
		flap_box.add_child(tickets(s, mode, dp, Vector2(60, 38), 12, true))
	var g := UI.go("Choose a car", game.garage, "garage")
	var fs := 16 if flap_w() < 300.0 else 26
	UI.style(g, UI.ROAD, Color.WHITE, 0, UI.INK, 3, 8 if fs < 26 else 10, 8, UI.INK, UI.big, fs)
	g.size_flags_horizontal = SIZE_EXPAND_FILL
	g.clip_text = true
	flap_actions.add_child(g)
	var f := UI.plain("Friends", game.board_here, "board")
	f.size_flags_vertical = SIZE_SHRINK_CENTER
	flap_actions.add_child(f)


func pick(i: int) -> void:
	game.sel = i
	paint()
	if i >= 0 and spots.has(i):
		target = clampf(spots[i].cx - view_w() / 2.0, 0.0, max_scroll())
		vel = 0.0


func max_scroll() -> float:
	return maxf(0.0, map_w - view_w())


func _layout() -> void:
	var fw := flap_w()
	var e := 1.0 - pow(1.0 - flap_t, 3.0)
	view.size = Vector2(size.x - fw * e, size.y)
	scroll = clampf(scroll, 0.0, maxf(max_scroll(), map_w - view.size.x))
	wide.position.x = -roundf(scroll)
	flap.visible = flap_t > 0.0
	flap.size = Vector2(fw, size.y)
	flap.position = Vector2(size.x - fw * e, 0)
	unfold.size = size
	_place_legend()


func _draw_unfold() -> void:
	if unfold_t >= 1.2:
		return
	var c := Color(page.paper[0]) if page else UI.PAPER
	var w := map_w / 8.0
	for i in 8:
		var t := clampf((unfold_t - 0.07 * mini(i, 3)) / 0.8, 0.0, 1.0)
		var e := 1.0 - pow(1.0 - t, 3.0)
		unfold.draw_rect(Rect2(i * w - scroll, 0, w * cos(e * PI / 2.0), size.y), Color(c, clampf((1.0 - t) * 5.0, 0.0, 1.0)))


func _place_legend() -> void:
	var small := size.y <= 440
	legend.position = Vector2(20, 10 if small else 16)


func _process(dt: float) -> void:
	if not visible:
		return
	flap_t = move_toward(flap_t, 1.0 if game.sel >= 0 else 0.0, dt / 0.42)
	if target >= 0.0:
		scroll = lerpf(scroll, target, 1.0 - exp(-dt * 10.0))
		if absf(scroll - target) < 0.5:
			scroll = target; target = -1.0
	elif not drag and absf(vel) > 5.0:
		scroll = clampf(scroll + vel * dt, 0.0, max_scroll())
		vel *= exp(-dt * 4.0)
	if unfold_t < 1.3:
		unfold_t += dt
		unfold.queue_redraw()
	elif unfold.visible:
		unfold.visible = false
	_layout()


func _input(e: InputEvent) -> void:
	if not visible or game.sheet != "":
		drag = false
		return
	if e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				dragged = false
				if e.position.x < view_w():
					drag = true; drag_x = e.position.x; vel = 0.0; target = -1.0
			else:
				drag = false
		elif e.pressed and e.position.x < view_w():
			var d := 0.0
			match e.button_index:
				MOUSE_BUTTON_WHEEL_DOWN, MOUSE_BUTTON_WHEEL_RIGHT: d = 120.0
				MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_LEFT: d = -120.0
			if d != 0.0:
				target = clampf((target if target >= 0.0 else scroll) + d, 0.0, max_scroll())
	elif e is InputEventMouseMotion and drag:
		if absf(e.position.x - drag_x) > 10.0:
			dragged = true
		if dragged:
			scroll = clampf(scroll - e.relative.x, 0.0, max_scroll())
			vel = lerpf(vel, -e.relative.x * 60.0, 0.5)
	elif e is InputEventPanGesture:
		scroll = clampf(scroll + (e.delta.x + e.delta.y) * 30.0, 0.0, max_scroll())
	elif e is InputEventKey and e.pressed and (e.keycode == KEY_LEFT or e.keycode == KEY_RIGHT):
		target = clampf((target if target >= 0.0 else scroll) + (318.0 if e.keycode == KEY_RIGHT else -318.0), 0.0, max_scroll())


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT and not e.pressed and not dragged and game.sel >= 0:
		pick(-1)
