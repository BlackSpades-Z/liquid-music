/**
 * Reusable 2D Simplex noise, bounded FBM, and swirling vortex fluid helpers.
 */
export const WATER_NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise2D(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(
    permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
  );
  vec3 m = max(
    0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
    0.0
  );
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

// Bounded 3-octave FBM for viscous liquid folding
float fbm2D(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    value += amp * snoise2D(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return value;
}

// Viscous spiral/circular swirl wave wrapping around a central disc
float swirlBand(
  vec2 xz,
  vec2 center,
  float time,
  float radialFreq,
  float spiralTurns,
  float speed,
  float warpAmp
) {
  vec2 d = xz - center;
  float r = length(d);
  float theta = atan(d.y, d.x);

  // Domain-warped viscous fold so swirls hug the vinyl asymmetrically
  float n = fbm2D(xz * 1.15 + vec2(cos(time * 0.25), sin(time * 0.22)) * 0.45);
  float phase = r * radialFreq - time * speed + theta * spiralTurns + n * warpAmp;

  // Rounded viscous crest profile
  float s = sin(phase);
  return s + 0.28 * sin(phase * 2.0 - 0.55);
}
`;
