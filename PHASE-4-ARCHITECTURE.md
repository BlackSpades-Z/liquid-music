# Phase 4 — Immersive Liquid Music Player: Audio & Visual Architecture

**Project:** `C:\Users\Asus\.gemini\antigravity\scratch\Immersive-music-player`  
**Stack Baseline:** React `19.3.1`, Vite `8.4.1`, Three.js `0.187.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9`, `gsap` `3.15.1`, `zustand` `5.1.0`, Native Web Audio API  
**Status:** Architecture Planning Document (No implementation started)

---

## 1. Liquid Rendering Research & Evaluation

### 1.1 Candidate Techniques

| Approach | How It Works | Visual Possibilities | Performance | Complexity | Suitability |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Procedural GLSL Shaders (Vertex + Fragment)** | Vertex shader displaces a high-subdivision mesh using 3D Simplex/Curl noise; fragment shader computes analytical/finite-difference normals, Fresnel, and lighting. | Organic 3D mercury/oil-drop morphing, surface ripples, iridescent rims, zero texture seams. | **High** (1 draw call, bounded octaves, mobile-friendly with `dpr={[1, 2]}`). | Medium | **High** — Ideal primary core. |
| **2. Fragment-Only Fluid Distortion (2D)** | Full-screen quad running layered FBM/domain-warped noise in UV space. | Flowing ink, aurora, liquid marble backdrops. | **High** (1 quad, fragment-bound). | Low–Medium | **High** as a subtle atmospheric backdrop behind the 3D form. |
| **3. Metaballs / Raymarched SDF Merging** | Raymarching signed distance fields with `smin` (smooth minimum) blending multiple spheres in a fragment shader. | True splitting and merging droplets. | **Low–Medium** (64+ raymarch steps per pixel; heavy on mobile/Retina). | High | **Medium** — Visually striking but expensive on mobile GPUs. |
| **4. Physical Refraction & Transmission (`MeshPhysicalMaterial`)** | Three.js renders opaque objects into an internal `transmissionRenderTarget`, then samples mipmaps with IOR/thickness. | Photorealistic glass/water refraction. | **Low–Medium** (extra full-scene render pass + mipmap generation every frame). | Low (built-in) | **Low–Medium** — Extra render pass overhead isn't justified if procedural Fresnel/dispersion achieves the mood. |
| **5. Screen-Space Distortion & Chromatic Aberration** | Post-processing pass offsetting RGB channels radially or along velocity/bass gradients. | Subtle lens dispersion and transient impact. | **Medium** (adds post-process FBO pass). | Low–Medium | **Optional** — Better baked directly into the liquid fragment shader's Fresnel rim to save a pass. |
| **6. GPU Ping-Pong FBO Fluid Simulation (Navier-Stokes)** | Multi-pass advection, divergence, Jacobi pressure solver (20–40 iterations), and gradient subtraction across `WebGLRenderTarget` pairs. | Physically accurate swirls, vortices, interactive pointer wakes. | **Low–Medium** (many FBO switches/frame; tricky on half-float mobile GPUs). | Very High | **Low** for core MVP — Overkill for music reactivity; hard to art-direct silhouette. |
| **7. Three.js `ShaderMaterial` vs. `onBeforeCompile`** | Custom `ShaderMaterial` gives full GLSL ES 3.00 control (with `#include <tonemapping_fragment>` and `#include <colorspace_fragment>`). `onBeforeCompile` patches built-in PBR shaders. | `ShaderMaterial` excels at bespoke liquid surfaces; `onBeforeCompile` helps only if full PBR shadows/IBL are needed. | **High** (`ShaderMaterial` compiles leaner programs). | Medium | **High** — `ShaderMaterial` is cleaner and more maintainable across Three.js upgrades. |

### 1.2 Procedural Shader vs. Physical Fluid Simulation

