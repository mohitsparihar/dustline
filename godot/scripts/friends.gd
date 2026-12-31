extends Node
## Friends: nickname, groups, leaderboards and racing somebody's ghost.

const UI = preload("res://scripts/ui/ui.gd")
const Data = preload("res://scripts/sim/data.gd")

const WHY := {
	"taken": "Another player has that name. Try a different one.",
	"sign in": "Sign in first.",
	"offline": "No connection to the leaderboards. Check your internet and try again.",
	"off": "The leaderboards are not switched on yet.",
	"name": "Use 2 to 16 letters or numbers.",
	"group": "No group has that code. Check it with your friend.",
	"full": "That group is full.",
	"too many groups": "You can be in 10 groups. Leave one first.",
	"slow down": "That was a lot of tries. Wait a while, then try again.",
	"busy": "Still checking your last run. Try again in a moment.",
	"player": "This phone's player was deleted. Pick a nickname to start again.",
	"ghost": "That run is no longer there.",
	"stage": "This road has changed. Reload the game to get the new one.",
	"car": "This car is no longer available.",
	"version": "The leaderboards use a different version of the game. Update or reload it to send times.",
}

var game
var net
var show := "times"
var rival = null
var stage := ""
var code := ""
var rows = null
var view := ""
var working := false
var added := false


func why(code_: String) -> String:
	return WHY.get(code_, "Something went wrong. Try again.")


func open(join_code := "") -> void:
	net.flush()
	if join_code != "":
		code = join_code.substr(0, 12)
	home()


func home(problem := "") -> void:
	view = "home"
	var b: VBoxContainer = game.sheets.open("friends")
	var head := UI.hbox(8)
	head.add_child(UI.title("Race your friends" if not net.ready() else str(net.me.get("name", "")), 32))
	head.add_child(UI.spacer(0, true))
	head.add_child(UI.go("Done", game.shut, "close", 20))
	b.add_child(head)
	if problem != "":
		b.add_child(UI.label(problem, UI.bold, 15, UI.ROAD, true))
	if not net.ready():
		game.sheets.text("Share a code with friends to see each other's times and race their ghosts. No email or password.")
		b.add_child(UI.plain("Sign in with Google to keep your progress", game.account_home, "fr_signin"))
		_ask(b, "Your nickname", "", "fr_name", "Start", _start)
		game.sheets.hint("Friends in your groups see your nickname, times, drift points and ghost. Your best runs are sent to the game's server to be checked. Your player lives on this device only: clearing the browser's data loses it.")
	else:
		if net.me.groups.size():
			for g in net.me.groups:
				var row := UI.hbox(8)
				row.add_child(UI.label("%s  %d %s" % [g.name, int(g.count), "driver" if int(g.count) == 1 else "drivers"], UI.bold, 15, UI.INK, true))
				row.add_child(UI.label(str(g.code), UI.big, 22))
				row.add_child(UI.plain("Share", _share.bind(str(g.code)), "share_" + str(g.code)))
				row.add_child(UI.plain("Leave", _leave.bind(str(g.code)), "leave_" + str(g.code)))
				b.add_child(row)
		else:
			game.sheets.text("Start a group and share its code, or type the code a friend sent you.")
		_ask(b, "Join with a code", code, "fr_join", "Join", _join)
		_ask(b, "Start a new group", "", "fr_make", "Start group", _make)
		_ask(b, "Change your nickname", str(net.me.get("name", "")), "fr_again", "Change", _rename)
		if net.wait.size():
			game.sheets.hint("%s waiting to be sent." % ("One run is" if net.wait.size() == 1 else "%d runs are" % net.wait.size()))
		if not net.signed():
			game.sheets.hint("Your player lives on this device only. Sign in with Google to keep it safe and use it anywhere.")
			b.add_child(UI.plain("Sign in with Google", game.account_home, "fr_signin"))
		b.add_child(UI.plain("Delete my player and times", _forget, "fr_forget"))
		if problem == "":
			_refresh_later()


