shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_disabled;
// Pavements, painted kerbs, medians, parapets, decks and pillars. UV: metres across (or up) and along.
// COLOR.a picks the material: 0 pavement slabs, .2 kerb, .4 concrete, .6 planting, .8 painted rail, 1 plain colour.
#include "res://shaders/city.gdshaderinc"
varying vec4 v_c;
void vertex() {
	v_c = COLOR; VERTEX += raise(MODEL_MATRIX, land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz)); v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD;
	vec4 v = VIEW_MATRIX * vec4(v_wp, 1.0); v_depth = -v.z;
	if (PROJECTION_MATRIX[3][3] < 0.5) v.xyz *= 0.9985; POSITION = PROJECTION_MATRIX * v;
}
void fragment() {
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp), N = normalize(cross(dFdx(v_wp), dFdy(v_wp))); if (dot(N, V) < 0.0) N = -N;
	vec3 base = to_lin(v_c.rgb); int k = int(v_c.a * 5.0 + 0.5);
	float near_k = 1.0 - smoothstep(20.0, 90.0, v_depth);
	vec4 n1 = texture(noise_tex, (v_wp.xz + v_wp.y * 0.7) * 0.05), n2 = texture(noise_tex, (v_wp.xz + v_wp.y) * 0.5);
	float wrap = 0.1;
	if (k == 0) {
		vec2 g = fract(UV / vec2(0.6, 0.6)); float gap = min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y));
		base *= 1.0 - 0.3 * (1.0 - smoothstep(0.02, 0.07, gap)) * near_k;
		base *= 0.86 + 0.24 * hash2(floor(UV / 0.6)) * near_k + 0.12 * (1.0 - near_k);
		base = mix(base, to_lin(vec3(0.62, 0.5, 0.36)), smoothstep(0.56, 0.72, n1.r) * 0.7);
	} else if (k == 1) {
		float b = step(0.5, fract(UV.y / 2.4));
		base = to_lin(mix(vec3(0.16, 0.15, 0.22), v_c.rgb, b)) * (0.8 + 0.2 * n2.g);
	} else if (k == 2) {
		base *= 0.84 + 0.26 * n1.r;
		base *= 1.0 - 0.22 * smoothstep(0.5, 0.7, texture(noise_tex, vec2((v_wp.x + v_wp.z) * 0.22, v_wp.y * 0.03)).g);
		base *= 1.0 - 0.25 * (1.0 - smoothstep(0.02, 0.06, abs(fract(UV.y / 6.0) - 0.5))) * near_k;
	} else if (k == 3) {
		base *= 0.72 + 0.56 * smoothstep(0.3, 0.7, n2.g); wrap = 0.5;
	} else if (k == 4) {
		base = to_lin(mix(vec3(0.12, 0.12, 0.17), vec3(0.96, 0.74, 0.14), step(0.5, fract((UV.y + UV.x) / 1.6))));
	} else base *= 0.9 + 0.2 * n1.r;
	FINISH(base, vec3(0.0), N, V, wrap, 0.0, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
