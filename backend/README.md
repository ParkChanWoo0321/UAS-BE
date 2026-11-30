# Maritime Surveillance UAS 웹 콘솔 시작하기

## 다른 PC에 설치

1. 원래 프로젝트의 `sea_mission` 월드와 PX4가 실행되는 Ubuntu 데스크톱에서, 이 `backend/` 폴더 전체를 프로젝트 루트에 복사합니다. `worlds/`, `models/`, `backend/`가 같은 위치에 있어야 합니다.
2. MySQL 서버를 시작하고 사용할 데이터베이스 이름과 계정을 준비합니다. 이 계정에는 해당 데이터베이스의 테이블 생성·조회·추가·수정·삭제 권한이 필요합니다. 구버전 촬영 테이블을 업데이트할 때는 해당 테이블의 `ALTER` 권한도 필요합니다.
3. 프로젝트 루트에서 다음 명령을 실행합니다.

```bash
bash backend/start.sh
```

Python 3.10~3.13과 해당 버전의 Ubuntu `venv` 패키지가 필요합니다. 첫 실행은 Python 가상환경과 필요한 패키지를 준비하므로 인터넷 연결이 필요합니다. MySQL 설정이 있으면 그대로 읽습니다. 처음이라면 터미널에 호스트, 포트, 데이터베이스, 계정과 비밀번호를 입력합니다. 빈 데이터베이스에서 테이블은 자동으로 생성됩니다. 데이터베이스 자체가 없으면 입력한 계정의 생성 권한을 사용합니다. 접속 정보는 사용자 전용 파일 `~/.config/maritime/mysql.cnf`에 저장합니다.

브라우저에서 [웹 콘솔](http://127.0.0.1:8765/)을 열어 **MySQL 연결됨**을 확인합니다. **저장된 임무 → 선박 촬영 테스트**를 불러오고 **임무 관제 → 시뮬레이션 시작**을 누릅니다. 지도 위 카메라를 클릭하면 영상을 크게 볼 수 있습니다. 비행이 끝나면 **실행 이력**에서 경로와 착륙 결과를, **촬영 기록**에서 사진과 영상을 확인합니다.

## 원래 시뮬레이터와 연결

- 기존 `~/.local/bin/maritime`이 있는 PC는 그 실행기를 사용합니다. Docker 컨테이너는 프로젝트 디렉터리를 호스트와 **동일한 절대 경로**로 읽을 수 있어야 합니다.
- ROS 2 Humble, PX4 SITL, Micro XRCE-DDS Agent와 Gazebo Harmonic을 Ubuntu에 직접 설치한 PC는 포함된 `native-runtime`을 사용합니다. 데스크톱 로그인 세션에서 실행하세요. 원래 프로젝트에서 사용한 ROS 환경과 워크스페이스에 `px4_msgs`, `cv_bridge`, `ros_gz_bridge`, Gazebo Python 바인딩 및 감지용 Python 패키지가 있어야 합니다. 콘솔이 자체 임무를 시작하므로 수동 실행 중인 이전 비행은 먼저 종료하세요.
- QGroundControl은 실행 가능한 기존 설치나 AppImage를 찾습니다. 다른 위치에 설치했다면 실행 전에 `export MARITIME_QGC="/절대/경로/QGroundControl.AppImage"`로 지정하세요. 지상국의 기압 입력 관련 수정은 [QGroundControl 안내](qgroundcontrol/README.md)에 있습니다.
- 학습·자동 촬영은 초기 가중치 `ChineseFishingVessel_ws/yolov8n.pt`를 사용합니다. 다른 위치의 모델은 `MARITIME_TRAINING_WEIGHTS`로 지정하세요. 기존 학습 Python 환경을 쓰려면 `MARITIME_TRAINING_PYTHON`에 그 인터프리터의 절대 경로를 지정할 수 있습니다.

## 고성능 PC에서 확인할 항목

시뮬레이션이 시작될 때 Gazebo가 실제로 사용하는 환경에서 OpenGL 렌더러를 조회합니다. GPU 가속이 확인되면 카메라의 목표는 **1920×1080, 30fps, 4배 안티앨리어싱**이며, 카메라 영상과 비행 시계는 별도의 ROS 브리지를 사용합니다. 실제 프레임률은 월드와 하드웨어 부하에 따라 달라집니다. 소프트웨어 렌더링에서는 **640×360**으로 자동 조정되고 순찰 영상은 **8fps**로 저장됩니다.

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
