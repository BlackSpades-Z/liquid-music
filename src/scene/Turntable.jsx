import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { useAudioStore } from '../store/audioStore';
import { LiquidSurface } from './LiquidSurface';
import { DEFAULT_PALETTE, paletteRig } from './paletteState';
import {
  createAlbumLidTexture,
  createVinylGrooveTextures,
  createVinylLabelTexture,
} from './turntableTextures';

const TARGET_SPIN_SPEED = 1.85; // Smooth 33⅓-inspired angular velocity (rad/s)
const ARM_PARK_YAW = -0.32;
const ARM_OUTER_YAW = -0.68;
const ARM_INNER_YAW = -0.96;

/**
 * Integrated Liquid Vinyl Turntable Instrument.
 * Preserves approved geometry, proportions, and diagonal placement while adapting
 * the 1:1 album cover lid, center vinyl label, and subtle accent highlights to each track.
 */
export function Turntable({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  onCoverReady,
}) {
  const platterGroupRef = useRef(null);
  const armYawRef = useRef(null);
  const armPitchRef = useRef(null);
  const spinSpeedRef = useRef(0);
  const chassisMatRef = useRef(null);

  // Discrete subscription: only re-renders when active track or its artwork/palette changes
  const currentTrackId = useAudioStore((s) => s.currentTrackId);
  const tracks = useAudioStore((s) => s.tracks);
  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? null,
    [tracks, currentTrackId]
  );

  const artworkUrl = currentTrack?.artwork ?? null;
  const activePalette = currentTrack?.palette ?? DEFAULT_PALETTE;
  const lidTitle = currentTrack?.name || 'LIQUID EDITION';
  const lidArtist = currentTrack?.artist || 'INSTANT PRESSING';
  const lidAlbum = currentTrack?.album || null;

  const { bumpMap, roughnessMap } = useMemo(() => createVinylGrooveTextures(1024), []);
  const [artworkImage, setArtworkImage] = useState(null);
  const coverNotifiedRef = useRef(false);

  useEffect(() => {
    if (!artworkUrl) {
      setArtworkImage(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        setArtworkImage(img);
        if (!coverNotifiedRef.current) {
          coverNotifiedRef.current = true;
          onCoverReady?.();
        }
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        setArtworkImage(null);
        if (!coverNotifiedRef.current) {
          coverNotifiedRef.current = true;
          onCoverReady?.();
        }
      }
    };
    img.src = artworkUrl;

    return () => {
      cancelled = true;
    };
  }, [artworkUrl, onCoverReady]);

  const labelTexture = useMemo(
    () =>
      createVinylLabelTexture({
        artworkImage,
        palette: activePalette,
      }),
    [artworkImage, activePalette]
  );

  const lidTexture = useMemo(
    () =>
      createAlbumLidTexture({
        title: lidTitle,
        artist: lidArtist,
        album: lidAlbum,
        artworkImage,
        palette: activePalette,
      }),
    [lidTitle, lidArtist, lidAlbum, artworkImage, activePalette]
  );

  useEffect(() => {
    return () => {
      labelTexture.dispose();
    };
  }, [labelTexture]);

  useEffect(() => {
    return () => {
      lidTexture.dispose();
    };
  }, [lidTexture]);

  useEffect(() => {
    return () => {
      bumpMap.dispose();
      roughnessMap.dispose();
    };
  }, [bumpMap, roughnessMap]);

  useFrame((_, delta) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const dt = Math.min(delta, 0.05);

    const { isPlaying, currentTime, duration } = useAudioStore.getState();

    // Smooth platter inertia on play/pause
    const targetSpeed = isPlaying ? TARGET_SPIN_SPEED : 0;
    spinSpeedRef.current = THREE.MathUtils.damp(spinSpeedRef.current, targetSpeed, 3.2, dt);

    if (platterGroupRef.current && spinSpeedRef.current > 0.0005) {
      platterGroupRef.current.rotation.y -= spinSpeedRef.current * dt;
    }

    // Tonearm cueing & diagonal groove tracking
    if (armYawRef.current && armPitchRef.current) {
      const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
      const playYaw = THREE.MathUtils.lerp(ARM_OUTER_YAW, ARM_INNER_YAW, progress);
      const targetYaw = isPlaying ? playYaw : ARM_PARK_YAW;

      const nextYaw = THREE.MathUtils.damp(armYawRef.current.rotation.y, targetYaw, 3.8, dt);
      armYawRef.current.rotation.y = nextYaw;

      const isMoving = Math.abs(nextYaw - targetYaw) > 0.04;
      const targetPitch = isMoving ? -0.075 : isPlaying ? 0.014 : 0.0;
      armPitchRef.current.rotation.x = THREE.MathUtils.damp(
        armPitchRef.current.rotation.x,
        targetPitch,
        5.5,
        dt
      );
    }

    // Subtle chassis accent reflection from current artwork palette
    if (chassisMatRef.current) {
      chassisMatRef.current.emissive.copy(paletteRig.current.accent);
    }
  });

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {/* Recessed Dark Anodized Chassis Holding the Liquid Basin */}
      <group position={[0.22, 0, 0.05]}>
        <RoundedBox
          args={[3.14, 0.16, 2.48]}
          radius={0.035}
          smoothness={4}
          position={[0, -0.04, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color="#121116"
            roughness={0.34}
            metalness={0.62}
            envMapIntensity={1.4}
          />
        </RoundedBox>

        {/* Raised Beveled Basin Perimeter Rim Walls */}
        <RoundedBox
          args={[3.14, 0.1, 0.085]}
          radius={0.018}
          smoothness={3}
          position={[0, 0.135, 1.205]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#1a1820" roughness={0.28} metalness={0.72} />
        </RoundedBox>
        <RoundedBox
          args={[3.14, 0.1, 0.085]}
          radius={0.018}
          smoothness={3}
          position={[0, 0.135, -1.105]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#1a1820" roughness={0.28} metalness={0.72} />
        </RoundedBox>
        <RoundedBox
          args={[0.085, 0.1, 2.48]}
          radius={0.018}
          smoothness={3}
          position={[-1.528, 0.135, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#1a1820" roughness={0.28} metalness={0.72} />
        </RoundedBox>
        <RoundedBox
          args={[0.085, 0.1, 2.48]}
          radius={0.018}
          smoothness={3}
          position={[1.528, 0.135, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial color="#1a1820" roughness={0.28} metalness={0.72} />
        </RoundedBox>

        {/* Twin Machined Rear Hinges */}
        {[-0.95, 0.95].map((hx, idx) => (
          <RoundedBox
            key={idx}
            args={[0.16, 0.055, 0.07]}
            radius={0.01}
            smoothness={2}
            position={[hx, 0.185, -1.12]}
            castShadow
          >
            <meshStandardMaterial color="#4e505e" roughness={0.22} metalness={0.92} />
          </RoundedBox>
        ))}

        {/* Hinged Upright Album-Cover Lid (1:1 Square Artwork Preserved) */}
        <group position={[0, 0.185, -1.13]} rotation={[-0.14, 0, 0]}>
          <RoundedBox
            args={[3.12, 1.72, 0.055]}
            radius={0.02}
            smoothness={3}
            position={[0, 0.86, 0]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color="#141319"
              roughness={0.34}
              metalness={0.5}
              envMapIntensity={1.25}
            />
          </RoundedBox>

          <mesh position={[0, 0.86, 0.029]} receiveShadow>
            <planeGeometry args={[2.94, 1.62]} />
            <meshStandardMaterial
              map={lidTexture}
              roughness={0.86}
              metalness={0.02}
              envMapIntensity={0.65}
            />
          </mesh>
        </group>
      </group>

      {/* Integrated Swirling Glossy Liquid Deck Surrounding the Vinyl */}
      <LiquidSurface
        sourcePosition={[0, 0]}
        poolCenter={[0.22, 0.05]}
        width={2.98}
        depth={2.32}
        position={[0.22, 0.148, 0.05]}
      />

      {/* Subtle Submerged Platter Collar Under Vinyl Edge */}
      <mesh position={[0, 0.146, 0]} receiveShadow>
        <cylinderGeometry args={[0.855, 0.865, 0.016, 72]} />
        <meshStandardMaterial color="#1f1e26" roughness={0.25} metalness={0.85} />
      </mesh>

      {/* Embedded Black Vinyl Record + Palette-Tuned Label */}
      <group ref={platterGroupRef} position={[0, 0.16, 0]}>
        <mesh castShadow receiveShadow>
          <cylinderGeometry args={[0.84, 0.84, 0.018, 80]} />
          <meshPhysicalMaterial
            color="#060608"
            roughness={0.36}
            metalness={0.08}
            clearcoat={0.55}
            clearcoatRoughness={0.18}
            bumpMap={bumpMap}
            bumpScale={0.095}
            roughnessMap={roughnessMap}
            envMapIntensity={0.85}
          />
        </mesh>

        {/* Central Album Artwork Label */}
        <mesh position={[0, 0.002, 0]} receiveShadow>
          <cylinderGeometry args={[0.275, 0.275, 0.019, 48]} />
          <meshStandardMaterial map={labelTexture} roughness={0.55} metalness={0.05} />
        </mesh>

        {/* Brushed Chrome Spindle */}
        <mesh position={[0, 0.028, 0]} castShadow>
          <cylinderGeometry args={[0.017, 0.017, 0.058, 20]} />
          <meshStandardMaterial color="#e4e6ee" roughness={0.14} metalness={0.96} />
        </mesh>
      </group>

      {/* Minimalist Tonearm Rest Post */}
      <group position={[0.92, 0.165, 0.44]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.018, 0.024, 0.068, 16]} />
          <meshStandardMaterial color="#343540" roughness={0.26} metalness={0.88} />
        </mesh>
      </group>

      {/* Chrome Tonearm Pedestal & Diagonal Articulated Arm */}
      <group position={[1.28, 0.16, -0.7]}>
        <mesh position={[0, 0.055, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.095, 0.115, 0.11, 32]} />
          <meshStandardMaterial
            color="#9fa4b2"
            roughness={0.2}
            metalness={0.94}
            envMapIntensity={1.6}
          />
        </mesh>

        <group ref={armYawRef} position={[0, 0.125, 0]} rotation={[0, ARM_PARK_YAW, 0]}>
          <RoundedBox args={[0.14, 0.075, 0.16]} radius={0.014} smoothness={3} castShadow>
            <meshStandardMaterial
              color="#cfd3de"
              roughness={0.18}
              metalness={0.96}
              envMapIntensity={1.65}
            />
          </RoundedBox>

          <group ref={armPitchRef} position={[0, 0.008, 0]}>
            <mesh position={[0, 0.018, -0.22]} castShadow>
              <cylinderGeometry args={[0.068, 0.068, 0.14, 28]} />
              <meshStandardMaterial
                color="#b8bcc9"
                roughness={0.18}
                metalness={0.96}
                envMapIntensity={1.6}
              />
            </mesh>
            <mesh position={[0, 0, -0.13]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.022, 0.022, 0.22, 20]} />
              <meshStandardMaterial color="#c9cdd8" roughness={0.16} metalness={0.96} />
            </mesh>

            <mesh position={[0, 0, 0.56]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[0.015, 0.018, 1.32, 20]} />
              <meshStandardMaterial
                color="#e3e6ef"
                roughness={0.14}
                metalness={0.98}
                envMapIntensity={1.8}
              />
            </mesh>

            <group position={[0, -0.006, 1.24]} rotation={[0, 0.24, 0]}>
              <RoundedBox args={[0.066, 0.028, 0.14]} radius={0.008} smoothness={2} castShadow>
                <meshStandardMaterial
                  color="#cfd3de"
                  roughness={0.18}
                  metalness={0.95}
                  envMapIntensity={1.7}
                />
              </RoundedBox>
              <mesh position={[0, -0.02, 0.02]} castShadow>
                <boxGeometry args={[0.04, 0.024, 0.072]} />
                <meshStandardMaterial color="#18171e" roughness={0.42} metalness={0.4} />
              </mesh>
              <mesh position={[0, -0.02, 0.06]}>
                <boxGeometry args={[0.022, 0.01, 0.01]} />
                <meshStandardMaterial
                  ref={chassisMatRef}
                  color="#e0889f"
                  emissive="#e0889f"
                  emissiveIntensity={0.25}
                  roughness={0.28}
                  metalness={0.75}
                />
              </mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
