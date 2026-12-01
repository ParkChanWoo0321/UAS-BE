#!/usr/bin/env bash
set -euo pipefail

local_dir=$(dirname -- "$(realpath -- "${BASH_SOURCE[0]}")")
app=$local_dir/qgroundcontrol-5.0.8
profile=$local_dir/uas-be-container-home/qgroundcontrol-5
mkdir -p "$profile"
exec docker exec --env "HOME=$profile" --workdir "$app" \
    maritime-uas-backend-runtime bash -c '
        if [[ -n ${MARITIME_PREVIEW_ROOT:-} ]]; then
            cache="$MARITIME_PREVIEW_ROOT/qgroundcontrol-5-qml"
            install -d -m 700 "$cache"
            export QML_DISK_CACHE_PATH="$cache"
        fi
        exec ./AppRun "$@"
    ' bash "$@"
