extends ColorRect
## Modal sheets: settings, pause, results.

const UI = preload("res://scripts/ui/ui.gd")
const Data = preload("res://scripts/sim/data.gd")
const Sim = preload("res://scripts/sim/sim.gd")
const ON := [[false, "Off"], [true, "On"]]
const CREDITS := "Road lines © OpenStreetMap contributors, under the Open Database Licence. Heights from open Terrain Tiles (SRTM and others). Zuluk, Gata, Kolli Hills, Valparai, Kibber, Kolkata, Nandi and some roads added later are enlarged up to 1.6 times, and the tightest mountain bends are opened up, so they flow at speed. Engine, tyre and gravel recordings are public domain, from lovretta, jackthemurray, Alex_hears_things, Walter_Odington, ulose2piranha, audible-edge and kyles on freesound.org. Fonts: Big Shoulders Display and Overpass (Open Font License). Made with Godot Engine (MIT)."

var game
var card: PanelContainer
var sc: ScrollContainer
var box: VBoxContainer
var tab := "steer"
var meter: Control
var meter_v := 0.0


class RangeBar extends Control:
	signal changed(v: int)
	var lo := 1
	var hi := 10
	var v := 5
	var drag := false

	func _draw() -> void:
		var y := size.y / 2.0
		var x := 15.0 + (size.x - 30.0) * float(v - lo) / (hi - lo)
		var ink := Color("23204a")
		draw_line(Vector2(4, y), Vector2(size.x - 4, y), ink, 8)
		draw_circle(Vector2(4, y), 4, ink, true, -1, true)
		draw_circle(Vector2(size.x - 4, y), 4, ink, true, -1, true)
		draw_circle(Vector2(x, y), 17, ink, true, -1, true)
		draw_circle(Vector2(x, y), 15, Color("f1f4e6"), true, -1, true)
		draw_circle(Vector2(x, y), 12, Color("e2452b"), true, -1, true)

	func _set_at(x: float) -> void:
		var n := clampi(roundi(lo + (x - 15.0) / (size.x - 30.0) * (hi - lo)), lo, hi)
		if n != v:
			v = n; queue_redraw(); changed.emit(v)

	func _gui_input(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
			drag = e.pressed
			if drag: _set_at(e.position.x)
			accept_event()
		elif e is InputEventMouseMotion and drag:
			_set_at(e.position.x); accept_event()
		elif e.is_action_pressed("ui_left") or e.is_action_pressed("ui_right"):
			v = clampi(v + (1 if e.is_action_pressed("ui_right") else -1), lo, hi)
			queue_redraw(); changed.emit(v); accept_event()


func _ready() -> void:
	UI.fill(self)
	color = Color(UI.INK, 0.65)
	mouse_filter = MOUSE_FILTER_STOP
	visible = false
	card = UI.panel(UI.SHEET, 24, 20)
	add_child(card)
	sc = ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	card.add_child(sc)
	box = UI.vbox(0)
	box.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.add_child(box)
	resized.connect(_layout)
	box.minimum_size_changed.connect(func(): _layout.call_deferred())


func _layout() -> void:
	var w := minf(660.0, size.x - 20.0)
	card.size.x = w
	var h := minf(box.get_combined_minimum_size().y + 40.0, size.y - 20.0)
	card.size = Vector2(w, h)
	card.position = ((size - card.size) / 2.0).round()


func open(kind: String) -> VBoxContainer:
	game.sheet = kind
	game.haptics.stop()
	game.ctl.release()
	UI.clear(box)
	meter = null
	sc.scroll_vertical = 0
	visible = true
	_layout()
	_layout.call_deferred()
	return box


func close() -> void:
	if game.account:
		game.account.hide_google()
	game.sheet = ""
	visible = false
	meter = null


func row(buttons: Array) -> void:
	box.add_child(UI.spacer(16))
	var r := UI.flow(10)
	for b in buttons:
		b.size_flags_vertical = SIZE_FILL
		r.add_child(b)
	box.add_child(r)


func text(s: String) -> void:
	box.add_child(UI.label(s, UI.body, 15, UI.INK, true))


func hint(s: String) -> void:
	box.add_child(UI.spacer(8))
	box.add_child(UI.label(s, UI.body, 14, UI.INK, true))
	box.add_child(UI.spacer(8))


func _set_row(label: String, c: Control) -> void:
	box.add_child(UI.spacer(5))
	var h := UI.hbox(12)
	var l := UI.label(label, UI.body, 15, UI.INK, true)
	l.size_flags_vertical = SIZE_SHRINK_CENTER
	h.add_child(l)
	c.size_flags_vertical = SIZE_SHRINK_CENTER
	h.add_child(c)
	box.add_child(h)
	box.add_child(UI.spacer(5))
	box.add_child(UI.rule(1, Color(UI.INK, 0.2)))


func _seg(k: String, label: String, opts: Array) -> void:
	var s := UI.seg(opts, game.save[k], func(v):
		game.save[k] = v
		game.setting_changed(k)
		settings(), "set_" + k)
	if opts.size() > 6:
		# Older builds listed seven modes; three fit without trimming.
		for b in s.get_children():
			for st in ["normal", "hover", "pressed", "hover_pressed"]:
				var bx: StyleBoxFlat = b.get_theme_stylebox(st)
				bx.content_margin_left = 10; bx.content_margin_right = 10
	_set_row(label, s)


func _slide(k: String, label: String, lo: String, hi: String, mn := 1, mx := 10) -> void:
	var h := UI.hbox(9)
	var a := UI.label(lo, UI.body, 13); a.custom_minimum_size.x = 46; a.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var s := RangeBar.new()
	s.lo = mn; s.hi = mx; s.v = game.save[k]
	s.custom_minimum_size = Vector2(minf(210.0, size.x * 0.26), 44)
	s.focus_mode = FOCUS_ALL
	s.set_meta("id", "slide_" + k)
	s.changed.connect(func(v): game.save[k] = v; game.setting_changed(k))
	var b := UI.label(hi, UI.body, 13); b.custom_minimum_size.x = 46
	h.add_child(a); h.add_child(s); h.add_child(b)
	_set_row(label, h)


func _act(label: String, txt: String, id: String, cb: Callable) -> void:
	var b := UI.plain(txt, func(): pass, id)
	b.pressed.connect(func(): cb.call(b))
	_set_row(label, b)


func settings() -> void:
	var y := sc.scroll_vertical if game.sheet == "settings" else 0
	if game.sheet != "settings":
		game.resume = game.sheet
	open("settings")
	var save: Dictionary = game.save
	var tabs := UI.hbox(6)
	var list := [["steer", "Steering"], ["drive", "Driving"], ["more", "Picture and sound"]]
	if save.dev: list.append(["dev", "Developer"])
	for t in list:
		var b := UI.button(t[1], func(): tab = t[0]; sc.scroll_vertical = 0; settings(), "tab_" + t[0])
		UI.style(b, Color(0, 0, 0, 0), UI.INK, 0, UI.INK, 0, 12, 6, Color(UI.INK, 0.1))
		var s := UI.box(Color(0, 0, 0, 0), 0, UI.ROAD, 0, 12, 6)
		s.border_width_bottom = 4; s.content_margin_bottom = 10
		if tab != t[0]: s.border_color = Color(0, 0, 0, 0)
		b.add_theme_stylebox_override("normal", s); b.add_theme_stylebox_override("hover", s)
		b.custom_minimum_size.y = 44
		tabs.add_child(b)
	tabs.add_child(UI.spacer(0, true))
	var done := UI.go("Done", game.shut, "close", 22)
	UI.style(done, UI.ROAD, Color.WHITE, 0, UI.INK, 3, 20, 6, UI.INK, UI.big, 22)
	done.custom_minimum_size.y = 44
	tabs.add_child(done)
	box.add_child(tabs)
	box.add_child(UI.spacer(8))
	match tab:
		"steer":
			box.add_child(UI.spacer(4))
			meter = Control.new(); meter.custom_minimum_size.y = 14; meter.clip_contents = true
			var bg := UI.box(Color(UI.INK, 0.15), 0, UI.INK, 7)
			var fg := UI.box(UI.ROAD, 0, UI.INK, 7)
			var m := meter
			m.draw.connect(func():
				m.draw_style_box(bg, Rect2(Vector2.ZERO, m.size))
				m.draw_style_box(fg, Rect2(m.size.x / 2 - 16 + meter_v * m.size.x / 2, 0, 32, 14)))
			box.add_child(meter)
			box.add_child(UI.spacer(6))
			var easy: bool = game.ctl.simple() and not game.laptop
			if not game.laptop:
				_seg("steerBy", "Steer with", [["thumb", "Thumb"], ["arrows", "Buttons"], ["tilt", "Tilt"], ["wheel", "Wheel"]])
			if easy:
				hint("Slide your left thumb sideways, anywhere on the left." if save.steerBy == "thumb" else "Hold left or right.")
				_seg("autoGas", "Gas", [[false, "I press it"], [true, "Automatic"]])
				hint("Easiest: the car speeds up and slows for bends by itself." if save.autoGas else "More fun: you choose when to press the gas and when to brake for a bend.")
				_slide("steerHelp", "Steering help", "Light", "Strong", 0, 10)
			elif save.tilt:
				if game.ctl.has_tilt():
					_act("Hold the phone how you like to play", "Set as straight", "centre", func(b): game.ctl.centre(); game.saves.store(); b.text = "Set")
				else:
					hint("No motion sensor found here, so the wheel does the steering.")
				_slide("tiltSens", "Tilt sensitivity", "Calm", "Quick")
				_slide("tiltDead", "Dead zone in the middle", "None", "Wide", 0, 8)
				_slide("tiltSmooth", "Steadiness", "Raw", "Smooth", 0, 10)
			if not easy:
				_slide("wheelSens", "Wheel sensitivity", "Calm", "Quick")
			if game.laptop:
				_seg("keyHelp", "Steadier steering with keys", ON)
				hint("Arrows or WASD to drive, Space for the handbrake, T to get back on the road, R to restart, Esc to pause.")
		"drive":
			var P: Dictionary = Data.presets()
			_seg("handling", "Handling", Sim.modes().map(func(k): return [k, P[k].name]))
			var later: bool = game.race != null and game.race.preset != save.handling
			hint(P[save.handling].about + (" Starts with your next run." if later else " Each has its own records."))
			if save.handling != "legacy":
				_seg("plus", "Car physics", [[true, "Enhanced"], [false, "Classic"]])
				hint(("Weightier suspension and body movement, livelier tyres." if save.plus else "The handling of the original web game.") + " Each keeps its own records.")
			_slide("assist", "Driving help", "None", "Strong", 0, 10)
			_seg("analog", "Gas and brake", [[true, "Slide to press"], [false, "On or off"]])
			_slide("pedal", "Pedal response", "Gentle", "Instant")
			_seg("view", "Camera", [[0, "Chase"], [1, "High"]])
			_seg("points", "Drift points", ON)
			_seg("ghost", "Car to chase", ON)
			if save.ghost:
				_seg("chase", "Which one", [["best", "My best run"], ["pace", "Next stamp"]])
			_seg("buzz", "Vibration", ON)
			if save.buzz:
				_slide("buzzAmt", "Vibration strength", "Light", "Strong")
				_act("Feel it now", "Test vibration", "buzztest", func(b):
					b.text = "Buzzing" if game.haptics.test() else "Not available"
					get_tree().create_timer(1.2).timeout.connect(func(): if is_instance_valid(b): b.text = "Test vibration"))
		"dev":
			_seg("tele", "Live telemetry while driving", ON)
			_seg("labSurface", "Course surface", Data.all().labSurfaces.map(func(n): return [n, n.capitalize()]))
			box.add_child(UI.spacer(10))
			var g := GridContainer.new(); g.columns = 4
			g.add_theme_constant_override("h_separation", 8); g.add_theme_constant_override("v_separation", 8)
			for c in Data.all().courses:
				var b := UI.plain("%s\n%s" % [c.name, c.about], game.load_lab.bind(c), c.id)
				b.add_theme_font_size_override("font_size", 13)
				b.alignment = HORIZONTAL_ALIGNMENT_LEFT
				b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				b.custom_minimum_size = Vector2(140, 64)
				b.size_flags_horizontal = SIZE_EXPAND_FILL
				g.add_child(b)
			box.add_child(g)
		_:
			_seg("look", "Graphics", [[0, "Classic"], [1, "Enhanced"], [2, "Rich"]])
			hint(["The printed look of the original web game.", "Fuller trees, grass, drifting leaves, clouds and softer light.", "Everything in Enhanced, with more grass, longer shadows and glow."][save.look] + (" Starts with your next run." if game.race and game.race.rich != save.look else ""))
			_seg("quality", "Picture", [[0, "Fast"], [1, "Balanced"], [2, "Sharp"]])
			hint("Fast keeps the device coolest. Sharp draws the finest, smoothest picture and warms it most.")
			if game.web_phone:
				_seg("fill", "Full screen when driving", ON)
			_seg("sound", "Engine and tyres", ON)
			_seg("music", "Menu music", ON)
			_seg("dev", "Developer tools", ON)
			_act("Licences", "Licences", "licences", func(_b): licences())
			hint(CREDITS)
	if y > 0:
		await get_tree().process_frame
		sc.scroll_vertical = y


func licences() -> void:
	if game.sheet != "licences":
		game.resume = game.sheet
	open("licences")
	var title := UI.label("Licences", UI.big, 36, UI.INK, false)
	box.add_child(title)
	text("Dustline")
	text("Godot Engine\nCopyright (c) 2014-present Godot Engine contributors.\nCopyright (c) 2007-2014 Juan Linietsky, Ariel Manzur.")
	text("Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the \"Software\"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.")
	row([
		UI.plain("Godot licence", func(): OS.shell_open("https://godotengine.org/license/"), "godot_licence"),
		UI.go("Done", game.shut, "close", 22),
	])
	hint(CREDITS)


func _process(dt: float) -> void:
	if visible and meter and is_instance_valid(meter):
		meter_v = game.ctl.read(dt)[0]
		meter.queue_redraw()
