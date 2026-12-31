shader_type canvas_item;
// Speed streaks at the edges of the view and a gentle vignette.
uniform float speed = 0.0;
uniform float t = 0.0;
uniform float aspect = 1.78;
void fragment() {
	vec2 p = (UV - 0.5) * vec2(aspect, 1.0);
	float r = length(p);
	float vig = smoothstep(0.55, 1.25, r) * 0.28;
	float a = atan(p.y, p.x) * 40.0;
	float id = floor(a);
	float h = fract(sin(id * 91.7) * 4375.85);
	float ph = fract(t * (1.5 + h) + h * 7.0);
	float line = step(0.8, h) * (1.0 - smoothstep(0.0, 0.18, abs(fract(a) - 0.5)));
	float seg = smoothstep(0.0, 0.1, ph) * (1.0 - smoothstep(0.2, 0.45, abs(r - 0.6 - ph * 0.6)));
	float s = line * seg * speed * smoothstep(0.65, 1.0, r) * 0.22;
	vec3 c = mix(vec3(0.08, 0.06, 0.16), vec3(1.0), s / max(s + vig, 0.001));
	COLOR = vec4(c, max(vig, s));
}
