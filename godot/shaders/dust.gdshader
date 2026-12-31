shader_type spatial;
// Dustline's dust puffs: hard discs with a two-tone crescent.
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec3 c : source_color;
uniform vec3 k : source_color;
void vertex() {
	float s = length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2] * s, MODEL_MATRIX[3]);
}
void fragment() {
	vec2 p = UV - 0.5;
	if (length(p) > 0.5) discard;
	float s = step(0.34, length(p - vec2(-0.1, -0.12)));
	ALBEDO = mix(c, k, s);
	ALPHA = COLOR.a;
}