func _refresh_later() -> void:
	var r: Dictionary = await net.refresh()
	if r.ok and game.sheet == "friends" and view == "home" and not _typing():
		home()
	elif not r.ok and r.code == "player" and game.sheet == "friends" and view == "home":
		home(why("player"))


func _typing() -> bool:
	var f = game.get_viewport().gui_get_focus_owner()
	return f is LineEdit


func _ask(b: VBoxContainer, label: String, value: String, id: String, button: String, cb: Callable) -> void:
	b.add_child(UI.spacer(8))
	b.add_child(UI.label(label, UI.body, 14))
	var row := UI.hbox(8)
	var e := LineEdit.new()
	e.name = id
	e.set_meta("id", id)
	e.text = value
	e.max_length = 16
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.custom_minimum_size.y = 40
	row.add_child(e)
	row.add_child(UI.plain(button, cb.bind(e), id + "_go"))
	b.add_child(row)


func _start(e: LineEdit) -> void:
	if working:
		return
	working = true
	var r: Dictionary = await net.start(e.text)
	if r.ok and code != "":
		await net.join(code)
		code = ""
	working = false
	home("" if r.ok else why(str(r.code)))


func _rename(e: LineEdit) -> void:
	var r: Dictionary = await net.rename(e.text)
	home("" if r.ok else why(str(r.code)))


func _join(e: LineEdit) -> void:
	code = e.text
	var r: Dictionary = await net.join(code)
	if r.ok:
		code = ""
	home("" if r.ok else why(str(r.code)))


func _make(e: LineEdit) -> void:
	var r: Dictionary = await net.make(e.text)
	home("" if r.ok else why(str(r.code)))


func _leave(code_: String) -> void:
	var r: Dictionary = await net.leave(code_)
	home("" if r.ok else why(str(r.code)))


func _forget() -> void:
	var r: Dictionary = await net.forget()
	if r.ok:
		rival = null
		game.signed()
	home("" if r.ok else why(str(r.code)))


