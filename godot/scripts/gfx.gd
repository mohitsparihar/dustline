extends RefCounted
## Shared materials and helpers for building meshes from baked data.

static var _shaders := {}


static func lin(c: Color) -> Vector3:
	var l := c.srgb_to_linear()
	return Vector3(l.r, l.g, l.b)


static func mat(name: String) -> ShaderMaterial:
	if not _shaders.has(name):
		_shaders[name] = load("res://shaders/%s.gdshader" % name)
	var m := ShaderMaterial.new()
	m.shader = _shaders[name]
	return m


static func flat(name: String, col := Color.WHITE, tex: Texture2D = null, fog := true) -> ShaderMaterial:
	var m := mat(name)
	m.set_shader_parameter("tint", Vector4(col.r, col.g, col.b, col.a))
	if tex:
		m.set_shader_parameter("tex", tex)
		m.set_shader_parameter("use_tex", true)
	if not fog:
		m.set_shader_parameter("use_fog", false)
	return m


static func mesh(surface: Dictionary) -> ArrayMesh:
	var m := ArrayMesh.new()
	m.set("_surfaces", [surface])
	return m


static func texture(bytes: PackedByteArray, png := false) -> ImageTexture:
	var img := Image.new()
	if png:
		img.load_png_from_buffer(bytes)
	else:
		img.load_webp_from_buffer(bytes)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


static func ink(col: Color, tint: Color, fog: Color, rng: Vector2, night := false) -> void:
	RenderingServer.global_shader_parameter_set("ink_col", lin(col))
	RenderingServer.global_shader_parameter_set("ink_tint", lin(tint))
	RenderingServer.global_shader_parameter_set("ink_fog", Vector3(fog.r, fog.g, fog.b))
	RenderingServer.global_shader_parameter_set("ink_range", rng)
	RenderingServer.global_shader_parameter_set("ink_night", 1.0 if night else 0.0)


static func environment() -> Environment:
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_DISABLED
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	return env


static func sun(dir: Vector3, dist: float) -> DirectionalLight3D:
	var s := DirectionalLight3D.new()
	s.transform = Transform3D(Basis.looking_at(-dir.normalized(), Vector3.UP), Vector3.ZERO)
	s.shadow_enabled = true
	s.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	s.directional_shadow_max_distance = dist
	s.directional_shadow_fade_start = 0.9
	s.shadow_bias = 0.06
	s.shadow_normal_bias = 2.0
	s.shadow_blur = 0.6
	return s


static var _noise: Texture2D


static func plus(name: String) -> ShaderMaterial:
	if _noise == null:
		_noise = load("res://assets/noise.png")
	var m := mat("plus_" + name)
	m.set_shader_parameter("noise_tex", _noise)
	return m
