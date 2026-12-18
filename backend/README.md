# ALT · Maritime Surveillance UAS 웹 콘솔 시작하기

## 다른 PC에 설치

1. 원본 UAS 프로젝트를 준비하고 이 저장소의 `backend/`를 원본 프로젝트 루트에 복사합니다. `worlds/`, `models/`, `backend/`가 나란히 있어야 합니다.
2. MySQL 서버를 시작하고 사용할 데이터베이스 이름과 계정을 준비합니다. 이 계정에는 해당 데이터베이스의 테이블 생성·조회·추가·수정·삭제 권한과 외래키를 설정할 `REFERENCES` 권한이 필요합니다. 기존 테이블을 업데이트하는 계정에는 `ALTER` 권한도 필요합니다.
3. 프로젝트 루트에서 다음 명령을 실행합니다.

```bash
bash backend/start.sh
```

Python 3.10~3.13과 해당 버전의 Ubuntu `venv` 패키지가 필요합니다. 첫 실행은 Python 가상환경과 필요한 패키지를 준비하므로 인터넷 연결이 필요합니다. MySQL 설정이 있으면 그대로 읽습니다. 처음이라면 터미널에 호스트, 포트, 데이터베이스, 계정과 비밀번호를 입력합니다. 빈 데이터베이스에서 테이블은 자동으로 생성됩니다. 데이터베이스 자체가 없으면 입력한 계정의 생성 권한을 사용합니다. 접속 정보는 사용자 전용 파일 `~/.config/maritime/mysql.cnf`에 저장합니다.

