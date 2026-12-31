shader_type spatial;
// Small CPU-driven bits: kicked-up leaves, sparks, gravel. INSTANCE_CUSTOM.x: 0 leaf, 1 spark, 2 chip.
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled;
#include "res://shaders/common.gdshaderinc"
varying float v_k;
void vertex() { v_k = INSTANCE_CUSTOM.x; }
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	if (v_k < 0.5 && abs(p.y) > 1.0 - p.x * p.x) discard;
	vec3 c = to_lin(COLOR.rgb);
	ALBEDO = (v_k > 0.5 && v_k < 1.5) ? c * 2.0 : c * mix(vec3(1.0), ink_tint, 0.8);
}
