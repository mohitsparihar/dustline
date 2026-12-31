extends RefCounted
## Fonts, colours and widget builders matching Dustline's game.css.

const INK := Color("23204a")
const PAPER := Color("d9e6d6")
const SHEET := Color("f1f4e6")
const ROAD := Color("e2452b")
const SUN := Color("ffc52e")
const WATER := Color("2b8c96")
const LEVEL_BG := [Color.WHITE, Color("2f8f5a"), Color("ffc52e"), Color("e2452b"), Color("23204a")]

static var big: Font
static var body: Font
static var bold: Font
static var theme: Theme
static var on_click: Callable


static func init() -> void:
	if big:
		return
	big = load("res://assets/fonts/display.woff2")
	body = load("res://assets/fonts/body.woff2")
	bold = load("res://assets/fonts/body-bold.woff2")
	theme = Theme.new()
	theme.default_font = body
	theme.default_font_size = 15
	theme.set_color("font_color", "Label", INK)
	theme.set_constant("line_spacing", "Label", 0)
	theme.set_color("default_color", "RichTextLabel", INK)
	theme.set_font("normal_font", "RichTextLabel", body)
	theme.set_font("bold_font", "RichTextLabel", bold)
	theme.set_font_size("normal_font_size", "RichTextLabel", 15)
	theme.set_font_size("bold_font_size", "RichTextLabel", 15)
	theme.set_stylebox("panel", "TooltipPanel", box(SHEET, 2, INK))
	theme.set_color("font_color", "TooltipLabel", INK)
	var f := box(Color(0, 0, 0, 0), 3, WATER)
	f.draw_center = false
	f.set_expand_margin_all(4)
	theme.set_stylebox("focus", "Button", f)


static func box(bg: Color, border := 0, bc := INK, r := 3, px := 0.0, py := 0.0) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_border_width_all(border)
	s.border_color = bc
	s.set_corner_radius_all(r)
	s.content_margin_left = px + border; s.content_margin_right = px + border
	s.content_margin_top = py + border; s.content_margin_bottom = py + border
	return s


static func style(b: Button, bg: Color, fg: Color, border := 2, bc := INK, r := 3, px := 14.0, py := 6.0, pressed := SUN, font: Font = null, size := 15) -> void:
	var n := box(bg, border, bc, r, px, py)
	var p := box(pressed, border, bc, r, px, py)
	for k in ["normal", "hover", "disabled"]:
		b.add_theme_stylebox_override(k, n)
	b.add_theme_stylebox_override("pressed", p)
	b.add_theme_stylebox_override("hover_pressed", p)
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		b.add_theme_color_override(k, fg)
	b.add_theme_color_override("font_disabled_color", Color(fg, 0.5))
	b.add_theme_font_override("font", font if font else bold)
	b.add_theme_font_size_override("font_size", size)


static func button(text: String, cb: Callable, id := "") -> Button:
	var b := Button.new()
	b.text = text
	if id != "":
		b.name = id
		b.set_meta("id", id)
	b.pressed.connect(func():
		if on_click.is_valid(): on_click.call()
		cb.call())
	return b


static func go(text: String, cb: Callable, id := "", size := 26) -> Button:
	var b := button(text, cb, id)
	style(b, ROAD, Color.WHITE, 0, INK, 3, 24, 8, INK, big, size)
	b.custom_minimum_size.y = 50
	return b


static func plain(text: String, cb: Callable, id := "", on := false) -> Button:
	var b := button(text, cb, id)
	style(b, SUN if on else SHEET, INK)
	b.custom_minimum_size.y = 44
	return b


static func seg(opts: Array, cur, cb: Callable, id := "", expand := false, font: Font = null) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", -2)
	h.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	for i in opts.size():
		var v = opts[i][0]
		var on: bool = typeof(v) == typeof(cur) and v == cur or ((v is int or v is float) and (cur is int or cur is float) and float(v) == float(cur))
		var b := button(opts[i][1], cb.bind(v), "%s_%d" % [id, i])
		style(b, INK if on else Color(0, 0, 0, 0), Color.WHITE if on else INK, 2, INK, 0, 12, 6, INK if on else Color(INK, 0.15), font if font else body)
		b.custom_minimum_size.y = 42
		if expand:
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(b)
	return h


static func label(text: String, font: Font = null, size := 15, col := INK, wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", font if font else body)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", col)
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func title(text: String, size := 42, col := INK) -> Label:
	var l := label(text, big, size, col, true)
	l.add_theme_constant_override("line_spacing", -int(size * 0.3))
	return l


