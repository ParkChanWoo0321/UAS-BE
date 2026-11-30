# The Coast Water mesh is 6 km across. The target area leaves room at the
# edges for the fixed-wing turn and uses the same origin as the mission map.
TARGET_AREA = {"north_min": -2500, "north_max": 2500, "east_min": -2500, "east_max": 2500}
# Vessel F in the installed sea_mission world. Match Gazebo ENU to console N/E.
CAPTURE_TEST_MISSION = {"name": "선박 촬영 테스트", "north": 1200, "east": 500, "altitude": 35}


def target_in_area(north, east):
    return (TARGET_AREA["north_min"] <= north <= TARGET_AREA["north_max"]
            and TARGET_AREA["east_min"] <= east <= TARGET_AREA["east_max"])
