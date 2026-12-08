# Three.js & GLSL Shader Standards

## Shader Conventions
- Store vertex and fragment shaders in dedicated `.glsl` / `.vert` / `.frag` modules (or typed template modules) separate from React JSX.
- Use consistent, self-documenting uniform names across shaders:
  - `uTime` (`float`): elapsed/accumulated time (prefer smooth delta accumulation modulated by energy, rather than raw jumps).
  - `uResolution` (`vec2`): viewport/canvas pixel dimensions.
  - `uPointer` (`vec2`): normalized smoothed pointer coordinates `[-1, 1]` or `[0, 1]`.
  - `uBass`, `uMid`, `uTreble`, `uEnergy` (`float`): normalized `[0.0, 1.0]` smoothed audio-band uniforms.
  - `uIsPlaying` (`float`): smooth `[0.0, 1.0]` transition factor for idle vs. active state.

## Rendering Lifecycle & Cleanup
- Memoize `uniforms` objects (`useMemo`) so React re-renders never recreate shader uniforms or reset `ShaderMaterial` state.
- Dispose geometries, materials, textures, and `WebGLRenderTarget` instances on component unmount.
- Handle WebGL context loss gracefully (`webglcontextlost` / `webglcontextrestored`) so the player remains usable even if the GPU context resets.

## GLSL Quality & Performance
- Avoid expensive dynamic loops or excessive FBM octaves in fragment shaders on high-DPR screens; keep noise octaves bounded (e.g., 3–4 octaves) and precompute constants outside loops.
- Use `smoothstep` and analytical normals/gradients where possible for liquid lighting, Fresnel rim, and specular highlights without artifacts or branching spikes.
- Clamp or damp displacement amplitudes so bass peaks deform the liquid organically without clipping through the camera near plane or breaking geometry normals.
