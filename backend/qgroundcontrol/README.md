# QGroundControl 5.1.5 수정본

이 디렉터리에는 Ubuntu에서 별도로 빌드한 QGroundControl의 패치와, 공식 Linux x86-64 AppImage에 쓰이는 Qt Quick 수정 도구가 있습니다. 웹 콘솔은 사용자의 데스크톱 세션에서 `~/.local/bin/qgroundcontrol`을 실행합니다.

## 기압 입력 패치 빌드

`qgc-pressure-optional.patch`는 지상국 PC에 Qt 기압 센서 백엔드가 없을 때 센서 초기화를 건너뜁니다. Gazebo와 PX4의 기압 센서는 기존대로 동작합니다.

[QGroundControl 5.1 빌드 안내](https://docs.qgroundcontrol.com/v5.1/en/qgc-dev-guide/getting_started/)와 체크아웃한 버전의 `.github/build-config.json`을 참고해 Qt **6.11.1**, CMake, Ninja 및 Linux 빌드 의존성을 준비하세요. 다음 명령은 UAS-BE 프로젝트 루트에서 실행합니다. `QGC_QT_ROOT`는 Qt SDK의 `bin`과 `lib`가 들어 있는 디렉터리로 바꾸세요.

```bash
qgc_patch="$PWD/backend/qgroundcontrol/qgc-pressure-optional.patch"
qgc_source="$HOME/src/qgroundcontrol-v5.1.5"
export QGC_QT_ROOT="$HOME/Qt/6.11.1/gcc_64"

git clone --branch v5.1.5 --recurse-submodules https://github.com/mavlink/qgroundcontrol.git "$qgc_source"
git -C "$qgc_source" rev-parse HEAD
git -C "$qgc_source" apply --check "$qgc_patch"
git -C "$qgc_source" apply "$qgc_patch"

cmake -S "$qgc_source" -B "$qgc_source/build" -G Ninja \
  -DCMAKE_BUILD_TYPE=Release -DCMAKE_PREFIX_PATH="$QGC_QT_ROOT" \
  -DQGC_STABLE_BUILD=ON -DQGC_BUILD_TESTING=OFF -DQGC_ENABLE_WERROR=OFF
cmake --build "$qgc_source/build" --parallel 2 --target QGroundControl
```

기반 소스 커밋은 `3a67d31f0c36bf3fe38ec52970d250a89d0aaf67`입니다. 빌드가 끝나면 현재 QGroundControl 실행기를 보관한 뒤, `~/.local/bin/qgroundcontrol`이 새 실행 파일을 가리키도록 설정합니다.

```bash
install -d "$HOME/.local/bin"
if [[ -e "$HOME/.local/bin/qgroundcontrol" ]]; then
  cp -p "$HOME/.local/bin/qgroundcontrol" "$HOME/.local/bin/qgroundcontrol.backup"
fi
cat > "$HOME/.local/bin/qgroundcontrol" <<EOF_LAUNCHER
#!/usr/bin/env bash
exec "$qgc_source/build/Release/QGroundControl" "\$@"
EOF_LAUNCHER
chmod +x "$HOME/.local/bin/qgroundcontrol"
```

## 공식 AppImage의 Qt Quick 수정

공식 Linux x86-64 QGroundControl **v5.1.5** AppImage와 함께 사용한 `qgc-qt-pinch-overlay.py`는 `QQuickPinchArea::enabled`에 대한 Qt Quick 메타데이터 경고를 수정합니다. 정확히 일치하는 번들 Qt 라이브러리만 처리하며, 수정한 라이브러리는 별도 AppDir에 생성합니다. 아래의 두 인자는 각각 공식 AppImage를 풀어 얻은 디렉터리와 도구가 만들 새 디렉터리입니다.

```bash
python3 backend/qgroundcontrol/qgc-qt-pinch-overlay.py /path/to/official-appdir /path/to/qgc-overlay
```

현재 PC에서 검증한 실행 구성은 새 QGroundControl 바이너리와 수정된 AppImage 런타임을 함께 사용합니다. 새 PC에서 공식 AppImage를 쓴다면 [QGroundControl v5.1.5 릴리스](https://github.com/mavlink/qgroundcontrol/releases/tag/v5.1.5)에서 받으세요. GNOME의 위치 접근 허용은 해당 PC의 **설정 → 개인정보 및 보안 → 위치 서비스**에서 관리합니다.
