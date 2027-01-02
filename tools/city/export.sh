#!/bin/sh
# Exports the Bengaluru free roam as its own web page, without touching Dustline's export or web/.
#   tools/city/export.sh [output folder]      (default godot/build/namma)
# It works on a copy of the project with a different first scene, so export_presets.cfg and project.godot stay as they are.
set -e
cd "$(dirname "$0")/../.."
OUT="${1:-godot/build/namma}"; mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/p"
# The rally stages and their cached imports are not needed in the city.
tar -C godot --exclude=./build --exclude=./tests --exclude=./tools --exclude=./assets/stages --exclude=./.godot/exported --exclude=./.godot/editor -cf - . | tar -C "$TMP/p" -xf -
cd "$TMP/p"
sed -i 's#^run/main_scene=.*#run/main_scene="res://bengaluru.tscn"#; s#^config/name=.*#config/name="Namma Bengaluru"#' project.godot
# The same loading page, with the city's name on it.
sed -i 's#<div id="status-title">Dustline</div>#<div id="status-title">Namma Bengaluru</div>#; s#REAL INDIAN ROADS#THE WHOLE CITY, ON PAWS OR WHEELS#; s#starting Dustline#starting the city#' web/shell.html
cat > export_presets.cfg <<'P'
[preset.0]
name="City"
platform="Web"
runnable=true
export_filter="all_resources"
include_filter="assets/*.json,assets/*.dlc,assets/*.dle,assets/*.txt,assets/city/*.dlm,assets/city/*.json,assets/city/blender/*.glb,assets/city/blender/*.png"
exclude_filter="tests/*,tools/*,main.tscn"
export_path="out/index.html"
script_export_mode=2
[preset.0.options]
variant/extensions_support=false
variant/thread_support=false
vram_texture_compression/for_desktop=true
vram_texture_compression/for_mobile=true
html/export_icon=true
html/custom_html_shell="res://web/shell.html"
html/head_include=""
html/canvas_resize_policy=2
html/focus_canvas_on_start=true
html/experimental_virtual_keyboard=false
progressive_web_app/enabled=false
P
mkdir -p out
"${GODOT:-godot}" --headless --export-release City out/index.html 2>&1 | grep -E 'ERROR|WARNING: .*export' || true
[ -f out/index.pck ] || { echo "export failed"; exit 1; }
cp out/* "$OUT"/
ls -l "$OUT" | awk '{print $5, $9}'
