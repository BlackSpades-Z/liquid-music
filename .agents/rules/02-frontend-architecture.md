# Frontend Architecture — Separation of Concerns

## Module Boundaries
Keep the four core domains strictly decoupled:
1. **`audio/` (Audio Engine):** Pure TypeScript/JavaScript module managing `AudioContext`, `HTMLAudioElement` or `AudioBufferSourceNode`, `GainNode`, and `AnalyserNode`. Exposes imperative methods (`load`, `play`, `pause`, `seek`, `setVolume`) and a mutable `AudioMetrics` object updated in-place.
2. **`scene/` & `shaders/` (Visual Renderer):** React Three Fiber `<Canvas>` and Three.js `ShaderMaterial` components. Reads `AudioMetrics` directly inside `useFrame` via refs/module references.
3. **`state/` (Playback State):** Lightweight React state (or `zustand` if needed) **only** for discrete UI state: `currentTrack`, `isPlaying`, `duration`, `volume`, `isMuted`, `playlistOpen`, and coarse `currentTime` (throttled for display).
4. **`components/` (HUD & Controls):** Presentational and interactive UI controls (transport, track switcher, accessible seekbar, volume).

## Critical Frame-Loop Rule
- **Never** call `React.setState` or dispatch store updates on every `requestAnimationFrame` / `useFrame` tick for FFT/amplitude data.
- **Never** pass 60fps audio arrays (`frequencyData`, `bass`, `mid`, `treble`) as React props down the component tree.
- High-frequency audio data flows **imperatively** from `AudioEngine` -> `useFrame` -> `material.uniforms.*.value`.
- Coarse UI timecode updates should be throttled (e.g., ~4–10 Hz or on integer-second boundary changes) or updated via direct DOM ref text/transform where appropriate.
