shader_type spatial;
// Things drifting in the air around the camera: leaves, petals, motes, blowing sand, fireflies.
// Fully on the GPU. INSTANCE_CUSTOM = seed.
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled, depth_draw_opaque;
#include "res://shaders/plus_common.gdshaderinc"
uniform vec3 col_a; uniform vec3 col_b; uniform vec3 col_c;
uniform int mode = 0; // 0 leaves, 1 motes, 2 sand, 3 fireflies
uniform vec3 centre;
varying vec3 v_c; varying vec2 v_uv;
float wrapc(float v, float c, float s) { return c + mod(mod(v - c, s) + s, s) - s / 2.0; }
void vertex() {
	vec4 sd = INSTANCE_CUSTOM;
	float t = fx_car_v.w;
	vec3 box = vec3(44.0, 12.0, 44.0);
	vec3 vel = vec3(1.6, -1.1, 0.9) * (0.7 + sd.w * 0.6);
	float size = 0.05 + sd.w * 0.04;
	if (mode == 1) { vel = vec3(0.5, 0.1, 0.3); size = 0.035; }
	if (mode == 2) { vel = vec3(9.0, 0.0, 5.0) * (0.7 + sd.w * 0.6); box.y = 3.0; size = 0.05; }
	if (mode == 3) { vel = vec3(0.3, 0.1, 0.2); box.y = 5.0; size = 0.07; }
	vec3 p0 = sd.xyz * box + vel * t * fx_misc.x;
	p0.x += sin(t * 1.7 + sd.w * 20.0) * 0.8; p0.z += cos(t * 1.3 + sd.x * 20.0) * 0.6;
	vec3 p = vec3(wrapc(p0.x, centre.x, box.x), wrapc(p0.y, centre.y + box.y * 0.3, box.y), wrapc(p0.z, centre.z, box.z));
	// pushed aside and lifted by the passing car
	vec3 d = p - fx_car.xyz;
	float k = (1.0 - smoothstep(1.0, 6.0, length(d))) * clamp(fx_car.w / 15.0, 0.0, 1.0);
	p += normalize(d + vec3(0.0, 0.8, 0.0)) * k * 2.0;
	float edge = 1.0 - smoothstep(box.x * 0.35, box.x * 0.5, length(p.xz - centre.xz));
	float ang = t * (2.0 + sd.w * 4.0) + sd.y * 30.0;
	edge *= smoothstep(2.5, 6.0, distance(p, CAMERA_POSITION_WORLD));
	vec2 q = VERTEX.xy * size * edge;
	vec3 c = sd.w < 0.33 ? col_a : sd.w < 0.66 ? col_b : col_c;
	v_uv = UV;
	if (mode == 0) {
		vec3 r = vec3(cos(ang), sin(ang * 0.7), sin(ang));
		vec3 u = normalize(cross(r, vec3(0.3, 1.0, 0.2)));
		vec3 w = p + r * q.x * 1.5 + u * q.y;
		v_c = c * (0.65 + 0.5 * abs(sin(ang))) * mix(vec3(1.0), ink_tint, 0.8);
		POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(w, 1.0);
	} else {
		if (mode == 2) q *= vec2(8.0, 0.5);
		if (mode == 3) { q *= 0.5 + 0.5 * sin(t * 2.0 + sd.w * 40.0); c *= 2.0; }
		v_c = c;
		vec4 v = VIEW_MATRIX * vec4(p, 1.0);
		POSITION = PROJECTION_MATRIX * vec4(v.xyz + vec3(q, 0.0), 1.0);
	}
}
void fragment() {
	vec2 p = v_uv * 2.0 - 1.0;
	if (mode == 0 ? abs(p.y) > 1.0 - p.x * p.x : length(p) > 1.0) discard;
	ALBEDO = v_c;
}
