// Unlit colour or texture with Dustline's fog (signs, sea, outline, ghost).
#include "res://shaders/common.gdshaderinc"
uniform vec4 tint = vec4(1.0);   // sRGB
uniform sampler2D tex : filter_linear_mipmap, repeat_disable;
uniform bool use_tex = false;
uniform bool use_fog = true;
varying float v_depth;
void vertex() { v_depth = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z; }
void fragment() {
	vec4 c = tint;
	if (use_tex) c *= texture(tex, UV);
	float f = use_fog ? smoothstep(ink_range.x, ink_range.y, v_depth) : 0.0;
	ALBEDO = to_lin(mix(c.rgb, ink_fog, f));
#ifdef USE_ALPHA
	ALPHA = c.a;
#endif
}
