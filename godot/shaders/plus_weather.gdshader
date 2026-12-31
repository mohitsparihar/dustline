shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform bool rain = false;
uniform vec3 cam;
uniform vec3 vel;
uniform float t;
uniform vec4 col : source_color;
float wrapc(float v, float c, float s) { return c + mod(mod(v - c, s) + s, s) - s / 2.0; }
varying float v_a;
void vertex() {
	vec3 s = VERTEX;
	float r = fract(s.x * 7.31 + s.z * 3.17);
	vec3 p;
	if (rain) {
		p = vec3(wrapc(s.x + t * 1.5, cam.x, 40.0), wrapc(s.y - t * 22.0, cam.y, 20.0), wrapc(s.z, cam.z, 40.0));
		vec3 dir = vec3(1.5, -22.0, 0.0) - vel * 0.5;
		vec3 tail = p - normalize(dir) * (0.6 + length(vel) * 0.015);
		vec3 side = normalize(cross(dir, p - cam)) * 0.018;
		vec3 w = mix(p, tail, UV.y) + side * (UV.x * 2.0 - 1.0);
		v_a = (1.0 - UV.y) * smoothstep(1.0, 4.0, distance(p, cam));
		POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(w, 1.0);
	} else {
		float sp = 1.6 + r * 1.6;
		p = vec3(wrapc(s.x + t * 1.8 + sin(t + s.x) * 0.7, cam.x, 40.0), wrapc(s.y - t * sp, cam.y, 20.0), wrapc(s.z + t * 0.8 + cos(t * 0.8 + s.z) * 0.5, cam.z, 40.0));
		vec4 v = VIEW_MATRIX * vec4(p, 1.0);
		v.xy += (UV - 0.5) * (0.05 + r * 0.07);
		v_a = smoothstep(0.8, 3.0, -v.z);
		POSITION = PROJECTION_MATRIX * v;
	}
}
void fragment() {
	float a = rain ? 1.0 : 1.0 - smoothstep(0.2, 0.5, length(UV - 0.5));
	ALBEDO = col.rgb; ALPHA = col.a * a * v_a;
}
