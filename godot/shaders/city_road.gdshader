shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_disabled;
// Streets. UV: metres across and along. UV2: metres since the last junction and until the next one.
// COLOR: half width / 25, lanes / 10, class / 10, 1 one-way + 2 median + 4 link, all over 16.
#include "res://shaders/city.gdshaderinc"
varying vec4 v_c;
void vertex() {
	v_c = COLOR;
	VERTEX += raise(MODEL_MATRIX, land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz)); v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_cam = CAMERA_POSITION_WORLD;
	vec4 v = VIEW_MATRIX * vec4(v_wp, 1.0);
	v_depth = -v.z;
	// Lift the surface toward the eye with distance, so layers a few centimetres apart never flicker.
	if (PROJECTION_MATRIX[3][3] < 0.5) v.xyz *= 1.0 - min(0.0025 + 0.0006 * (7.0 - COLOR.b * 10.0) * 0.3, 0.004);
	POSITION = PROJECTION_MATRIX * v;
}
void fragment() {
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp);
	float hw = v_c.r * 25.0, lanes = floor(v_c.g * 10.0 + 0.5), cls = floor(v_c.b * 10.0 + 0.5);
	int fl = int(v_c.a * 16.0 + 0.5);
	bool one = (fl & 1) == 1, disc = (fl & 8) == 8;
	float x = UV.x, s = UV.y, ax = abs(x);
	float near_k = 1.0 - smoothstep(25.0, 100.0, v_depth);
	float far_k = 1.0 - smoothstep(140.0, 320.0, v_depth);
	vec2 wuv = v_wp.xz;
	vec4 n1 = texture(noise_tex, wuv * 0.031);
	vec4 n2 = texture(noise_tex, wuv * 0.47);
	vec3 base = to_lin(cls < 4.5 ? vec3(0.372, 0.384, 0.43) : vec3(0.435, 0.43, 0.445));
	base *= 0.9 + 0.2 * n1.r + (n2.g - 0.5) * 0.2 * near_k;
	float crack = (1.0 - smoothstep(0.0, 0.05, texture(noise_tex, wuv * 0.09).b)) * smoothstep(0.5, 0.64, n1.g);
	base *= 1.0 - 0.35 * crack * near_k;
	float gloss = 0.05;
	if (!disc) {
		float px = max(fwidth(x), 0.004) * 0.75, ps = max(fwidth(s), 0.004) * 0.75;
		float lw = 2.0 * hw / max(lanes, 1.0);
		float lx = (x + hw) / lw;
		// worn wheel tracks and the odd repair
		float tr = 1.0 - smoothstep(0.1, 0.42, abs(abs(fract(lx) - 0.5) * lw - 0.78));
		base *= 1.0 - 0.1 * tr * (0.5 + 0.5 * n1.g);
		vec2 cell = vec2(floor(x / 2.6), floor(s / 8.0));
		float h = hash2(cell + floor(v_wp.xz / 200.0)); vec2 cf = fract(vec2(x / 2.6, s / 8.0));
		base *= 1.0 - 0.14 * step(cls < 4.5 ? 0.95 : 0.86, h) * step(0.1, cf.x) * step(cf.x, 0.85) * step(0.15, cf.y) * step(cf.y, 0.7);
		// dust gathers at the kerb
		base = mix(base, to_lin(vec3(0.72, 0.62, 0.48)), (1.0 - smoothstep(0.0, 0.35 + n1.g * 0.8, hw - ax)) * 0.55);
		float end = min(UV2.x, UV2.y), ink_ = 0.0; vec3 pc = vec3(0.9, 0.88, 0.8);
		float worn = 0.62 + 0.38 * smoothstep(0.25, 0.5, n2.g + n1.r * 0.3);
		if (cls < 4.5 && far_k > 0.0) {
			float open = smoothstep(4.2, 4.6, end);
			// lane lines
			float li = floor(lx + 0.5);
			float inner = step(0.5, li) * step(li, lanes - 0.5);
			float mid = (!one && abs(li - lanes * 0.5) < 0.1) ? 1.0 : 0.0;
			float dash = smoothstep(0.0, ps, fract(s / 9.0) * 9.0) * smoothstep(3.2 + ps, 3.2, fract(s / 9.0) * 9.0);
			float d = abs(fract(lx + 0.5) - 0.5) * lw;
			ink_ = max(ink_, inner * (1.0 - mid) * smoothstep(0.075 + px, 0.075 - px, d) * dash * open);
			if (mid > 0.5) {
				float two = lanes > 2.5 ? max(band(x, -0.14, 0.12, px), band(x, 0.14, 0.12, px)) : band(x, 0.0, 0.13, px) * dash;
				ink_ = max(ink_, two * open);
				pc = mix(pc, vec3(0.95, 0.62, 0.1), step(2.5, lanes) * two);
			}
			// edge lines
			float el = band(ax, hw - 0.32, 0.13, px) * open;
			if (el > ink_) { ink_ = el; if (x > 0.0 && (fl & 2) == 2) pc = vec3(0.95, 0.66, 0.12); }
			// zebra crossing and stop line where a bigger road meets others
			float zs = end;
			if (cls < 4.5 && zs > 0.3 && zs < 3.4) {
				float bars = smoothstep(0.5 - px, 0.5 + px, abs(fract(x / 1.0) - 0.5) * 2.0) * step(ax, hw - 0.5);
				ink_ = max(ink_, bars * smoothstep(0.35, 0.4, zs) * smoothstep(3.3, 3.25, zs));
			}
			ink_ = max(ink_, band(zs, 4.1, 0.32, ps) * step(ax, hw - 0.35));
			// arrows on the approach
			if (one && cls < 3.5) {
				float u = (fract(lx) - 0.5) * lw, w = fract(s / 64.0) * 64.0 - 30.0;
				float shaft = band(u, 0.0, 0.16, px) * step(0.0, w) * step(w, 2.6);
				float tip = smoothstep(px, -px, abs(u) - (4.0 - w) * 0.34) * step(2.6, w) * step(w, 4.0);
				ink_ = max(ink_, max(shaft, tip) * open);
			}
		}
		base = mix(base, to_lin(pc), ink_ * worn * far_k * 0.92);
	}
	if (fx_misc.y > 0.5) { float pud = smoothstep(0.5, 0.62, n1.r); base *= 0.72; gloss = 0.28 + 0.6 * pud; }
	vec3 N = normalize(cross(dFdx(v_wp), dFdy(v_wp))); if (N.y < 0.0) N = -N;
	FINISH(base, vec3(0.0), N, V, 0.15, gloss, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
