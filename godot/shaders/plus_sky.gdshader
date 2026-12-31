shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, fog_disabled, shadows_disabled;
varying vec3 v_d;
uniform vec3 top;
uniform vec3 low;
uniform vec3 sun;
uniform vec3 sun_dir;
uniform float night;
uniform float cover = 0.5;
uniform float t;
uniform sampler2D noise_tex : filter_linear_mipmap, repeat_enable;
void vertex() { v_d = VERTEX; POSITION = PROJECTION_MATRIX * vec4(mat3(VIEW_MATRIX) * VERTEX * 60.0, 1.0); }
float cl(vec2 p) { return texture(noise_tex, p).r * 0.62 + texture(noise_tex, p * 2.7 + 0.37).r * 0.26 + texture(noise_tex, p * 1.3).g * 0.12; }
void fragment() {
	vec3 n = normalize(v_d);
	float h = clamp(n.y * 2.6, 0.0, 1.0);
	h = 1.0 - (1.0 - h) * (1.0 - h);
	// keep a hint of the printed bands
	float hb = mix(h, floor(h * 7.0) / 7.0, 0.35);
	vec3 c = mix(low, top, hb);
	float q = dot(n, sun_dir);
	if (night > 0.5) {
		vec2 g = vec2(atan(n.z, n.x) * 60.0, n.y * 60.0);
		vec2 id = floor(g);
		float r = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
		float tw = 0.6 + 0.4 * sin(t * 2.0 + r * 90.0);
		c = mix(c, sun, step(0.97, r) * (1.0 - smoothstep(0.08, 0.2, length(fract(g) - 0.5))) * step(0.08, n.y) * tw);
		c += sun * pow(max(q, 0.0), 60.0) * 0.12;
		c = mix(c, sun, smoothstep(0.9983, 0.9986, q));
	} else {
		c += sun * (pow(max(q, 0.0), 8.0) * 0.18 + pow(max(q, 0.0), 64.0) * 0.3);
		c = mix(c, sun * 1.3, smoothstep(0.9985, 0.9988, q));
	}
	if (n.y > 0.0) {
		vec2 p = n.xz / (n.y + 0.3) * 0.2 + vec2(t * 0.004, t * 0.0015);
		float d = cl(p);
		float th = mix(0.74, 0.42, cover);
		float a = smoothstep(th, th + 0.05, d) * smoothstep(0.02, 0.15, n.y);
		float d2 = cl(p + n.xz * -0.02);
		float litc = smoothstep(-0.03, 0.04, d - d2 + 0.015);
		vec3 dark = mix(low, top, 0.45) * 0.85;
		vec3 bright = mix(vec3(1.0), sun, 0.5) * mix(vec3(1.0), low * 1.3, 0.3);
		if (night > 0.5) { bright = low * 1.6; dark = top * 1.3; }
		vec3 cc = mix(dark, bright, litc * 0.75 + 0.25 * smoothstep(th + 0.15, th, d));
		c = mix(c, cc, a * 0.92);
	}
	ALBEDO = c;
}