static func rich(text: String, size := 15) -> RichTextLabel:
	var r := RichTextLabel.new()
	r.bbcode_enabled = true
	r.fit_content = true
	r.scroll_active = false
	r.text = text
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.add_theme_font_size_override("normal_font_size", size)
	r.add_theme_font_size_override("bold_font_size", size)
	r.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return r


static func vbox(gap := 0) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	return v


static func hbox(gap := 0) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	return h


static func flow(gap := 8, vgap := -1) -> HFlowContainer:
	var h := HFlowContainer.new()
	h.add_theme_constant_override("h_separation", gap)
	h.add_theme_constant_override("v_separation", gap if vgap < 0 else vgap)
	return h


static func spacer(h := 0.0, expand := false) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(0, h)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if expand:
		c.size_flags_vertical = Control.SIZE_EXPAND_FILL
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return c


static func rule(h := 2.0, col := INK) -> ColorRect:
	var c := ColorRect.new()
	c.color = col
	c.custom_minimum_size.y = h
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c


static func panel(bg: Color, l := 0.0, t := 0.0, r := -1.0, b := -1.0, rad := 3) -> PanelContainer:
	var p := PanelContainer.new()
	var s := box(bg, 0, INK, rad)
	s.content_margin_left = l; s.content_margin_top = t
	s.content_margin_right = l if r < 0 else r; s.content_margin_bottom = t if b < 0 else b
	p.add_theme_stylebox_override("panel", s)
	return p


static func level(n: int, text: String) -> PanelContainer:
	var p := panel(LEVEL_BG[n], 6, 2, 6, 1)
	p.add_child(label(text, bold, 12, INK if n == 2 else Color.WHITE))
	p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


static func clear(n: Node) -> void:
	for c in n.get_children():
		n.remove_child(c)
		c.queue_free()


static func fill(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c


# ---- formatting
static func fmt(t: float, d := 1) -> String:
	var u := int(pow(10, d))
	var n := roundi(t * u)
	var m := n / (60 * u)
	var rest := n - m * 60 * u
	if d == 0:
		return "%d:%02d" % [m, rest]
	return "%d:%02d.%s" % [m, rest / u, str(rest % u).pad_zeros(d)]


## Indian digit grouping, as toLocaleString('en-IN').
static func num(v: float) -> String:
	var n := roundi(v)
	var s := str(absi(n))
	if s.length() > 3:
		var out := s.right(3)
		s = s.left(s.length() - 3)
		while s.length() > 2:
			out = s.right(2) + "," + out
			s = s.left(s.length() - 2)
		s = s + "," + out
	return ("-" if n < 0 else "") + s


class Stamp extends Control:
	var a := ""
	var b := ""
	var got := false
	var ticket := false
	var fsize := 13
	var f1: Font
	var f2: Font

	func _draw() -> void:
		var c := size / 2.0
		var col := Color("e2452b") if got else Color("23204a")
		var edge := col if got else Color(col, 0.4)
		var wd := 3.0 if got else 2.0
		draw_set_transform(c, deg_to_rad((-2.0 if ticket else -9.0) if got else 0.0))
		var r := Rect2(-c, size).grow(-wd / 2.0)
		if ticket:
			if got:
				draw_rect(r, edge, false, wd)
			else:
				var p := [r.position, Vector2(r.end.x, r.position.y), r.end, Vector2(r.position.x, r.end.y)]
				for i in 4:
					draw_dashed_line(p[i], p[(i + 1) % 4], edge, wd, 5.0)
		else:
			var rad := minf(r.size.x, r.size.y) / 2.0
			if got:
				draw_arc(Vector2.ZERO, rad, 0, TAU, 48, edge, wd, true)
			else:
				var n := int(TAU * rad / 9.0)
				for i in n:
					draw_arc(Vector2.ZERO, rad, TAU * i / n, TAU * (i + 0.6) / n, 4, edge, wd, true)
		var f := f2 if got else f1
		var lh := fsize * 1.15
		var y := -lh + f.get_ascent(fsize) * 0.95
		for s in [a, b]:
			var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fsize).x
			draw_string(f, Vector2(-w / 2.0, y), s, HORIZONTAL_ALIGNMENT_LEFT, -1, fsize, col)
			y += lh


static func stamp(a: String, b: String, got: bool, ticket: bool, sz: Vector2, fsize := 13) -> Control:
	var s := Stamp.new()
	s.a = a; s.b = b; s.got = got; s.ticket = ticket; s.fsize = fsize; s.f1 = body; s.f2 = bold
	s.custom_minimum_size = sz
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return s
