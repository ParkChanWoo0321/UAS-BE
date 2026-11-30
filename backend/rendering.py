"""Probe the renderer in the same runtime that will start Gazebo."""

import ctypes
import json
import os
import re
import subprocess
import sys


SOFTWARE_RENDERERS = ("llvmpipe", "softpipe", "swrast", "swiftshader", "software rasterizer")


def hardware_environment(environment=None):
    env = dict(os.environ if environment is None else environment)
    # Some maritime launchers force Mesa's CPU driver even on a GPU host.
    env.pop("LIBGL_ALWAYS_SOFTWARE", None)
    if env.get("GALLIUM_DRIVER", "").lower() in SOFTWARE_RENDERERS:
        env.pop("GALLIUM_DRIVER")
    return env


def _egl_renderer():
    """Query desktop OpenGL on the default display when mesa-utils is absent.

    This runs in the short-lived probe process. The EGL display, 1-pixel
    pbuffer and context are released when the process exits.
    """
    try:
        egl = ctypes.CDLL("libEGL.so.1")
        gl = ctypes.CDLL("libGL.so.1")
    except OSError:
        return None
    pointer = ctypes.c_void_p
    integer = ctypes.c_int
    int_ptr = ctypes.POINTER(integer)

    def bind(library, name, result, *arguments):
        fn = getattr(library, name)
        fn.restype = result
        fn.argtypes = arguments
        return fn

    get_display = bind(egl, "eglGetDisplay", pointer, pointer)
    initialize = bind(egl, "eglInitialize", ctypes.c_uint, pointer, int_ptr, int_ptr)
    bind_api = bind(egl, "eglBindAPI", ctypes.c_uint, ctypes.c_uint)
    choose = bind(egl, "eglChooseConfig", ctypes.c_uint, pointer, int_ptr,
                  ctypes.POINTER(pointer), integer, int_ptr)
    create_surface = bind(egl, "eglCreatePbufferSurface", pointer, pointer, pointer, int_ptr)
    create_context = bind(egl, "eglCreateContext", pointer, pointer, pointer, pointer, int_ptr)
    make_current = bind(egl, "eglMakeCurrent", ctypes.c_uint, pointer, pointer, pointer, pointer)
    get_string = bind(gl, "glGetString", ctypes.c_char_p, ctypes.c_uint)

    display = get_display(None)
    EGL_OPENGL_API, EGL_NONE = 0x30A2, 0x3038
    if not display or not initialize(display, None, None) or not bind_api(EGL_OPENGL_API):
        return None
    # EGL_SURFACE_TYPE = EGL_PBUFFER_BIT, EGL_RENDERABLE_TYPE = EGL_OPENGL_BIT
    config_attrs = (integer * 5)(0x3033, 1, 0x3040, 8, EGL_NONE)
    config, count = pointer(), integer()
    if not choose(display, config_attrs, ctypes.byref(config), 1, ctypes.byref(count)) or not count.value:
        return None
    # EGL_WIDTH and EGL_HEIGHT
    surface_attrs = (integer * 5)(0x3057, 1, 0x3056, 1, EGL_NONE)
    surface = create_surface(display, config, surface_attrs)
    context = create_context(display, config, None, None)
    if not surface or not context or not make_current(display, surface, surface, context):
        return None
    raw = get_string(0x1F01)  # GL_RENDERER
    return raw.decode(errors="replace") if raw else None


def probe_renderer():
    env = {**hardware_environment(), "LC_ALL": "C"}
    try:
        result = subprocess.run(["glxinfo", "-B"], env=env, capture_output=True, text=True,
                                errors="replace", timeout=5)
        report = result.stdout
    except (OSError, subprocess.TimeoutExpired):
        report = ""
    match = re.search(r"^OpenGL renderer string:[ \t]*(.+)$", report, re.MULTILINE)
    if match:
        renderer = match[1].strip()
        direct = re.search(r"^direct rendering:\s*Yes\b", report, re.IGNORECASE | re.MULTILINE)
        accelerated = bool(direct) and not re.search(r"\bAccelerated:\s*no\b", report, re.IGNORECASE)
    else:
        # The extra process lets the driver initialize with clean Mesa settings.
        try:
            sample = subprocess.run([sys.executable, "-B", __file__, "--egl-renderer"], env=env,
                                    capture_output=True, text=True, errors="replace", timeout=5)
            renderer = sample.stdout.strip() if sample.returncode == 0 else ""
        except (OSError, subprocess.TimeoutExpired):
            renderer = ""
        accelerated = bool(renderer)
    hardware = accelerated and not any(driver in renderer.lower() for driver in SOFTWARE_RENDERERS)
    return {"renderer": renderer or "unavailable", "hardware": hardware}


if __name__ == "__main__":
    if sys.argv[1:] == ["--egl-renderer"]:
        print(_egl_renderer() or "")
        sys.exit(0)
    if len(sys.argv) > 1:
        os.execvpe(sys.argv[1], sys.argv[1:], hardware_environment())
    print(json.dumps(probe_renderer()))
