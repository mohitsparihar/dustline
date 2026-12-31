extends RefCounted
## Port of Dustline's src/score.js: drift points and streaks.

const LINK := 0.7
const MAX_STREAK := 6

var total := 0
var streak := 1
var best := 1
var longest := 0.0
var far := 0.0
var live := 0.0
var time := 0.0
var gap := 0.0
var side := 0.0
var links := 0
var most := 1 << 30   # how many swings can add to one slide


func _init(most_: int = 1 << 30) -> void:
	most = most_


static func stamps_for(table: Array, points: float, times: float = 1.0) -> int:
	var c := 0
	for n in table:
		if points >= n * times:
			c += 1
	return c


func clear() -> void:
	live = 0.0; time = 0.0; gap = 0.0; side = 0.0; links = 0


func update(dt: float, slip: float, speed: float, loose: float, on_road: bool, s: float):
	var deg := absf(slip) * 57.3
	var fresh := s > far
	far = maxf(far, s)
	if not on_road:
		return crash("Off the road")
	if deg > 100.0 and speed > 4.0:
		return crash("Spun")
	var mn := 5.0 + 6.0 * loose
	if deg > mn and speed > 8.0 and fresh:
		var sd := signf(slip)
		if side != 0.0 and sd != side and time > 0.4:
			links += 1
		side = sd; gap = 0.0; time += dt
		live += minf(deg - mn + 5.0, 45.0) * (1.9 - 0.9 * loose) * (speed / 10.0) * minf(2.0, 0.8 + time * 0.25) * 9.6 * dt
		return null
	if time > 0.0:
		gap += dt
		if gap > LINK:
			return bank()
	return null


func value() -> int:
	return roundi((live * (1.0 + mini(links, most) * 0.25)) / 10.0) * 10


func bank():
	var points := value() * streak
	var long := time
	longest = maxf(longest, long)
	var lk := links
	clear()
	if long < 0.5 or points < 150:
		return null
	total += points
	var st := streak
	streak = mini(MAX_STREAK, streak + 1)
	best = maxi(best, st)
	return {"type": "bank", "points": points, "streak": st, "links": lk, "long": long}


func crash(why: String):
	var had := live > 150.0 or streak > 1
	clear()
	streak = 1
	return {"type": "lost", "why": why} if had else null
