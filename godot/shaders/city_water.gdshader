shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled;
#include "res://shaders/city.gdshaderinc"
uniform vec3 col;
void vertex() { VERTEX += raise(MODEL_MATRIX, land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz)); v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD; vec4 v = VIEW_MATRIX * vec4(v_wp, 1.0); v_depth = -v.z; if (PROJECTION_MATRIX[3][3] < 0.5) v.xyz *= 0.9988; POSITION = PROJECTION_MATRIX * v; }
void fragment() {
	float t = fx_car_v.w;
	vec3 V = normalize(v_cam - v_wp);
	vec2 p = v_wp.xz;
	vec2 rp = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8)) * p;
	float a = texture(noise_tex, rp * vec2(0.02, 0.08) + vec2(t * 0.01, t * 0.02)).g;
	float b = texture(noise_tex, rp * vec2(0.035, 0.13) - vec2(t * 0.015, -t * 0.012)).g;
	float big = texture(noise_tex, p * 0.004 + t * 0.002).r;
	float w = a * 0.5 + b * 0.5;
	float fade = 1.0 - smoothstep(80.0, 500.0, v_depth);
	float fr = pow(1.0 - max(V.y, 0.0), 4.0);
	vec3 c = col * mix(1.0, mix(0.85, 1.12, smoothstep(0.42, 0.58, w)), fade) * (0.92 + 0.16 * big);
	c = mix(c, mix(to_lin(ink_fog), fx_sky, 0.5), fr * 0.55);
	float crest = smoothstep(0.66, 0.7, w) * fade;
	c = mix(c, mix(to_lin(ink_fog), vec3(1.0), 0.5), crest * 0.5);
	vec3 R = reflect(-V, normalize(vec3((a - 0.5) * 0.25, 1.0, (b - 0.5) * 0.25)));
	c += fx_sun * smoothstep(0.96, 0.99, dot(R, fx_sun_dir)) * 0.9;
	ALBEDO = atmos(c, v_wp, v_cam, v_depth);
}
