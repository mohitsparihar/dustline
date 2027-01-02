shader_type spatial;
render_mode ambient_light_disabled, specular_disabled, fog_disabled, cull_back;
// Every ordinary building is one unit box. Floors, windows, balconies, shutters, shop boards and curtain walls
// are drawn here from its real size, so a street of them costs one draw call.
// INSTANCE_CUSTOM: style / 8, two random numbers, floors / 32.  COLOR: wall colour.
#include "res://shaders/city.gdshaderinc"
varying vec3 v_l; varying flat vec3 v_sz; varying flat vec4 v_i; varying flat vec3 v_c; varying flat vec3 v_n; varying flat vec3 v_ln;
void vertex() {
	v_sz = vec3(length(MODEL_MATRIX[0].xyz), length(MODEL_MATRIX[1].xyz), length(MODEL_MATRIX[2].xyz));
	v_l = VERTEX * v_sz; v_ln = NORMAL; v_i = INSTANCE_CUSTOM; v_c = COLOR.rgb;
	// A roof stays level; the foot of the walls follows the ground.
	VERTEX.y += (VERTEX.y > 0.01 ? land(MODEL_MATRIX[3].xz) : land((MODEL_MATRIX * vec4(VERTEX, 1.0)).xz) - 0.25) / max(v_sz.y, 0.01);
	v_wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; v_cam = CAMERA_POSITION_WORLD; v_depth = -(VIEW_MATRIX * vec4(v_wp, 1.0)).z;
	v_n = normalize(mat3(MODEL_MATRIX) * (NORMAL / max(v_sz * v_sz, vec3(0.01))) );
}
vec3 glass(vec3 V, vec3 N, float h) {
	vec3 R = reflect(-V, N);
	vec3 e = mix(to_lin(ink_fog) * 0.75, fx_sky * 0.95, smoothstep(-0.05, 0.55, R.y + h * 0.18));
	float cl = texture(noise_tex, R.xz / (abs(R.y) + 0.35) * 0.35).r;
	e = mix(e, vec3(0.9), smoothstep(0.52, 0.6, cl) * 0.3 * step(0.0, R.y));
	return mix(to_lin(vec3(0.13, 0.19, 0.30)), e, 0.3 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 2.0)) * (1.0 - 0.85 * ink_night);
}
const vec3 BOARD[7] = { vec3(0.89, 0.27, 0.17), vec3(1.0, 0.77, 0.18), vec3(0.17, 0.55, 0.59), vec3(0.18, 0.56, 0.35), vec3(0.16, 0.26, 0.58), vec3(0.95, 0.94, 0.88), vec3(0.72, 0.2, 0.42) };
void fragment() {
	ALBEDO = vec3(1.0); ROUGHNESS = 1.0; SPECULAR = 0.0;
	vec3 V = normalize(v_cam - v_wp), N = normalize(v_n), base = to_lin(v_c), add = vec3(0.0);
	int st = int(v_i.x * 8.0 + 0.5); float r1 = v_i.y, r2 = v_i.z, floors = max(1.0, floor(v_i.w * 32.0 + 0.5)), gloss = 0.0;
	float near_k = 1.0 - smoothstep(60.0, 150.0, v_depth);
	vec3 ln = normalize(v_ln);
	if (ln.y > 0.5) {
		vec4 n = texture(noise_tex, v_wp.xz * 0.09);
		float e = min(v_sz.x * 0.5 - abs(v_l.x), v_sz.z * 0.5 - abs(v_l.z));
		base = mix(to_lin(vec3(0.66, 0.60, 0.54)), base, 0.3) * (0.78 + 0.35 * n.r) * (e < 0.35 ? 1.25 : 1.0);
	} else {
		bool fr = abs(ln.z) > 0.5; bool face = ln.z > 0.5;
		float W = fr ? v_sz.x : v_sz.z, u = (fr ? v_l.x * sign(ln.z) : -v_l.z * sign(ln.x)) + W * 0.5, v = v_l.y, H = v_sz.y;
		float par = st == 6 ? 0.0 : 0.9, fh = (H - par) / floors, fi = floor(v / fh), fv = v - fi * fh;
		float pu = fwidth(u) * 0.7, pv = fwidth(v) * 0.7;
		float id = hash2(vec2(r1 * 97.0, r2 * 53.0 + ln.x * 3.0 + ln.z * 7.0));
		float bays, bw, bi, bu;
		float want = st == 3 ? 1.6 : st == 2 ? 3.6 : st == 7 ? 2.6 : st == 4 ? 2.1 : st == 6 ? 5.0 : 3.0 + r1;
		bays = max(1.0, floor(W / want + 0.5)); bw = W / bays; bi = floor(u / bw); bu = u - bi * bw;
		float wh = hash2(vec2(bi + id * 31.0, fi + id * 17.0));
		float crisp = 1.0 - smoothstep(0.25, 0.9, max(pu * 2.0 / bw, pv * 2.0 / fh));
		bool roofband = v > H - par;
		float win = 0.0, lit_w = step(0.58, wh);
		// walls: patches of damp, a darker foot, a floor line
		vec4 n = texture(noise_tex, vec2(u * 0.07 + id * 5.0, v * 0.05 + (fr ? v_wp.x : v_wp.z) * 0.002));
		base *= 0.9 + 0.2 * n.r;
		base *= 1.0 - 0.28 * smoothstep(0.56, 0.72, texture(noise_tex, vec2(u * 0.23 + id, v * 0.022)).g) * smoothstep(H * 0.35, H, v) * (st == 3 ? 0.0 : 1.0);
		if (st == 3) {
			// curtain wall with a band at each floor and thin mullions
			vec3 g = glass(V, N, v / H); g *= 0.86 + 0.24 * wh * crisp + 0.12 * (1.0 - crisp);
			float fr_ = max(1.0 - smoothstep(0.06, 0.06 + pu, min(bu, bw - bu)), 1.0 - smoothstep(0.0, pv, abs(fv - 0.0) - 0.1));
			float sp = r1 > 0.5 ? smoothstep(pv, -pv, fv - 0.95) : 0.0;
			vec3 tint = r2 < 0.33 ? vec3(0.75, 0.95, 1.12) : r2 < 0.66 ? vec3(0.72, 1.06, 0.98) : vec3(1.02, 0.96, 0.92);
			vec3 wall = base;
			base = mix(g * tint, wall * 0.8, sp); base = mix(base, wall, fr_ * 0.75 * crisp);
			// a solid stair core on some faces
			if (r1 > 0.35 && abs(u / W - (0.2 + 0.6 * r2)) < 0.07) base = wall;
			if (roofband || v < 0.6) base = wall * 0.9;
			if (ink_night > 0.5 && sp < 0.5 && !roofband) add += vec3(1.0, 0.86, 0.6) * step(0.45, hash2(vec2(floor(bi / 3.0) + id * 31.0, fi))) * (0.35 + 0.4 * wh) * (1.0 - fr_);
			gloss = 0.3;
		} else if (st == 6) {
			base *= 0.86 + 0.2 * step(0.5, fract(u / 0.5)) * crisp + 0.1 * (1.0 - crisp);
			if (face && v < 4.2 && abs(fract(u / 9.0) - 0.5) < 0.24 && u > 2.0 && u < W - 2.0) base = to_lin(vec3(0.24, 0.30, 0.38)) * (0.8 + 0.25 * step(0.5, fract(v / 0.3)));
			else if (v > H * 0.68 && v < H * 0.82) win = 1.0;
			if (win > 0.5) base = glass(V, N, 0.5);
		} else {
			bool shop = face && (st == 1 || st == 4 || (st == 7 && r1 > 0.4)) && fi < 0.5;
			if (shop) {
				// shop units: a board above, an opening or a half-closed shutter below
				float sw = W / max(1.0, floor(W / 4.2 + 0.5)), si = floor(u / sw), su = u - si * sw, sh = hash2(vec2(si + id * 11.0, r1 * 41.0));
				vec3 bc = to_lin(BOARD[int(sh * 6.99)]), ic = to_lin(BOARD[int(fract(sh * 7.7) * 6.99)]);
				float top = fh - 0.95;
				if (fv > top) {
					base = bc;
					// lettering, suggested: blocks of differing width on a clean board
					float tx = su * 4.2, tw = hash2(vec2(floor(tx), sh * 91.0)), ty = (fv - top) / 0.95;
					float ins = smoothstep(0.35, 0.45, su) * smoothstep(0.35, 0.45, sw - su);
					base = mix(base, bc.r + bc.g > 1.2 ? to_lin(vec3(0.14, 0.13, 0.29)) : vec3(0.95), ins * step(0.3, ty) * step(ty, 0.72) * step(0.22, tw) * step(0.14, fract(tx)) * crisp * 0.9);
					if (ink_night > 0.5) add += base * 0.9;
				} else {
					float open = step(0.28, fract(sh * 3.3));
					float jamb = smoothstep(0.12, 0.16, min(su, sw - su));
					vec3 in_ = mix(to_lin(vec3(0.12, 0.11, 0.2)), ic * 0.5, step(0.45, hash2(vec2(floor(su * 2.2), floor(fv * 2.4)) + sh * 9.0)) * step(fv, top - 0.5));
					vec3 shut = to_lin(vec3(0.5, 0.56, 0.6)) * (0.75 + 0.35 * step(0.5, fract(fv / 0.22)));
					base = mix(base * 0.8, open > 0.5 ? in_ : shut, jamb);
					if (open > 0.5) add += vec3(1.0, 0.78, 0.45) * jamb * (0.06 + 0.5 * ink_night) * smoothstep(0.0, top, fv);
				}
				crisp = 1.0;
			} else if (!roofband) {
				float ww = st == 4 ? 0.9 : st == 7 ? 1.7 : 1.35, y0 = 0.95, y1 = min(fh - 0.55, 2.35);
				bool balc = (face || st == 2) && fi > 0.5 && (st == 2 ? mod(bi + floor(r1 * 2.0), 2.0) < 0.5 : hash1(bi * 3.1 + r2 * 77.0) > 0.45);
				if (balc) { ww = bw * 0.78; y0 = 0.15; }
				float inx = smoothstep(ww * 0.5 + pu, ww * 0.5 - pu, abs(bu - bw * 0.5)), iny = smoothstep(y0 - pv, y0 + pv, fv) * smoothstep(y1 + pv, y1 - pv, fv);
				win = inx * iny;
				float frm = smoothstep(ww * 0.5 + 0.14 + pu, ww * 0.5 + 0.14 - pu, abs(bu - bw * 0.5)) * smoothstep(y0 - 0.16 - pv, y0 - 0.16 + pv, fv) * smoothstep(y1 + 0.14 + pv, y1 + 0.14 - pv, fv);
				base = mix(base, min(base * 1.5 + 0.04, vec3(0.92)), (frm - win) * crisp);
				vec3 g = glass(V, N, v / H) * (0.7 + 0.5 * wh);
				if (balc) g = mix(base * 0.35, g, 0.45);
				// curtains, grilles and the shade under the lintel
				g = mix(g, to_lin(BOARD[int(wh * 6.99)]) * 0.5, step(0.72, fract(wh * 9.1)) * 0.6);
				if (!balc && (st == 0 || st == 4 || st == 1)) g = mix(g, vec3(0.75), step(0.86, fract((bu - bw * 0.5) / 0.34)) * 0.5 * near_k);
				g *= mix(0.55, 1.0, smoothstep(y1, y1 - 0.35, fv));
				base = mix(base, g, win * mix(0.55, 1.0, crisp));
				if (balc) {
					float rail = smoothstep(1.05 + pv, 1.05 - pv, fv) * smoothstep(0.0, pv, fv) * step(abs(bu - bw * 0.5), ww * 0.5 + 0.18);
					float bars = max(step(0.94, fv), step(0.55, fract(bu / 0.24)));
					vec3 rc = r2 > 0.5 ? to_lin(v_c) * 1.25 : to_lin(vec3(0.2, 0.2, 0.28));
					base = mix(base, rc, rail * (r2 > 0.5 ? 1.0 : mix(0.5, bars, near_k)));
				}
				if (ink_night > 0.5) add += mix(vec3(1.0, 0.75, 0.4), vec3(0.8, 0.9, 1.0), step(0.8, wh)) * win * lit_w * (0.45 + 0.4 * wh);
				// chajja: the concrete lip over each floor
				base = mix(base, to_lin(v_c) * 1.15, smoothstep(0.1 + pv, 0.1 - pv, abs(fv - fh + 0.06)) * 0.7 * crisp);
				// painted band on some flats
				if (st == 2 && r2 > 0.4 && mod(bi, 4.0) < 0.5 && win < 0.5) base *= vec3(0.86, 0.62, 0.5);
			}
			if (roofband) base = to_lin(v_c) * (v > H - 0.16 ? 1.25 : 0.95);
		}
		base *= 0.62 + 0.38 * smoothstep(0.0, 1.6, v);
		gloss = max(gloss, win * 0.25);
	}
	FINISH(base, add, N, V, 0.14, gloss, FRAGCOORD.xy)
}
void light() { DIFFUSE_LIGHT = tone(ATTENUATION); }
