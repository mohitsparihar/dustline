shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_disabled;
// Open ground, parks and runways: one big sheet under the city. COLOR is the land colour.
#include "res://shaders/city.gdshaderinc"
uniform float pull = 1.0;
uniform vec3 dry = vec3(0.71, 0.58, 0.44);
uniform vec3 grass = vec3(0.49, 0.55, 0.33);
uniform float park = 0.0;
uniform float paved = 0.0;
// How built-up each 200 m square is, so the land between buildings is swept concrete in town and earth outside it.
uniform sampler2D town : filter_linear, repeat_disable;
uniform vec4 town_box = vec4(0.0, 0.0, 1.0, 1.0);
void vertex() {
	VERTEX += raise(MODEL_MATRIX, land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz)); v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD;
	vec4 v = VIEW_MATRIX * vec4(v_wp, 1.0); v_depth = -v.z; if (PROJECTION_MATRIX[3][3] < 0.5) v.xyz *= pull; POSITION = PROJECTION_MATRIX * v;
}
void fragment() {
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp);
	float near_k = 1.0 - smoothstep(20.0, 110.0, v_depth);
	vec4 n0 = texture(noise_tex, v_wp.xz * 0.0031), n1 = texture(noise_tex, v_wp.xz * 0.027), n2 = texture(noise_tex, v_wp.xz * 0.23);
	float g = smoothstep(0.42, 0.56, n1.r * 0.6 + n0.g * 0.5 + park * 0.5);
	vec3 base = to_lin(mix(dry, grass, g));
	float urban = smoothstep(0.08, 0.5, texture(town, (v_wp.xz - town_box.xy) / town_box.zw).r) * (1.0 - park) * (1.0 - paved);
	base = mix(base, to_lin(mix(vec3(0.62, 0.57, 0.52), vec3(0.70, 0.62, 0.51), smoothstep(0.4, 0.6, n1.r))), urban * (0.8 - 0.35 * smoothstep(0.55, 0.62, n0.g)));
	base *= 0.9 + 0.2 * smoothstep(0.35, 0.65, n1.g);
	base *= 1.0 + ((smoothstep(0.5, 0.6, n2.g) + smoothstep(0.3, 0.38, n2.r)) * 0.5 - 0.5) * 0.18 * near_k;
	base = mix(base, to_lin(vec3(0.36, 0.37, 0.41)) * (0.92 + 0.16 * n1.r), paved);
	FINISH(base, vec3(0.0), vec3(0.0, 1.0, 0.0), V, 0.12, fx_misc.y * 0.15, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
