global uniform vec3 ink_col;    // linear
global uniform vec3 ink_tint;   // linear
global uniform vec3 ink_fog;    // sRGB
global uniform vec2 ink_range;
global uniform float ink_dot;
global uniform float ink_night;
global uniform vec3 ink_head;
global uniform vec2 ink_head_dir;

vec3 to_lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 to_srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
