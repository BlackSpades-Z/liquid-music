import { useCallback, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { audioEngine } from '../audio/AudioEngine';
import { useAudioStore } from '../store/audioStore';
import { AtmosphericEnvironment } from './AtmosphericEnvironment';
import { layoutRig } from './layoutRig';
import { DEFAULT_PALETTE, paletteRig } from './paletteState';
import { Turntable } from './Turntable';

const DESKTOP_POS = new THREE.Vector3(-0.52, 1.58, 3.05);
const DESKTOP_LOOK = new THREE.Vector3(0.18, 0.16, -0.12);
const MOBILE_POS = new THREE.Vector3(-0.72, 2.55, 5.45);
const MOBILE_LOOK = new THREE.Vector3(0.18, 0.08, -0.1);

function computeTargetFraming(aspect, sidebarProgress, outPos, outLook) {
  if (aspect >= 1.48) {
    outPos.copy(DESKTOP_POS);
    outLook.copy(DESKTOP_LOOK);
  } else if (aspect <= 0.6) {
    outPos.copy(MOBILE_POS);
    outLook.copy(MOBILE_LOOK);
  } else {
    const linear = (1.48 - aspect) / (1.48 - 0.6);
    const eased = linear * linear * (3 - 2 * linear);
    outPos.lerpVectors(DESKTOP_POS, MOBILE_POS, eased);
    outLook.lerpVectors(DESKTOP_LOOK, MOBILE_LOOK, eased);
  }

  // Coordinated camera pull-back & gentle re-centering during GSAP desktop sidebar expansion
  if (sidebarProgress > 0.001 && !layoutRig.isMobileLayout) {
    outPos.z += sidebarProgress * 0.28;
    outPos.y += sidebarProgress * 0.08;
    outLook.x -= sidebarProgress * 0.04;
  }
}

/**
 * Keeps the approved tight diagonal three-quarter framing above the HUD and adapts
 * smoothly in lockstep with layoutRig.sidebarProgress and ResizeObserver changes.
 */
function CameraRig({ turntableGroupRef }) {
  const { camera, size } = useThree();
  const targetPosRef = useRef(DESKTOP_POS.clone());
  const targetLookRef = useRef(DESKTOP_LOOK.clone());
  const currentLookRef = useRef(DESKTOP_LOOK.clone());
  const initializedRef = useRef(false);

  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    computeTargetFraming(aspect, layoutRig.sidebarProgress, targetPosRef.current, targetLookRef.current);

    if (!initializedRef.current) {
      initializedRef.current = true;
      camera.position.copy(targetPosRef.current);
      currentLookRef.current.copy(targetLookRef.current);
      camera.lookAt(currentLookRef.current);
      camera.updateProjectionMatrix();
    }
  }, [camera, size.width, size.height]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const aspect = size.width / Math.max(1, size.height);
    const sp = layoutRig.isMobileLayout ? 0 : layoutRig.sidebarProgress;

    computeTargetFraming(aspect, sp, targetPosRef.current, targetLookRef.current);

    const alpha = 1 - Math.exp(-dt * 14.0);
    camera.position.lerp(targetPosRef.current, alpha);
    currentLookRef.current.lerp(targetLookRef.current, alpha);
    camera.lookAt(currentLookRef.current);

    // Subtle proportional turntable scale & x-shift as sidebar shares desktop space
    if (turntableGroupRef.current) {
      const targetScale = 1.08 - sp * 0.1;
      const currentScale = turntableGroupRef.current.scale.x;
      const nextScale = THREE.MathUtils.lerp(currentScale, targetScale, alpha);
      turntableGroupRef.current.scale.setScalar(nextScale);
      turntableGroupRef.current.position.x = THREE.MathUtils.lerp(
        turntableGroupRef.current.position.x,
        -sp * 0.06,
        alpha
      );
    }
  });

  return null;
}

/**
 * Single centralized per-frame driver for AudioEngine FFT/beat analysis,
 * smooth palette interpolation, static studio accent lights, and first-frame readiness.
 */
