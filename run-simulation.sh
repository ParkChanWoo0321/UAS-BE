#!/usr/bin/env bash
set -euo pipefail

project=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
image=maritime-surveillance-uas:humble-harmonic
mode=${1:---gui}

case "$mode" in
    --gui|--headless) ;;
    *) printf 'Usage: %s [--gui|--headless]\n' "$0" >&2; exit 2 ;;
esac

mkdir -p "$project/.local/runtime-home"
docker_args=(
    --name maritime-surveillance-uas --rm --init
    --cap-drop ALL --security-opt no-new-privileges
    --user "$(id -u):$(id -g)" --shm-size 512m
    --mount "type=bind,source=$project,target=/workspace"
    --env HOME=/workspace/.local/runtime-home
)
if [[ ${MARITIME_DETACH:-0} == 1 ]]; then
    docker_args+=(--detach)
fi

if [[ $mode == --headless ]]; then
    exec docker run "${docker_args[@]}" --network none --env ROS_LOCALHOST_ONLY=1 \
        --env MARITIME_HEADLESS=1 "$image" \
        /workspace/.local/run-simulation.sh
fi

if [[ -z ${DISPLAY:-} ]]; then
    printf 'No desktop display is available. Use --headless for a virtual display.\n' >&2
    exit 1
fi

xauthority=$(mktemp /tmp/maritime-uas-xauthority.XXXXXX)
trap 'rm -f -- "$xauthority"' EXIT
xauth -i nlist "$DISPLAY" | sed 's/^..../ffff/' | xauth -f "$xauthority" nmerge -
if [[ ! -s $xauthority ]]; then
    printf 'No X11 authorization entry was found for %s.\n' "$DISPLAY" >&2
    exit 1
fi

network=maritime-surveillance-uas-net
if ! docker network inspect "$network" >/dev/null 2>&1; then
    docker network create --driver bridge "$network" >/dev/null
fi

docker run "${docker_args[@]}" --network "$network" --env ROS_LOCALHOST_ONLY=0 \
    --gpus device=0 --env NVIDIA_DRIVER_CAPABILITIES=graphics,display,utility \
    --env DISPLAY --env XAUTHORITY=/simulation.xauth --env QT_X11_NO_MITSHM=1 \
    --mount type=bind,source=/tmp/.X11-unix,target=/tmp/.X11-unix,readonly \
    --mount "type=bind,source=$xauthority,target=/simulation.xauth,readonly" \
    "$image" /workspace/.local/run-simulation.sh
