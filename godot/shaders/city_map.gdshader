shader_type canvas_item;
// Roads on the city map. UV is the sideways direction of each line, so it keeps its printed width at any zoom.
uniform float zoom = 0.1;      // pixels per metre
uniform float width = 3.0;     // pixels
uniform float cap = 0.45;
uniform vec4 col : source_color = vec4(1.0);
varying float v_e;
void vertex() { VERTEX += UV * width * 0.5 / zoom; v_e = COLOR.r * 2.0 - 1.0; }
void fragment() { float a = smoothstep(1.0, 1.0 - 2.2 / max(width, 1.0), abs(v_e)); COLOR = vec4(col.rgb, col.a * a); }
