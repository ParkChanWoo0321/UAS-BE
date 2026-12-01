#!/usr/bin/env bash
set -euo pipefail

launcher=$(realpath -- "${BASH_SOURCE[0]}")
local_dir=$(dirname -- "$launcher")
project=$(dirname -- "$local_dir")
container=maritime-uas-backend-runtime
original=maritime-surveillance-uas
image=maritime-surveillance-uas:humble-harmonic
run_root=$HOME/maritime-setup
container_home=$local_dir/uas-be-container-home

running() {
    [[ $(docker inspect --format '{{.State.Running}}' "$1" 2>/dev/null) == true ]]
}

start_container() (
    [[ -n ${DISPLAY:-} ]] || { printf 'An X11 desktop is required.\n' >&2; return 1; }

    mkdir -p "$container_home"
    install -d -m 700 "$container_home/runtime"
    if [[ ! -e $container_home/PX4-Autopilot ]]; then
        ln -s -- "$local_dir/PX4-Autopilot" "$container_home/PX4-Autopilot"
    fi
    local cookie network=maritime-surveillance-uas-net
    cookie=$(mktemp /tmp/maritime-uas-be-xauth.XXXXXX)
    trap 'rm -f -- "$cookie"' EXIT
    xauth -i nlist "$DISPLAY" | sed 's/^..../ffff/' | xauth -f "$cookie" nmerge -
    [[ -s $cookie ]] || { printf 'No X11 authorization for %s.\n' "$DISPLAY" >&2; return 1; }
    if ! docker network inspect "$network" >/dev/null 2>&1; then
        docker network create --driver bridge "$network" >/dev/null
    fi
    local -a preview_args=()
    if [[ -n ${MARITIME_PREVIEW_ROOT:-} ]]; then
        preview_args=(--env MARITIME_PREVIEW_ROOT
            --mount "type=bind,source=$MARITIME_PREVIEW_ROOT,target=$MARITIME_PREVIEW_ROOT")
    fi
    local packages="$HOME/anaconda3/envs/KK/lib/python3.10/site-packages" package
    local -a cuda_args=()
    for package in torch torchvision torchvision.libs nvidia cusparselt sympy; do
        if [[ ! -d $packages/$package ]]; then
            cuda_args=()
            break
        fi
        cuda_args+=(--mount "type=bind,source=$packages/$package,target=/opt/maritime-cuda/$package,readonly")
    done
    if ((${#cuda_args[@]})); then
        cuda_args+=(--env MARITIME_CUDA_PACKAGES=/opt/maritime-cuda)
    fi
    docker run --detach --rm --init --name "$container" --network "$network" \
        --cap-drop ALL --security-opt no-new-privileges --shm-size 512m \
        --user "$(id -u):$(id -g)" --gpus device=0 \
        --env NVIDIA_DRIVER_CAPABILITIES=compute,graphics,display,utility \
        --env DISPLAY --env XAUTHORITY=/simulation.xauth --env QT_X11_NO_MITSHM=1 \
        --env "XDG_RUNTIME_DIR=$container_home/runtime" \
        --env "HOME=$container_home" --env ROS_DOMAIN_ID=42 --env ROS_LOCALHOST_ONLY=0 \
        --env GZ_PARTITION=maritime-uas-backend --env "YOLO_CONFIG_DIR=$container_home/ultralytics" \
        --env "PX4_GZ_MODELS=$local_dir/PX4-Autopilot/Tools/simulation/gz/models" \
        --env "PX4_GZ_WORLDS=$local_dir/PX4-Autopilot/Tools/simulation/gz/worlds" \
        --env "GZ_SIM_RESOURCE_PATH=$local_dir/fuel-models:$local_dir/PX4-Autopilot/Tools/simulation/gz/models" \
        --mount "type=bind,source=$project,target=$project" \
        --mount "type=bind,source=$project,target=/workspace" \
        --mount "type=bind,source=$run_root,target=$run_root" \
        --mount type=bind,source=/tmp/.X11-unix,target=/tmp/.X11-unix,readonly \
        --mount "type=bind,source=$cookie,target=/simulation.xauth,readonly" \
        "${preview_args[@]}" "${cuda_args[@]}" \
        --workdir "$project" "$image" sleep infinity >/dev/null
)

case ${1:-} in
    exec)
        shift
        exec 9>"$local_dir/uas-be-runtime.lock"
        flock 9
        if running "$original"; then
            printf 'Stop the original simulator before starting a web-owned run.\n' >&2
            exit 1
        fi
        if ! running "$container"; then
            start_container
        fi
        exec 9>&-
        exec docker exec -i "$container" bash -c '
            source /workspace/.local/ros-humble/install/setup.bash
            export PATH=/opt/tracker/bin:$PATH
            exec "$@"
        ' bash "$@"
        ;;
    stop)
        exec 9>"$local_dir/uas-be-runtime.lock"
        flock 9
        marker=$run_root/active-run
        active_run=
        if [[ -f $marker ]]; then
            IFS= read -r active_run < "$marker" || true
        fi
        container_id=$(docker ps --filter "name=^/${container}$" --quiet)
        if [[ -n $container_id ]]; then
            timeout --kill-after=5s 55s docker stop --timeout 8 "$container_id" >/dev/null || true
        fi
        container_id=$(docker ps --filter "name=^/${container}$" --quiet)
        if [[ -n $container_id ]]; then
            printf 'The web simulator container is still running.\n' >&2
            exit 1
        fi
        if [[ $active_run == "$run_root/runs/"* && -d $active_run && -f $marker && $(<"$marker") == "$active_run" ]]; then
            unlink "$marker"
        fi
        ;;
    status)
        docker ps --filter "name=^/${container}$" --format '{{.Names}} {{.Status}}'
        ;;
    *) printf 'Usage: maritime {exec|stop|status}\n' >&2; exit 2 ;;
esac