- **Physical Fluid Simulation (Navier-Stokes FBOs):** Produces authentic 2D velocity curls and pointer trails, but requires 6–10+ render passes per frame, float/half-float texture extensions, and careful stability tuning. It also tends to look like a 2D ink tank rather than a sculptural 3D instrument.
- **Procedural GLSL Morphing (3D Noise + Domain Warping):** Gives deterministic, sculpture-like 3D silhouettes, crisp specular/Fresnel highlights, 60fps stability on mid-tier laptops and phones, and direct mathematical mapping from audio bands to amplitude, frequency, and flow speed.

### 1.3 Recommended Rendering Approach

**Hybrid Two-Layer Procedural GLSL Architecture:**
1. **Primary Focal Object (3D Sculptural Liquid Core):** A subdivided `IcosahedronGeometry` (e.g., detail `5`–`6` on desktop, adaptive `4` on mobile) using a custom `THREE.ShaderMaterial`.
   - **Vertex Shader:** Multi-octave 3D Simplex + Curl-style domain warping driven by `uTime`, `uBass`, `uLowMid`, and `uPointer` inertia, recomputing perturbed normals via finite differences (or analytical gradient) for crisp lighting.
   - **Fragment Shader:** Dark obsidian-mercury base with Schlick Fresnel rim, dual-tone subsurface/iridescent tinting, and subtle RGB chromatic dispersion along grazing angles (`uTreble` + `uHighMid` modulated).
2. **Secondary Atmospheric Backdrop (Full-Screen Plane):** A low-cost 2D domain-warped gradient shader behind the core that shifts subtle luminance and vignette warmth with overall `uEnergy`, grounding the stage without competing with the 3D liquid form.

---

## 2. Audio Engine Architecture (Native Web Audio API)

### 2.1 Web Audio Graph & Node Evaluation

- **`HTMLAudioElement`:** Handles streaming, seeking, duration metadata, and codec decoding for local `File`/`Blob` URLs (`URL.createObjectURL(file)`) with minimal memory footprint compared to decoding entire tracks into `AudioBuffer`s upfront.
- **`AudioContext`:** Created lazily or resumed inside a user gesture (`Play` click, file drop/select, or keyboard shortcut) to satisfy browser autoplay policies.
- **`MediaElementAudioSourceNode`:** Bridges `<audio>` into the Web Audio graph. *(Constraint: Must only be created once per `HTMLAudioElement` instance; reuse the same `<audio>` element across track switches by swapping `audio.src`.)*
- **`AnalyserNode`:** Configured with `fftSize = 2048` (`frequencyBinCount = 1024`) and `smoothingTimeConstant = 0.78`. Reads into pre-allocated `Uint8Array(1024)` buffers (`frequencyData` and `timeDomainData`).
- **`GainNode`:** Controls master output volume and smooth mute/fade ramps (`gain.setTargetAtTime`) without mutating the `AnalyserNode` tap if placed after the analyser—or before it if visual energy should reflect volume. *(Recommendation: `Source -> Analyser -> Gain -> Destination` so visuals remain reactive even at low listening volumes, while attenuating to `0` when paused.)*
- **`AudioBuffer` (Optional Future Enhancement):** Only needed later if we generate a static full-track waveform preview for the seekbar via `OfflineAudioContext` / `decodeAudioData`. Not required for real-time playback/FFT.

### 2.2 Playback & Lifecycle Handling

- **Local File Loading:** Accept `<input type="file" accept="audio/*">` and drag-and-drop. Create `ObjectURL` per track; call `URL.revokeObjectURL(prevUrl)` when removed or on engine teardown.
- **Play / Pause:** Resume `AudioContext` if `'suspended'`, then call `audioElement.play()` / `audioElement.pause()`. Sync discrete `isPlaying` state to Zustand.
- **Seeking:** Set `audioElement.currentTime = targetTime`. Guard against `NaN` duration before metadata loads (`loadedmetadata` event).
- **Volume & Mute:** Update `gainNode.gain` smoothly and sync discrete `volume` / `isMuted` to Zustand.
- **Track Duration & Current Time:** Update `duration` on `loadedmetadata`. Throttle `currentTime` updates to React/Zustand (e.g., ~5 Hz or via a dedicated RAF/timeupdate listener updating a ref-bound DOM element) so the 60fps WebGL loop never triggers React tree re-renders.
- **Track Switching:** Pause cleanly, swap `audioElement.src`, reset `currentTime = 0`, wait for `canplay` / `loadedmetadata`, and auto-play if previously playing.
- **Cleanup:** On app unmount, pause audio, disconnect nodes, close `AudioContext`, and revoke all active `ObjectURL`s.

