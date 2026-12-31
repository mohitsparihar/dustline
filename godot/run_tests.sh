#!/bin/sh
# Runs the automated checks. ./run_tests.sh quick skips the long physics and stage runs.
cd "$(dirname "$0")"
G="${GODOT:-godot}"
fail=0
run() { echo "== $*"; "$G" --headless "$@" || fail=1; }
run --fixed-fps 60 -s res://tests/play_test.gd -- --fixed --save=user://test.json
run --fixed-fps 60 -s res://tests/play_test.gd -- --fixed --save=user://test.json --touch
run -s res://tests/audio_test.gd
run -s res://tests/plus_test.gd
run -s res://tests/easy_test.gd
run --fixed-fps 60 -s res://tests/modes_test.gd -- --save=user://modes.json
run -s res://tests/content_test.gd -- --fixed --save=user://test2.json
run -s res://tests/legacy_test.gd
if [ "$1" != "quick" ]; then
  run -s res://tests/physics_test.gd
  run -s res://tests/stages_test.gd
  run -s res://tests/stages_test.gd -- --plus
fi
exit $fail
