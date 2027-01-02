shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_back;
// Vehicles, people, stalls, lamps, landmarks: vertex colour, with white parts taking the instance's paint (INSTANCE_CUSTOM). COLOR.a under .3 glows at night.
#include "res://shaders/city.gdshaderinc"
varying vec4 v_c; varying float v_y;
uniform float near_fade = 4.0; uniform float near_y = 1.6;
void vertex() {
	v_c = COLOR; if (min(COLOR.r, min(COLOR.g, COLOR.b)) > 0.97 && INSTANCE_CUSTOM.r + INSTANCE_CUSTOM.g + INSTANCE_CUSTOM.b > 0.001) v_c.rgb = INSTANCE_CUSTOM.rgb; v_y = VERTEX.y; VERTEX += raise(MODEL_MATRIX, land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz)); v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD; v_depth = -(VIEW_MATRIX * vec4(v_wp, 1.0)).z;
}
void fragment() {
	// Leaves and posts right at the lens break up into dots instead of filling the view.
	if (PROJECTION_MATRIX[3][3] < 0.5 && v_y > near_y && v_depth < near_fade && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715)))) > v_depth / near_fade) discard;
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp), N = normalize(cross(dFdx(v_wp), dFdy(v_wp))); if (dot(N, V) < 0.0) N = -N;
	vec3 base = to_lin(v_c.rgb); float gl = 0.0;
	if (distance(v_c.rgb, vec3(0.133, 0.188, 0.290)) < 0.03) { base = mix(base, fx_sky, 0.25); gl = 0.5; }
	vec3 add = v_c.a < 0.3 ? base * (0.25 + 1.6 * ink_night) : vec3(0.0);
	FINISH(base, add, N, V, 0.25, gl, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
