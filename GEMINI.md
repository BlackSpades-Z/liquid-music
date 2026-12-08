# Immersive Liquid Music Player — Project Instructions

## 1. Project Identity & Purpose

This workspace (`Immersive-music-player`) is an **interactive, audio-reactive web music player with procedural liquid-inspired visuals**.
It is a standalone project, completely separate from `immersive-website-lab`. Never read from, write to, or modify `immersive-website-lab`.

## 2. Approved Technology Stack

- **Core App & Build:** React 19 + Vite
- **3D & Shaders:** Three.js + React Three Fiber (`@react-three/fiber`) + `@react-three/drei` + custom GLSL (`ShaderMaterial`)
- **Audio Engine:** Native Web Audio API (`AudioContext`, `AnalyserNode`, `MediaElementAudioSourceNode` / `AudioBufferSourceNode`, `GainNode`)
- **UI & HUD Motion:** GSAP (`gsap` + `@gsap/react` `useGSAP`)
- **Styling:** CSS / Tailwind CSS (plus `shadcn/ui` primitives only if needed for accessible overlays/drawers)

### Dependency Discipline
- **Do not install unnecessary libraries.** Avoid Tone.js (overkill synthesis/DAW framework), Lenis (scroll library unneeded for a single-viewport player), and Remotion (offline video rendering).
- Keep the Web Audio pipeline native so `AnalyserNode` FFT/time-domain buffers feed directly into shader uniforms without wrapper overhead.

## 3. Architecture Principles

1. **Strict Separation of Concerns:**
   - **Audio Engine (`audio/`):** Owns `AudioContext`, playback, seeking, volume, and `AnalyserNode` FFT extraction into pre-allocated `Uint8Array` buffers.
   - **Visual Renderer (`scene/` / `shaders/`):** Owns R3F `<Canvas>`, procedural liquid GLSL shaders, and `useFrame` uniform updates.
   - **Playback State:** Decoupled from 60fps audio/shader loops. High-frequency audio metrics (bass, mid, treble, energy) live in mutable refs/typed arrays—**never** in React `useState` on every animation frame.
   - **UI / HUD Components (`components/`):** Minimal, tactile transport controls, track selector, and accessible scrubber overlaid on the stage.
2. **Zero Per-Frame Allocations:** Never allocate `new THREE.Vector3()`, `new Uint8Array()`, or new objects inside `useFrame` or `requestAnimationFrame`.

## 4. Using Installed Skills & Documentation

- **Local Project Skills (`.agents/skills/`):**
  - `design-taste-frontend`: Brief inference, anti-slop art direction, 3-dial restraint.
  - `threejs-react-three-fiber`, `threejs-shaders`, `threejs-performance`: R3F v9 patterns, GLSL uniforms/chunks, draw-call & GPU optimization.
  - `gsap-react`: `useGSAP()` hook, `gsap.context()`, and lifecycle cleanup.
  - `performance`, `accessibility`: Core Web Vitals, Lighthouse discipline, WCAG 2.2 compliance.
- **Global Skills:** Inherited automatically (`ui-ux-pro-max`, `frontend-design`, `wensity-typography`, `wensity-layout`, `wensity-ui-copy`, `ui-styling`). Do not duplicate them locally.
- **Context7 MCP:** Always query Context7 (`resolve-library-id` -> `query-docs`) when checking current APIs for `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, or Web Audio API patterns instead of relying on stale memory.

## 5. MCP Usage & Windows Terminal Conventions

- **Global MCPs:** Use globally configured `context7`, `playwright`, `shadcn`, and `figma-dev-mode-mcp-server`. Do not create a duplicate `.agents/mcp_config.json`.
- **Windows PowerShell:** Always invoke npm as `npm.cmd` (e.g., `npm.cmd install`, `npm.cmd run build`, `npm.cmd run dev`) because `npm.ps1` is blocked under the system execution policy.

## 6. Verification Requirements

Before considering any implementation task complete:
1. Run `npm.cmd run build` and confirm a clean production build with zero errors.
2. Verify runtime rendering, WebGL canvas presence, layout responsiveness, and zero console/page errors in a real browser using **Playwright MCP**.
3. Verify keyboard controls and accessible names/roles on all player controls.

## 7. Project Rules

Detailed technical rules live in `.agents/rules/`:
- `01-visual-direction.md`
- `02-frontend-architecture.md`
- `03-threejs-shaders.md`
- `04-web-audio-reactivity.md`
- `05-motion-and-hud.md`
- `06-performance-a11y.md`
