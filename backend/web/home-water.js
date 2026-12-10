const vertexSource = `
  attribute vec2 position;
  varying vec2 surface;

  void main() {
    gl_Position = vec4(position, 0.0, 1.0);
    surface = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
  }
`;

const fragmentSource = `
  precision mediump float;
  uniform sampler2D shorePhoto;
  uniform vec3 phase;
  uniform vec2 sterns[3];
  uniform float wakeStrength;
  uniform float bowStrength;
  uniform float attention;
  varying vec2 surface;

  vec2 wakeSurface(vec2 stern, float length, float course, float width, float swellOffset, float ripple) {
    vec2 offset = surface - stern;
    float along = offset.x / length;
    float offCourse = offset.y - course * offset.x;
    if (along < -0.04 || along > 1.0 || abs(offCourse) > width + 0.025) return vec2(0.0);

    float distance = max(along, 0.0);
    // Start under the hull, then let the surrounding swell carry the trail.
    float fade = smoothstep(-0.04, 0.003, along) * (1.0 - smoothstep(0.07, 1.0, distance));
    float drift = smoothstep(0.02, 0.56, distance);
    float across = offCourse + swellOffset * drift;
    float spread = width * distance;
    float edgeSoftness = width * mix(0.27, 0.58, drift);
    float center = 1.0 - smoothstep(0.0, edgeSoftness + spread * 0.47, abs(across));
    float edges = 1.0 - smoothstep(0.0, edgeSoftness, abs(abs(across) - spread));
    float envelope = fade * mix(center, 0.42 * center + 0.58 * edges, drift);
    float rippleShift = 0.0017 * envelope * sin(ripple + 0.55);
    float foam = envelope * mix(0.64, 0.36, drift);
    return vec2(rippleShift, foam);
  }

  vec2 bowSurface(vec2 bow, float swellOffset, float ripple) {
    vec2 offset = surface - bow;
    float along = offset.x / 0.075;
    if (along < -0.10 || along > 1.0 || abs(offset.y) > 0.031) return vec2(0.0);

    float distance = max(0.0, along);
    float spread = 0.002 + 0.021 * distance;
    float across = abs(offset.y + swellOffset * distance * 0.55);
    float crest = 1.0 - smoothstep(0.0007, 0.0036, abs(across - spread));
    float fade = smoothstep(-0.10, 0.07, along) * (1.0 - smoothstep(0.19, 1.0, distance));
    return vec2(0.0011 * sin(ripple + 0.35), 0.36) * crest * fade;
  }

  void main() {
    const float waveStrength = 0.88;
    float distanceFade = mix(0.32, 1.0, smoothstep(0.15, 0.96, surface.y));
    float swell = dot(surface, vec2(15.0, 37.0)) - phase.x;
    float crossSwell = dot(surface, vec2(-27.0, 61.0)) - phase.y;
    float ripple = dot(surface, vec2(29.0, 126.0)) + 0.8 * sin(swell) - phase.z;
    vec2 displacement = vec2(0.005, 0.008) * sin(swell)
      + vec2(0.003, -0.004) * sin(crossSwell) + vec2(-0.001, 0.0015) * sin(ripple);

    vec2 wake = vec2(0.0);
    if (wakeStrength > 0.0) {
      float swellOffset = displacement.y * distanceFade * 0.92;
      wake = wakeSurface(sterns[0], 0.22, -0.065, 0.024, swellOffset, ripple)
        + 0.78 * wakeSurface(sterns[1], 0.23, -0.072, 0.018, swellOffset, ripple)
        + 0.68 * wakeSurface(sterns[2], 0.115, -0.023, 0.013, swellOffset, ripple);
      if (bowStrength > 0.0) {
        // The target vessel's bow sits left of its stern in the scene.
        wake += bowSurface(sterns[0] - vec2(0.095, 0.006), swellOffset, ripple) * bowStrength;
      }
    }
    vec2 wakeDisplacement = vec2(0.25, 1.0) * wake.x * wakeStrength;
    // Use the same left-aligned 188% by 118% photo crop as the harbor background.
    vec2 movedSurface = surface + displacement * distanceFade * waveStrength + wakeDisplacement;
    vec2 source = (movedSurface + vec2(0.0, 0.18)) / vec2(1.88, 1.18);
    vec3 water = texture2D(shorePhoto, source).rgb;
    float luminance = dot(water, vec3(0.2126, 0.7152, 0.0722));
    float reflectedLight = smoothstep(0.12, 0.46, luminance);
    float crest = pow(max(cos(ripple), 0.0), 4.0);
    float shade = 0.034 * cos(swell) + 0.022 * cos(crossSwell) + 0.045 * crest;
    water += vec3(0.76, 0.88, 0.96) * reflectedLight * shade * waveStrength * mix(1.0, 0.81, attention);

    float harborBand = smoothstep(0.25, 0.39, surface.x) * (1.0 - smoothstep(0.44, 0.60, surface.x))
      * smoothstep(0.24, 0.34, surface.y);
    float harborGlint = harborBand * smoothstep(0.20, 0.40, luminance) * (0.013 + 0.049 * crest);
    water += vec3(0.94, 0.78, 0.53) * harborGlint * mix(1.0, 0.48, attention);

    float foamGrain = smoothstep(0.13, 0.40, luminance);
    float wakeHighlights = wake.y * wakeStrength * foamGrain * mix(0.23, 1.0, crest);
    gl_FragColor = vec4(water + (water * 0.29 + vec3(0.05, 0.067, 0.079)) * wakeHighlights, 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function createRenderer(canvas, image, wakeAnchors, wakes) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return null;

  const program = gl.createProgram();
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  if (gl.getError() !== gl.NO_ERROR) return null;
  const phase = gl.getUniformLocation(program, "phase");
  const sterns = gl.getUniformLocation(program, "sterns[0]");
  const wakeStrength = gl.getUniformLocation(program, "wakeStrength");
  const bowStrength = gl.getUniformLocation(program, "bowStrength");
  const attention = gl.getUniformLocation(program, "attention");
  const sternPositions = new Float32Array(wakeAnchors.length * 2);
  const turn = Math.PI * 2;
  let lastWakeRevision = -1;
  let lastViewportWidth;

  function positionWakes() {
    const surface = canvas.getBoundingClientRect();
    wakeAnchors.forEach(({ boat, x, y }, index) => {
      const bounds = boat.getBoundingClientRect();
      sternPositions[index * 2] = (bounds.left + bounds.width * x - surface.left) / surface.width;
      sternPositions[index * 2 + 1] = (bounds.top + bounds.height * y - surface.top) / surface.height;
    });
    gl.uniform2fv(sterns, sternPositions);
    lastWakeRevision = wakes.revision;
    lastViewportWidth = window.innerWidth;
  }

  return (elapsed) => {
    const displayWidth = canvas.clientWidth;
    if (!displayWidth) return;
    const width = Math.min(1280, displayWidth);
    const height = Math.round(canvas.clientHeight * width / displayWidth);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      lastWakeRevision = -1;
    }
    if (wakes.strength && (lastWakeRevision !== wakes.revision || lastViewportWidth !== window.innerWidth)) {
      positionWakes();
    }
    const time = elapsed / 1000;
    gl.uniform3f(phase, time * 1.15 % turn, time * 1.5 % turn, time * 2.05 % turn);
    gl.uniform1f(wakeStrength, wakes.strength);
    gl.uniform1f(bowStrength, wakes.bowStrength);
    gl.uniform1f(attention, wakes.attention);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

export function createWaterMotion(surface, wakeAnchors) {
  const canvas = surface.querySelector("canvas");
  const wakes = { strength: 0, bowStrength: 0, attention: 0, revision: 0 };
  let renderer;
  let frame = 0;
  let elapsed = 0;
  let lastDraw = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function draw(now) {
    if (now - lastDraw >= 32) {
      elapsed += now - lastDraw;
      renderer(elapsed);
      lastDraw = now;
    }
    frame = requestAnimationFrame(draw);
  }

  canvas.addEventListener("webglcontextlost", () => {
    stop();
    renderer = null;
    delete surface.dataset.renderer;
  });

  return {
    start(image) {
      if (frame) return;
      try {
        renderer ??= createRenderer(canvas, image, wakeAnchors, wakes);
      } catch {
        renderer = null;
      }
      if (!renderer) return;
      surface.dataset.renderer = "webgl";
      lastDraw = performance.now();
      renderer(elapsed);
      frame = requestAnimationFrame(draw);
    },
    updateWakePace(progress, bowStrength, attention) {
      wakes.strength = 0.40 + 0.60 * (1 - progress) ** 0.48;
      wakes.bowStrength = bowStrength;
      wakes.attention = attention;
      wakes.revision++;
    },
    stop,
  };
}
