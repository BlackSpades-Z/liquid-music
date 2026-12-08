/**
 * Frequency-band definitions, Hz-to-FFT-bin mapping, and asymmetric smoothing.
 * All band ranges are computed from the active AudioContext sampleRate and fftSize.
 */

export const FREQUENCY_BAND_DEFS = {
  bass: { minHz: 20, maxHz: 250, floor: 0.04, exponent: 1.4, attack: 14, release: 4.5 },
  lowMid: { minHz: 250, maxHz: 800, floor: 0.03, exponent: 1.15, attack: 8, release: 3.0 },
  highMid: { minHz: 800, maxHz: 2500, floor: 0.03, exponent: 1.25, attack: 12, release: 6.0 },
  treble: { minHz: 2500, maxHz: 12000, floor: 0.06, exponent: 1.3, attack: 18, release: 9.0 },
};

/**
 * Pre-computes integer FFT bin ranges [startBin, endBin] for each band.
 * @param {number} sampleRate
 * @param {number} fftSize
 * @returns {Record<string, { startBin: number, endBin: number }>}
 */
export function computeBandRanges(sampleRate, fftSize) {
  const binHz = sampleRate / fftSize;
  const maxBin = Math.floor(fftSize / 2) - 1;
  const ranges = {};

  for (const [band, def] of Object.entries(FREQUENCY_BAND_DEFS)) {
    const startBin = Math.max(0, Math.floor(def.minHz / binHz));
    const endBin = Math.min(maxBin, Math.max(startBin, Math.ceil(def.maxHz / binHz)));
    ranges[band] = { startBin, endBin };
  }

  return ranges;
}

/**
 * Computes normalized [0, 1] average amplitude across [startBin, endBin].
 * Zero allocations.
 * @param {Uint8Array} frequencyData
 * @param {number} startBin
 * @param {number} endBin
 * @returns {number}
 */
export function sampleBandAverage(frequencyData, startBin, endBin) {
  if (!frequencyData || endBin < startBin) return 0;

  let sum = 0;
  const count = endBin - startBin + 1;
  for (let i = startBin; i <= endBin; i++) {
    sum += frequencyData[i];
  }
  return sum / (count * 255);
}

/**
 * Applies noise-floor gating, power-curve shaping, and frame-rate-independent
 * asymmetric attack/release exponential smoothing.
 * @param {number} current
 * @param {number} raw
 * @param {number} delta
 * @param {{ floor: number, exponent: number, attack: number, release: number }} profile
 * @returns {number}
 */
export function shapeAndSmooth(current, raw, delta, profile) {
  const gated = raw <= profile.floor ? 0 : (raw - profile.floor) / (1 - profile.floor);
  const shaped = gated === 0 ? 0 : Math.pow(Math.min(1, gated), profile.exponent);
  const rate = shaped > current ? profile.attack : profile.release;
  const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * rate);
  return current + (shaped - current) * alpha;
}

/**
 * Smoothly decays a metric toward 0 when playback is paused or idle.
 * @param {number} current
 * @param {number} delta
 * @param {number} rate
 * @returns {number}
 */
export function decayMetric(current, delta, rate = 4.0) {
  if (current < 0.0005) return 0;
  const alpha = 1 - Math.exp(-Math.min(delta, 0.1) * rate);
  return current * (1 - alpha);
}
