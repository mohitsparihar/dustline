shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_back;
// The dogs: rounded shading with the city's ink and halftone, and a pale rim so they stand out from the street.
#include "res://shaders/city.gdshaderinc"
varying vec4 v_c; varying vec3 v_n;
uniform vec3 coat = vec3(1.0);
uniform vec3 pale = vec3(1.0);
void vertex() {
	// Vertex colour is white for the coat and (1, 0, 1) for its pale parts; anything else is used as it is.
	v_c = COLOR; v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD; v_depth = -(VIEW_MATRIX * vec4(v_wp, 1.0)).z;
	v_n = mat3(MODEL_MATRIX) * NORMAL;
}
void fragment() {
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp), N = normalize(v_n), c = v_c.rgb;
	if (c.g < 0.1 && c.r > 0.9 && c.b > 0.9) c = pale; else if (min(c.r, min(c.g, c.b)) > 0.97) c = coat;
	vec3 base = to_lin(c);
	float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
	FINISH(base, mix(base, vec3(1.0), 0.4) * rim * 0.35 * (0.4 + 0.6 * N.y), N, V, 0.5, 0.0, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(max(ATTENUATION, 0.18)); }
