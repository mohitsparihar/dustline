shader_type spatial;
// Additive glow for lamps, and (mode 1) a soft contact shadow under the car.
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, blend_add;
uniform vec4 col : source_color = vec4(1.0);
uniform float power = 1.0;
uniform bool billboard = true;
void vertex() {
	if (billboard) {
		float s = length(MODEL_MATRIX[0].xyz);
		MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2] * s, MODEL_MATRIX[3]);
		MODELVIEW_MATRIX[3].z += 0.3;
	}
}
void fragment() { float d = length(UV * 2.0 - 1.0); float a = pow(max(1.0 - d, 0.0), 2.2); ALBEDO = col.rgb * a * power; }
