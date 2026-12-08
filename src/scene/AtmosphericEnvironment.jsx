import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { WATER_NOISE_GLSL } from '../shaders/waterNoise.glsl';
import { paletteRig } from './paletteState';

/**
 * Studio atmospheric backdrop & ambient dust particles.
 * Backdrop gradients, wall wash, and particles remain static/constant-velocity during audio
 * playback; only palette colors crossfade smoothly when tracks change.
 */
export function AtmosphericEnvironment() {
  const reducedMotion = useReducedMotion();

  const particleCount = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      return 38;
    }
    return 72;
  }, []);

  const backdropUniforms = useMemo(
    () => ({
      uColorDominant: { value: paletteRig.current.dominant.clone() },
      uColorSecondary: { value: paletteRig.current.secondary.clone() },
      uColorDarkBg: { value: paletteRig.current.darkBg.clone() },
      uColorHighlight: { value: paletteRig.current.highlight.clone() },
    }),
    []
  );

  const backdropMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        depthWrite: false,
        uniforms: backdropUniforms,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColorDominant;
          uniform vec3 uColorSecondary;
          uniform vec3 uColorDarkBg;
          uniform vec3 uColorHighlight;

          varying vec2 vUv;

          ${WATER_NOISE_GLSL}

          void main() {
            // Deep studio negative space preserving crisp turntable silhouette
            vec3 base = mix(vec3(0.004, 0.004, 0.006), uColorDarkBg * 0.55, 0.65);

            // Static diffused primary & secondary artwork-derived studio glows
            vec2 glowCenterMain = vec2(0.24, 0.56);
            vec2 glowCenterSec = vec2(0.76, 0.42);

            float dMain = length((vUv - glowCenterMain) * vec2(0.85, 1.25));
            float dSec = length((vUv - glowCenterSec) * vec2(0.9, 1.2));

            float mainGlow = exp(-dMain * dMain * 4.8);
            float secGlow = exp(-dSec * dSec * 5.2);

            // Static subtle reflected light texture on the studio wall
            vec2 wallCoord = vUv * vec2(4.2, 2.8);
            float n1 = fbm2D(wallCoord);
            float n2 = snoise2D(wallCoord * 1.4 + vec2(3.1, -2.4));
            float rippleWave = sin((n1 * 3.0 + n2 * 1.4) + vUv.x * 5.2);
            float causticBand = pow(max(0.0, rippleWave * 0.5 + 0.5), 2.8);

            float wallMask = (mainGlow * 0.85 + secGlow * 0.6) * smoothstep(0.12, 0.68, vUv.y);

            vec3 color = base;
            color += uColorDominant * mainGlow * 0.30;
            color += uColorSecondary * secGlow * 0.24;
            color += mix(uColorDominant, uColorHighlight, 0.38) * causticBand * wallMask * 0.14;

            float edge = length(vUv - 0.5);
            color *= smoothstep(1.05, 0.25, edge);

            gl_FragColor = vec4(color, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      }),
    [backdropUniforms]
  );

  const particleGeometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const seeds = new Float32Array(particleCount);
    const sizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 7.89) * 43758.5453;
      const r3 = s3 - Math.floor(s3);

      const angle = r1 * Math.PI * 2;
      const radius = 1.55 + r2 * 2.4;
      positions[i * 3] = Math.cos(angle) * radius + 0.15;
      positions[i * 3 + 1] = 0.25 + r3 * 2.05;
      positions[i * 3 + 2] = Math.sin(angle) * (radius * 0.72) - 0.25;

      seeds[i] = r1;
      sizes[i] = 14 + r2 * 20;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    return geo;
  }, [particleCount]);

  const particleUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMotionScale: { value: 1 },
      uPixelRatio: { value: typeof window !== 'undefined' ? Math.min(window.devicePixelRatio, 2) : 1 },
      uColorAccent: { value: paletteRig.current.accent.clone() },
      uColorHighlight: { value: paletteRig.current.highlight.clone() },
    }),
    []
  );

  const particleMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: particleUniforms,
        vertexShader: /* glsl */ `
          attribute float aSeed;
          attribute float aSize;

          uniform float uTime;
          uniform float uMotionScale;
          uniform float uPixelRatio;

          varying float vSeed;
          varying float vAlpha;

          void main() {
            vSeed = aSeed;
            vec3 pos = position;

            // Constant, subtle ambient drift independent of audio energy or beats
            float driftPhase = uTime * 0.18 + aSeed * 6.28318;
            pos.x += sin(driftPhase + aSeed * 3.0) * 0.085 * uMotionScale;
            pos.y += sin(uTime * 0.14 + aSeed * 12.566) * 0.065 * uMotionScale;
            pos.z += cos(driftPhase * 0.85) * 0.075 * uMotionScale;

            vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
            gl_Position = projectionMatrix * mvPosition;

            gl_PointSize = aSize * uPixelRatio * (1.0 / max(1.2, -mvPosition.z));
            vAlpha = 0.24;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColorAccent;
          uniform vec3 uColorHighlight;

          varying float vSeed;
          varying float vAlpha;

          void main() {
            float dist = length(gl_PointCoord - 0.5);
            if (dist > 0.5) discard;

            // Soft circular Gaussian bokeh disc with steady brightness
            float softDisc = exp(-dist * dist * 16.0);
            vec3 col = mix(uColorAccent, uColorHighlight, 0.35 + vSeed * 0.25);

            gl_FragColor = vec4(col, softDisc * vAlpha);
          }
        `,
      }),
    [particleUniforms]
  );

  useEffect(() => {
    particleUniforms.uMotionScale.value = reducedMotion ? 0.25 : 1.0;
  }, [reducedMotion, particleUniforms]);

  useEffect(() => {
    return () => {
      backdropMaterial.dispose();
      particleGeometry.dispose();
      particleMaterial.dispose();
    };
  }, [backdropMaterial, particleGeometry, particleMaterial]);

  useFrame((_, delta) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const dt = Math.min(delta, 0.05);

    // Sync only artwork-derived palette colors smoothly across track transitions
    backdropUniforms.uColorDominant.value.copy(paletteRig.current.dominant);
    backdropUniforms.uColorSecondary.value.copy(paletteRig.current.secondary);
    backdropUniforms.uColorDarkBg.value.copy(paletteRig.current.darkBg);
    backdropUniforms.uColorHighlight.value.copy(paletteRig.current.highlight);

    particleUniforms.uTime.value += dt;
    particleUniforms.uColorAccent.value.copy(paletteRig.current.accent);
    particleUniforms.uColorHighlight.value.copy(paletteRig.current.highlight);
  });

  return (
    <>
      <mesh position={[0, 0.8, -6.5]} scale={[28, 18, 1]} material={backdropMaterial}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      <points geometry={particleGeometry} material={particleMaterial} />
    </>
  );
}