### 2.3 Frequency Band Extraction, Normalization & Smoothing

Rather than hardcoding arbitrary FFT bin indices, compute bin ranges dynamically from `sampleRate = audioContext.sampleRate` and `fftSize = analyser.fftSize` (`binHz = sampleRate / fftSize`):

1. **Sub-Bass / Bass (`20 Hz – 250 Hz`):** Weight lower bins slightly higher for kick/sub warmth.
2. **Low Mids (`250 Hz – 800 Hz`):** Body, snare weight, bass harmonics.
3. **High Mids (`800 Hz – 2500 Hz`):** Vocals, synths, guitars, melodic presence.
4. **Treble (`2500 Hz – 12000 Hz`):** Hi-hats, air, shimmer, transients.
5. **Overall Energy & Spectral Flux:** Weighted RMS/mean across `20 Hz – 12000 Hz`, plus positive frame-to-frame delta for subtle transient impulses.

**Processing Pipeline (Zero Allocations):**
- Call `analyser.getByteFrequencyData(this.frequencyData)` once per frame inside `AudioEngine.update(delta)`.
- Average each band's bins and normalize by `255.0` -> raw `[0, 1]`.
- Apply a gentle noise-gate & response curve (e.g., `Math.pow(Math.max(0, raw - floor) / (1 - floor), 1.35)`).
- Apply **asymmetric exponential smoothing** (`attack` faster than `release`, scaled by `delta` for frame-rate independence):
  - Rising: `alpha = 1 - Math.exp(-delta * attackRate)`
  - Falling: `alpha = 1 - Math.exp(-delta * releaseRate)`
- Write results into `audioEngine.metrics` (`{ bass, lowMid, highMid, treble, energy, flux }`). When paused, decay all metrics smoothly toward `0.0`.

---

## 3. Audio-to-Liquid Mapping

To avoid a cheesy "bouncing sphere," map audio bands to **physical fluid properties** with distinct time constants:

| Audio Input | Curve & Attack/Release | Liquid Visual Response |
| :--- | :--- | :--- |
| **Sub-Bass / Bass** (`20–250 Hz`) | Power curve `^1.4`, fast attack (`14`), medium-slow release (`4.5`) | **Primary Volume & Displacement:** Low-frequency global swell, subtle scale breathing (`1.0` -> `1.14`), and broad 3D vertex displacement amplitude. |
| **Low Mids** (`250–800 Hz`) | Linear-soft `^1.1`, medium attack (`8`), slow release (`3.0`) | **Macro Flow & Drift:** Modulates domain-warping advection speed and large-scale organic lobe rotation so the liquid glides through phrases. |
| **High Mids** (`800–2500 Hz`) | Power curve `^1.25`, snappy attack (`12`), medium release (`6.0`) | **Surface Ripples:** Increases secondary spatial frequency of vertex noise and perturbs surface normals for finer liquid undulations. |
| **Treble** (`2500–12000 Hz`) | Noise-gated `> 0.08`, fast attack (`18`), fast release (`9.0`) | **Specular Shimmer & Chromatic Rim:** Drives Fresnel intensity, specular sharpness, and subtle RGB edge dispersion without shaking the silhouette. |
| **Overall Energy / Flux** | Heavily damped (`2.5`) | **Time Dilation & Backdrop Glow:** Smoothly accelerates `uTime` accumulation (`uFlowTime += delta * (0.35 + energy * 1.1)`) and warms the backdrop vignette. |
| **Silence / Paused** | Smooth decay to `0.0` | **Calm Idle State:** Slow, viscous breathing (`0.25 Hz` gentle undulation) with low-contrast obsidian-mercury sheen—never frozen dead. |

---

## 4. Player Architecture & State Separation

