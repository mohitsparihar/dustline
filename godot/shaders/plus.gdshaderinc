// Enhanced Dustline shading: the same coloured-ink shadows, with a softer three-step ramp,
// sky bounce, rim light, surface detail and atmospheric depth.
#include "res://shaders/plus_common.gdshaderinc"

#ifdef CAR
uniform vec3 paint_a;
uniform vec3 paint_b;
uniform float brake = 0.0;
uniform float lamps = 0.0;
#endif
#ifdef ROAD
uniform float half_w = 4.0;
uniform vec3 litter_a = vec3(0.5);
uniform vec3 litter_b = vec3(0.5);
uniform float litter = 0.0;
uniform float city = 0.0;
#endif
#ifdef TERRAIN
uniform float sandy = 0.0;
uniform float snowy = 0.0;
#endif
#ifdef FOLIAGE
uniform float sway = 0.3;
uniform float react = 0.0;
uniform float fade_far = 0.0;
#endif

varying vec3 v_wp;
varying vec3 v_wn;
varying float v_depth;
varying vec3 v_col;
varying float v_aux;
varying vec3 v_cam;
varying vec3 v_lp;

void vertex() {
	v_lp = VERTEX;
	v_col = COLOR.rgb;
	v_aux = COLOR.a;
	vec4 wp = MODEL_MATRIX * vec4(VERTEX, 1.0);
#ifdef FOLIAGE
	vec3 wp0 = wp.xyz;
	vec3 org = MODEL_MATRIX[3].xyz;
	float ph = org.x * 0.13 + org.z * 0.17;
	float t = fx_car_v.w;
	float s = COLOR.a;
	float gust = sin(t * 1.3 + ph) * 0.6 + sin(t * 2.3 + ph * 1.7) * 0.3 + 0.4;
	vec2 off = vec2(0.8, 0.6) * gust * s * sway * fx_misc.x;
	off += vec2(sin(t * 6.0 + wp.x * 2.0 + wp.y), cos(t * 5.0 + wp.z * 2.0)) * s * sway * 0.12 * fx_misc.x;
	wp.xz += off;
	if (react > 0.0) {
		vec3 d = org - fx_car.xyz;
		// The wake trails behind the car.
		vec3 back = d + fx_car_v.xyz * 0.12;
		float dist = min(length(d.xz), length(back.xz));
		float k = (1.0 - smoothstep(1.5, 7.0, dist)) * clamp(fx_car.w / 18.0, 0.0, 1.3) * (1.0 - smoothstep(2.0, 5.0, abs(d.y)));
		vec2 away = normalize(d.xz + 0.001);
		float wob = 0.75 + 0.35 * sin(t * 14.0 + ph * 9.0);
		wp.xz += (away * 0.5 + fx_car_v.xz * 0.012) * k * s * react * wob;
		wp.y -= 0.12 * k * s * react;
	}
	if (fade_far > 0.0) {
		float fd = 1.0 - smoothstep(fade_far * 0.7, fade_far, distance(org, CAMERA_POSITION_WORLD));
		wp.xyz = mix(org, wp.xyz, fd);
	}
	float var_ = fract(sin(dot(floor(org.xz * 3.0), vec2(12.9898, 78.233))) * 43758.5453);
	v_col *= 0.92 + 0.16 * var_;
	v_wn = normalize(mat3(MODEL_MATRIX) * NORMAL);
	VERTEX += inverse(mat3(MODEL_MATRIX)) * (wp.xyz - wp0);
#else
	v_wn = normalize(mat3(MODEL_MATRIX) * NORMAL);
#ifndef CAR
	NORMAL = vec3(0.0, 1.0, 0.0);
#endif
#endif
	v_wp = wp.xyz;
	v_cam = CAMERA_POSITION_WORLD;
	v_depth = -(VIEW_MATRIX * wp).z;
}

varying vec3 o_lit;
varying vec3 o_shade;
varying float o_ndl;
varying float o_soft;
varying float o_dot;

void fragment() {
	ALBEDO = vec3(1.0);
	ROUGHNESS = 1.0;
	SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp);
#if defined(FOLIAGE)
	vec3 N = normalize(v_wn);
#else
	vec3 N = normalize(cross(dFdx(v_wp), dFdy(v_wp)));
	if (dot(N, V) < 0.0) N = -N;
