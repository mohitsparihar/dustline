extends RefCounted
## Builds the right vehicle for a handling mode.

const Data = preload("res://scripts/sim/data.gd")
const Vehicle = preload("res://scripts/sim/vehicle.gd")
const VehiclePlus = preload("res://scripts/sim/vehicle_plus.gd")
const LEGACY := "res://scripts/sim/legacy.gd"


static func has_legacy() -> bool:
	return ResourceLoader.exists(LEGACY)


static func modes() -> Array:
	return Data.preset_ids().filter(func(m): return m != "legacy" or has_legacy())


static func car_count(mode: String) -> int:
	return load(LEGACY).cars().size() if mode == "legacy" else Data.cars().size()


static func surfaces(mode: String) -> Dictionary:
	return load(LEGACY).surfaces() if mode == "legacy" else Data.surfaces()


## plus: the enhanced handling (vehicle_plus.gd). Legacy ignores it.
static func vehicle(mode: String, car: int, ground, tune: int = 0, plus := false):
	if mode == "legacy":
		var L = load(LEGACY)
		return L.new(L.cars()[car], ground, tune)
	if plus:
		return VehiclePlus.new(Data.cars()[car], ground, tune, Data.handling()[mode])
	return Vehicle.new(Data.cars()[car], ground, tune, Data.handling()[mode])


## Flat or shaped test ground.
class Ground:
	var gh := 0.0
	var gs := "tarmac"
	var height: Callable

	func _init(surface := "tarmac", h := Callable()) -> void:
		gs = surface; height = h

	func sample(x: float, z: float) -> void:
		if height.is_valid():
			gh = height.call(x, z)
