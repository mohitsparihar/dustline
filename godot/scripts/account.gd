extends Node
## Signing in with Google, so progress follows the player. Same account API as src/account.js.

const UI = preload("res://scripts/ui/ui.gd")

const WHY := {
	"taken": "Another player has that name. Try a different one.",
	"name": "Use 2 to 16 letters or numbers.",
	"offline": "No connection. Check your internet and try again.",
	"off": "Signing in is not switched on yet.",
	"google": "That sign-in did not work or took too long. Try again.",
	"script": "Google's sign-in could not load. A blocker or the connection may be stopping it.",
	"slow down": "That was a lot of tries. Wait a while, then try again.",
	"player": "You have been signed out here. Sign in again to keep saving.",
	"unsaved": "Your latest progress is not saved yet. Connect to the internet, then sign out.",
}

var game
var net
var sync
var working := false
var _got: JavaScriptObject
var _closed: JavaScriptObject


func _ready() -> void:
	if OS.has_feature("web"):
		_got = JavaScriptBridge.create_callback(_google_got)
		_closed = JavaScriptBridge.create_callback(_google_closed)
		var w = JavaScriptBridge.get_interface("window")
		if w:
			w.dustlineGoogleGot = _got
			w.dustlineGoogleClosed = _closed


func why(code: String) -> String:
	return WHY.get(code, "Something went wrong. Try again.")


func hide_google() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.DustlineOnline && DustlineOnline.hideGoogle()")


func home(problem := "") -> void:
	hide_google()
	sync.run()
	var signed: bool = net.signed()
	var b: VBoxContainer = game.sheets.open("account")
	var head := UI.hbox(8)
	head.add_child(UI.title("Your account" if signed else "Keep your progress", 32))
	head.add_child(UI.spacer(0, true))
	head.add_child(UI.go("Done", game.shut, "close", 20))
	b.add_child(head)
	if problem != "":
		b.add_child(UI.label(problem, UI.bold, 15, UI.ROAD, true))
	if signed:
		var ask: bool = str(net.me.get("name", "")).begins_with("Driver ")
		game.sheets.text("You are signed in." if ask else "Signed in with Google as %s. Your best times, ghosts, drift points and garage are saved online. Sign in on another device to carry on there." % net.me.name)
		if ask:
			game.sheets.text("Pick a name for the leaderboards. Friends in your groups see it, and no other player can have the same one.")
		_name_row(b, ask)
		var saved := UI.label("Saving…", UI.body, 15, UI.INK, true)
		saved.set_meta("id", "saved")
		b.add_child(saved)
		game.sheets.row([UI.plain("Friends", game.friends_home, "ac_friends"), UI.plain("Sign out", _sign_out, "ac_out")])
		game.sheets.hint("Signing out removes your times from this device. They stay in your account.")
		var ok: bool = await sync.run()
		if game.sheet == "account" and is_instance_valid(saved):
			saved.text = "Everything is saved." if ok else "Not saved yet. It will be when you are back online."
		return
	game.sheets.text("Sign in to save your times, ghosts and garage online, and carry on with them on any phone or laptop. You can also just play: signing in is optional.")
	var status := UI.label("One moment…", UI.body, 15, UI.INK, true)
	status.set_meta("id", "google_status")
	b.add_child(status)
	game.sheets.hint("Dustline keeps only a scrambled account number, not your name, email or picture. Times already on this device join your account.")
	b.add_child(UI.plain("Privacy", _privacy, "privacy"))
	var hello: Dictionary = await net.ask("hello", {}, false)
	if game.sheet != "account":
		return
	if not hello.ok:
		status.text = why(str(hello.code))
		b.add_child(UI.plain("Try again", home, "ac_again"))
		return
	var google = hello.body.get("google", null)
	if google == null or str(google) == "":
		status.text = why("off")
		return
	if OS.has_feature("web"):
		status.text = "Choose your Google account."
		JavaScriptBridge.eval("DustlineOnline.showGoogle(%s)" % JSON.stringify(str(google)))
	else:
		status.text = "Open the Dustline website to sign in with Google, then come back."
		b.add_child(UI.plain("Try again", home, "ac_again"))


func _name_row(b: VBoxContainer, ask: bool) -> void:
	b.add_child(UI.label("Your name in the game" if ask else "Change your name", UI.body, 14))
	var row := UI.hbox(8)
	var e := LineEdit.new()
	e.name = "ac_name"
	e.set_meta("id", "ac_name")
	e.max_length = 16
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.custom_minimum_size.y = 40
	if not ask:
		e.text = str(net.me.get("name", ""))
	row.add_child(e)
	row.add_child(UI.plain("Save" if ask else "Change", _rename.bind(e), "ac_name_go"))
	b.add_child(row)


func _rename(e: LineEdit) -> void:
	if working:
		return
	working = true
	var r: Dictionary = await net.rename(e.text)
	working = false
	home("" if r.ok else why(str(r.code)))


func _sign_out() -> void:
	if working:
		return
	working = true
	var ok: bool = await sync.run()
	if not ok and net.signed():
		working = false
		home(why("unsaved"))
		return
	var r: Dictionary = await net.logout()
	working = false
	if r.ok:
		sync.wipe()
		game.signed()
		home()
	else:
		home(why(str(r.code)))


func _privacy() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.open('privacy.html', '_blank')")


func _google_got(args: Array) -> void:
	if working or args.size() < 2:
		return
	working = true
	var token := str(args[0])
	var nonce := str(args[1])
	var r: Dictionary = await net.login({"token": token, "nonce": nonce})
	working = false
	if game.sheet == "account" or r.ok:
		home("" if r.ok else why(str(r.code)))
	if r.ok:
		sync.run()
		game.signed()


func _google_closed(_args: Array) -> void:
	if game.sheet == "account":
		game.shut()