#endif
	vec3 base = to_lin(v_col);
	vec3 add = vec3(0.0);
	float soft = 0.07;
	float wrapl = 0.0;
	float gloss = 0.0;
	float near_k = 1.0 - smoothstep(25.0, 90.0, v_depth);
	vec3 L = fx_sun_dir;

#ifdef TERRAIN
	{
		float steep = 1.0 - smoothstep(0.55, 0.8, N.y);
		vec2 uv = steep > 0.5 ? vec2(v_wp.x + v_wp.z, v_wp.y * 1.6) : v_wp.xz;
		vec4 n1 = texture(noise_tex, uv * 0.021);
		vec4 n2 = texture(noise_tex, uv * 0.19);
		float big = smoothstep(0.35, 0.65, n1.r);
		base *= mix(0.9, 1.08, big);
		base = mix(base, base * vec3(1.08, 1.04, 0.9), smoothstep(0.5, 0.7, n1.g) * 0.6);
		// brushy dabs up close
		float dab = smoothstep(0.55, 0.62, n2.g) * 0.5 + smoothstep(0.3, 0.36, n2.r) * 0.5;
		base *= 1.0 + (dab - 0.5) * 0.1 * near_k;
		// strata and cracks on rock faces
		float strata = smoothstep(0.4, 0.6, fract(v_wp.y * 0.35 + n1.r * 2.5));
		float crack = 1.0 - smoothstep(0.0, 0.12, texture(noise_tex, uv * 0.06).b);
		base *= mix(1.0, (0.88 + 0.16 * strata) * (1.0 - 0.22 * crack * near_k), steep * (1.0 - sandy));
		if (sandy > 0.0) {
			float rip = sin((v_wp.x * 0.8 + v_wp.z * 0.6) * 3.2 + n1.r * 14.0);
			base *= 1.0 + smoothstep(0.3, 0.8, rip) * 0.09 * near_k * sandy;
		}
		if (snowy > 0.0 && v_col.b > 0.85) {
			float sp = step(0.93, texture(noise_tex, v_wp.xz * 0.9).a) * step(0.5, fract(dot(V, vec3(7.0, 3.0, 5.0))));
			add += vec3(0.25) * sp * near_k;
		}
		wrapl = 0.1;
	}
#endif

