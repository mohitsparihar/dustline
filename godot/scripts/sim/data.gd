extends RefCounted
## Game data baked from Dustline's src/physics.js, handling.js, cars.js and stages.js.

static var _d: Dictionary = {}


static func all() -> Dictionary:
	if _d.is_empty():
		_d = JSON.parse_string(FileAccess.get_file_as_string("res://assets/data/game.json"))
	return _d


static func cars() -> Array:
	return all().cars


static func garage() -> Array:
	return all().garage


static func surfaces() -> Dictionary:
	return all().surfaces


static func handling() -> Dictionary:
	return all().handling


static func presets() -> Dictionary:
	return all().presets


static func preset_ids() -> Array:
	return all().presetIds


static func stages() -> Array:
	return all().stages


## Old handling names fold into Easy, Medium and Hard.
static func canon(mode: String) -> String:
	match mode:
		"easy", "medium", "hard":
			return mode
		"arcade", "flow":
			return "easy"
		"fusion", "rally":
			return "medium"
		"drift", "pro", "legacy":
			return "hard"
		_:
			return all().defaultPreset


static func preset(id) -> String:
	return canon(id) if id is String else all().defaultPreset
