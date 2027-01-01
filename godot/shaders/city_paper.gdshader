shader_type canvas_item;
// Printed areas on the map: flat ink with a halftone that keeps its size at any zoom.
uniform vec4 col : source_color = vec4(1.0);
uniform vec4 dots : source_color = vec4(1.0);
uniform float amount = 0.3;
void fragment() {
	vec2 r = mat2(vec2(0.7071, -0.7071), vec2(0.7071, 0.7071)) * FRAGCOORD.xy / 6.0;
	COLOR = vec4(mix(col.rgb, dots.rgb, dots.a * smoothstep(amount + 0.1, amount - 0.1, length(fract(r) - 0.5))), col.a);
}
