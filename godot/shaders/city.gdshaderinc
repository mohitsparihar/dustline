// Shared by the city's own surfaces: the same coloured-ink shadows, three tones and halftone edge as the
// enhanced stages (plus.gdshaderinc), with paint, windows and kerbs worked out in the shader so the
// geometry can stay light enough to stream.
#include "res://shaders/plus_common.gdshaderinc"

// The ground's own rise and fall. Everything in the city is laid out on a flat plan, and lifted here as it is drawn.
uniform highp sampler2D hill : filter_nearest, repeat_disable;
uniform highp vec4 hill_box = vec4(0.0, 0.0, 1.0, 0.0); // corner x and z, points per metre, how much to lift
highp float land(highp vec2 p) {
	highp vec2 q = (p - hill_box.xy) * hill_box.z - 0.5; highp vec2 f = fract(q); ivec2 i = ivec2(floor(q)), m = textureSize(hill, 0) - 1;
	highp float a = texelFetch(hill, clamp(i, ivec2(0), m), 0).r, b = texelFetch(hill, clamp(i + ivec2(1, 0), ivec2(0), m), 0).r;
	highp float c = texelFetch(hill, clamp(i + ivec2(0, 1), ivec2(0), m), 0).r, d = texelFetch(hill, clamp(i + ivec2(1, 1), ivec2(0), m), 0).r;
	return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * hill_box.w;
}
// Straight up by h, in the space of a shape that may be turned or stretched.
vec3 raise(mat4 m, float h) { return vec3(m[0].y / dot(m[0].xyz, m[0].xyz), m[1].y / dot(m[1].xyz, m[1].xyz), m[2].y / dot(m[2].xyz, m[2].xyz)) * h; }

varying vec3 v_wp;
varying vec3 v_cam;
varying float v_depth;
varying vec3 o_lit;
varying vec3 o_shade;
varying float o_ndl;
varying float o_dot;

float hash1(float n) { return fract(sin(n * 91.345) * 47453.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// A filled band of width w around c, softened by the size of a pixel.
float band(float x, float c, float w, float px) { return smoothstep(w * 0.5 + px, w * 0.5 - px, abs(x - c)); }

struct Fin { vec3 lit; vec3 shade; float ndl; float dots; };
// Varyings can only be written from fragment() itself, so each shader ends with FINISH(...).
#define FINISH(A_, B_, C_, D_, E_, F_, G_) { Fin f_ = finish(A_, B_, C_, D_, E_, F_, G_); o_lit = f_.lit; o_shade = f_.shade; o_ndl = f_.ndl; o_dot = f_.dots; }
Fin finish(vec3 base, vec3 add, vec3 N, vec3 V, float wrap, float gloss, vec2 fc) {
	vec3 L = fx_sun_dir;
	float ndl = dot(N, L);
	float day = 1.0 - ink_night;
	if (gloss > 0.0) {
		vec3 R = reflect(-V, N);
		float fr = 0.12 + 0.88 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
		vec3 env = mix(to_lin(ink_fog), fx_sky, smoothstep(0.0, 0.5, R.y));
		base = mix(base, env * 0.85, clamp(fr * gloss, 0.0, 0.7));
		add += fx_sun * pow(max(dot(R, L), 0.0), 50.0) * gloss * 0.8 * day;
	}
	vec3 shade = mix(base * (ink_col * 2.3 + 0.13), ink_col, 0.16);
	shade += base * fx_sky * (0.12 + 0.1 * N.y) * (1.0 - ink_night * 0.7);
	vec3 lit = base * ink_tint * (0.9 + 0.22 * clamp(ndl, 0.0, 1.0));
	if (ink_night > 0.5) { lit = headlight(lit * 0.55, base, v_wp, 0.0); shade = headlight(shade, base, v_wp, 0.0); }
	Fin q_;
	q_.lit = atmos(lit + add, v_wp, v_cam, v_depth);
	q_.shade = atmos(shade + add * 0.9, v_wp, v_cam, v_depth);
	q_.ndl = ndl + wrap * 0.5;
	vec2 r = mat2(vec2(0.7071, -0.7071), vec2(0.7071, 0.7071)) * fc / ink_dot;
	q_.dots = (length(fract(r) - 0.5) * 1.35 - 0.45) * 0.12;
	return q_;
}
vec3 tone(float atten) {
	float sh = smoothstep(0.15, 0.85, atten);
	float l = o_ndl + o_dot;
	float a = smoothstep(0.0, 0.15, l);
	float b = smoothstep(0.26, 0.46, l);
	return mix(o_shade, o_lit, (a * 0.55 + b * 0.45) * sh);
}
