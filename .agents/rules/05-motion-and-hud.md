# Motion & HUD Choreography

## GSAP Integration in React
- Always use `useGSAP()` from `@gsap/react` (with `scope` container ref) or explicit `gsap.context()` so all tweens and timelines are reverted cleanly on unmount and React StrictMode double-invocations.
- Never leave orphaned `gsap.to()` calls outside a managed context.

## Motion Separation: Stage vs. HUD
- **Liquid Stage:** Driven continuously by `useFrame` + Web Audio uniforms + pointer inertia. Do not fight `useFrame` by tweening the same shader uniforms with GSAP unless coordinating a discrete state transition (e.g., track-change impulse or idle-to-active morph).
- **HUD & Chrome:** Driven by GSAP timelines or CSS transitions for crisp, interruptible state changes:
  - Track change transitions (title/artist crossfade or kinetic mask reveal).
  - Playlist/drawer open & close choreography.
  - Idle HUD fade-back (optional subtle dimming when user pointer is inactive, immediately restored on pointer move or keyboard focus).

## Motion Discipline
- Use GPU-composited properties (`transform`, `opacity`, `clip-path`) for HUD animations; avoid animating `width`, `height`, `top`, `left`, or `blur` radius on large layers.
- Ensure every interactive animation is interruptible (`overwrite: 'auto'`) so rapid clicking (e.g., skipping tracks quickly) never queues stale transitions.
- Motion must clarify state (playing, paused, seeking, buffering, track switch)—never animate purely for decoration.
