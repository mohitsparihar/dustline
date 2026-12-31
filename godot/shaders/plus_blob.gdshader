shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec4 col : source_color = vec4(0.05, 0.05, 0.1, 0.5);
void fragment() { vec2 p = abs(UV * 2.0 - 1.0); float d = length(max(p - vec2(0.45, 0.55), 0.0) / vec2(0.55, 0.45)); ALBEDO = col.rgb; ALPHA = col.a * (1.0 - smoothstep(0.0, 1.0, d)); }
