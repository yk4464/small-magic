export const STOP_TRANSITION = 0.55;
export const RELEASE_TRANSITION = 0.27;

export const TIME_VISUAL = /* glsl */ `
  const float STOP_TRANSITION = ${STOP_TRANSITION};
  const float RELEASE_TRANSITION = ${RELEASE_TRANSITION};
  const vec2 TIME_ORIGIN = vec2(0.5, 0.48);
  const vec3 TIME_LUMA = vec3(0.2126, 0.7152, 0.0722);
  uniform vec4 uTimeStop;

  struct TimeWave {
    float radius;
    float front;
    float returnFront;
  };

  TimeWave timeWave(vec2 offset, vec2 aspect, float stop, float release) {
    vec2 p = offset * aspect;
    float r = length(p) / length(vec2(0.5, 0.52) * aspect);
    float a = atan(p.y, p.x + 1e-5);
    // 两层波面的边缘略有起伏，色调在波面的内外分别变化。
    float shell = r + (sin(a * 7.0 + r * 10.0) + 0.5 * sin(a * 17.0 - r * 8.0)) * 0.012 * min(r * 4.0, 1.0);
    float outRadius = mix(0.04, 1.14, smoothstep(0.065, 0.33, stop));
    float backRadius = 1.12 * (1.0 - smoothstep(0.32, STOP_TRANSITION, stop));
    if (release < RELEASE_TRANSITION) {
      backRadius = 1.12 * (1.0 - smoothstep(0.018, RELEASE_TRANSITION, release));
    }
    return TimeWave(r, shell - outRadius, shell - backRadius);
  }

  float timeNearFront(float distance, float inner, float outer) {
    return 1.0 - smoothstep(inner, outer, abs(distance));
  }

  float timeWavePower(float stop) {
    return smoothstep(0.045, 0.09, stop) * (1.0 - smoothstep(0.28, 0.36, stop));
  }

  float timeReturnPower(float stop, float release) {
    if (release < RELEASE_TRANSITION) {
      return smoothstep(0.015, 0.075, release) * (1.0 - smoothstep(0.21, RELEASE_TRANSITION, release));
    }
    return smoothstep(0.31, 0.37, stop) * (1.0 - smoothstep(0.48, STOP_TRANSITION, stop));
  }

  vec2 timeWarp(vec2 offset, TimeWave wave, float stop, float release) {
    float squeeze = smoothstep(0.0, 0.065, stop) * (1.0 - smoothstep(0.075, 0.28, stop));
    float impact = timeNearFront(wave.front, 0.01, 0.16) * timeWavePower(stop);
    float returning = timeNearFront(wave.returnFront, 0.005, 0.15) * timeReturnPower(stop, release);
    vec2 at = offset + TIME_ORIGIN;
    vec2 room = min(at, 1.0 - at);
    // 收缩时保留画面边缘，避免把纹理边界拉成直条。
    float screenEdge = smoothstep(0.002, 0.14, min(room.x, room.y));
    return offset * screenEdge * (0.20 * squeeze + 0.15 * impact - 0.12 * returning);
  }

  vec3 timeStill(vec3 colour, float gold) {
    float luma = dot(colour, TIME_LUMA);
    float tone = smoothstep(0.04, 0.96, luma);
    vec3 still = mix(vec3(0.053, 0.048, 0.071), vec3(0.81, 0.80, 0.87), tone);
    still = mix(still, vec3(0.11, 0.06, 0.035) + tone * vec3(0.83, 0.69, 0.47), gold);
    return mix(still, colour, 0.16);
  }

  vec3 timeTransition(vec3 colour, TimeWave wave, float stop, float release) {
    vec3 still = timeStill(colour, uTimeStop.y);
    float returnEdge = timeNearFront(wave.returnFront, 0.004, 0.032) * timeReturnPower(stop, release);
    float insideReturn = 1.0 - smoothstep(-0.045, 0.013, wave.returnFront);
    if (release < RELEASE_TRANSITION) {
      colour = mix(colour, still, insideReturn * uTimeStop.x);
      return mix(colour, vec3(0.68, 0.95, 1.0), returnEdge * 0.79);
    }

    float tone = smoothstep(0.08, 0.91, dot(colour, TIME_LUMA));
    float violet = smoothstep(0.07, 0.16, stop);
    vec3 ink = mix(vec3(0.10, 0.022, 0.16), vec3(0.76, 0.73, 0.97), tone);
    // 晚到的黄绿余光沿亮面浮出，跟着第二层波面向内收。
    float afterglow = smoothstep(0.27, 0.39, stop);
    vec3 pale = mix(vec3(0.14, 0.075, 0.10), vec3(0.86, 0.91, 0.56), tone);
    vec3 shifted = mix(ink, pale, afterglow) + (colour.gbr - tone) * 0.14;
    float inside = (1.0 - smoothstep(-0.045, 0.01, wave.front)) * violet;
    colour = mix(colour, mix(still, shifted, insideReturn), inside);

    float burst = 1.0 - smoothstep(0.06, 0.15, stop);
    float core = timeNearFront(wave.radius, 0.007, 0.05 + 0.60 * stop);
    colour = mix(colour, vec3(1.0, 0.81, 0.38), core * burst * 0.94);
    colour += vec3(0.32, 0.16, 0.034) * burst * (1.0 - smoothstep(0.03, 0.38, wave.radius));
    float power = timeWavePower(stop);
    float halo = timeNearFront(wave.front + 0.028, 0.012, 0.10) * power;
    float echo = timeNearFront(wave.front + 0.12, 0.003, 0.023) * power * smoothstep(0.10, 0.17, stop);
    float edge = timeNearFront(wave.front, 0.007, 0.035) * power;
    colour = mix(colour, vec3(0.78, 0.29, 0.94), halo * 0.65);
    colour = mix(colour, vec3(1.0, 0.88, 1.0), max(edge * 0.93, echo * 0.32));
    return mix(colour, vec3(0.92, 0.89, 0.99), returnEdge * 0.77);
  }
`;
