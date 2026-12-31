// Port of Dustline's ink.js: hard-edged light, halftone in the half-tones,
// coloured ink in the shadows, paper grain, and headlights at night.
#include "res://shaders/common.gdshaderinc"

#ifdef CAR
uniform vec3 paint_a;
uniform vec3 paint_b;
#endif
#ifdef RECOLOR
uniform vec3 swap_from;
uniform vec3 swap_to;
#endif

varying vec3 v_wp;
varying float v_depth;
varying vec3 v_lit;
varying vec3 v_shade;
varying float v_edge;

void vertex() {
	v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_depth = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z;
#ifndef CAR
	NORMAL = vec3(0.0, 1.0, 0.0);
#endif
}

vec3 finish(vec3 o, vec3 base, float dotv, float gr, float f) {
	if (ink_night > 0.5) {
		vec2 d = v_wp.xz - ink_head.xz; float len = length(d); float a = dot(d / max(len, 0.01), ink_head_dir);
		float low = 1.0 - smoothstep(5.0, 14.0, abs(v_wp.y - ink_head.y));
		float beam = smoothstep(0.84, 0.96, a) * (1.0 - smoothstep(28.0, 85.0, len)) * smoothstep(1.2, 2.6, len) * low;
		float b2 = smoothstep(-0.05, 0.05, beam - mix(0.12, 0.5, dotv));
		float near = (1.0 - smoothstep(3.0, 9.0, len)) * low;
		o = mix(o, base * vec3(0.78, 0.8, 0.95), 0.6 * smoothstep(-0.05, 0.05, near - mix(0.2, 0.6, dotv)));
		o = mix(o, base * vec3(1.2, 1.1, 0.86), b2);
	}
	o *= gr;
	return f > 0.0 ? to_lin(mix(to_srgb(o), ink_fog, f)) : o;
}


void fragment() {
	ALBEDO = vec3(1.0);
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	vec3 n = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	NORMAL = dot(n, VERTEX) > 0.0 ? -n : n;
	vec3 base = to_lin(COLOR.rgb);
#ifdef CAR
	if (COLOR.a < 0.1) base = paint_a;
	else if (COLOR.a < 0.4) base = paint_a * 0.55;
	else if (COLOR.a < 0.7) base = paint_b;
#endif
#ifdef RECOLOR
	if (distance(COLOR.rgb, swap_from) < 0.01) base = swap_to;
#endif
	vec2 fc = vec2(FRAGCOORD.x, VIEWPORT_SIZE.y - FRAGCOORD.y);
	vec2 r = mat2(vec2(0.7071, -0.7071), vec2(0.7071, 0.7071)) * fc / ink_dot;
	float dotv = length(fract(r) - 0.5) * 1.35;
	v_edge = mix(0.16, 0.5, dotv);
	vec3 g3 = fract(vec3(floor(fc / 1.5).xyx) * 0.1031);
	g3 += dot(g3, g3.yzx + 33.33);
	float gr = 0.965 + 0.07 * fract((g3.x + g3.y) * g3.z);
	float f = smoothstep(ink_range.x, ink_range.y, v_depth);
	v_lit = finish(base * ink_tint, base, dotv, gr, f);
	v_shade = finish(mix(base * ink_col * 2.1, ink_col, 0.34), base, dotv, gr, f);
}

void light() {
	float lit = clamp(dot(NORMAL, LIGHT), 0.0, 1.0) * ATTENUATION;
	DIFFUSE_LIGHT = mix(v_shade, v_lit, smoothstep(-0.03, 0.03, lit - v_edge));
}
