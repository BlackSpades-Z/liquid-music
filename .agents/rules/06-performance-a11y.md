# Performance & Accessibility Standards

## Rendering & Memory Performance
- **DPR Clamping:** Clamp `<Canvas dpr={[1, 2]}>` (or `Math.min(window.devicePixelRatio, 2)`) to prevent 3x/4x mobile/retina fill-rate bottlenecks on full-screen fragment shaders.
- **Zero Per-Frame Allocations:** No `new` object/array/vector/color allocations inside `useFrame`, `requestAnimationFrame`, or FFT sampling loops.
- **Adaptive Quality:** Keep draw calls minimal (ideally 1–3 meshes/passes for the liquid stage) and pause or throttle heavy rendering when `document.hidden` is true.
- **Asset & Bundle Hygiene:** Lazy-load non-critical overlays/drawers if heavy; keep initial bundle lean and avoid unused 3D helpers.

## Reduced Motion Support
- Respect `window.matchMedia('(prefers-reduced-motion: reduce)')` and CSS `@media (prefers-reduced-motion: reduce)`:
  - Dampen shader displacement speed/amplitude and disable camera/HUD kinetic transitions when reduced motion is preferred, while keeping audio playback and static/gentle visual feedback functional.

## Keyboard & Screen Reader Accessibility (WCAG 2.2)
- Use semantic HTML (`<main>`, `<button>`, `<input type="range">` or `role="slider"` with `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext` for seekbar and volume).
- Every icon-only button (Play/Pause, Next, Previous, Mute, Playlist Toggle) **must** have a clear, dynamic `aria-label` (e.g., `"Play"`, `"Pause"`, `"Mute"`, `"Unmute"`).
- Support standard media keyboard shortcuts (when focus is not inside a text input):
  - `Space` / `K`: Play / Pause
  - `ArrowLeft` / `ArrowRight`: Seek backward / forward
  - `ArrowUp` / `ArrowDown`: Volume up / down
  - `M`: Mute / Unmute
- Maintain visible `:focus-visible` focus rings with sufficient contrast over the dark/liquid canvas, and mark the decorative WebGL `<canvas>` with `aria-hidden="true"` so screen readers focus cleanly on the player controls.