#ifdef ROAD
	{
		int k = int(v_aux * 255.0 / 16.0 + 0.5);
		float x = UV.x; float s = UV.y; float ax = abs(x); float e = half_w - ax;
		vec4 n1 = texture(noise_tex, vec2(x, s) * 0.07);
		vec4 n2 = texture(noise_tex, vec2(x, s) * 0.55);
		float lane = abs(ax - half_w * 0.5);
		float track_ = 1.0 - smoothstep(0.15, 0.55, abs(lane - 0.8));
		float grain = (n2.g - 0.5) * 0.22 * near_k;
		if (k == 0) {
			base *= 0.9 + 0.2 * n1.r + grain;
			float peb = smoothstep(0.2, 0.5, n2.b) * step(0.6, n2.a);
			base *= 1.0 - 0.12 * peb * near_k;
		} else if (k <= 3) {
			base *= 0.93 + 0.12 * n1.r + grain * 0.8;
			// polished wheel tracks and an oily centre
			base *= 1.0 - 0.13 * track_ * (0.6 + 0.4 * n1.g);
			// repair patches
			vec2 cell = floor(vec2(x / 2.2, s / 7.0));
			float h = fract(sin(dot(cell, vec2(12.99, 78.23))) * 437.55);
			vec2 cf = fract(vec2(x / 2.2, s / 7.0));
			float patch_ = step(k == 3 ? 0.75 : 0.95, h) * step(0.1, cf.x) * step(cf.x, 0.85) * step(0.15, cf.y) * step(cf.y, 0.7);
			base *= 1.0 - 0.08 * patch_;
			// cracks
			float cr = (1.0 - smoothstep(0.0, 0.05, texture(noise_tex, vec2(x, s) * 0.11).b)) * smoothstep(k == 3 ? 0.35 : 0.62, k == 3 ? 0.5 : 0.72, n1.r);
			base *= 1.0 - 0.4 * cr * near_k;
			// grit along the edge
			base = mix(base, base * vec3(1.25, 1.15, 1.0), (1.0 - smoothstep(0.0, 0.5 + n1.g * 0.6, e)) * 0.6);
			if (city > 0.5) {
				// extra lane dashes on wide city roads
				float dl = (1.0 - smoothstep(0.06, 0.1, abs(ax - half_w * 0.5))) * step(0.5, fract(s / 9.0)) * step(5.5, half_w);
				base = mix(base, vec3(0.8), dl * 0.75 * (0.6 + 0.4 * n2.g));
			}
			if (k == 2) {
				float pud = smoothstep(0.6, 0.7, n1.r + track_ * 0.08 + (1.0 - smoothstep(0.0, 1.2, e)) * 0.1);
				base *= 0.75;
				gloss = 0.3 + 0.35 * pud;
			} else gloss = 0.06 * track_;
		} else if (k <= 7) {
			float streak = texture(noise_tex, vec2(x * 0.9, s * 0.03)).g;
			base *= 0.9 + 0.2 * streak + grain;
			base *= 1.0 - 0.1 * track_;
			if (k == 4) {
				float peb = smoothstep(0.15, 0.6, n2.b);
				base *= mix(1.0, 0.82 + 0.3 * peb * (0.5 + n2.a), near_k);
			} else if (k == 5) {
				float pud = smoothstep(0.5, 0.56, n1.r + track_ * 0.12);
				base *= 0.85; gloss = 0.25 + 0.75 * pud;
			} else if (k == 6) {
				base *= 1.0 + 0.07 * smoothstep(0.2, 0.9, sin(s * 5.0 + n1.r * 10.0 + x)) * near_k;
			} else {
				float sp = step(0.95, n2.a) * step(0.6, fract(dot(V, vec3(9.0, 4.0, 6.0))));
				add += vec3(0.3) * sp * near_k;
				base = mix(base, base * vec3(0.85, 0.92, 1.05), track_);
			}
			if (fx_misc.y > 0.5 && k != 5) { base *= 0.85; gloss = 0.5 * smoothstep(0.55, 0.62, n1.r); }
		} else if (k == 8) {
			float cr = 1.0 - smoothstep(0.0, 0.06, texture(noise_tex, vec2(x, s) * 0.15).b);
			base = mix(base, vec3(0.9, 0.97, 1.0), cr * 0.5);
			gloss = 0.7;
		} else if (k == 9) {
			base *= 0.82 + 0.18 * smoothstep(0.3, 0.5, n2.g + n1.r * 0.3);
			if (ink_night > 0.5) add += base * 0.25;
		} else if (k == 10) {
			base *= 0.85 + 0.15 * step(0.04, fract(s * 0.5));
		}
		if (litter > 0.0 && k != 10) {
			vec2 g = vec2(x, s) * 3.2;
			vec2 id = floor(g);
			float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 4375.85);
			float h2 = fract(h * 57.31);
			float zone = ((1.0 - smoothstep(-0.2, 0.6 + litter * 1.6, e)) * 0.55 + 0.03) * litter * (0.4 + n1.r * 1.2);
			vec2 q = fract(g) - 0.5 - (vec2(h2, fract(h * 13.7)) - 0.5) * 0.4;
			float an = h * 40.0;
			q = mat2(vec2(cos(an), sin(an)), vec2(-sin(an), cos(an))) * q;
			float m = step(h, zone) * step(abs(q.y) * 1.8 + abs(q.x), 0.26) * near_k;
			base = mix(base, mix(litter_a, litter_b, h2) * 0.85, m);
		}
		wrapl = 0.15;
	}
#endif

#ifdef FOLIAGE
	wrapl = 0.6;
	soft = 0.14;
	// light through leaves when looking toward the sun
	float thru = pow(max(dot(-V, L), 0.0), 3.0) * v_aux;
	add += base * fx_sun * thru * 0.35 * (1.0 - ink_night);
#endif
#ifdef ROCK
	{
		vec4 n2 = texture(noise_tex, (v_wp.xz + v_wp.y) * 0.4);
		base *= 0.9 + 0.2 * n2.g;
		soft = 0.1;
	}
#endif
#ifdef FALLS
	if (v_col.r > 0.75) {
		float f = texture(noise_tex, vec2((v_lp.x) * 0.8, v_lp.y * 0.08 + fx_car_v.w * 0.9)).g;
		base = mix(base * vec3(0.7, 0.85, 0.95), vec3(1.0), smoothstep(0.4, 0.6, f));
		add += base * 0.3;
	}
#endif

	float ndl;
