#include "res://shaders/common.gdshaderinc"
global uniform vec3 fx_sky;      // linear
global uniform vec3 fx_sun;      // linear
global uniform vec3 fx_sun_dir;
global uniform vec4 fx_car;      // xyz, speed
global uniform vec4 fx_car_v;    // velocity xyz, time
global uniform vec4 fx_misc;     // wind, wetness, base height, detail
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;

// Aerial perspective: distance haze, low-lying mist and a warm glow toward the sun.
vec3 atmos(vec3 o, vec3 wp, vec3 cam, float depth) {
	// Same start as the classic fog, so rain and mist roads keep their distant shapes.
	float f = smoothstep(ink_range.x, ink_range.y, depth);
	f = max(f, (1.0 - exp(-max(depth - ink_range.x, 0.0) / ink_range.y)) * 0.12);
	float low = clamp((fx_misc.z - wp.y) / 120.0, 0.0, 1.0) * smoothstep(80.0, 500.0, depth);
	f = clamp(f + low * 0.12 * (1.0 - f), 0.0, 1.0);
	vec3 v = normalize(wp - cam);
	float g = max(dot(v, fx_sun_dir), 0.0);
	g = g * g; g = g * g;
	vec3 fog = to_lin(ink_fog);
	fog = mix(fog, fx_sun * 1.1, g * 0.12 * (1.0 - ink_night));
	return mix(o, fog, f);
}

vec3 headlight(vec3 o, vec3 base, vec3 wp, float soft) {
	vec2 d = wp.xz - ink_head.xz; float len = length(d); float a = dot(d / max(len, 0.01), ink_head_dir);
	float low = 1.0 - smoothstep(5.0, 14.0, abs(wp.y - ink_head.y));
	float beam = smoothstep(0.8, 0.97, a) * (1.0 - smoothstep(20.0, 95.0, len)) * smoothstep(1.0, 3.0, len) * low;
	float near = (1.0 - smoothstep(2.5, 10.0, len)) * low;
	o = mix(o, base * vec3(0.78, 0.8, 0.95), 0.55 * near);
	return mix(o, base * vec3(1.25, 1.12, 0.88), clamp(beam * 1.3, 0.0, 1.0));
}
