shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_disabled;
// Trees: soft-shaded crowns that sway a little. COLOR.a is how far a point moves.
// Leaves right at the lens break up into dots instead of filling the view.
#include "res://shaders/city.gdshaderinc"
varying vec3 v_c; varying vec3 v_n;
uniform float sway = 0.22;
uniform float near_fade = 9.0;
void vertex() {
	v_c = COLOR.rgb; v_n = mat3(MODEL_MATRIX) * NORMAL;
	vec4 wp = MODEL_MATRIX * vec4(VERTEX, 1.0); vec3 o = MODEL_MATRIX[3].xyz; wp.y += land(o.xz); float t = fx_car_v.w, ph = o.x * 0.13 + o.z * 0.17;
	wp.xz += vec2(0.8, 0.6) * (sin(t * 1.3 + ph) * 0.6 + sin(t * 2.3 + ph * 1.7) * 0.3 + 0.4) * COLOR.a * sway;
	v_wp = wp.xyz; v_cam = CAMERA_POSITION_WORLD; vec4 v = VIEW_MATRIX * wp; v_depth = -v.z; VERTEX = (inverse(MODEL_MATRIX) * wp).xyz;
}
void fragment() {
	if (PROJECTION_MATRIX[3][3] < 0.5) { float d = distance(v_cam, v_wp); if (d < near_fade && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715)))) > (d - 2.5) / (near_fade - 2.5)) discard; }
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 N = normalize(v_n), V = normalize(v_cam - v_wp), base = to_lin(v_c);
	FINISH(base, vec3(0.0), N, V, 0.35, 0.0, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
