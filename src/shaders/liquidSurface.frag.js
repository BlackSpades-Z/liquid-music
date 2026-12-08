import { WATER_NOISE_GLSL } from './waterNoise.glsl';

export const liquidSurfaceFragmentShader = /* glsl */ `
uniform float uTime;
uniform vec2 uSourcePos;
uniform float uBass;
uniform float uHighMid;
uniform float uTreble;
uniform float uEnergy;
uniform float uMotionScale;

uniform vec3 uColorDominant;
uniform vec3 uColorAccent;
uniform vec3 uColorDark;
uniform vec3 uColorHighlight;

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vLocalXZ;
varying float vWaveHeight;
varying float vDistFromSource;

${WATER_NOISE_GLSL}

// Subtle, viscous capillary surface detail driven smoothly without phase snapping
float sampleMicroDetail(vec2 xz) {
  float dist = vDistFromSource;
  float vinylProximity = smoothstep(0.82, 0.94, dist) * exp(-max(0.0, dist - 0.88) * 0.72);

  float microFlow = snoise2D(xz * 3.4 + vec2(-uTime * 0.18, uTime * 0.14));
  float harmonicCapillary = sin(dist * 18.0 - uTime * 2.4 + microFlow * 1.15);

  float trebleAmp = (0.0006 + uTreble * 0.0020 + uHighMid * 0.0008) * uMotionScale;
  float ambientAmp = (0.0004 + uTreble * 0.0010) * uMotionScale;

  return harmonicCapillary * vinylProximity * trebleAmp + microFlow * ambientAmp;
}

// High-contrast studio environment reflecting the active track's palette
vec3 sampleLiquidEnvironment(vec3 reflDir, float energy, float treble) {
  float up = clamp(reflDir.y, -1.0, 1.0);

  vec3 obsidian = mix(vec3(0.002, 0.001, 0.003), uColorDark * 0.35, 0.55);
  vec3 horizon = mix(vec3(0.006, 0.005, 0.008), uColorDominant * 0.045, 0.6 + energy * 0.35);
  vec3 zenith = uColorDark * 0.28;

  vec3 env = up >= 0.0
    ? mix(horizon, zenith, pow(up, 0.5))
    : mix(horizon, obsidian, pow(-up, 0.7));

  // Studio softbox strip overhead for crisp liquid-chrome ridge reflections
  float strip = smoothstep(0.56, 0.78, reflDir.y) * smoothstep(0.32, 0.02, abs(reflDir.x + 0.12));
  vec3 chromeStrip = mix(vec3(0.92, 0.91, 0.94), uColorHighlight, 0.42);
  env += chromeStrip * strip * (0.85 + energy * 0.32);

  // Reflected tint from upright album lid behind platter (-Z)
  float lidBounce = smoothstep(-0.25, -0.78, reflDir.z) * exp(-pow((reflDir.y - 0.24) * 3.8, 2.0));
  vec3 lidColor = mix(uColorDominant, uColorAccent, 0.55);
  env += lidColor * lidBounce * (0.9 + treble * 0.28 + energy * 0.25);

  // Focused side studio rims catching smooth ripple ridges
  float sideMain = smoothstep(0.32, 0.88, -reflDir.x) * exp(-pow((reflDir.y - 0.18) * 5.2, 2.0));
  env += uColorAccent * sideMain * (0.68 + energy * 0.3);

  float sideHighlight = smoothstep(0.35, 0.9, reflDir.x) * exp(-pow((reflDir.y - 0.22) * 5.5, 2.0));
  env += mix(vec3(0.52, 0.52, 0.56), uColorHighlight, 0.5) * sideHighlight * (0.52 + treble * 0.25);

  return env;
}

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);

  float eps = 0.016;
  float d0 = sampleMicroDetail(vLocalXZ);
  float dx = sampleMicroDetail(vLocalXZ + vec2(eps, 0.0));
  float dz = sampleMicroDetail(vLocalXZ + vec2(0.0, eps));
  vec3 microPerturb = vec3((d0 - dx) / eps, 0.0, (d0 - dz) / eps);

  // Amplified subtle normal definition keeps sleek, shallow liquid-metal ripples legible
  vec3 baseNormal = normalize(vec3(vNormal.x * 1.45, vNormal.y, vNormal.z * 1.45));
  vec3 N = normalize(baseNormal + microPerturb * 0.35);
  vec3 R = reflect(-viewDir, N);

  float ndotv = max(dot(N, viewDir), 0.0);
  float fresnel = 0.05 + 0.95 * pow(1.0 - ndotv, 3.6);

  // Deep obsidian liquid body with calibrated crest shading for shallow physical wave heights
  vec3 deepObsidian = mix(vec3(0.002, 0.002, 0.003), uColorDark * 0.25, 0.5);
  vec3 crestTint = uColorDominant * 0.055;
  float crestFactor = smoothstep(-0.004, 0.011, vWaveHeight);
  vec3 bodyColor = mix(deepObsidian, crestTint, crestFactor * (0.65 + uBass * 0.35));

  vec3 envColor = sampleLiquidEnvironment(R, uEnergy, uTreble);

  vec3 keyDir = normalize(vec3(2.2, 4.8, 2.8));
  vec3 accentDir = normalize(vec3(-2.6, 2.2, -3.2));

  vec3 halfKey = normalize(keyDir + viewDir);
  vec3 halfAccent = normalize(accentDir + viewDir);

  float specSharp = pow(max(dot(N, halfKey), 0.0), 320.0);
  float specBroad = pow(max(dot(N, halfKey), 0.0), 48.0);
  float specAccent = pow(max(dot(N, halfAccent), 0.0), 140.0);

  vec3 specular =
    mix(vec3(0.98), uColorHighlight, 0.35) * specSharp * (1.28 + uTreble * 0.65) +
    uColorDominant * 0.24 * specBroad * 0.16 +
    uColorAccent * specAccent * (0.92 + uHighMid * 0.35);

  float vinylEdgeGlow = exp(-abs(vDistFromSource - 0.87) * 12.0) * (0.16 + uBass * 0.22);

  vec3 finalColor = mix(bodyColor, envColor, clamp(fresnel, 0.0, 1.0)) + specular;
  finalColor += mix(uColorDominant, uColorAccent, 0.5) * 0.38 * vinylEdgeGlow;

  gl_FragColor = vec4(finalColor, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;
