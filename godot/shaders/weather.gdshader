shader_type spatial;
// Rain streaks and snowflakes wrapped around the camera, as in world.js.
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform bool rain = false;
uniform vec3 cam;
uniform float t;
uniform vec4 col : source_color;
float wrapc(float v, float c, float s) { return c + mod(mod(v - c, s) + s, s) - s / 2.0; }
void vertex() {
	vec3 s = VERTEX;
	vec3 p;
	if (rain) {
		p = vec3(wrapc(s.x, cam.x, 50.0), wrapc(s.y - t * 24.0, cam.y - 3.0, 24.0), wrapc(s.z, cam.z, 50.0));
		p += vec3(0.1, 0.8, 0.0) * UV.x;
		POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(p, 1.0);
	} else {
		p = vec3(wrapc(s.x + t * 2.4 + sin(t + s.x) * 0.6, cam.x, 50.0), wrapc(s.y - t * 2.6, cam.y - 3.0, 24.0), wrapc(s.z + t * 1.2, cam.z, 50.0));
		vec4 v = VIEW_MATRIX * vec4(p, 1.0);
		v.xy += (UV - 0.5) * 0.12 / abs(PROJECTION_MATRIX[1][1]);
		POSITION = PROJECTION_MATRIX * v;
	}
}
void fragment() { ALBEDO = col.rgb; ALPHA = col.a; }
