# ALT

ALT(AEROSPACE LARGE LANGUAGE MODEL TECH)는 해안 순찰 시뮬레이션을 브라우저에서 실행하고 관제하는 웹 콘솔입니다. 지도에서 임무 목표를 정해 PX4 기체를 띄우고, Gazebo 짐벌 카메라로 선박을 확인합니다. 남긴 비행 경로와 촬영 기록은 실행 번호로 다시 열 수 있고, 촬영 사진을 선박 탐지 모델의 학습 자료로 사용할 수 있습니다.

![ALT 로고와 임무 관제 진입 버튼이 보이는 Maritime Surveillance UAS 홈](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/home.webp)

## 실행하기

1. **원본 Maritime Surveillance UAS**가 실행되는 Ubuntu PC를 준비합니다. 이 저장소의 `backend/`를 원본 프로젝트 루트에 복사해 `worlds/`, `models/`, `backend/`를 같은 위치에 둡니다. [원본 시뮬레이션 프로젝트](https://github.com/jgpark-creator/Maritime-Surveillance-UAS)
2. MySQL을 시작하고 사용할 데이터베이스와 계정을 준비합니다.
3. 원본 프로젝트 루트에서 아래 명령을 실행합니다. 첫 실행에서 MySQL 접속 정보를 입력한 뒤 브라우저에서 웹 콘솔을 엽니다. [웹 콘솔 열기](http://127.0.0.1:8765/)

```bash
bash backend/start.sh
```

빈 데이터베이스에는 테이블과 외래키가 자동으로 생성됩니다. 기존 테이블을 사용하는 PC에서는 Workbench에서 외래키 3개를 확인하고, 빠진 제약을 한 번 추가하세요. Docker와 Ubuntu 네이티브 실행 환경 설정도 설치 안내에 정리했습니다. [설치 및 기존 DB 업데이트](backend/README.md)

## 화면과 사용 흐름

아래 화면은 최신 웹 콘솔을 예시 임무·촬영·학습 데이터로 캡처한 것입니다.

### 임무 설정과 실시간 관제

**임무 관제**에서 목표점을 클릭하거나 북쪽·동쪽 좌표와 목표 고도를 입력합니다. 자주 쓰는 값은 **저장된 임무**에 이름을 붙여 보관할 수 있습니다. **시뮬레이션 시작**을 누르면 백엔드가 Gazebo와 PX4를 실행하고, 위치·센서와 필요한 촬영 환경을 확인한 뒤 이륙을 승인합니다. 웹 지도에 현재 기체 위치와 이동 경로가 그려지고, 순찰을 마칠 때 **귀환**을 요청할 수 있습니다.

![임무 관제 화면에서 현재 기체 좌표, 비행 경로, 짐벌 카메라를 표시하는 예시](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/mission-control.webp)

### 짐벌 카메라와 선박 탐지

지도 위 카메라를 클릭하면 영상을 확대할 수 있습니다. 순찰 중 선박을 감지하면 카메라 위에 탐지 박스와 선박 수가 표시됩니다. 자동 촬영이 켜져 있으면 감지 순간의 사진과 이어지는 짧은 영상을 촬영 기록에 저장합니다.

![확대된 짐벌 카메라 화면과 선박 탐지 박스](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/live-ship-detection.png)

### 실행 이력과 촬영 기록

**실행 이력**에서 날짜·실행 번호·비행 상태로 검색하고 현재 페이지를 CSV로 저장할 수 있습니다. **상세 보기**에서는 비행 경로, 진행 단계, 촬영 지점을 같은 실행 번호로 확인합니다.

![실행 이력 상세의 비행 경로 지도와 단계별 시각](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/mission-result.webp)

**촬영 기록**에서는 날짜나 실행 번호로 촬영을 찾아 사진을 열고 영상을 재생합니다. 영상 이름을 수정하거나 촬영 기록을 삭제할 수 있고, **학습 자료로 보내기**를 누르면 해당 촬영의 사진을 모델 학습에 등록할 수 있습니다.

![촬영 기록의 검색 조건, 선박 사진, 영상 보기와 학습 자료 등록 버튼](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/capture-records.webp)

### 학습 자료와 모델 비교

**모델 학습**에서 사진과 영상을 여러 개 올리거나 폴더를 선택합니다. 사진과 영상에서 추출한 프레임에 선박 박스를 그려 저장하고, 라벨링한 이미지로 학습을 실행합니다. 학습에 사용한 자료를 삭제하면 관련 결과가 **재학습 필요**로 표시됩니다. 현재 모델이 영향을 받으면 다음 순찰에는 기본 모델을 사용합니다. [업로드·라벨링·재학습 안내](backend/TRAINING.md)

![모델 학습 화면의 자료 등록과 학습 실행 패널](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/training.webp)

![선박 이미지를 확대해 박스 라벨을 확인하고 수정하는 화면](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/ship-labeling.webp)

학습 이력의 **모델 비교**에서는 동일한 검증 이미지에 대한 기본 모델과 학습 모델의 탐지 결과를 나란히 볼 수 있습니다.

![하나의 검증 이미지에서 두 모델의 탐지 결과를 비교하는 화면 예시](https://raw.githubusercontent.com/ParkChanWoo0321/UAS-BE/55bf06f3f0254eeda97053fd3903d5d6505cbc63/docs/portfolio/model-comparison.webp)

## 연결 구조

```mermaid
flowchart LR
  UI["웹 콘솔"] -->|임무 시작 · 귀환 · 종료| API["FastAPI · 실행 관리자"]
  API -->|상태·위치 SSE, 카메라 스트림| UI
  API <-->|ROS 2 · PX4 명령과 상태| PX4["PX4 SITL"]
  PX4 <--> GZ["Gazebo · 해안 월드"]
  PX4 <-->|MAVLink| QGC["QGroundControl"]
  GZ -->|카메라 프레임| Camera["실시간 미리보기 · YOLO 탐지"]
  Camera --> API
  API <--> MySQL[("MySQL · 임무와 촬영")]
  API <--> Training["SQLite · 로컬 학습 파일"]
```

- **비행 제어**는 지도에서 받은 북쪽·동쪽·고도 값을 PX4가 사용하는 목표 좌표로 변환해 ROS 2 명령으로 전달합니다. PX4의 상태와 위치는 SSE로 웹에 전달합니다. QGroundControl이 설치돼 있으면 지상국 화면도 함께 열 수 있습니다. [비행 제어 코드](backend/ros_agent.py) · [시뮬레이션 연결 안내](backend/README.md#원래-시뮬레이터와-연결)
- **영상**은 Gazebo Transport에서 카메라 프레임을 받아 HTTP 스트림으로 웹에 표시합니다. 선박 박스는 별도 이벤트로 보내고, 브라우저에서 프레임 시각을 맞춰 그립니다. [카메라 스트림](backend/live_camera.py) · [탐지와 녹화](backend/patrol_camera.py)
- **지도**는 USGS 항공 이미지 타일과 프로젝트에 포함된 WebP 지도를 사용합니다. 목표점과 기체 위치, 비행 경로를 배경 위에 그립니다. [지도 구현](backend/web/geographic-map.js)

### 데이터 저장

| 저장 위치 | 데이터 |
|---|---|
| MySQL `maritime_console_missions` | 저장된 임무 이름, 목표 좌표, 고도 |
| MySQL `maritime_console_runs` | 실행 번호, 시작 시각, 진행 단계, 착륙·종료 상태 |
| MySQL `maritime_console_run_points` | 실행 번호별 시각·위치·고도의 경로 표본 |
| MySQL `maritime_console_capture_settings` | 자동 촬영 설정 |
| MySQL `maritime_console_captures` | 촬영 시각·위치, 감지 척수, 영상 이름 |
| MySQL `maritime_console_capture_media` | 사진·영상 바이트를 최대 256 KiB 조각으로 저장 |
| SQLite `backend/.training-data/training.sqlite3` | 학습 자료 정보, 라벨 좌표, 학습 이력과 사용 자료 연결 |
| `backend/.training-data/media/`, `jobs/` | 학습용 JPG·미리보기, 모델 가중치·결과 CSV·로그 |

MySQL의 비행 경로와 촬영 기록은 실행 이력을 `RESTRICT`로 참조합니다. 촬영 파일 조각은 촬영 기록을 `CASCADE`로 참조해, 촬영 기록을 삭제하면 연결된 파일 조각도 정리됩니다. [DB 조회와 외래키 상세](backend/README.md#데이터베이스-확인)
