# UAS-BE

해양 감시 UAS 시뮬레이션을 조작하고 선박 감지 모델을 학습하는 로컬 웹 콘솔입니다. FastAPI가 화면과 API를 제공하고, MySQL에는 임무 설정, 실행 이력, 비행 경로, 촬영 기록과 원본 미디어를 저장합니다. 선박 감지 학습은 로컬 CPU에서 실행하며 학습 자료와 결과는 백엔드의 로컬 저장소에 보관합니다. 시뮬레이터는 기존 Docker 런타임과 ROS 2를 사용합니다.

## 준비물

- Ubuntu 22.04 이상에서 Python 3.12와 `venv`
- 실행 중인 로컬 MySQL 서버와 콘솔용 데이터베이스
- 비행 기능을 사용할 경우 Docker 및 기존 `maritime` 실행 도구(`~/.local/bin/maritime`). `maritime` 런타임에는 `sea_mission` Gazebo 월드, PX4 SITL, ROS 2의 `px4_msgs`와 VTOL 임무 노드가 준비되어 있어야 합니다.

임무 설정 저장·조회·수정·삭제에는 FastAPI와 MySQL만 필요합니다. 비행을 실행할 PC에서는 Docker 컨테이너가 호스트 홈 디렉터리의 `backend/ros_agent.py`를 읽을 수 있도록 저장소를 홈 디렉터리 아래에 두세요.

## 설치와 실행

### 1. 저장소와 가상환경 만들기

```bash
git clone https://github.com/ParkChanWoo0321/UAS-BE.git "$HOME/UAS-BE"
cd "$HOME/UAS-BE"
python3.12 -m venv .venv
.venv/bin/python -m pip install fastapi==0.165.0 uvicorn==0.54.0 PyMySQL==1.2.4 pydantic==2.14.4
```

이미 `backend/`와 이 라이브러리들이 설치된 가상환경을 사용하는 경우, 해당 프로젝트 디렉터리에서 3단계를 실행하세요.

### 2. MySQL 설정

기존 `~/.config/maritime/mysql.cnf`에 MySQL 접속 정보와 데이터베이스가 설정되어 있다면 그대로 사용할 수 있습니다. 새로 설정하는 경우, MySQL 서비스가 실행된 상태에서 관리자 SQL 세션으로 데이터베이스와 전용 계정을 만드세요. 아래 예시의 비밀번호는 사용할 값으로 바꿉니다.

```sql
CREATE DATABASE IF NOT EXISTS maritime_surveillance CHARACTER SET utf8mb4;
CREATE USER 'maritime_console'@'127.0.0.1' IDENTIFIED BY 'REPLACE_WITH_LOCAL_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE
    ON maritime_surveillance.* TO 'maritime_console'@'127.0.0.1';
```

`~/.config/maritime/mysql.cnf`에 아래 형식으로 실제 로컬 접속 정보를 입력하세요.

```ini
[client]
host=127.0.0.1
port=3306
user=maritime_console
password=REPLACE_WITH_LOCAL_PASSWORD
database=maritime_surveillance
```

```bash
chmod 600 "$HOME/.config/maritime/mysql.cnf"
```

다른 경로를 쓰려면 실행 전에 `MARITIME_MYSQL_CONFIG` 환경 변수에 파일 경로를 지정하세요. 접속 설정은 PC 안에 보관하세요. 백엔드가 필요한 테이블을 자동으로 만듭니다. 이전 버전의 촬영 테이블에 `video_name` 열이 없는 경우에는 데이터베이스 관리자로 해당 열을 추가하거나, 백엔드 계정에 해당 테이블의 `ALTER` 권한을 부여하세요.

### 3. 콘솔 실행

가상환경을 준비한 프로젝트 디렉터리에서 아래 명령을 실행하세요.

```bash
.venv/bin/python -B -m backend
```

