extends Node
## The dog's voice and the street's small noises, all worked out from scratch here: nothing is recorded.

const RATE := 22050
var _kept := {}
var _players: Array[AudioStreamPlayer] = []
var _next := 0


func _ready() -> void:
	for k in 8:
		var p := AudioStreamPlayer.new(); add_child(p); _players.append(p)


func play(n: String, gain := 1.0, pitch := 1.0) -> void:
	if not _kept.has(n): _kept[n] = _make(n)
	var p := _players[_next]; _next = (_next + 1) % _players.size()
	p.stream = _kept[n]; p.volume_linear = gain * 0.55; p.pitch_scale = pitch; p.play()


func _make(n: String) -> AudioStreamWAV:
	var long: float = {"bark": 0.24, "yip": 0.17, "horn": 0.34, "chime": 0.75, "sniff": 0.5, "flap": 0.4}[n]
	var m := int(long * RATE); var b := PackedByteArray(); b.resize(m * 2)
	var ph := 0.0; var lp := 0.0; var lp2 := 0.0; var rng := RandomNumberGenerator.new(); rng.seed = hash(n)
	for i in m:
		var t := float(i) / RATE; var u := t / long; var w := rng.randf() * 2.0 - 1.0; var s := 0.0
		match n:
			"bark", "yip":
				# a voice that leaps up and falls away, with breath in it
				var f0 := 330.0 if n == "bark" else 820.0
				var f := f0 * (0.72 + 0.75 * sin(minf(1.0, u * 1.35) * PI)); ph += f / RATE
				var saw := 2.0 * fposmod(ph, 1.0) - 1.0
				lp += (saw - lp) * 0.34; lp2 += (w - lp2) * 0.4
				s = (tanh(lp * 2.8) * 0.75 + lp2 * 0.42) * minf(1.0, u * 24.0) * pow(1.0 - u, 1.7)
			"horn":
				s = (signf(sin(t * TAU * 415.0)) * 0.3 + signf(sin(t * TAU * 523.0)) * 0.3); lp += (s - lp) * 0.3; s = lp * minf(1.0, u * 30.0) * minf(1.0, (1.0 - u) * 9.0)
			"chime":
				for h in [[1.0, 0.5, 4.0], [2.76, 0.22, 7.0], [5.4, 0.1, 12.0]]: s += sin(t * TAU * 880.0 * h[0]) * h[1] * exp(-t * h[2] * 1.6)
				s *= minf(1.0, t * 300.0)
			"sniff":
				lp += (w - lp) * 0.35; lp2 += (lp - lp2) * 0.05; s = (lp - lp2) * 1.1 * pow(maxf(0.0, sin(u * PI * 3.0)), 2.0) * (1.0 - u * 0.4)
			"flap":
				lp += (w - lp) * 0.18; s = lp * 1.5 * pow(maxf(0.0, sin(t * TAU * 15.0)), 3.0) * (1.0 - u)
		b.encode_s16(i * 2, int(clampf(s, -1.0, 1.0) * 30000.0))
	var a := AudioStreamWAV.new(); a.format = AudioStreamWAV.FORMAT_16_BITS; a.mix_rate = RATE; a.data = b
	return a
