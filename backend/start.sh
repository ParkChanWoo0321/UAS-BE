#!/usr/bin/env bash
set -euo pipefail
package=$(cd "$(dirname "$0")" && pwd)
cd "$package/.."
export PIP_DISABLE_PIP_VERSION_CHECK=1

preview_root=${MARITIME_PREVIEW_ROOT:-"/run/user/$(id -u)/maritime-uas-preview"}
if [[ -d $(dirname -- "$preview_root") ]]; then
    install -d -m 700 "$preview_root"
    export MARITIME_PREVIEW_ROOT="$preview_root"
fi

supported_python() {
    "$1" -c 'import sys; sys.exit(not (3, 10) <= sys.version_info[:2] <= (3, 13))'
}

web_ready() {
    "$1" -B -c 'import fastapi, pymysql, uvicorn, cryptography; from backend.app import create_app' >/dev/null 2>&1
}

managed_python="$package/.web-venv/bin/python"
if [[ -x "$managed_python" ]] && supported_python "$managed_python"; then
    web_python="$managed_python"
elif [[ -x .venv/bin/python ]] && supported_python .venv/bin/python && web_ready .venv/bin/python; then
    web_python="$PWD/.venv/bin/python"
else
    # Use a package-local environment for installs so the simulator's Python stays usable.
    interpreter=""
    for candidate in .venv/bin/python python3.12 python3.11 python3.10 python3; do
        if command -v "$candidate" >/dev/null && supported_python "$candidate"; then
            interpreter="$candidate"
            break
        fi
    done
    if [[ -z "$interpreter" ]]; then
        echo 'Python 3.10~3.13 및 해당 버전의 venv 패키지를 설치해 주세요.' >&2
        exit 1
    fi
    "$interpreter" -m venv "$package/.web-venv"
    web_python="$managed_python"
fi
if ! web_ready "$web_python"; then
    "$web_python" -m pip install -r "$package/requirements.txt"
fi

training_python=${MARITIME_TRAINING_PYTHON:-"$package/.training-venv/bin/python"}
if [[ ! -x "$training_python" && -n ${MARITIME_TRAINING_PYTHON:-} ]]; then
    echo "MARITIME_TRAINING_PYTHON 실행 파일을 확인해 주세요: $training_python" >&2; exit 1
fi
if [[ ! -x "$training_python" ]]; then
    "$web_python" -m venv "$package/.training-venv"
fi
if ! "$training_python" -c 'import torch, torchvision, cv2, ultralytics' >/dev/null 2>&1; then
    if [[ -n ${MARITIME_TRAINING_PYTHON:-} ]]; then
        echo '지정한 학습 환경의 torch, torchvision, OpenCV, ultralytics 설치를 확인해 주세요.' >&2; exit 1
    fi
    torch_index="https://download.pytorch.org/whl/cpu"
    if command -v nvidia-smi >/dev/null && nvidia-smi -L | grep -q 'GPU '; then
        torch_index="https://download.pytorch.org/whl/cu128"
    fi
    "$training_python" -m pip install --index-url "${MARITIME_TORCH_INDEX:-$torch_index}" torch==2.8.0 torchvision==0.23.0
    "$training_python" -m pip install -r "$package/training-requirements.txt"
fi
"$web_python" -B -m backend.setup_mysql
exec "$web_python" -B -m backend
