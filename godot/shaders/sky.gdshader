shader_type sky;
// Dustline's banded sky and sun (or moon and stars), mixed in linear light.
render_mode disable_fog;
uniform vec3 top;
uniform vec3 low;
uniform vec3 sun;
uniform vec3 sun_dir;
uniform float night;

vec3 to_srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }

void sky() {
	vec3 n = normalize(EYEDIR);
	float h = floor(clamp(n.y * 3.2, 0.0, 1.0) * 6.0) / 6.0;
	vec3 c = mix(low, top, h);
	float q = dot(n, sun_dir);
	if (night > 0.5) {
		vec2 g = vec2(atan(n.z, n.x) * 60.0, n.y * 60.0);
		vec2 id = floor(g);
		float r = fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453);
		c = mix(c, sun, step(0.975, r) * step(length(fract(g) - 0.5), 0.16) * step(0.08, n.y) * 0.8);
		c = mix(c, mix(c, sun, 0.18), step(0.985, q));
		c = mix(c, sun, step(0.9985, q));
	} else {
		c = mix(c, mix(c, sun, 0.4), step(0.97, q));
		c = mix(c, sun, step(0.988, q));
	}
	COLOR = to_srgb(c);
}
