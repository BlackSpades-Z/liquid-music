# Web Audio API & Reactivity Standards

## AudioContext & User-Gesture Compliance
- Instantiate or resume `AudioContext` **only** inside a user-initiated event handler (`onClick`, `onKeyDown` play/track selection) to comply with browser autoplay policies.
- Always check `audioContext.state === 'suspended'` and `await audioContext.resume()` before playback.
- Ensure `crossOrigin="anonymous"` is set on `HTMLAudioElement` before connecting `MediaElementAudioSourceNode` if loading remote/CORS audio assets, and handle local `File` / `Blob` URLs cleanly with `URL.revokeObjectURL` on cleanup.

## AnalyserNode & FFT Processing
- Configure `AnalyserNode` with an intentional `fftSize` (e.g., `1024` or `2048` for balanced frequency resolution vs. latency) and `smoothingTimeConstant` (e.g., `0.75`–`0.85`).
- Allocate `Uint8Array` frequency and time-domain buffers **once** at engine initialization (`new Uint8Array(analyser.frequencyBinCount)`) and reuse them every frame.

## Frequency-Band Mapping & Smoothing
- Map FFT bins to perceptual bands using actual `audioContext.sampleRate` and `fftSize` (not hardcoded arbitrary indices):
  - **Bass / Sub-bass:** ~20 Hz – 250 Hz (drives large-scale liquid swell, displacement, and pulse).
  - **Midrange:** ~250 Hz – 2000 Hz (drives secondary ripples, flow speed, and surface tension).
  - **Treble / Presence:** ~2000 Hz – 12000 Hz (drives fine capillary shimmer, specular/Fresnel highlights, and chromatic dispersion).
- Apply exponential smoothing (`lerp` / asymmetric attack-release) in the update step so visual energy rises snappily on transients and decays organically without jitter.
- When paused or idle, decay audio uniforms smoothly toward `0.0` so the liquid settles into a calm ambient state.

## Cleanup
- Disconnect audio nodes and close/suspend `AudioContext` cleanly on teardown; never create multiple `MediaElementAudioSourceNode` instances for the same `<audio>` element.
