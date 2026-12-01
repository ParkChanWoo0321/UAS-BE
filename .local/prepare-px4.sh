#!/usr/bin/env bash
# Apply this project's Gazebo SITL overlays to an initialized, pinned PX4 checkout.
set -euo pipefail

local_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
project=$(dirname -- "$local_dir")
px4=$local_dir/PX4-Autopilot
gazebo=$px4/Tools/simulation/gz
gimbal_git=${1:-$gazebo}
px4_commit=4817c0618a1286846116e90c6eb8919efaa013cf
gazebo_commit=d754381a1cecdd7f17050acd72bf5bf1327bced6
gimbal_commit=929d55e8832fcd1a1432d2ae1b36601455ec7ed7

if (($# > 1)); then
    printf 'Usage: %s [path-to-PX4-gazebo-models-git-repository]\n' "$0" >&2
    exit 2
fi
if [[ $(git -C "$px4" rev-parse HEAD 2>/dev/null) != "$px4_commit" ]]; then
    printf 'Prepare .local/PX4-Autopilot from PX4-Autopilot v1.15.2 (%s).\n' "$px4_commit" >&2
    exit 1
fi
if [[ $(git -C "$gazebo" rev-parse HEAD 2>/dev/null) != "$gazebo_commit" ]]; then
    printf 'Initialize the pinned PX4 Tools/simulation/gz submodule (%s).\n' "$gazebo_commit" >&2
    exit 1
fi
if ! git -C "$gimbal_git" cat-file -e "$gimbal_commit:models/gimbal/model.sdf" 2>/dev/null; then
    printf 'The supplemental gimbal commit is missing. Fetch %s from PX4/PX4-gazebo-models.\n' "$gimbal_commit" >&2
    exit 1
fi

scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
git -C "$gimbal_git" archive "$gimbal_commit" models/gimbal | tar -x -C "$scratch"

sed -i '/<sensor name="camera" type="camera">/a\        <topic>/camera</topic>' \
    "$scratch/models/gimbal/model.sdf"
sed \
    -e 's|https://fuel.gazebosim.org/1.0/OpenRobotics/models/baylands|model://baylands|' \
    -e 's|https://fuel.gazebosim.org/1.0/OpenRobotics/models/Coast Water|model://coast_water|' \
    -e 's|models://Vessel D|model://vessel_d|' \
    -e 's|models://Vessel F|model://vessel_f|' \
    "$project/worlds/sea_mission.sdf" > "$scratch/sea_mission.sdf"

registration=$px4/ROMFS/px4fmu_common/init.d-posix/airframes
if ! grep -Eq '^[[:space:]]*4201_gz_standard_vtol_gimbal$' "$registration/CMakeLists.txt"; then
    awk '1; /^[[:space:]]*4011_gz_lawnmower$/ { print "\t4201_gz_standard_vtol_gimbal" }' \
        "$registration/CMakeLists.txt" > "$scratch/CMakeLists.txt"
    grep -Eq '^[[:space:]]*4201_gz_standard_vtol_gimbal$' "$scratch/CMakeLists.txt"
    install -m 0644 "$scratch/CMakeLists.txt" "$registration/CMakeLists.txt"
fi
install -m 0755 "$project/airframes/4201_gz_standard_vtol_gimbal" "$registration/"
install -m 0644 "$scratch/sea_mission.sdf" "$gazebo/worlds/"

for pair in 'Vessel D:vessel_d' 'Vessel F:vessel_f' 'standard_vtol_gimbal:standard_vtol_gimbal'; do
    source_name=${pair%:*}
    destination_name=${pair#*:}
    mkdir -p "$gazebo/models/$destination_name"
    cp -a -- "$project/models/$source_name/." "$gazebo/models/$destination_name/"
done
mkdir -p "$gazebo/models/gimbal"
cp -a -- "$scratch/models/gimbal/." "$gazebo/models/gimbal/"

printf 'Prepared the PX4 v1.15.2 maritime SITL overlays.\n'