브라우저에서 [웹 콘솔](http://127.0.0.1:8765/)을 열어 **MySQL 연결됨**을 확인합니다. **저장된 임무 → 선박 촬영 테스트**를 불러오고 **임무 관제 → 시뮬레이션 시작**을 누릅니다. 지도 위 카메라를 클릭하면 영상을 크게 볼 수 있습니다. 비행이 끝나면 **실행 이력**에서 경로와 착륙 결과를, **촬영 기록**에서 사진과 영상을 확인합니다.

## 원래 시뮬레이터와 연결

- 기존 `~/.local/bin/maritime`이 있는 PC는 그 실행기를 사용합니다. Docker 컨테이너는 프로젝트 디렉터리를 호스트와 **동일한 절대 경로**로 읽을 수 있어야 합니다.
- ROS 2 Humble, PX4 SITL, Micro XRCE-DDS Agent와 Gazebo Harmonic을 Ubuntu에 직접 설치한 PC는 포함된 `native-runtime`을 사용할 수 있습니다. 데스크톱 로그인 세션에서 실행하세요. 원래 프로젝트에서 사용한 ROS 환경과 워크스페이스에 `px4_msgs`, `cv_bridge`, `ros_gz_bridge`, Gazebo Python 바인딩 및 감지용 Python 패키지가 있어야 합니다. 콘솔이 자체 임무를 시작하므로 수동 실행 중인 이전 비행은 먼저 종료하세요.
- 실행 로그와 임시 촬영 폴더의 기본 위치는 `~/maritime-setup`입니다. 다른 경로를 사용하는 Ubuntu 네이티브 환경에서는 `MARITIME_RUNTIME_ROOT`로 지정할 수 있습니다.
- QGroundControl은 실행 가능한 기존 설치나 AppImage를 찾습니다. 다른 위치에 설치했다면 실행 전에 `export MARITIME_QGC="/절대/경로/QGroundControl.AppImage"`로 지정하세요. 지상국의 기압 입력 관련 수정은 [QGroundControl 안내](qgroundcontrol/README.md)에 있습니다.
- 학습·자동 촬영은 초기 가중치 `ChineseFishingVessel_ws/yolov8n.pt`를 사용합니다. 다른 위치의 모델은 `MARITIME_TRAINING_WEIGHTS`로 지정하세요. 기존 학습 Python 환경을 쓰려면 `MARITIME_TRAINING_PYTHON`에 그 인터프리터의 절대 경로를 지정할 수 있습니다.

## 고성능 PC에서 확인할 항목

시뮬레이션이 시작될 때 Gazebo가 실제로 사용하는 환경에서 OpenGL 렌더러를 조회합니다. GPU 가속이 확인되면 카메라의 목표는 **3840×2160, 30fps, 8배 안티앨리어싱**이며, 카메라 영상과 비행 시계는 별도의 ROS 브리지를 사용합니다. 실제 프레임률은 월드와 하드웨어 부하에 따라 달라집니다. 소프트웨어 렌더링에서는 **640×360**으로 자동 조정되고 순찰 영상은 **8fps**로 저장됩니다.

고화질 카메라의 웹 미리보기는 1024×576 최신 프레임을 사용합니다. 기본 임시 경로는 `/run/user/$(id -u)/maritime-uas-preview`입니다. Docker로 실행할 때도 이 메모리 경로가 컨테이너에 전달되도록 합니다.

자동 촬영의 추론은 시뮬레이션 안의 PyTorch를 사용하고, 학습은 학습 가상환경의 PyTorch를 사용합니다. CUDA가 사용 가능한 환경에서 GPU가 선택됩니다. Docker에서 그래픽 가속을 쓰려면 해당 컨테이너에 GPU와 그래픽 드라이버가 전달되어 있어야 합니다. 새 학습 환경은 NVIDIA GPU를 확인하면 CUDA용 PyTorch를 설치합니다. 다른 드라이버와 호환되는 빌드가 필요하면 `MARITIME_TORCH_INDEX` 또는 기존 학습 인터프리터를 지정하세요.

임무 시작 후 아래 명령으로 감지된 렌더러와 선택한 카메라 설정을 확인합니다.

```bash
curl -fsS http://127.0.0.1:8765/api/status | python3 -c '
import json, sys
run = json.load(sys.stdin).get("run") or {}
check = (run.get("telemetry") or {}).get("preflight") or {}
print(check.get("renderer", "점검 전"), "고화질 카메라:", check.get("hardware_camera", "점검 전"))'
```

기존 PC에 덮어쓸 때는 로컬 학습·라벨·가중치가 있는 `backend/.training-data/`를 보관하세요. 학습 절차는 [학습 안내](TRAINING.md)에 있습니다.

## 데이터베이스 확인

### MySQL Workbench

서비스와 같은 MySQL 서버에 연결하고, 첫 실행 때 지정한 스키마에서 `maritime_console_`로 시작하는 테이블을 열면 됩니다. 저장된 임무는 `maritime_console_missions`, 시뮬레이션 실행 이력은 `maritime_console_runs`에서 확인할 수 있습니다.

```sql
SELECT id, name, north, east, altitude
FROM maritime_console_missions
ORDER BY id DESC;

SELECT id, phase, active, started_at
FROM maritime_console_runs
ORDER BY id DESC;
```

사진과 영상의 파일 조각은 `maritime_console_capture_media.data`에 `MEDIUMBLOB`으로 저장합니다. Workbench에서는 `OCTET_LENGTH(data)`로 조각의 바이트 수를 확인할 수 있습니다. 파일 재생은 웹의 **촬영 기록**에서 엽니다.

### 기존 MySQL 테이블에 외래키 추가

빈 DB에서 시작하면 백엔드가 테이블을 생성할 때 외래키 3개도 함께 만듭니다. 기존 설치를 업그레이드할 때는 백엔드를 멈추고 Workbench에서 서비스 스키마를 선택한 뒤, 아래 중 아직 적용되지 않은 문장을 한 번 실행합니다.

```sql
ALTER TABLE maritime_console_run_points
  ADD CONSTRAINT fk_console_run_points_run
  FOREIGN KEY (run_id) REFERENCES maritime_console_runs (id)
  ON DELETE RESTRICT;

ALTER TABLE maritime_console_captures
  ADD CONSTRAINT fk_console_captures_run
  FOREIGN KEY (run_id) REFERENCES maritime_console_runs (id)
  ON DELETE RESTRICT;

ALTER TABLE maritime_console_capture_media
  ADD CONSTRAINT fk_console_capture_media_capture
  FOREIGN KEY (run_id, capture_id)
  REFERENCES maritime_console_captures (run_id, id)
  ON DELETE CASCADE;
```

Workbench에서 각 테이블의 **Foreign Keys** 탭을 열면 제약을 확인할 수 있습니다. 기존 데이터에 참조할 부모 행이 빠져 있으면 해당 제약 추가가 실패하므로 연결을 확인한 뒤 다시 적용합니다.

### SQLite 학습 DB

DB Browser for SQLite에서 `backend/.training-data/training.sqlite3`를 열면 **Browse Data**로 테이블을 보고 **Execute SQL**에서 쿼리를 실행할 수 있습니다. `job`은 학습 이력, `sample.annotation`은 이미지별 라벨, `job_source`는 각 학습에 사용한 원본 자료를 기록합니다. `MARITIME_TRAINING_DIR`을 지정한 환경에서는 그 폴더의 `training.sqlite3`를 엽니다.


## 이 PC에서 사용한 Docker 구성

NVIDIA GPU, NVIDIA Container Toolkit, Docker 및 X11 데스크톱이 필요합니다. 이 저장소의 `.local/` 실행 소스를 원본 프로젝트의 같은 위치에 복사합니다. 필요하면 독립 실행용 `run-simulation.sh`도 원본 프로젝트 루트에 배치합니다. 아래 명령은 원본 프로젝트 루트에서 실행합니다. 그곳에서 `ChineseFishingVessel_ws.zip`을 풀면 Offboard ROS 워크스페이스가 준비됩니다. 자동 촬영에 사용할 공식 YOLOv8n 가중치는 [Ultralytics 모델 안내](https://docs.ultralytics.com/models/yolov8/)에서 받아 `ChineseFishingVessel_ws/yolov8n.pt`에 둡니다.

```bash
git clone --branch v1.15.2 --recurse-submodules https://github.com/PX4/PX4-Autopilot.git .local/PX4-Autopilot
git -C .local/PX4-Autopilot/Tools/simulation/gz fetch origin 929d55e8832fcd1a1432d2ae1b36601455ec7ed7
bash .local/prepare-px4.sh
docker build --tag maritime-surveillance-uas:humble-harmonic - < .local/Dockerfile
docker run --rm --volume "$PWD:/workspace" --workdir /workspace \
  maritime-surveillance-uas:humble-harmonic bash .local/build-simulation.sh
```

- `worlds/sea_mission.sdf`에 명시된 Gazebo Fuel의 Baylands와 Coast Water 모델을 받아 각각 `.local/fuel-models/baylands/`와 `.local/fuel-models/coast_water/`에 둡니다. 각 디렉터리에 `model.config`가 있어야 합니다.
- 웹 콘솔용 지상국은 공식 QGroundControl 5.0.8 AppImage를 풀어 `.local/qgroundcontrol-5.0.8/AppRun`이 실행 가능하게 둡니다. 별도 QGroundControl 실행기가 있으면 기존 `MARITIME_QGC` 설정을 사용하세요.
- `~/.local/bin/maritime`과 `~/.local/bin/qgroundcontrol` 실행기가 없는 환경에서는 각각 이 저장소의 `.local/uas-be-runtime.sh`와 `.local/uas-be-qgc.sh`를 가리키는 심볼릭 링크를 만들고, 비행 이력에 쓸 `~/maritime-setup` 디렉터리를 준비합니다. 기존 실행기는 경로와 동작을 확인한 뒤 사용하세요.
- `bash run-simulation.sh`는 기존 Offboard 시뮬레이션을 열고, `bash backend/start.sh`는 웹 콘솔을 엽니다. 웹에서 비행을 시작하기 전에 독립 시뮬레이션을 종료합니다.

이 통합의 UAS-BE 기준 커밋은 [`.local/uas-be-commit`](../.local/uas-be-commit)에 기록했습니다.
