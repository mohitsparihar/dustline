extends SceneTree
## Records every comparison scenario from the Godot port.
## godot --write-movie /tmp/x.avi --fixed-fps 60 -s res://tools/audio/record.gd -- <out_dir> [baked]

class Wheel:
	var grounded := true
	var surface := "tarmac"
	var slide := 0.0
	var w := 0.0
	var comp := 0.0

class Car:
	var spec := {}
	var throttle := 0.0
	var rpm := 900.0
	var boost := 0.0
	var shift := 0.0
	var speed := 0.0
	var vl := 0.0
	var wheels := []

var list: Array
var out_dir: String
var baked := 0
var idx := -1
var frame := 0
var a
var car
var cap := AudioEffectCapture.new()
var buf := PackedFloat32Array()
var fired := false


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	out_dir = args[0]
	baked = 1 if args.size() > 1 and args[1] == "baked" else 0
	list = JSON.parse_string(FileAccess.get_file_as_string("res://tools/audio/scenarios.json"))
	cap.buffer_length = 4.0
	AudioServer.add_bus_effect(0, cap)


func _next() -> void:
	idx += 1
	frame = 0
	fired = false
	buf.clear()
	seed(100 + idx)
	var s: Dictionary = list[idx]
	a = load("res://scripts/audio.gd").new()
	a.force_baked = baked
	root.add_child(a)
	a.setup({"sound": true, "music": true})
	car = null
	if not s.has("call"):
		a._solo = s.get("solo", "")
		car = Car.new()
		car.spec = {"id": s.car, "redline": s.redline}
		car.throttle = s.gas
		car.rpm = s.red * s.redline
		car.boost = s.boost
		car.speed = s.speed
		for i in 4:
			var w := Wheel.new()
			w.grounded = not s.air
			w.surface = s.surf
			w.slide = s.slide
			car.wheels.append(w)


func _process(_dt: float) -> bool:
	if idx < 0:
		_next()
		cap.clear_buffer()
		return false
	var s: Dictionary = list[idx]
	for v in cap.get_buffer(cap.get_frames_available()):
		buf.append(v.x)
	if car:
		a.drive(car)
	elif not fired and frame >= 30:
		fired = true
		match s["call"]:
			"music":
				a._clock = 0.0
				a.want_music = true
			"pops":
				a._shot("pop0")
			_:
				a.callv(s["call"], s.args)
	frame += 1
	if frame > int(s.dur * 60):
		var f := FileAccess.open(out_dir.path_join(s.name + ".f32"), FileAccess.WRITE)
		f.store_buffer(buf.to_byte_array())
		f.close()
		a.free()
		if idx + 1 >= list.size():
			return true
		_next()
	return false
