import { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { audioEngine } from '../../audio/AudioEngine';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const PORTAL_SPECS = [
  { id: 0, x: -18, y: -38, size: 3 },
  { id: 1, x: 22, y: -24, size: 2.5 },
  { id: 2, x: -28, y: 14, size: 2 },
  { id: 3, x: 16, y: 42, size: 3.5 },
  { id: 4, x: -10, y: 66, size: 2 },
  { id: 5, x: 26, y: -62, size: 2.5 },
];

export function PortalLoader({ isSceneReady, onComplete }) {
  const rootRef = useRef(null);
  const veilRef = useRef(null);
  const wordLeftRef = useRef(null);
  const wordRightRef = useRef(null);
  const slitCoreRef = useRef(null);
  const auraBloomRef = useRef(null);
  const rimHaloRef = useRef(null);
  const hintRef = useRef(null);
  const specksRef = useRef(null);

  const ctxRef = useRef(null);
  const expandStartedRef = useRef(false);
  const introDoneRef = useRef(false);
  const sceneReadyRef = useRef(isSceneReady);
  const [phaseHint, setPhaseHint] = useState('Click anywhere to enter with sound');

  const reducedMotion = useReducedMotion();

  useEffect(() => {
    sceneReadyRef.current = isSceneReady;
  }, [isSceneReady]);

  const startPortalExpansion = useCallback(() => {
    if (expandStartedRef.current) return;
    expandStartedRef.current = true;

    const root = rootRef.current;
    const veil = veilRef.current;
    if (!root || !veil) {
      onComplete?.();
      return;
    }

    if (reducedMotion) {
      gsap.to(root, {
        opacity: 0,
        duration: 0.4,
        ease: 'power2.out',
        onComplete: () => onComplete?.(),
      });
      return;
    }

    const runExpansion = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxRadius = Math.ceil(Math.hypot(vw, vh) * 0.78);
      const apertureRx = vw <= 640 ? 78 : 138;
      const apertureRy = vh <= 640 ? 165 : 265;

      const portalProxy = {
        rx: parseFloat(getComputedStyle(veil).getPropertyValue('--portal-rx')) || 6,
        ry: parseFloat(getComputedStyle(veil).getPropertyValue('--portal-ry')) || 110,
      };

      const applyMask = () => {
        veil.style.setProperty('--portal-rx', `${portalProxy.rx.toFixed(1)}px`);
        veil.style.setProperty('--portal-ry', `${portalProxy.ry.toFixed(1)}px`);
        if (rimHaloRef.current) {
          rimHaloRef.current.style.width = `${(portalProxy.rx * 2.04).toFixed(1)}px`;
          rimHaloRef.current.style.height = `${(portalProxy.ry * 2.04).toFixed(1)}px`;
        }
      };

      const tl = gsap.timeline({
        defaults: { overwrite: 'auto' },
        onComplete: () => onComplete?.(),
      });

      // Step 5: Narrow vertical slit opens into a dimensional portal aperture
      tl.to(
        portalProxy,
        {
          rx: apertureRx,
          ry: apertureRy,
          duration: 0.52,
          ease: 'power2.inOut',
          onUpdate: applyMask,
        },
        0
      );

      tl.to(
        slitCoreRef.current,
        {
          opacity: 0,
          scaleX: 4,
          duration: 0.36,
          ease: 'power2.out',
        },
        0.05
      );

      tl.fromTo(
        rimHaloRef.current,
        { opacity: 0.25 },
        { opacity: 0.92, duration: 0.44, ease: 'power2.out' },
        0.06
      );

      // Step 6: Portal expands dramatically in width and height revealing live turntable scene
      tl.to(
        portalProxy,
        {
          rx: maxRadius,
          ry: maxRadius,
          duration: 0.88,
          ease: 'power3.inOut',
          onUpdate: applyMask,
        },
        0.5
      );

      tl.to(
        rimHaloRef.current,
        {
          opacity: 0,
          duration: 0.65,
          ease: 'power2.out',
        },
        0.65
      );

      tl.to(
        auraBloomRef.current,
        {
          scale: 2.2,
          opacity: 0,
          duration: 0.85,
          ease: 'power2.out',
        },
        0.44
      );

      // Step 7: Wordmark parts slightly outward & dissolves smoothly as portal fills viewport
      tl.to(
        wordLeftRef.current,
        {
          x: -38,
          opacity: 0,
          scale: 1.04,
          duration: 0.56,
          ease: 'power2.out',
        },
        0.26
      );
      tl.to(
        wordRightRef.current,
        {
          x: 38,
          opacity: 0,
          scale: 1.04,
          duration: 0.56,
          ease: 'power2.out',
        },
        0.26
      );
      tl.to(
        [hintRef.current, specksRef.current],
        {
          opacity: 0,
          duration: 0.32,
          ease: 'power2.out',
        },
        0.15
      );

      // Step 8: Clean final veil fade so zero mask artifact lingers
      tl.to(
        root,
        {
          opacity: 0,
          duration: 0.3,
          ease: 'power2.out',
        },
        1.12
      );
    };

    if (ctxRef.current) {
      ctxRef.current.add(runExpansion);
    } else {
      runExpansion();
    }
  }, [onComplete, reducedMotion]);

  // Trigger user-gesture playback + immediate portal entry if clicked or key-pressed
  const handleEnterWithGesture = useCallback(() => {
    setPhaseHint('Entering Liquid Music');
    audioEngine.play().catch(() => {
      // AudioEngine already resets state if blocked; avoid uncaught rejection
    });
    startPortalExpansion();
  }, [startPortalExpansion]);

  // Initial Steps 1–4 entrance timeline + scene readiness gate
  useEffect(() => {
    const root = rootRef.current;
    const veil = veilRef.current;
    if (!root || !veil) return;

    const ctx = gsap.context(() => {
      if (reducedMotion) {
        introDoneRef.current = true;
        if (sceneReadyRef.current) {
          startPortalExpansion();
        }
        return;
      }

      const slitProxy = { rx: 0, ry: 0 };
      const updateSlit = () => {
        veil.style.setProperty('--portal-rx', `${slitProxy.rx.toFixed(1)}px`);
        veil.style.setProperty('--portal-ry', `${slitProxy.ry.toFixed(1)}px`);
        if (rimHaloRef.current) {
          rimHaloRef.current.style.width = `${(slitProxy.rx * 2.04).toFixed(1)}px`;
          rimHaloRef.current.style.height = `${(slitProxy.ry * 2.04).toFixed(1)}px`;
        }
      };

      const introTl = gsap.timeline({
        onComplete: () => {
          introDoneRef.current = true;
          if (sceneReadyRef.current) {
            startPortalExpansion();
          }
        },
      });

      // Step 2: LIQUID and MUSIC reveal from opposite sides around a central gap
      introTl.fromTo(
        wordLeftRef.current,
        { x: -46, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.85, ease: 'power3.out' },
        0.12
      );
      introTl.fromTo(
        wordRightRef.current,
        { x: 46, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.85, ease: 'power3.out' },
        0.12
      );

      // Step 3: Narrow vertical slit of light ignites between the words
      introTl.fromTo(
        slitCoreRef.current,
        { scaleY: 0, opacity: 0 },
        { scaleY: 1, opacity: 1, duration: 0.62, ease: 'power2.out' },
        0.48
      );

      // Step 4: Red / rose-pink aura blooms gradually around the slit
      introTl.fromTo(
        auraBloomRef.current,
        { scale: 0.4, opacity: 0 },
        { scale: 1, opacity: 0.92, duration: 0.85, ease: 'power2.out' },
        0.56
      );

      introTl.fromTo(
        specksRef.current,
        { opacity: 0 },
        { opacity: 0.75, duration: 0.7, ease: 'power2.out' },
        0.7
      );

      // Slit cracks slightly open showing initial crimson depth behind the mask
      introTl.to(
        slitProxy,
        {
          rx: 5,
          ry: 108,
          duration: 0.65,
          ease: 'power2.out',
          onUpdate: updateSlit,
        },
        0.9
      );

      introTl.fromTo(
        hintRef.current,
        { opacity: 0, y: 6 },
        { opacity: 0.72, y: 0, duration: 0.5, ease: 'power2.out' },
        0.82
      );
    }, rootRef);

    ctxRef.current = ctx;

    // Fallback safety timer guarantees portal never remains stuck if cover image stalls
    const fallbackTimer = window.setTimeout(() => {
      sceneReadyRef.current = true;
      startPortalExpansion();
    }, 3600);

    return () => {
      window.clearTimeout(fallbackTimer);
      ctx.revert();
    };
  }, [reducedMotion, startPortalExpansion]);

  // Proceed once scene & THE MOON cover finish initializing after intro build-up
  useEffect(() => {
    if (isSceneReady && introDoneRef.current && !expandStartedRef.current) {
      startPortalExpansion();
    }
  }, [isSceneReady, startPortalExpansion]);

  // Allow Enter / Space keyboard gesture to enter with audio playback (capture prevents double toggle)
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopImmediatePropagation();
        handleEnterWithGesture();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [handleEnterWithGesture]);

  return (
    <div
      ref={rootRef}
      className="portal-loader"
      role="dialog"
      aria-modal="true"
      aria-label="Entering Liquid Music"
      onClick={handleEnterWithGesture}
    >
      {/* Obsidian Veil with expanding elliptical portal mask revealing real 3D scene */}
      <div ref={veilRef} className="portal-obsidian-veil" aria-hidden="true" />

      {/* Volumetric crimson/rose glow, vertical light slit, and subtle aperture rim */}
      <div className="portal-aura-stage" aria-hidden="true">
        <div ref={auraBloomRef} className="portal-aura-bloom" />
        <div ref={rimHaloRef} className="portal-rim-halo" />
        <div ref={slitCoreRef} className="portal-slit-core" />
        <div ref={specksRef} className="portal-specks">
          {PORTAL_SPECS.map((s) => (
            <span
              key={s.id}
              className="portal-speck"
              style={{
                '--sx': `${s.x}px`,
                '--sy': `${s.y}px`,
                '--ss': `${s.size}px`,
                '--sd': `${s.id * 0.45}s`,
              }}
            />
          ))}
        </div>
      </div>

      {/* Symmetric Wordmark Separated by Central Portal Gap */}
      <div className="portal-wordmark" aria-hidden="true">
        <span ref={wordLeftRef} className="portal-word portal-word--left">
          LIQUID
        </span>
        <span className="portal-gap" />
        <span ref={wordRightRef} className="portal-word portal-word--right">
          MUSIC
        </span>
      </div>

      <p ref={hintRef} className="portal-hint">
        {phaseHint}
      </p>
    </div>
  );
}