#ifdef CAR
	{
		float paint = 0.0;
		vec3 c = v_col;
		if (v_aux < 0.1) { base = paint_a; paint = 1.0; }
		else if (v_aux < 0.4) { base = paint_a * 0.55; paint = 0.5; }
		else if (v_aux < 0.7) { base = paint_b; paint = 1.0; }
		vec3 Ns = normalize(v_wn); if (dot(Ns, V) < 0.0) Ns = -Ns;
		N = normalize(mix(N, Ns, 0.35));
		bool glass = distance(c, vec3(0.133, 0.188, 0.290)) < 0.02;
		bool lamp = distance(c, vec3(1.0, 0.949, 0.722)) < 0.02;
		bool tail = distance(c, vec3(1.0, 0.231, 0.188)) < 0.02;
		vec3 R = reflect(-V, N);
		float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
		vec3 env = mix(to_lin(ink_fog) * 0.5, fx_sky * 1.2, smoothstep(-0.05, 0.4, R.y));
		env = mix(env * 0.35, env, smoothstep(-0.2, 0.02, R.y));
		float horizon = smoothstep(0.0, 0.04, R.y) * (1.0 - smoothstep(0.08, 0.2, R.y));
		float spec = smoothstep(0.93, 0.97, dot(R, L));
		float dim = 1.0 - 0.7 * ink_night;
		if (glass) {
			float stripe = step(0.72, fract((v_lp.z + v_lp.x * 0.5) * 0.7 + v_lp.y * 1.3 + R.x * 0.3));
			base = mix(base, env, 0.12 + 0.35 * fr);
			add += (env * 0.15 * stripe + fx_sun * spec * 0.8) * dim;
		} else if (lamp) {
			add += vec3(1.0, 0.9, 0.6) * (0.25 + lamps * 1.5);
		} else if (tail) {
			add += vec3(1.0, 0.08, 0.04) * (0.15 + lamps * 0.6 + brake * 1.6);
		} else {
			add += (env * (0.02 + 0.16 * fr) + vec3(0.04) * horizon + fx_sun * spec * 0.35) * paint * dim;
		}
		// darker toward the sills
		base *= mix(0.72, 1.0, smoothstep(0.1, 0.6, v_lp.y));
		wrapl = 0.5; soft = 0.1;
	}
#endif

	ndl = dot(N, L);
	if (gloss > 0.0) {
		vec3 R = reflect(-V, normalize(N + vec3(0.0, 0.0, 0.0)));
		float fr = 0.15 + 0.85 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
		vec3 env = mix(to_lin(ink_fog), fx_sky, smoothstep(0.0, 0.5, R.y));
		base = mix(base, env * 0.8, clamp(fr * gloss, 0.0, 0.55));
		add += fx_sun * pow(max(dot(R, L), 0.0), 60.0) * gloss * 0.8 * (1.0 - ink_night);
	}

	// Three tones: ink shadow, a half tone, and full light.
	vec3 shade = mix(base * ink_col * 2.1, ink_col, 0.3);
	shade += base * fx_sky * (0.05 + 0.06 * N.y) * (1.0 - ink_night * 0.7);
	vec3 lit = base * ink_tint * (0.9 + 0.22 * clamp(ndl, 0.0, 1.0));
	float rim = pow(1.0 - max(dot(N, V), 0.0), 4.0) * clamp(ndl + 0.3, 0.0, 1.0);
#if defined(FOLIAGE) || defined(CAR) || defined(ROCK)
	lit += fx_sun * base * rim * 0.5;
#endif
	if (ink_night > 0.5) { lit = headlight(lit, base, v_wp, 0.0); shade = headlight(shade, base, v_wp, 0.0); }
	o_lit = atmos(lit + add, v_wp, v_cam, v_depth);
	o_shade = atmos(shade + add * 0.8, v_wp, v_cam, v_depth);
	o_ndl = ndl + wrapl * 0.5;
	o_soft = soft;
	vec2 fc = FRAGCOORD.xy;
	vec2 r = mat2(vec2(0.7071, -0.7071), vec2(0.7071, 0.7071)) * fc / ink_dot;
	o_dot = (length(fract(r) - 0.5) * 1.35 - 0.45) * 0.12;
}

void light() {
	float sh = smoothstep(0.15, 0.85, ATTENUATION);
	float l = o_ndl + o_dot;
	float a = smoothstep(0.08 - o_soft, 0.08 + o_soft, l);
	float b = smoothstep(0.36 - o_soft * 1.5, 0.36 + o_soft * 1.5, l);
	float t = (a * 0.55 + b * 0.45) * sh;
	DIFFUSE_LIGHT = mix(o_shade, o_lit, t);
}