function SceneController({ onFirstFrame }) {
  const accentDirRef = useRef(null);
  const bouncePointRef = useRef(null);
  const paletteInitializedRef = useRef(false);
  const frameNotifiedRef = useRef(false);
  const { scene } = useThree();

  const currentTrackId = useAudioStore((s) => s.currentTrackId);
  const activePalette = useAudioStore((s) => {
    const track = s.tracks.find((t) => t.id === s.currentTrackId);
    return track?.palette ?? DEFAULT_PALETTE;
  });

  useEffect(() => {
    if (!currentTrackId) return;
    if (!paletteInitializedRef.current) {
      paletteInitializedRef.current = true;
      paletteRig.snapTo(activePalette);
      if (scene.background && scene.background.isColor) {
        scene.background.copy(paletteRig.current.darkBg);
      }
    } else {
      paletteRig.setTarget(activePalette);
    }
  }, [currentTrackId, activePalette, scene]);

  useFrame((_, delta) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const dt = Math.min(delta, 0.05);

    audioEngine.update(dt);
    paletteRig.step(dt);

    if (scene.background && scene.background.isColor) {
      scene.background.copy(paletteRig.current.darkBg);
    }

    if (accentDirRef.current) {
      accentDirRef.current.color.copy(paletteRig.current.accent);
      accentDirRef.current.intensity = 1.35;
    }

    if (bouncePointRef.current) {
      bouncePointRef.current.color.copy(paletteRig.current.dominant);
      bouncePointRef.current.intensity = 0.65;
    }

    if (!frameNotifiedRef.current) {
      frameNotifiedRef.current = true;
      onFirstFrame?.();
    }
  });

  return (
    <>
      <directionalLight
        ref={accentDirRef}
        position={[-4.2, 2.4, -1.8]}
        intensity={1.35}
        color={DEFAULT_PALETTE.accent}
      />
      <pointLight
        ref={bouncePointRef}
        position={[0.2, 0.95, -0.95]}
        intensity={0.65}
        distance={4.8}
        color={DEFAULT_PALETTE.dominant}
      />
    </>
  );
}

/**
 * Main 3D WebGL stage for the integrated liquid vinyl turntable instrument.
 */
export function LiquidScene({ onSceneReady }) {
  const canvasElRef = useRef(null);
  const turntableGroupRef = useRef(null);
  const readinessRef = useRef({ firstFrame: false, coverReady: false, notified: false });

  const tryNotifyReady = useCallback(() => {
    const r = readinessRef.current;
    if (!r.notified && r.firstFrame && r.coverReady) {
      r.notified = true;
      onSceneReady?.();
    }
  }, [onSceneReady]);

  const handleFirstFrame = useCallback(() => {
    readinessRef.current.firstFrame = true;
    tryNotifyReady();
  }, [tryNotifyReady]);

  const handleCoverReady = useCallback(() => {
    readinessRef.current.coverReady = true;
    tryNotifyReady();
  }, [tryNotifyReady]);

  const handleCreated = useCallback(({ gl }) => {
    const el = gl.domElement;
    canvasElRef.current = el;

    const onContextLost = (event) => {
      event.preventDefault();
    };
    el.addEventListener('webglcontextlost', onContextLost, false);
    el._onContextLost = onContextLost;
  }, []);

  useEffect(() => {
    return () => {
      const el = canvasElRef.current;
      if (el && el._onContextLost) {
        el.removeEventListener('webglcontextlost', el._onContextLost);
        delete el._onContextLost;
      }
    };
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      resize={{ scroll: false, debounce: 0 }}
      camera={{ position: [-0.52, 1.58, 3.05], fov: 40, near: 0.1, far: 60 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={handleCreated}
    >
      <color attach="background" args={['#080609']} />
      <CameraRig turntableGroupRef={turntableGroupRef} />
      <SceneController onFirstFrame={handleFirstFrame} />

      {/* Neutral studio key + fill lights (palette accents driven statically by SceneController) */}
      <ambientLight intensity={0.25} />
      <directionalLight
        position={[3.2, 5.2, 3.4]}
        intensity={2.15}
        color="#f6f5f8"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-near={1}
        shadow-camera-far={16}
        shadow-camera-left={-3.5}
        shadow-camera-right={3.5}
        shadow-camera-top={3.5}
        shadow-camera-bottom={-3.5}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[1.8, 2.8, -3.5]} intensity={0.85} color="#dce0eb" />

      {/* Studio reflection environment for chrome tonearm, chassis, and vinyl grooves */}
      <Environment resolution={256} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.6}
          color="#f7f5f7"
          scale={[6.5, 1.4, 1]}
          position={[0.8, 4.6, 1.2]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.0}
          color="#d8dce6"
          scale={[5, 1.6, 1]}
          position={[4.5, 2.2, 0.8]}
          target={[0, 0.2, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#c8cdd8"
          scale={[4.5, 1.5, 1]}
          position={[-3.8, 1.9, -2.2]}
          target={[0, 0.15, 0]}
        />
      </Environment>

      <AtmosphericEnvironment />
      <group ref={turntableGroupRef} position={[0, 0, 0]} rotation={[0, 0.26, 0]} scale={1.08}>
        <Turntable onCoverReady={handleCoverReady} />
      </group>
    </Canvas>
  );
}
