#!/usr/bin/env bash
set -eo pipefail

cd /workspace
# shellcheck disable=SC1091
source /opt/ros/humble/setup.bash

env MAKEFLAGS=-j6 colcon --log-base .local/ros-humble/log build \
    --base-paths ChineseFishingVessel_ws/VtolOffboard_ws/src \
    --build-base .local/ros-humble/build \
    --install-base .local/ros-humble/install \
    --executor sequential \
    --cmake-args -DBUILD_TESTING=OFF &
ros_build=$!

px4_status=0
ros_status=0
make -C .local/PX4-Autopilot -j "${PX4_BUILD_JOBS:-8}" px4_sitl_default || px4_status=$?
wait "$ros_build" || ros_status=$?
printf 'Build status: PX4 SITL=%s ROS 2 Humble=%s\n' "$px4_status" "$ros_status"
(( px4_status == 0 && ros_status == 0 ))
