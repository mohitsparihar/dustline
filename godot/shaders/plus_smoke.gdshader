shader_type spatial;
// Billowing, soft-edged but still graphic puffs. COLOR.rgb tint, COLOR.a opacity, INSTANCE_CUSTOM.x seed.
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
#include "res://shaders/plus_common.gdshaderinc"
varying float v_seed; varying float v_depth;
void vertex() {
	float s = length(MODEL_MATRIX[0].xyz);
	v_seed = INSTANCE_CUSTOM.x;
	float a = v_seed * 6.28 + INSTANCE_CUSTOM.y;
	vec2 q = mat2(vec2(cos(a), sin(a)), vec2(-sin(a), cos(a))) * VERTEX.xy;
	vec4 c = VIEW_MATRIX * MODEL_MATRIX[3];
	v_depth = -c.z;
	POSITION = PROJECTION_MATRIX * vec4(c.xyz + vec3(q * s, 0.0), 1.0);
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float n = texture(noise_tex, UV * 0.35 + v_seed * 7.3).r;
	float d = length(p) + (n - 0.5) * 0.7;
	float a = 1.0 - smoothstep(0.45, 0.95, d);
	float tone = smoothstep(0.35, 0.6, n - p.y * 0.25);
	vec3 c = to_lin(COLOR.rgb);
	// A darker rim keeps sand and snow puffs readable on ground of the same colour.
	c = mix(c * mix(vec3(0.74), ink_col * 2.2 + 0.4, 0.35), c * 1.06, tone);
	c *= mix(vec3(1.0), ink_tint, 0.45);
	ALBEDO = c;
	ALPHA = a * COLOR.a * smoothstep(1.0, 4.0, v_depth);
}
