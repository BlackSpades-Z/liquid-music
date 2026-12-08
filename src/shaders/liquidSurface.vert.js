import { WATER_NOISE_GLSL } from './waterNoise.glsl';

export const liquidSurfaceVertexShader = /* glsl */ `
#define MAX_RIPPLES 8

uniform float uTime;
uniform vec2 uSourcePos;
uniform vec2 uPoolHalfSize;
uniform vec2 uPoolCenter;
uniform float uBass;
uniform float uLowMid;
uniform float uHighMid;
uniform float uEnergy;
uniform float uMotionScale;

// Each packet: x = spawnTime, y = amplitude, z = speed, w = waveFreq
uniform vec4 uRipples[MAX_RIPPLES];
// Each meta: x = sigma, y = decayRate, z = unused, w = unused
uniform vec4 uRippleMeta[MAX_RIPPLES];

varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec2 vLocalXZ;
varying float vWaveHeight;
varying float vDistFromSource;

${WATER_NOISE_GLSL}

float sampleAmbientHeight(vec2 xz, float dist) {
  float radialDecay = 1.0 / (1.0 + max(0.0, dist - 0.84) * 0.85);

  vec2 flowOffset = vec2(uTime * 0.14, -uTime * 0.105);
  float viscousField = fbm2D(xz * 1.15 + flowOffset);
  float ambientAmp = (0.0020 + uBass * 0.0032 + uLowMid * 0.0018) * uMotionScale;

  float gentleRing = sin(dist * 7.8 - uTime * 2.15 + viscousField * 0.85);
  float ringAmp = (0.0009 + uBass * 0.0018 + uHighMid * 0.0010) * radialDecay * uMotionScale;

  return viscousField * ambientAmp + gentleRing * ringAmp;
}

void main() {
  vec3 pos = position;
  vec2 localXZ = vec2(pos.x, -pos.y) + uPoolCenter;
  vec2 d = localXZ - uSourcePos;
  float dist = length(d);
  vec2 radialDir = dist > 0.0001 ? d / dist : vec2(1.0, 0.0);

  // Smooth containment: cleanly masked outside vinyl platter collar and inside basin walls
  float vinylRing = smoothstep(0.81, 0.91, dist);
  vec2 wallDist = uPoolHalfSize - abs(localXZ - uPoolCenter);
  float minWall = min(wallDist.x, wallDist.y);
  float wallMask = smoothstep(0.02, 0.24, minWall);
  float mask = vinylRing * wallMask;

  float h = 0.0;
  vec3 localNormal = vec3(0.0, 1.0, 0.0);

  if (mask > 0.0001) {
    // 1. Calm ambient liquid-metal surface & finite-difference gradient
    float amb0 = sampleAmbientHeight(localXZ, dist);
    float eps = 0.024;
    float ambX = sampleAmbientHeight(localXZ + vec2(eps, 0.0), length(d + vec2(eps, 0.0)));
    float ambZ = sampleAmbientHeight(localXZ + vec2(0.0, eps), length(d + vec2(0.0, eps)));
    vec2 ambGrad = vec2((ambX - amb0) / eps, (ambZ - amb0) / eps);

    // 2. Superposition of discrete traveling wave packets with exact analytic radial slope
    float rippleH = 0.0;
    float rippleSlopeR = 0.0;

    for (int i = 0; i < MAX_RIPPLES; i++) {
      vec4 rp = uRipples[i];
      float amp = rp.y;
      float age = uTime - rp.x;

      if (amp > 0.00001 && age > 0.0 && age < 3.2) {
        vec4 meta = uRippleMeta[i];
        float speed = rp.z;
        float waveFreq = rp.w;
        float sigma = meta.x;
        float decayRate = meta.y;

        float frontDist = 0.80 + age * speed;
        float deltaR = dist - frontDist;
        float invSigmaSq = 1.0 / (sigma * sigma);

        float packetEnv = exp(-0.5 * deltaR * deltaR * invSigmaSq);
        float c = cos(deltaR * waveFreq);
        float s = sin(deltaR * waveFreq);

        float travelAtten = 1.0 / (1.0 + max(0.0, frontDist - 0.80) * 1.15);
        float temporalEnv = smoothstep(0.0, 0.09, age) * exp(-age * decayRate);
        float weight = amp * travelAtten * temporalEnv * uMotionScale;

        rippleH += c * packetEnv * weight;
        rippleSlopeR += packetEnv * (-waveFreq * s - deltaR * invSigmaSq * c) * weight;
      }
    }

    float rawH = (amb0 + rippleH) * mask;
    vec2 totalGrad = (ambGrad + radialDir * rippleSlopeR) * mask;

    // Smooth asymptotic height ceiling strictly below vinyl surface clearance (+0.021 above liquid plane)
    float maxCeiling = 0.0145;
    float denom = abs(rawH) + maxCeiling;
    h = maxCeiling * (rawH / denom);

    // Chain-rule derivative of soft limiter keeps reflections smooth and continuous
    float limiterSlope = (maxCeiling * maxCeiling) / (denom * denom);
    vec2 clampedGrad = totalGrad * limiterSlope;

    localNormal = normalize(vec3(-clampedGrad.x, 1.0, -clampedGrad.y));
  }

  pos.z += h;

  vec4 finalWorld = modelMatrix * vec4(pos, 1.0);
  vWorldPos = finalWorld.xyz;

  vec3 planeNormal = vec3(localNormal.x, -localNormal.z, localNormal.y);
  vNormal = normalize(mat3(modelMatrix) * planeNormal);

  vLocalXZ = localXZ;
  vWaveHeight = h;
  vDistFromSource = dist;

  gl_Position = projectionMatrix * viewMatrix * finalWorld;
}
`;