### 4.1 Component & Module Boundaries

- **`AudioEngine` (`src/audio/AudioEngine.js`):** Imperative singleton/class owning Web Audio nodes, `<audio>` element, FFT buffers, and `metrics`.
- **`useAudioStore` (`src/store/audioStore.js`):** Zustand store holding **only discrete UI state**:
  - `tracks` (queue metadata: `id`, `name`, `artist`, `duration`, `objectUrl`)
  - `currentTrackId`, `isPlaying`, `isLoading`, `error`
  - `volume`, `isMuted`, `isPlaylistOpen`
  - `currentTime` (throttled for display)
- **`LiquidScene` (`src/scene/LiquidScene.jsx`) & `LiquidCore` (`src/scene/LiquidCore.jsx`):** Reads `audioEngine.metrics` directly inside `useFrame((_, delta) => ...)` and mutates `material.uniforms.*.value`. Zero Zustand subscriptions inside `useFrame` (except reading `isPlaying` via `useAudioStore.getState().isPlaying` or ref if needed).
- **UI / HUD (`src/components/`):**
  - `Player.jsx`: Root `<main className="player-shell">`, drag-and-drop audio handler, keyboard shortcut listener (`Space`/`K`, `ArrowLeft`/`ArrowRight`, `ArrowUp`/`ArrowDown`, `M`).
  - `Visualizer.jsx`: `aria-hidden="true"` full-bleed stage wrapping `LiquidScene`.
  - `Controls/TrackHeader.jsx`: Active track title, artist/filename, and "Load Audio" trigger.
  - `Controls/TransportBar.jsx`: Play/Pause, Prev/Next, accessible `<input type="range">` or ARIA slider seekbar with `tabular-nums` timecodes, and Volume/Mute control.
  - `Controls/QueueDrawer.jsx`: Lazy-loaded / GSAP-animated playlist drawer + empty/error states.

### 4.2 State States Covered
- **Empty State:** Minimal prompt on the calm idle liquid stage inviting the user to drop or select local audio files (`.mp3`, `.wav`, `.flac`, `.ogg`, `.m4a`).
- **Loading State:** Subtle HUD indicator while metadata/buffers initialize.
- **Error State:** Non-intrusive dismissible banner if an audio file fails to decode or WebGL context is unavailable.

---

## 5. Technical Architecture & Lifecycle

