FROM ros:humble-ros-base-jammy AS base

SHELL ["/bin/bash", "-o", "pipefail", "-c"]
ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl eatmydata \
    && curl -fsSL --retry 3 https://packages.osrfoundation.org/gazebo.gpg \
       -o /usr/share/keyrings/pkgs-osrf-archive-keyring.gpg \
    && printf '%s\n' 'deb [signed-by=/usr/share/keyrings/pkgs-osrf-archive-keyring.gpg] https://packages.osrfoundation.org/gazebo/ubuntu-stable jammy main' \
       > /etc/apt/sources.list.d/gazebo-stable.list \
    && apt-get update \
    && eatmydata apt-get install -y --no-install-recommends \
       bc build-essential cmake git ninja-build pkg-config protobuf-compiler \
       libasio-dev libeigen3-dev libssl-dev libtinyxml2-dev libxml2-dev \
       python3-dev python3-pip python3-venv python3-numpy python3-opencv \
       gz-harmonic ros-humble-ros-gzharmonic-bridge \
       ros-humble-ros-gzharmonic-image ros-humble-cv-bridge \
       gstreamer1.0-gl gstreamer1.0-libav gstreamer1.0-plugins-base \
       gstreamer1.0-plugins-good gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly \
       libgl1-mesa-dri libfuse2 libpulse0 libxcb-cursor0 libxkbcommon-x11-0 \
       libxcb-xinerama0 libxcb-xinput0 libxrender1 libxtst6 \
       dbus-x11 mesa-utils xauth xvfb \
    && rm -rf /var/lib/apt/lists/*

FROM base AS dds
RUN git clone --depth 1 --branch v2.4.3 \
       https://github.com/eProsima/Micro-XRCE-DDS-Agent.git /tmp/xrce-agent \
    && cmake -S /tmp/xrce-agent -B /tmp/xrce-build -G Ninja \
       -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX=/usr/local \
    && cmake --build /tmp/xrce-build --parallel 6 \
    && cmake --install /tmp/xrce-build \
    && rm -rf /tmp/xrce-agent /tmp/xrce-build

FROM base AS tracker
RUN python3 -m venv --system-site-packages /opt/tracker \
    && /opt/tracker/bin/python -m pip install --no-cache-dir \
       --index-url https://download.pytorch.org/whl/cpu \
       'torch==2.5.1+cpu' 'torchvision==0.20.1+cpu' \
    && /opt/tracker/bin/python -m pip install --no-cache-dir \
       'ultralytics==8.3.0' 'numpy==1.26.4' 'opencv-python==4.10.0.84' \
    && curl -fsSL --retry 3 \
       https://github.com/ultralytics/assets/releases/download/v8.3.0/yolov8n.pt \
       -o /opt/tracker/yolov8n.pt

FROM base AS ground-control
RUN mkdir /opt/qgroundcontrol \
    && cd /opt/qgroundcontrol \
    && curl -fsSL --retry 3 \
       https://github.com/mavlink/qgroundcontrol/releases/download/v4.4.4/QGroundControl.AppImage \
       -o /tmp/QGroundControl.AppImage \
    && chmod +x /tmp/QGroundControl.AppImage \
    && /tmp/QGroundControl.AppImage --appimage-extract >/dev/null \
    && shopt -s dotglob \
    && mv squashfs-root/* . \
    && rmdir squashfs-root \
    && rm /tmp/QGroundControl.AppImage

FROM base
COPY --from=dds /usr/local/ /usr/local/
COPY --from=tracker /opt/tracker/ /opt/tracker/
COPY --from=ground-control /opt/qgroundcontrol/ /opt/qgroundcontrol/
RUN ldconfig \
    && python3 -m pip install --no-cache-dir \
       'empy==3.3.4' 'kconfiglib==14.1.0' 'jinja2<4' 'jsonschema<5' \
       'packaging<26' 'pymavlink<3' 'pyros-genmsg<1' 'pyserial<4' \
       'pyyaml<7' 'sympy<2' 'toml<1' 'cerberus<2' 'future<2' 'nunavut<3'

RUN chmod -R a+rX /opt/qgroundcontrol/Qt \
    && apt-get update \
    && eatmydata apt-get install -y --no-install-recommends libpulse-mainloop-glib0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /workspace
