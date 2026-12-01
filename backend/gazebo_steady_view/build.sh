#!/usr/bin/env bash
set -euo pipefail

source_dir=$(cd "$(dirname "$0")" && pwd)
output_dir=$1
output="$output_dir/libMaritimeSteadyView.so"
if [[ -f "$output" &&
      "$output" -nt "$source_dir/MaritimeSteadyView.cc" &&
      "$output" -nt "$source_dir/MaritimeSteadyView.qml" &&
      "$output" -nt "$source_dir/resources.qrc" &&
      "$output" -nt "$source_dir/build.sh" ]]; then
    exit 0
fi

mkdir -p "$output_dir"
build_dir=$(mktemp -d "$output_dir/.build.XXXXXX")
trap 'rm -rf -- "$build_dir"' EXIT
packages=(gz-gui8 gz-rendering8 gz-transport13 gz-msgs10 gz-plugin2 Qt5Quick Qt5Qml)
flags=$(pkg-config --cflags "${packages[@]}")
libs=$(pkg-config --libs "${packages[@]}")
read -r -a compile_flags <<< "$flags"
read -r -a link_flags <<< "$libs"
rcc "$source_dir/resources.qrc" -o "$build_dir/resources.cc"
g++ -std=c++17 -O2 -fPIC -shared "${compile_flags[@]}" \
    "$source_dir/MaritimeSteadyView.cc" "$build_dir/resources.cc" \
    "${link_flags[@]}" -o "$build_dir/libMaritimeSteadyView.so"
mv -f -- "$build_dir/libMaritimeSteadyView.so" "$output"