### 5.1 Stack Assessment
The currently installed dependencies (`react`, `react-dom`, `vite`, `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `zustand`) are **sufficient**. No extra npm packages are needed right now. *(Optional later: `@gsap/react` if `useGSAP` sugar is preferred over `gsap.context()`, though `gsap.context()` works out of the box.)*

### 5.2 Key Engineering Safeguards
- **Uniform Stability:** Memoize the `uniforms` object with `useMemo` so React re-renders never recreate `ShaderMaterial` or recompile GLSL programs.
- **Canvas & DPR:** `<Canvas dpr={[1, 2]} gl={{ antialias: true, powerPreference: 'high-performance' }}>`.
- **WebGL Disposal & Context Loss:** Dispose geometries and `ShaderMaterial` in `useEffect` cleanup; attach `webglcontextlost` (`e.preventDefault()`) and `webglcontextrestored` listeners on `gl.domElement`.
- **Visibility & Mobile Limits:** Pause FFT/shader time accumulation when `document.hidden` is true; reduce icosahedron detail/noise octaves on coarse-pointer/low-core devices if needed.
- **Code Splitting:** Lazy-load `QueueDrawer` with `React.lazy` + `Suspense` so initial paint prioritizes the WebGL stage and transport controls.

---

## 6. Visual Direction & Asset Requirements

### 6.1 Aesthetic Evaluation
- **Chosen Direction:** **Obsidian-Mercury with Subtle Chromatic Rim** — a dark, high-contrast listening instrument where a sculpted, viscous dark-liquid core catches cool silver/slate specular highlights and subtle audio-driven iridescent dispersion along its silhouette.
- **Why:** Avoids generic neon-purple AI gradients, avoids bright white SaaS cards, keeps HUD typography razor-sharp over dark space, and achieves rich depth **100% procedurally** without heavy external HDRIs or 3D models.

### 6.2 Asset Requirements
- **Environment Maps / HDRI:** Not required initially (analytical studio rim + hemisphere + procedural gradient reflection in GLSL keeps bundle size tiny and avoids network/CORS stalls).
- **Noise Textures / Normal Maps:** Not required initially (3D Simplex/Curl noise and finite-difference normals in GLSL are seamless and resolution-independent).
- **Custom 3D Models:** Not required (`IcosahedronGeometry` provides uniform vertex distribution for isotropic liquid displacement).
- **Album Artwork:** Optional later (can parse ID3/metadata or derive subtle accent tint from filename/track palette; not required for MVP).
- **Audio Samples:** Local user-loaded audio files first; 1–2 small CC0 demo tracks in `src/assets/` can be added later as an optional quick-try preset.

---

## 7. Final Architecture Diagrams & Structure

### 7.1 Component Hierarchy
```mermaid
flowchart TD
  App["App.jsx"] --> Player["Player.jsx (Shell, Dropzone, Shortcuts)"]
  Player --> Visualizer["Visualizer.jsx (aria-hidden Stage)"]
  Player --> TrackHeader["TrackHeader.jsx (Title, Load File)"]
  Player --> TransportBar["TransportBar.jsx (Play/Pause, Seek, Volume)"]
  Player --> QueueDrawer["QueueDrawer.jsx (Lazy Playlist & Empty/Error)"]
  Visualizer --> LiquidScene["LiquidScene.jsx (R3F Canvas)"]
  LiquidScene --> LiquidCore["LiquidCore.jsx (3D Liquid ShaderMaterial)"]
  LiquidScene --> Backdrop["BackdropPlane.jsx (2D Ambient Shader)"]
```

### 7.2 Data Flow Diagram (Decoupled 60fps Loop vs. React UI)
```mermaid
flowchart LR
  File["Local Audio File / ObjectURL"] --> AudioEl["HTMLAudioElement"]
  AudioEl -->|"MediaElementSource"| Analyser["AnalyserNode (FFT 2048)"]
  Analyser -->|"GainNode"| Dest["AudioDestination"]
  Analyser -->|"Pre-allocated Uint8Array"| Engine["AudioEngine.update(delta)"]
  Engine -->|"Smoothed Mutable Metrics"| UseFrame["R3F useFrame()"]
  UseFrame -->|"Direct Uniform Mutation"| Shaders["GLSL ShaderMaterial Uniforms"]
  AudioEl -->|"Throttled Events (play, pause, time)"| Store["Zustand audioStore"]
  Store -->|"Discrete UI Re-renders"| HUD["Player HUD & Transport"]
```

### 7.3 Rendering Pipeline
```mermaid
flowchart LR
  Metrics["uBass, uLowMid, uHighMid, uTreble, uEnergy"] --> Vertex["Vertex Shader: 3D Simplex + Curl Displacement"]
  Vertex --> Normals["Finite-Difference Normal Perturbation"]
  Normals --> Fragment["Fragment Shader: Obsidian Base + Fresnel + Chromatic Rim"]
  Fragment --> Tone["#include <tonemapping_fragment> + <colorspace_fragment>"]
  Tone --> Screen["WebGL Canvas (dpr 1..2)"]
```

### 7.4 Proposed Folder Structure
```text
src/
  audio/
    AudioEngine.js          # Web Audio graph, file loading, FFT band smoothing
    frequencyBands.js       # Hz-to-bin mapping & asymmetric attack/release helpers
  scene/
    LiquidScene.jsx         # R3F Canvas, DPR, context-loss guard, camera & lights
    LiquidCore.jsx          # 3D liquid mesh, memoized uniforms, useFrame driver
    BackdropPlane.jsx       # Subtle ambient background gradient plane
  shaders/
    noise3d.glsl.js         # Reusable 3D Simplex / Curl GLSL chunks
    liquid.vert.js          # Vertex displacement + normal perturbation
    liquid.frag.js          # Obsidian-mercury lighting, Fresnel, chromatic rim
    backdrop.frag.js        # Low-cost ambient backdrop shader
  store/
    audioStore.js           # Discrete playback/queue/volume/error state
  hooks/
    useAudioShortcuts.js    # Keyboard controls (Space, K, Arrows, M)
    useReducedMotion.js     # prefers-reduced-motion media query hook
  components/
    Player/
      Player.jsx            # Main shell, file dropzone, HUD layout
    Visualizer/
      Visualizer.jsx        # aria-hidden WebGL container
    Controls/
      TrackHeader.jsx       # Track identity + file picker button
      TransportBar.jsx      # Play/Pause, Prev/Next, Seekbar, Volume/Mute
      QueueDrawer.jsx       # Lazy-loaded track queue drawer
  styles/
    index.css               # Base reset, typography, HUD tokens, focus-visible
  utils/
    formatTime.js           # mm:ss formatting
```

### 7.5 Technical Risks & Mitigations
- **Autoplay / Suspended `AudioContext`:** Always call `audioEngine.init()` + `await audioEngine.resume()` inside user-gesture handlers.
- **`MediaElementAudioSourceNode` Double-Bind Error:** Create the `<audio>` element and `MediaElementAudioSourceNode` once per `AudioEngine` lifecycle; swap `audio.src` only.
- **Mobile GPU Fill-Rate Bottleneck:** Clamp `dpr={[1, 2]}`, cap FBM/noise octaves at `3`, and keep the scene to `2` draw calls (`LiquidCore` + `BackdropPlane`).
- **60fps React Re-render Jitter:** Keep FFT arrays and smoothed band metrics in `audioEngine.metrics` outside Zustand; throttle `currentTime` UI updates.
- **Reduced Motion Accessibility:** Dampen vertex displacement and flow speed when `prefers-reduced-motion: reduce` is active.

---

## 8. Final Recommendations & Ordered Roadmap

### What to Build First & Independent Experiments
1. **Build First:** `AudioEngine.js` + `frequencyBands.js` with local file loading and a minimal console/bar debug readout (or uniform feed) to verify clean `AudioContext` resume, seeking, and smooth band curves.
2. **Independent Shader Experiment:** Build `LiquidCore.jsx` + `liquid.vert.js` / `liquid.frag.js` driven by synthetic test uniforms (`uBass`, `uMid`, `uTreble`) first, so visual tuning (normal quality, Fresnel balance, viscous damping) happens independently of audio edge cases.

### Minimum Viable Implementation (MVP)
- Local audio file picker + drag-and-drop.
- Play / Pause, Seekbar with timecode, Volume / Mute.
- Real-time 4-band FFT analysis feeding the 3D Procedural Liquid Core + ambient backdrop.
- Full keyboard shortcuts, ARIA labels, `prefers-reduced-motion`, and Playwright verification.

### Postponed Features (Post-MVP)
- Multi-track queue drawer & track reordering.
- Bundled CC0 demo tracks & ID3 album-art/palette extraction.
- Interactive pointer-ripple wake on the liquid surface.
- Offline `AudioBuffer` waveform preview on the seekbar.

### Ordered Implementation Sequence
1. **Stage 1 — Audio Engine & Store:** Implement `AudioEngine.js`, `frequencyBands.js`, and `audioStore.js` with local file loading, playback, seeking, and cleanup.
2. **Stage 2 — Procedural Liquid Shaders:** Implement `noise3d.glsl.js`, `liquid.vert.js`, `liquid.frag.js`, and `LiquidCore.jsx` wired to `audioEngine.metrics` inside `useFrame`.
3. **Stage 3 — Minimal Instrument HUD:** Implement `TrackHeader.jsx`, `TransportBar.jsx`, `useAudioShortcuts.js`, and GSAP HUD transitions (`gsap.context()`).
4. **Stage 4 — Queue, Polish & Verification:** Add `QueueDrawer.jsx` (lazy-loaded), empty/error states, `npm.cmd run build`, and full Playwright desktop/mobile + accessibility verification.
