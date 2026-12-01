#!/usr/bin/env bash
# ShellCheck cannot see the functions called through traps and wait_for.
# shellcheck disable=SC2317
set -eo pipefail

local_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
project_dir=$(dirname -- "$local_dir")
ros_install=${MARITIME_ROS_INSTALL:-"$local_dir/ros-humble/install"}
px4_build="$local_dir/PX4-Autopilot/build/px4_sitl_default"
tracker_dir="/opt/tracker"
tracker_script="$project_dir/ChineseFishingVessel_ws/GimbalTracker.py"
ground_control="/opt/qgroundcontrol/AppRun"
startup_timeout=${MARITIME_STARTUP_TIMEOUT:-90}

fail() {
    printf '%s\n' "$*" >&2
    exit 1
}

[[ $startup_timeout =~ ^[1-9][0-9]*$ ]] || fail 'MARITIME_STARTUP_TIMEOUT must be a positive integer.'
[[ -r /opt/ros/humble/setup.bash ]] || fail 'Run the simulation inside the ROS 2 Humble container.'
[[ -r "$ros_install/setup.bash" ]] || fail "Build the ROS 2 workspace before starting: $ros_install"
[[ -x "$px4_build/bin/px4" ]] || fail "Build the PX4 SITL target before starting: $px4_build"
[[ -x "$ground_control" ]] || fail "QGroundControl entry point is missing: $ground_control"
[[ -x "$tracker_dir/bin/python" && -r "$tracker_dir/yolov8n.pt" && -r "$tracker_script" ]] ||
    fail 'The tracker Python environment, model weights, or tracker script is missing.'

# shellcheck disable=SC1091
source /opt/ros/humble/setup.bash
# shellcheck disable=SC1091
source "$ros_install/setup.bash"
set -u

export ROS_DOMAIN_ID=${ROS_DOMAIN_ID:-42}
export ROS_LOCALHOST_ONLY=${ROS_LOCALHOST_ONLY:-1}
export GZ_PARTITION=${GZ_PARTITION:-maritime-surveillance-uas}
export GZ_SIM_RESOURCE_PATH="$local_dir/fuel-models${GZ_SIM_RESOURCE_PATH:+:$GZ_SIM_RESOURCE_PATH}"
export QT_X11_NO_MITSHM=1

mkdir -p "$local_dir/logs"
exec 8>"$local_dir/logs/simulation.lock"
flock -n 8 || fail 'A simulation session is already running for this checkout.'
run_dir=$(mktemp -d "$local_dir/logs/run-XXXXXXXX")
export ROS_LOG_DIR="$run_dir/ros"
export YOLO_CONFIG_DIR="$run_dir/ultralytics"
mkdir -p "$ROS_LOG_DIR" "$YOLO_CONFIG_DIR"
printf 'Simulation logs: %s\n' "$run_dir"

declare -a pids=()
declare -A services=()

launch() {
    local service=$1 working_dir=$2 pid
    shift 2
    (
        cd -- "$working_dir"
        exec 8>&-
        exec setsid "$@"
    ) </dev/null >"$run_dir/$service.log" 2>&1 &
    pid=$!
    pids+=("$pid")
    services["$pid"]=$service
}

cleanup() {
    local index pid
    for (( index=${#pids[@]} - 1; index >= 0; index-- )); do
        kill -TERM -- "-${pids[index]}" 2>/dev/null || true
    done
    if (( ${#pids[@]} )); then
        sleep 2
        for pid in "${pids[@]}"; do
            kill -KILL -- "-$pid" 2>/dev/null || true
            wait "$pid" 2>/dev/null || true
        done
    fi
}

trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

wait_for() {
    local label=$1 deadline=$(( SECONDS + startup_timeout ))
    shift
    until "$@"; do
        check_services
        (( SECONDS < deadline )) || fail "Timed out waiting for $label. See $run_dir"
        sleep 1
    done
    check_services
    printf 'Ready: %s\n' "$label"
}

check_services() {
    local pid service status
    for pid in "${pids[@]}"; do
        if ! kill -0 "$pid" 2>/dev/null; then
            service=${services[$pid]}
            status=0
            wait "$pid" || status=$?
            fail "$service exited with status $status. See $run_dir/$service.log"
        fi
    done
}

gazebo_has_camera() {
    timeout 5 gz topic -l 2>/dev/null | grep -Fx '/camera' >/dev/null
}

ros_has_px4_telemetry() {
    timeout 5 ros2 topic list --no-daemon 2>/dev/null | grep -Fx '/fmu/out/vehicle_local_position' >/dev/null
}

ros_has_camera_publisher() {
    timeout 5 ros2 topic info --no-daemon /camera 2>/dev/null | grep -Eq '^Publisher count: [1-9][0-9]*$'
}

ros_has_mission_node() {
    timeout 5 ros2 node list --no-daemon 2>/dev/null | grep -Fx '/vtol_offboard_mission' >/dev/null
}

if [[ ${MARITIME_HEADLESS:-0} == 1 ]]; then
    launch display "$run_dir" Xvfb -nolisten tcp -displayfd 3 -screen 0 1600x900x24 3>"$run_dir/display"
    wait_for 'virtual display' test -s "$run_dir/display"
    read -r display_number <"$run_dir/display"
    export DISPLAY=":$display_number"
    export HEADLESS=1
    export LIBGL_ALWAYS_SOFTWARE=1
else
    [[ -n ${DISPLAY:-} ]] || fail 'An X11 display is required. Use MARITIME_HEADLESS=1 for a virtual display.'
fi

launch dds "$run_dir" MicroXRCEAgent udp4 -p 8888
launch px4 "$px4_build/rootfs" env PX4_GZ_WORLD=sea_mission PX4_SIM_MODEL=gz_standard_vtol_gimbal "$px4_build/bin/px4" -d
wait_for 'Gazebo camera topic' gazebo_has_camera
wait_for 'PX4 telemetry on ROS 2' ros_has_px4_telemetry

launch qgroundcontrol "$(dirname -- "$ground_control")" "$ground_control"
launch bridge "$run_dir" ros2 run ros_gz_bridge parameter_bridge \
    '/camera@sensor_msgs/msg/Image[gz.msgs.Image' \
    '/model/standard_vtol_gimbal_0/command/gimbal_roll@std_msgs/msg/Float64]gz.msgs.Double' \
    '/model/standard_vtol_gimbal_0/command/gimbal_pitch@std_msgs/msg/Float64]gz.msgs.Double' \
    '/model/standard_vtol_gimbal_0/command/gimbal_yaw@std_msgs/msg/Float64]gz.msgs.Double'
wait_for 'camera bridge on ROS 2' ros_has_camera_publisher

launch mission "$run_dir" ros2 run VtolMission_cpp vtol_offboard_mission
launch tracker "$tracker_dir" "$tracker_dir/bin/python" -u "$tracker_script"
wait_for 'mission node on ROS 2' ros_has_mission_node
wait_for 'YOLO tracker model' grep -sFq 'Gimbal YOLO Tracker' "$run_dir/tracker.log"
printf 'All simulation components started. Press Ctrl+C to stop.\n'

while true; do
    check_services
    sleep 1
done
