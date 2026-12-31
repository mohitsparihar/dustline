extends Node
## Talks to the score server. Same player, waiting runs and API as src/online.js.

const Pack = preload("res://scripts/net_pack.gd")
const HOME := "https://dustline-three.vercel.app"
const ME := "dustline.online"
const WAIT := "dustline.waiting"
const MOST := 20
const RULES := 1

var me := {"groups": [], "sent": {}, "rules": RULES}
var wait: Array = []
var note := ""
var base := HOME
var busy := false
var changed := Callable()
var _http_lock := false


func _ready() -> void:
	if OS.has_feature("web"):
		var origin = JavaScriptBridge.eval("location.origin")
		if origin is String and str(origin).begins_with("http"):
			base = str(origin)
	_load()


func ready() -> bool:
	return str(me.get("id", "")) != ""


func signed() -> bool:
	return ready() and bool(me.get("google", false))


func _read_json(text: String, fallback):
	if text == "":
		return fallback
	var got = JSON.parse_string(text)
	return got if got != null else fallback


func _store_get(key: String) -> String:
	if OS.has_feature("web"):
		var v = JavaScriptBridge.eval("window.DustlineOnline ? DustlineOnline.get(%s) : localStorage.getItem(%s)" % [JSON.stringify(key), JSON.stringify(key)])
		return "" if v == null else str(v)
	var path := "user://%s.json" % key
	return FileAccess.get_file_as_string(path) if FileAccess.file_exists(path) else ""


