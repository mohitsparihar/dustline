shader_type canvas_item;
// The folding map's paper: contour lines, river, grid and folds, as drawn by src/map.js.
uniform vec2 size = vec2(2500.0, 720.0);
uniform vec3 k0; uniform vec3 k1; uniform vec3 k2; uniform vec4 k3; uniform vec4 k4; uniform vec3 k5;

float h2(ivec2 p) {
	uint n = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
	n = (n ^ (n >> 13u)) * 1274126177u;
	return float(n ^ (n >> 16u)) / 4294967296.0;
}
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = p - i; vec2 u = f * f * (3.0 - 2.0 * f); ivec2 q = ivec2(i);
	float a = h2(q), b = h2(q + ivec2(1, 0)), c = h2(q + ivec2(0, 1)), d = h2(q + ivec2(1, 1));
	return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y;
}
float fbm(vec2 p) { return (noise(p) * 0.55 + noise(p * 2.1 + vec2(9.0, 0.0)) * 0.3 + noise(p * 4.3 + vec2(0.0, 5.0)) * 0.15) * 2.0 - 1.0; }

void fragment() {
	vec2 p = UV * size;
	float v = fbm(p * 0.0062 + vec2(3.0, 8.0));
	float fw = max(fwidth(v), 1e-5);
	vec3 c = k0;
	c = mix(c, k1, smoothstep(0.1 - fw * 0.5, 0.1 + fw * 0.5, v));
	c = mix(c, k2, smoothstep(0.32 - fw * 0.5, 0.32 + fw * 0.5, v));
	float k = floor(v / 0.08 + 0.5);
	if (k >= -8.0 && k <= 9.0) {
		bool major = mod(k + 8.0, 4.0) < 0.5;
		float w = major ? 1.4 : 0.8;
		float dist = abs(v - k * 0.08) / fw;
		vec4 lc = major ? k4 : k3;
		c = mix(c, lc.rgb, lc.a * clamp(w * 0.5 + 0.5 - dist, 0.0, 1.0));
	}
	// river
	float t = (p.x / size.x - 0.2) / 0.85;
	if (t > -0.01) {
		float tc = clamp(t, 0.0, 1.0);
		float ry = size.y * (1.02 - tc * 0.55) + sin(tc * 9.0) * size.y * 0.07;
		float slope = (-0.55 * size.y + cos(tc * 9.0) * 9.0 * size.y * 0.07) / (0.85 * size.x);
		float rd = t < 0.0 ? length(p - vec2(0.2 * size.x, ry)) : abs(p.y - ry) / sqrt(1.0 + slope * slope);
		c = mix(c, k5, clamp(3.0 - rd, 0.0, 1.0));
	}
	vec3 ink = vec3(0.137, 0.125, 0.29);
	vec2 g = abs(mod(p + 45.0, 90.0) - 45.0);
	c = mix(c, ink, 0.133 * clamp(1.0 - min(g.x, g.y), 0.0, 1.0));
	// folds
	float fx = UV.x * 8.0; float fi = floor(fx); float u = fx - fi;
	if (mod(fi, 2.0) < 0.5) {
		c = mix(c, ink, 0.18 * clamp(1.0 - u / 0.09, 0.0, 1.0) + 0.09 * clamp((u - 0.88) / 0.12, 0.0, 1.0));
	} else {
		c = mix(c, vec3(1.0), 0.44 * clamp(1.0 - u / 0.10, 0.0, 1.0));
		c = mix(c, ink, 0.14 * clamp((u - 0.90) / 0.10, 0.0, 1.0));
	}
	COLOR = vec4(c, 1.0);
}