터미널을 열어 둔 채 [콘솔](http://127.0.0.1:8765/)을 엽니다. 화면 상단에서 **MySQL 연결됨**을 확인하세요. 서버를 종료하려면 터미널에서 `Ctrl+C`를 누릅니다.

## 화면 사용법

### 임무 설정 저장·불러오기·수정·삭제

| 기능 | 사용 방법 |
| --- | --- |
| 새 설정 저장 | **임무 관제**에서 임무 이름, 북쪽 좌표, 동쪽 좌표, 목표 고도를 입력하고 **설정 저장**을 누릅니다. |
| 불러오기 | **저장된 임무** 목록에서 임무 이름을 누릅니다. 저장된 좌표와 고도가 입력칸에 채워집니다. |
| 변경사항 저장 | 저장된 임무를 열고 이름, 좌표 또는 고도를 바꾼 뒤 **설정 저장**을 누릅니다. |
| 삭제 | 목록에서 임무를 고르고 **삭제**를 누릅니다. 확인창에서 임무 이름을 확인하고 **삭제**를 누릅니다. |

북쪽과 동쪽 좌표는 시뮬레이션 출발점 기준의 미터 단위입니다. 목표 고도는 미터 단위로 `0.1`보다 큰 값을 입력하세요. 임무 이름은 앞뒤 공백을 제외하고 1~80자입니다.

### 시뮬레이션 실행과 귀환

1. Docker와 `maritime` 실행 도구가 준비된 Ubuntu 데스크톱에서 콘솔을 시작합니다. 실행 중인 시뮬레이션이 있다면 먼저 종료하세요.
2. **임무 관제**에서 지도 위 목표점을 지정하거나 좌표와 고도를 입력합니다. 저장된 설정도 불러올 수 있습니다. 촬영을 확인하려면 **저장된 임무**의 **선박 촬영 테스트**를 사용하세요.
3. **시뮬레이션 시작**을 누르면 `sea_mission` 월드가 열립니다. 기본 설정에서는 Gazebo 3D 창이 기체를 따라가며, 실행 파일을 준비한 PC에서는 QGroundControl도 열립니다. 준비 점검을 통과하면 PX4가 이륙합니다.
4. 지도에서 실시간 위치와 경로를, 하단에서 고도·거리·비행 모드를 확인합니다. 기체 카메라 미리보기를 누르면 확대해서 볼 수 있습니다.
5. 비행 중 **출발점으로 귀환**을 누르면 PX4에 귀환을 요청합니다. **시뮬레이션 종료**로 콘솔에서 시작한 시뮬레이션을 닫을 수 있습니다. **실행 이력**에서 각 임무의 진행 단계, 경로와 촬영 위치를 다시 봅니다.

QGroundControl 자동 실행은 `~/.local/bin/qgroundcontrol`을 사용합니다. 기압 센서 경고와 Qt Quick 경고에 사용한 수정본은 [QGroundControl 빌드 안내](backend/qgroundcontrol/README.md)를 참고하세요. 원격 터미널에서 화면 없이 실행할 때는 콘솔 시작 전에 `MARITIME_DESKTOP_VIEWS=0`을 지정할 수 있습니다.

### 순찰 촬영 기록

1. **촬영 기록** 화면에서 **자동 촬영**을 켜고 임무를 시작합니다. 순찰 중 카메라 영상에서 선박을 감지하면 사진과 영상을 저장합니다.
2. 촬영 기록을 열어 **사진 원본 열기** 또는 **영상 보기**를 누릅니다. **이름 편집**으로 영상 이름을 바꿀 수 있습니다.
3. **학습 자료로 보내기**를 누르면 촬영 자료를 모델 학습에 등록할 수 있습니다. **기록 삭제**를 누르고 확인하면 해당 촬영 기록과 MySQL에 저장한 원본을 삭제합니다.

## 선박 감지 학습

콘솔 상단의 **선박 감지 학습**을 누르거나 [학습 화면](http://127.0.0.1:8765/#training)을 엽니다. 이 화면에서 파일 업로드, 라벨링, 삭제와 재학습을 모두 진행합니다. 학습 화면만 사용할 때는 MySQL 설정과 Docker 설치를 건너뛸 수 있습니다.

### 학습 환경 설치

FastAPI와 별도로 프로젝트 루트에서 CPU 학습용 가상환경을 만듭니다.

```bash
python3.12 -m venv backend/.training-venv
backend/.training-venv/bin/python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.8.0 torchvision==0.23.0
backend/.training-venv/bin/python -m pip install -r backend/training-requirements.txt
```

기본 가중치 파일의 기본 위치는 프로젝트 루트 아래 `ChineseFishingVessel_ws/yolov8n.pt`입니다. UAS-BE를 별도 폴더에 클론했다면 기존 시뮬레이터 프로젝트에서 사용하던 `yolov8n.pt`의 절대 경로를 지정한 뒤 콘솔을 실행합니다. 아래 예시의 경로는 해당 PC에 맞게 바꾸세요.

```bash
export MARITIME_TRAINING_WEIGHTS="$HOME/Maritime-Surveillance-UAS/ChineseFishingVessel_ws/yolov8n.pt"
.venv/bin/python -B -m backend
```

학습 화면의 **모델 학습**에서 **CPU 학습 환경이 준비됐습니다.**와 **원본 모델 · yolov8n.pt**를 확인합니다. 다음 실행에서도 가중치를 별도 경로에서 쓴다면 콘솔을 시작할 터미널에서 같은 환경 변수를 지정합니다.

### 사진·영상 업로드와 선박 라벨링

1. **사진·영상 선택**에서 여러 파일을 한꺼번에 고르거나 **폴더 선택** 또는 끌어다 놓기를 사용합니다. 업로드 진행률과 실패 내역이 화면에 표시되며, 실패한 파일만 다시 올릴 수 있습니다. 파일 내용이 동일한 경우 건너뜁니다.
2. 파일당 사진은 최대 32 MB, 영상은 최대 512 MB입니다. 사진은 JPG, PNG, WebP, BMP, TIFF를 지원하고, 영상은 MP4, MOV, M4V, AVI, WebM, MKV를 지원합니다. 영상은 코덱에 따라 읽을 수 있는 형식이 달라지며, 한 영상에서 최대 32장의 프레임을 추출합니다.
3. **데이터셋**에서 사진이나 영상 프레임을 열고, 선박 한 척마다 마우스로 박스를 한 개씩 그립니다. **라벨 저장하고 다음**을 누릅니다. 선박이 없는 사진은 **선박 없음으로 저장**을 누릅니다. 이미지를 다시 열면 라벨을 확인하고 고칠 수 있습니다.
4. 선박 박스를 저장한 이미지가 두 장 이상이면 **학습 반복 횟수**와 **학습 이미지 크기**를 선택하고 **학습 시작**을 누릅니다. 검토한 이미지를 학습과 검증에 나눠 사용하며 **미검토** 이미지는 제외합니다. 완료 후 **모델 다운로드**, **결과 CSV**, **학습 로그**를 확인할 수 있습니다.

### 자료 삭제, 원본 모델 복귀, 재학습

1. **데이터셋**에서 자료를 열고 **사진 삭제** 또는 **영상 삭제**를 누릅니다. 확인창에서 파일명을 확인하고 **삭제**를 누릅니다. 사진은 이미지와 라벨을, 영상은 해당 파일에서 추출한 모든 프레임과 라벨을 삭제합니다. 현재 학습에 사용 중인 자료는 학습이 끝난 뒤 삭제할 수 있습니다.
2. 삭제한 자료를 학습 또는 검증에 사용한 결과는 **재학습 필요**로 표시됩니다. 현재 학습 모델이 영향을 받으면 **모델 학습** 카드가 자동으로 **원본 모델 · yolov8n.pt**로 돌아가고 **원본 모델 다운로드**가 표시됩니다. 삭제된 자료를 사용한 가중치는 콘솔에서 다시 내려받을 수 없습니다. 이미 내려받은 파일은 각 PC의 다운로드 폴더에서 관리해야 합니다.
3. 남은 자료에 선박 라벨을 저장한 이미지가 두 장 이상 있는지 확인한 뒤 **남은 자료로 재학습**을 누릅니다. 학습은 원본 가중치에서 시작합니다. 완료되면 새 `best.pt`가 **사용 중**으로 표시되고 **모델 다운로드**로 받을 수 있습니다.

순찰 자동 촬영은 임무 시작 시 현재 모델을 선택합니다. 자료 삭제로 원본에 복귀하거나 재학습이 완료되면 다음 임무부터 모델 변경이 적용됩니다. 새 `best.pt`는 클래스 번호 `0`인 단일 선박 클래스 모델입니다. 자료·라벨·학습 이력은 기본적으로 `backend/.training-data/`의 파일과 SQLite에 저장합니다. 다른 PC에서 클론하면 해당 PC의 로컬 학습 저장소에서 시작합니다. 자세한 학습 설정은 [학습 문서](backend/TRAINING.md)를 참고하세요.

## MySQL에서 데이터 확인 및 CRUD 실습

### 콘솔이 쓰는 MySQL에 접속하기

웹의 **임무 관제**에서 임무 이름을 `DB 확인`으로 입력하고 **설정 저장**을 누르세요. 콘솔을 시작할 때 사용한 것과 같은 MySQL 설정 파일로 Ubuntu 터미널에서 접속합니다.

```bash
mysql --defaults-file="${MARITIME_MYSQL_CONFIG:-$HOME/.config/maritime/mysql.cnf}"
```

다른 경로의 설정 파일로 콘솔을 시작했다면, 접속할 터미널에도 같은 `MARITIME_MYSQL_CONFIG` 값을 지정하세요. `mysql>` 프롬프트가 뜨면 아래 SQL을 실행합니다.

```sql
SELECT DATABASE() AS current_database;
SHOW TABLES;
```

기본 설정의 데이터베이스 이름은 `maritime_surveillance`입니다. 테이블이 아직 없다면 콘솔을 열고 **MySQL 연결됨**이 표시될 때까지 기다린 다음 다시 조회하세요.

### 저장한 임무와 실행 이력 조회하기

```sql
SELECT id, name, north, east, altitude
FROM maritime_console_missions
WHERE name = 'DB 확인'
ORDER BY id DESC
LIMIT 10;
```

방금 저장한 이름, 북쪽·동쪽 좌표, 고도가 나오면 저장이 확인된 것입니다. `WHERE name = 'DB 확인'` 줄을 빼면 이름과 관계없이 최근 10건을 조회합니다.

```sql
SELECT id, north, east, altitude, phase, started_at
FROM maritime_console_runs
ORDER BY id DESC
LIMIT 10;
```

실행 이력에는 시뮬레이션을 실행할 때 입력한 좌표와 고도, 실행 상태(`phase`), 시작 시각이 표시됩니다.

촬영 기록을 확인하려면 다음 쿼리를 실행합니다. `maritime_console_capture_media`에는 촬영 원본을 나눈 바이너리 데이터가 들어 있습니다.

```sql
SELECT run_id, id, captured_at, boats, video_name, photo_size, video_size
FROM maritime_console_captures
ORDER BY captured_at DESC
LIMIT 10;
```

### SQL로 임무 설정 생성·조회·수정·삭제하기

아래 예제를 **같은 MySQL 세션**에서 순서대로 실행하세요. `LAST_INSERT_ID()`로 방금 생성한 임무의 ID를 받아 이후 쿼리에 사용합니다. 오류가 나오면 진행을 멈추고 `ROLLBACK;`을 실행하세요.

```sql
START TRANSACTION;

-- C: 임무 설정 생성
INSERT INTO maritime_console_missions (name, north, east, altitude)
VALUES ('MySQL CRUD 실습', 1200, 500, 35);

SET @demo_mission_id = LAST_INSERT_ID();

-- R: 방금 만든 임무 조회
SELECT id, name, north, east, altitude
FROM maritime_console_missions
WHERE id = @demo_mission_id;

-- U: 같은 임무의 이름과 고도 수정
UPDATE maritime_console_missions
SET name = 'MySQL CRUD 실습 수정', altitude = 45
WHERE id = @demo_mission_id;

SELECT id, name, north, east, altitude
FROM maritime_console_missions
WHERE id = @demo_mission_id;

-- D: 실습용 임무 삭제
DELETE FROM maritime_console_missions
WHERE id = @demo_mission_id;

SELECT ROW_COUNT() AS deleted_rows;

SELECT id, name
FROM maritime_console_missions
WHERE id = @demo_mission_id;

ROLLBACK;
```

수정 후 조회에서 고도가 `45`로 바뀌고, 삭제 후 `deleted_rows`가 `1`이며 마지막 조회가 `Empty set`이면 실습이 성공한 것입니다. 마지막 `ROLLBACK;`으로 실습 트랜잭션을 마칩니다. MySQL을 나가려면 `exit`를 입력하세요.

## API

서버가 실행 중일 때 [FastAPI API 문서](http://127.0.0.1:8765/docs)에서 요청 형식을 확인할 수 있습니다.

| 메서드 | 경로 | 동작 |
| --- | --- | --- |
| `GET` | `/api/status` | MySQL·실행 도구 상태, 현재 실행, 최근 실행 이력 |
| `POST` | `/api/runs` | 북쪽·동쪽 좌표와 목표 고도로 시뮬레이션 실행 요청 |
| `POST` | `/api/runs/{run_id}/return` | 현재 실행의 출발점 귀환 요청 |
| `POST` | `/api/runs/{run_id}/stop` | 현재 실행 종료 요청 |
| `GET` | `/api/missions` | 저장된 임무 설정 목록 조회 |
| `GET` | `/api/missions/{mission_id}` | 임무 설정 한 건 조회 |
| `POST` | `/api/missions` | 임무 설정 생성 |
| `PATCH` | `/api/missions/{mission_id}` | 지정한 임무 설정 필드 수정 |
| `DELETE` | `/api/missions/{mission_id}` | 임무 설정 삭제 |
| `POST` | `/api/training/media?name={filename}` | 사진 또는 영상 파일 한 개 업로드 |
| `GET` | `/api/training/samples` | 학습 이미지 목록과 검토 상태 조회 |
| `PUT` | `/api/training/samples/{sample_id}/annotation` | 이미지의 선박 라벨 저장 |
| `DELETE` | `/api/training/media/{source_id}` | 사진 또는 영상의 전체 프레임 삭제 |
| `POST` | `/api/training/jobs` | 현재 자료로 학습 요청 |
| `GET` | `/api/training/jobs/latest` | 최근 학습 상태와 현재 모델 조회 |
| `GET` | `/api/training/model/weights` | 현재 백엔드 모델 가중치 다운로드 |

쓰기 요청에는 `X-Maritime-Control: 1` 헤더를 붙입니다. 시뮬레이션 실행 본문에는 `north`, `east`, `altitude`를 담고, 임무 설정 생성에는 `name`을 추가합니다.

```bash
curl -X POST http://127.0.0.1:8765/api/missions \
  -H 'X-Maritime-Control: 1' \
  -H 'Content-Type: application/json' \
  -d '{"name":"동쪽 해안 순찰","north":1200,"east":500,"altitude":35}'
```

## 코드 구성

| 경로 | 역할 |
| --- | --- |
| `backend/__main__.py` | Uvicorn을 `127.0.0.1:8765`에서 실행 |
| `backend/app.py` | FastAPI 앱, 시뮬레이션 API, 정적 웹 파일 제공 |
| `backend/schemas.py` | 좌표·고도·임무 설정 입력 모델 |
| `backend/database.py` | 공통 MySQL 연결과 트랜잭션 |
| `backend/mission_routes.py` | 임무 설정 CRUD API |
| `backend/mission_storage.py` | 임무 설정 테이블과 SQL |
| `backend/storage.py` | 시뮬레이션 실행 이력 저장 |
| `backend/simulator.py` | 비행 준비 점검, 시뮬레이터 프로세스와 실행 상태 관리 |
| `backend/desktop_views.py`, `backend/gazebo-view.config` | Gazebo 3D 창과 QGroundControl 자동 실행 |
| `backend/capture_routes.py`, `backend/capture_store.py` | 촬영 기록과 미디어의 MySQL 저장 및 조회 |
| `backend/qgroundcontrol/` | QGroundControl 전용 패치와 빌드 안내 |
| `backend/ros_agent.py` | 시뮬레이터 컨테이너 안에서 ROS 2 상태 수신과 PX4 귀환 요청 처리 |
| `backend/training_routes.py` | 업로드, 라벨링, 자료 삭제, 학습과 모델 다운로드 API |
| `backend/training_data.py` | 로컬 SQLite, 학습 자료와 작업 이력 관리 |
| `backend/training_worker.py` | 사진·영상 프레임 처리와 CPU YOLO 학습 |
| `backend/web/` | 콘솔 화면과 JavaScript |

## 문제 해결

| 증상 | 확인할 항목 |
| --- | --- |
| 웹페이지가 열리지 않음 | 실행 터미널에서 Uvicorn 메시지와 포트 `8765` 사용 여부를 확인합니다. |
| MySQL 연결 필요 | `systemctl is-active mysql`과 MySQL 설정 파일의 호스트, 사용자, 데이터베이스 및 권한을 확인합니다. |
| 임무 설정 목록 로딩 실패 | MySQL 연결을 확인하고 화면의 **목록 다시 불러오기**를 누릅니다. |
| `maritime` 실행 실패 또는 Docker 권한 오류 | 일반 Ubuntu 터미널에서 `docker info`와 `~/.local/bin/maritime status`가 실행되는지 확인합니다. |
| PX4 응답 대기, 신호 끊김 또는 페일세이프 | 화면 메시지와 `~/.local/bin/maritime status`를 확인합니다. 실행별 로그는 `~/maritime-setup/runs/`에 있습니다. ROS 2 중계 오류는 해당 실행의 `console.log`를 확인하세요. |
| 귀환 버튼이 비활성화됨 | PX4 시동, 위치 추정, 상태 수신을 확인합니다. 귀환 요청 처리 중에도 버튼이 비활성화됩니다. |
| 학습 환경 또는 가중치 설치 필요 | `backend/.training-venv`에 학습 의존성이 설치됐는지, 콘솔을 시작한 터미널에서 `MARITIME_TRAINING_WEIGHTS`가 실제 파일을 가리키는지 확인합니다. |
| 학습 시작 또는 재학습 버튼이 비활성화됨 | **선박 있음**이 두 장 이상인지 확인합니다. 학습이 이미 진행 중이면 완료 후 다시 시도합니다. |

## 다른 PC에 적용하기

링크를 받은 사람은 사용할 Ubuntu PC에서 위의 **설치와 실행** 1~3단계를 진행하면 됩니다. 공개 저장소의 소스는 `git clone`으로 받을 수 있습니다. 콘솔 주소 `127.0.0.1:8765`는 명령을 실행한 PC의 브라우저에서 엽니다.

Ubuntu 24.04에서 Git, Python 가상환경 패키지, MySQL이 설치되어 있지 않다면 먼저 설치하세요.

```bash
sudo apt update
sudo apt install git python3.12-venv mysql-server
sudo systemctl start mysql
```

- **콘솔과 임무 설정만 사용**하려면 Python 가상환경과 해당 PC의 MySQL을 준비합니다. **MySQL 연결됨**이 표시되면 임무 설정을 저장하고 불러올 수 있습니다.
- **선박 감지 학습을 사용**하려면 [학습 환경 설치](#학습-환경-설치)에서 별도 가상환경을 만들고 해당 PC의 원본 `yolov8n.pt` 경로를 지정합니다.
- **비행 시뮬레이션까지 사용**하려면 해당 PC에 별도로 설치한 해양 감시 시뮬레이터가 필요합니다. Docker를 시작하고 일반 터미널에서 `docker info`와 `~/.local/bin/maritime status`가 실행되는지 확인하세요. `$HOME/UAS-BE`에서 콘솔을 실행하면 기존 런타임을 호출합니다. PX4·Gazebo 월드와 ROS 2 런타임은 기존 시뮬레이터 설치 절차에 따라 준비하세요.
- **이미 시뮬레이터 프로젝트가 있는 경우**에는 UAS-BE에서 `backend/` 폴더 전체를 기존 프로젝트 루트에 복사하고 [설치와 실행](#설치와-실행)의 Python 및 MySQL 설정을 진행하세요. UAS-BE를 별도로 실행한다면 학습 및 자동 촬영에 사용할 원본 모델 경로를 `MARITIME_TRAINING_WEIGHTS`로 지정하세요. 기존 로컬 학습 자료가 있는 PC에서 백엔드를 업데이트할 때는 `backend/.training-data/`를 보관하세요.

PC마다 연결한 MySQL에 임무 설정과 실행 이력이 저장됩니다. 새 데이터베이스에 연결하면 목록은 비어 있으며, 필요한 좌표와 고도는 새 콘솔에서 다시 저장할 수 있습니다.

### Docker 서비스와 현재 계정 확인

비행 기능을 사용할 Ubuntu PC에서 시뮬레이터 런타임을 설치한 뒤, 콘솔을 실행할 일반 터미널에서 다음 명령을 실행하세요. Docker 서버 버전이 출력되면 현재 계정으로 Docker를 사용할 수 있습니다.

```bash
docker version --format '{{.Server.Version}}'
~/.local/bin/maritime status
```

- `Cannot connect to the Docker daemon`이 나오면 Docker Engine이 설치되어 있는지 확인하고 `sudo systemctl start docker`로 서비스를 시작하세요.
- Docker 소켓에서 `permission denied`가 나오면, 이 PC에서 Docker를 사용할 권한이 있는 계정으로 아래 명령을 실행하세요. `docker` 그룹에는 관리자 수준의 Docker 권한이 있으므로 공유 PC에서는 관리자에게 요청하세요. [Docker 공식 설치 후 설정](https://docs.docker.com/engine/install/linux-postinstall/#manage-docker-as-a-non-root-user)

  ```bash
  getent group docker >/dev/null || sudo groupadd docker
  sudo usermod -aG docker "$USER"
  ```

  Ubuntu 세션에서 완전히 로그아웃한 뒤 다시 로그인하세요. 새 터미널에서 `docker version --format '{{.Server.Version}}'`과 `~/.local/bin/maritime status`를 다시 확인한 뒤 콘솔을 실행합니다.

#### Docker는 연결되는데 `maritime`에서 그룹 전환 오류가 나는 경우

서버 버전은 출력되는데 `maritime status`가 `setgroups: Operation not permitted` 또는 `setgid: Invalid argument`로 실패하면, 기존 런처가 불필요하게 `sg docker`를 호출하는 경우입니다. `~/.local/bin/maritime`의 Docker 그룹 검사 조건 한 줄을 아래처럼 바꾸세요.

```bash
if [[ " $(id -nG) " != *' docker '* ]] && ! docker version --format '{{.Server.Version}}' >/dev/null 2>&1; then
```

이 조건은 이미 Docker에 접속 가능한 셸에서는 그룹 전환을 건너뜁니다. 조건문 안의 그룹 조회 줄도 아래처럼 바꾸면 그룹이 없는 환경에서 조회 실패만으로 스크립트가 중단되는 일을 피할 수 있습니다.

```bash
docker_members=$(getent group docker | cut -d: -f4 || true)
```

`bash -n "$HOME/.local/bin/maritime"`으로 구문을 확인하고 `~/.local/bin/maritime status`를 실행하세요. 두 명령이 통과하면 README의 **콘솔 실행** 단계부터 진행합니다.