func _store_set(key: String, value: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.DustlineOnline ? DustlineOnline.set(%s, %s) : localStorage.setItem(%s, %s)" % [JSON.stringify(key), JSON.stringify(value), JSON.stringify(key), JSON.stringify(value)])
		return
	var f := FileAccess.open("user://%s.json" % key, FileAccess.WRITE)
	if f:
		f.store_string(value)


func _store_del(key: String) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.DustlineOnline ? DustlineOnline.del(%s) : localStorage.removeItem(%s)" % [JSON.stringify(key), JSON.stringify(key)])
		return
	var path := "user://%s.json" % key
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(path)


func _load() -> void:
	me = _read_json(_store_get(ME), {})
	if not (me is Dictionary):
		me = {}
	me.groups = me.get("groups", [])
	me.sent = me.get("sent", {})
	if int(me.get("rules", 0)) != RULES:
		me.sent = {}
		me.rules = RULES
	wait = _read_json(_store_get(WAIT), [])
	if not (wait is Array):
		wait = []
	wait = wait.filter(func(r): return r is Dictionary and int(r.get("rules", 0)) == RULES)
	note = ""


func keep() -> void:
	_store_set(ME, JSON.stringify(me))
	if wait.size():
		_store_set(WAIT, JSON.stringify(wait))
	else:
		_store_del(WAIT)


func ask(op: String, more: Dictionary = {}, sign := true) -> Dictionary:
	while _http_lock:
		await get_tree().process_frame
	_http_lock = true
	var used = me.get("secret", "")
	var body := {"op": op}
	if sign:
		body.id = me.get("id", "")
		body.secret = me.get("secret", "")
	for k in more:
		body[k] = more[k]
	var http := HTTPRequest.new()
	http.timeout = 20
	add_child(http)
	var err := http.request(base + "/api/play", ["Content-Type: application/json"], HTTPClient.METHOD_POST, JSON.stringify(body))
	if err != OK:
		http.queue_free(); _http_lock = false
		return {"ok": false, "code": "offline"}
	var res: Array = await http.request_completed
	http.queue_free()
	_http_lock = false
	var status: int = res[1]
	var text := (res[3] as PackedByteArray).get_string_from_utf8()
	var parsed = JSON.parse_string(text)
	if res[0] != HTTPRequest.RESULT_SUCCESS or parsed == null:
		return {"ok": false, "code": "offline"}
	if status >= 200 and status < 300:
		return {"ok": true, "body": parsed}
	var code := str(parsed.get("error", "offline")) if parsed is Dictionary else "offline"
	if code == "player" and status == 401 and used == me.get("secret", ""):
		me = {"groups": [], "sent": {}, "rules": RULES}
		keep()
	if status >= 500 and code != "off":
		code = "offline"
	return {"ok": false, "code": code, "status": status}


func start(name: String) -> Dictionary:
	var r: Dictionary = await ask("start", {"name": name}, false)
	if r.ok:
		for k in r.body:
			me[k] = r.body[k]
		keep()
		flush()
	return r


func login(proof: Dictionary) -> Dictionary:
	while busy:
		await get_tree().process_frame
	var had: bool = ready() and not signed()
	var more := proof.duplicate()
	if had:
		more.id = me.id
		more.secret = me.secret
	var r: Dictionary = await ask("login", more, false)
	if r.ok:
		var b: Dictionary = r.body
		me = {"groups": b.get("groups", []), "sent": {}, "rules": RULES, "id": b.id, "secret": b.secret, "name": b.name, "google": true, "group": b.groups[0].code if b.get("groups", []).size() else ""}
		keep()
		flush()
	return r


func logout() -> Dictionary:
	var r: Dictionary = await ask("logout")
	if r.ok:
		me = {"groups": [], "sent": {}, "rules": RULES}
		wait = []
		keep()
	return r


func rename(name: String) -> Dictionary:
	var r: Dictionary = await ask("rename", {"name": name})
	if r.ok:
		me.name = r.body.name
		keep()
	return r


func _took(r: Dictionary) -> void:
	me.groups = r.get("groups", [])
	if r.has("code"):
		me.group = r.code
	var codes: Array = me.groups.map(func(g): return g.code)
	if not codes.has(me.get("group", "")):
		me.group = me.groups[0].code if me.groups.size() else ""
	keep()


func refresh() -> Dictionary:
	var r: Dictionary = await ask("me")
	if r.ok:
		_took(r.body)
	return r


func make(name: String) -> Dictionary:
	var r: Dictionary = await ask("make", {"name": name})
	if r.ok:
		_took(r.body)
	return r


func join(code: String) -> Dictionary:
	var r: Dictionary = await ask("join", {"code": code})
	if r.ok:
		_took(r.body)
	return r


func leave(code: String) -> Dictionary:
	var r: Dictionary = await ask("leave", {"code": code})
	if r.ok:
		_took(r.body)
	return r


func forget() -> Dictionary:
	var r: Dictionary = await ask("forget")
	if r.ok:
		me = {"groups": [], "sent": {}, "rules": RULES}
		wait = []
		keep()
	return r


func board(stage: String, preset: String, code: String = "") -> Dictionary:
	if code == "":
		code = str(me.get("group", ""))
	return await ask("board", {"code": code, "stage": stage, "preset": preset, "cars": 8})


func ghost(stage: String, preset: String, player: String) -> Dictionary:
	var r: Dictionary = await ask("ghost", {"code": me.get("group", ""), "stage": stage, "preset": preset, "player": player, "cars": 8})
	if r.ok:
		r.body.g = Pack.unpack_ghost(str(r.body.g))
	return r


func add(run, car: int, preset: String, stage: String, plus: bool) -> bool:
	if plus or preset == "legacy" or run.log.is_empty():
		return false
	var log: Array = run.log.duplicate(true)
	if log.size():
		var last: Dictionary = log[log.size() - 1]
		for i in 30:
			log.append(last)
	var o := {
		"rules": RULES, "stage": stage, "preset": preset, "car": car, "tune": int(run.car.tune),
		"assist": int(round(float(run.assist0) * 10.0)), "t": snappedf(run.t, 0.001), "points": int(run.drift.total),
		"notes": run.notes.duplicate(true), "log": Pack.pack_inputs(log),
	}
	var same := func(r): return r.stage == o.stage and r.preset == o.preset
	var had: Array = []
	var sent_key := "%s.%s" % [o.stage, o.preset]
	if me.sent.has(sent_key):
		had.append(me.sent[sent_key])
	for r in wait:
		if same.call(r):
			had.append(r)
	if had.size() and had.any(func(r): return float(r.t) <= float(o.t)) and had.any(func(r): return int(r.get("points", 0)) >= int(o.points)):
		return false
	wait = wait.filter(func(r): return not (same.call(r) and float(r.t) >= float(o.t) and int(r.get("points", 0)) <= int(o.points)))
	wait.append(o)
	while wait.size() > MOST:
		wait.pop_front()
	keep()
	return true


func flush() -> void:
	if busy:
		return
	busy = true
	note = ""
	while ready() and wait.size():
		var run: Dictionary = wait[0]
		var r: Dictionary = await ask("run", {"run": run})
		if r.ok:
			me.sent["%s.%s" % [run.stage, run.preset]] = r.body.best
		else:
			note = str(r.code)
			if note in ["offline", "off", "slow down", "busy", "player"]:
				break
		wait = wait.filter(func(q): return q != run)
		keep()
	busy = false
	if changed.is_valid():
		changed.call()