func _share(code_: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("DustlineOnline.share(%s)" % JSON.stringify(code_))
	else:
		DisplayServer.clipboard_set(code_)


func board(stage_id: String) -> void:
	if not net.ready() or net.me.groups.is_empty():
		home()
		return
	view = "board"
	stage = stage_id
	var st: Dictionary = Data.stages()[game.stage_index(stage_id)]
	var b: VBoxContainer = game.sheets.open("friends")
	var head := UI.hbox(8)
	head.add_child(UI.title(st.name, 32))
	head.add_child(UI.plain("Groups", home, "fr_home"))
	head.add_child(UI.go("Done", game.shut, "close", 20))
	b.add_child(head)
	var picks := UI.hbox(8)
	picks.add_child(UI.plain("Best times", func(): show = "times"; board(stage), "show_times", show == "times"))
	picks.add_child(UI.plain("Drift points", func(): show = "drifts"; board(stage), "show_drifts", show == "drifts"))
	b.add_child(picks)
	if net.me.groups.size() > 1:
		var gs := UI.flow(6)
		for g in net.me.groups:
			gs.add_child(UI.plain(str(g.name), func(): net.me.group = g.code; net.keep(); board(stage), "group_" + str(g.code), str(g.code) == str(net.me.get("group", ""))))
		b.add_child(gs)
	else:
		b.add_child(UI.label(str(net.me.groups[0].name), UI.bold))
	var how: String = game.save.handling
	game.sheets.text("%s handling" % Data.presets()[how].name)
	if game.save.plus:
		game.sheets.hint("Leaderboards check the classic car. Switch Car physics to Classic in Settings to send a run. You can still race a friend's ghost.")
	game.sheets.text("Getting times…")
	await net.flush()
	var r: Dictionary = await net.board(stage, how)
	if game.sheet != "friends" or view != "board":
		return
	if not r.ok:
		if r.code == "player":
			home(why("player"))
			return
		board_error(why(str(r.code)))
		return
	rows = r.body
	_draw_board()


func board_error(msg: String) -> void:
	var b: VBoxContainer = game.sheets.open("friends")
	b.add_child(UI.title("Leaderboard", 32))
	b.add_child(UI.label(msg, UI.bold, 15, UI.ROAD, true))
	game.sheets.row([UI.plain("Try again", board.bind(stage), "fr_again"), UI.go("Done", game.shut, "close", 20)])


func _draw_board() -> void:
	var st: Dictionary = Data.stages()[game.stage_index(stage)]
	var b: VBoxContainer = game.sheets.open("friends")
	var head := UI.hbox(8)
	head.add_child(UI.title(st.name, 32))
	head.add_child(UI.plain("Groups", home, "fr_home"))
	head.add_child(UI.go("Done", game.shut, "close", 20))
	b.add_child(head)
	var picks := UI.hbox(8)
	picks.add_child(UI.plain("Best times", func(): show = "times"; board(stage), "show_times", show == "times"))
	picks.add_child(UI.plain("Drift points", func(): show = "drifts"; board(stage), "show_drifts", show == "drifts"))
	b.add_child(picks)
	var how: String = game.save.handling
	game.sheets.text("%s handling" % Data.presets()[how].name)
	if game.save.plus:
		game.sheets.hint("Leaderboards check the classic car. Switch Car physics to Classic in Settings to send a run. You can still race a friend's ghost.")
	var list: Array = rows.get(show, [])
	var times := show == "times"
	if list.is_empty():
		game.sheets.text("Nobody in this group has %s here in %s yet. Finish the stage to be first." % ["a time" if times else "drift points", Data.presets()[how].name])
	else:
		var i := 0
		for q in list:
			i += 1
			var row := UI.hbox(8)
			row.add_child(UI.label(str(i), UI.bold, 15))
			var car_i := int(q.get("car", 0))
			var car_name: String = Data.garage()[car_i].name if car_i >= 0 and car_i < Data.garage().size() else "A new car"
			row.add_child(UI.label("%s  %s" % [q.name, car_name], UI.body, 15, UI.INK, true))
			row.add_child(UI.label(UI.fmt(float(q.t), 2) if times else UI.num(float(q.points)), UI.bold))
			if times:
				row.add_child(UI.plain("Race", _race.bind(str(q.id)), "race_" + str(q.id)))
			b.add_child(row)
	if net.wait.size():
		game.sheets.hint("%s waiting to be sent." % ("One run is" if net.wait.size() == 1 else "%d runs are" % net.wait.size()))


func _race(id: String) -> void:
	if working or rows == null:
		return
	working = true
	var how: String = game.save.handling
	var row = null
	for q in rows.get("times", []):
		if str(q.id) == id:
			row = q
	var r: Dictionary = await net.ghost(stage, how, id)
	working = false
	if not r.ok:
		board_error(why(str(r.code)))
		return
	var g: PackedFloat32Array = r.body.g
	rival = {"t": r.body.t, "g": g, "rate": 1.0, "splits": r.body.get("splits", []), "car": int(r.body.get("car", 0)), "pace": "", "stage": stage, "preset": how, "id": id, "name": "yourself" if id == str(net.me.id) else str(row.name) if row else "a friend"}
	game.sheets.close()
	game.drive_stage(stage)


func rival_for(stage_id: String, preset: String):
	if rival and rival.stage == stage_id and rival.preset == preset:
		return rival
	return null


func drop() -> void:
	rival = null


func finished(run_stage: String, preset: String, car: int, run, plus: bool) -> void:
	added = net.add(run, car, preset, run_stage, plus)
	if added:
		net.flush()


func standing_text() -> String:
	if not net.ready() or net.me.groups.is_empty():
		return "Race your friends from the map to put this run on a leaderboard."
	if game.save.plus:
		return "This enhanced run stays on this device and in cloud progress. Switch to Classic car physics to send a checked time."
	if net.wait.size():
		return "No connection. This run will be sent when you are back online." if net.note == "offline" else why(net.note if net.note != "" else "busy")
	if net.note != "":
		return why(net.note) if net.note == "version" else "This run could not be checked, so it is not on the leaderboard."
	return ""
