import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { audioEngine } from '../audio/AudioEngine';
import { liquidSurfaceVertexShader } from '../shaders/liquidSurface.vert';
import { liquidSurfaceFragmentShader } from '../shaders/liquidSurface.frag';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { paletteRig } from './paletteState';

const MAX_RIPPLES = 8;

function createRippleUniformArray() {
  return Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(-10, 0, 0.8, 12));
}

function createRippleMetaArray() {
  return Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0.22, 1.15, 0, 0));
}

/**
 * Integrated glossy viscous liquid pool contained inside the turntable chassis.
 * Surrounds the embedded vinyl record and propagates bounded radial wave packets
 * outward from the sound source on detected musical impacts without abrupt resets.
 */
export function LiquidSurface({
  sourcePosition = [0, 0],
  poolCenter = [0.22, 0.05],
  width = 2.98,
  depth = 2.32,
  position = [0.22, 0.148, 0.05],
}) {
  const reducedMotion = useReducedMotion();

  const rippleStateRef = useRef({
    cursor: 0,
    lastKickCount: 0,
    lastSnareCount: 0,
    bass: 0,
    lowMid: 0,
    highMid: 0,
    treble: 0,
    energy: 0,
  });

  const segments = useMemo(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      return [88, 68];
    }
    return [128, 100];
  }, []);

  const geometry = useMemo(
    () => new THREE.PlaneGeometry(width, depth, segments[0], segments[1]),
    [width, depth, segments]
  );

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSourcePos: { value: new THREE.Vector2(sourcePosition[0], sourcePosition[1]) },
      uPoolCenter: { value: new THREE.Vector2(poolCenter[0], poolCenter[1]) },
      uPoolHalfSize: { value: new THREE.Vector2(width * 0.5, depth * 0.5) },
      uBass: { value: 0 },
      uLowMid: { value: 0 },
      uHighMid: { value: 0 },
      uTreble: { value: 0 },
      uEnergy: { value: 0 },
      uMotionScale: { value: 1 },
      uRipples: { value: createRippleUniformArray() },
      uRippleMeta: { value: createRippleMetaArray() },
      uColorDominant: { value: paletteRig.current.dominant.clone() },
      uColorAccent: { value: paletteRig.current.accent.clone() },
      uColorDark: { value: paletteRig.current.darkBg.clone() },
      uColorHighlight: { value: paletteRig.current.highlight.clone() },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: liquidSurfaceVertexShader,
        fragmentShader: liquidSurfaceFragmentShader,
      }),
    [uniforms]
  );

  useEffect(() => {
    uniforms.uSourcePos.value.set(sourcePosition[0], sourcePosition[1]);
    uniforms.uPoolCenter.value.set(poolCenter[0], poolCenter[1]);
    uniforms.uPoolHalfSize.value.set(width * 0.5, depth * 0.5);
  }, [sourcePosition, poolCenter, width, depth, uniforms]);

  useEffect(() => {
    uniforms.uMotionScale.value = reducedMotion ? 0.25 : 1.0;
  }, [reducedMotion, uniforms]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFrame((_, delta) => {
    if (typeof document !== 'undefined' && document.hidden) return;

    const dt = Math.min(delta, 0.05);
    const {
      bass,
      lowMid,
      highMid,
      treble,
      energy,
      kickCount,
      snareCount,
      lastKickStrength,
      lastSnareStrength,
    } = audioEngine.metrics;
    const motionScale = uniforms.uMotionScale.value;

    // Monotonic constant-speed time base (never warped by instantaneous loudness)
    uniforms.uTime.value += dt * motionScale;
    const now = uniforms.uTime.value;

    // Frame-rate-independent smoothing between audio analysis frames (zero steps/jitter)
    const state = rippleStateRef.current;
    state.bass = THREE.MathUtils.damp(state.bass, bass, 5.5, dt);
    state.lowMid = THREE.MathUtils.damp(state.lowMid, lowMid, 4.5, dt);
    state.highMid = THREE.MathUtils.damp(state.highMid, highMid, 6.0, dt);
    state.treble = THREE.MathUtils.damp(state.treble, treble, 7.0, dt);
    state.energy = THREE.MathUtils.damp(state.energy, energy, 4.8, dt);

    uniforms.uBass.value = state.bass;
    uniforms.uLowMid.value = state.lowMid;
    uniforms.uHighMid.value = state.highMid;
    uniforms.uTreble.value = state.treble;
    uniforms.uEnergy.value = state.energy;

    // Reset ripple counters cleanly when track resets (without wiping in-flight decay unnecessarily)
    if (kickCount < state.lastKickCount) {
      state.lastKickCount = kickCount;
    }
    if (snareCount < state.lastSnareCount) {
      state.lastSnareCount = snareCount;
    }

    // Spawn new uninterrupted traveling radial packet on kick impact
    if (kickCount > state.lastKickCount) {
      state.lastKickCount = kickCount;
      const idx = state.cursor;
      state.cursor = (state.cursor + 1) % MAX_RIPPLES;

      const amp = 0.0042 + lastKickStrength * 0.0048;
      // (spawnTime, amplitude, speed, waveFreq)
      uniforms.uRipples.value[idx].set(now, amp, 0.78, 13.0);
      // (sigma, decayRate, unused, unused)
      uniforms.uRippleMeta.value[idx].set(0.24, 1.05, 0, 0);
    }

    // Spawn finer, lighter traveling packet on snare/percussive impact
    if (snareCount > state.lastSnareCount) {
      state.lastSnareCount = snareCount;
      const idx = state.cursor;
      state.cursor = (state.cursor + 1) % MAX_RIPPLES;

      const amp = 0.0020 + lastSnareStrength * 0.0024;
      uniforms.uRipples.value[idx].set(now, amp, 0.96, 19.0);
      uniforms.uRippleMeta.value[idx].set(0.16, 1.55, 0, 0);
    }

    // Copy smoothly interpolated palette colors (zero heap allocations)
    uniforms.uColorDominant.value.copy(paletteRig.current.dominant);
    uniforms.uColorAccent.value.copy(paletteRig.current.accent);
    uniforms.uColorDark.value.copy(paletteRig.current.darkBg);
    uniforms.uColorHighlight.value.copy(paletteRig.current.highlight);
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      rotation={[-Math.PI / 2, 0, 0]}
      position={position}
    />
  );
}
