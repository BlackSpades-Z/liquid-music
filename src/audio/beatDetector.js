/**
 * Real-time signal-driven onset/beat detector and BPM estimator.
 * Uses dual-EMA energy ratio (short vs. long window) + rising-edge detection so
 * smoothed AnalyserNode FFT frames trigger reliably across mastered and acoustic tracks.
 * Pre-allocates all buffers for zero per-frame heap allocations.
 */
export class BeatDetector {
  constructor() {
    this._slowKickEma = 0;
    this._slowSnareEma = 0;
    this._prevKickEnergy = 0;
    this._prevSnareEnergy = 0;
    this._warmupFrames = 0;

    this._lastKickTime = 0;
    this._lastSnareTime = 0;

    this._onsetTimes = new Float64Array(24);
    this._onsetHead = 0;
    this._onsetCount = 0;

    this._intervals = new Float32Array(23);
    this._clusterCounts = new Uint8Array(23);
    this._clusterSums = new Float32Array(23);

    // Public mutable state read directly in AudioEngine / shaders
    this.kickImpulse = 0;
    this.snareImpulse = 0;
    this.kickCount = 0;
    this.snareCount = 0;
    this.lastKickStrength = 0;
    this.lastSnareStrength = 0;
    this.bpm = 0;
    this.beatInterval = 0;
    this.beatPhase = 0;
    this.beatConfidence = 0;
  }

  reset() {
    this._slowKickEma = 0;
    this._slowSnareEma = 0;
    this._prevKickEnergy = 0;
    this._prevSnareEnergy = 0;
    this._warmupFrames = 0;
    this._lastKickTime = 0;
    this._lastSnareTime = 0;

    this._onsetTimes.fill(0);
    this._onsetHead = 0;
    this._onsetCount = 0;

    this.kickImpulse = 0;
    this.snareImpulse = 0;
    this.kickCount = 0;
    this.snareCount = 0;
    this.lastKickStrength = 0;
    this.lastSnareStrength = 0;
    this.bpm = 0;
    this.beatInterval = 0;
    this.beatPhase = 0;
    this.beatConfidence = 0;
  }

  /**
   * Updates onset detectors, envelopes, and BPM estimation for the current frame.
   * @param {number} kickEnergy Normalized [0, 1] sub-bass/kick energy (20-180 Hz)
   * @param {number} snareEnergy Normalized [0, 1] transient snare/clap energy (1000-5500 Hz)
   * @param {number} delta Frame delta in seconds
   * @param {number} nowMs Current monotonic timestamp (performance.now())
   * @param {boolean} isPlaying
   */
  update(kickEnergy, snareEnergy, delta, nowMs, isPlaying) {
    const dt = Math.min(delta, 0.1);

    // Decay impulse envelopes smoothly regardless of playback state
    this.kickImpulse *= Math.exp(-dt * 6.0);
    this.snareImpulse *= Math.exp(-dt * 10.5);
    if (this.kickImpulse < 0.001) this.kickImpulse = 0;
    if (this.snareImpulse < 0.001) this.snareImpulse = 0;

    if (!isPlaying) {
      this._prevKickEnergy = 0;
      this._prevSnareEnergy = 0;
      return;
    }

    if (this._warmupFrames === 0) {
      this._slowKickEma = kickEnergy;
      this._slowSnareEma = snareEnergy;
    }
    this._warmupFrames++;

    const slowAlpha = 1 - Math.exp(-dt * 2.4);
    const kickDelta = kickEnergy - this._prevKickEnergy;
    const snareDelta = snareEnergy - this._prevSnareEnergy;
    this._prevKickEnergy = kickEnergy;
    this._prevSnareEnergy = snareEnergy;

    // 1. Kick / bass onset detection: rising edge exceeding adaptive slow energy baseline
    const kickThreshold = this._slowKickEma * 1.075 + 0.015;
    if (
      this._warmupFrames > 6 &&
      kickEnergy > kickThreshold &&
      kickDelta > 0.0025 &&
      kickEnergy > 0.12 &&
      nowMs - this._lastKickTime > 250
    ) {
      this._lastKickTime = nowMs;
      const excess = kickEnergy - kickThreshold;
      const strength = Math.min(1, 0.55 + excess * 4.5);
      this.kickImpulse = Math.max(this.kickImpulse, strength);
      this.kickCount++;
      this.lastKickStrength = strength;
      this._recordOnset(nowMs);
      this._estimateBpm();

      if (this.beatConfidence > 0.35) {
        this.beatPhase = 0;
      }
    }
    this._slowKickEma += (kickEnergy - this._slowKickEma) * slowAlpha;

    // 2. Snare / percussive transient detection
    const snareThreshold = this._slowSnareEma * 1.09 + 0.012;
    if (
      this._warmupFrames > 6 &&
      snareEnergy > snareThreshold &&
      snareDelta > 0.002 &&
      snareEnergy > 0.08 &&
      nowMs - this._lastSnareTime > 160
    ) {
      this._lastSnareTime = nowMs;
      const excess = snareEnergy - snareThreshold;
      const strength = Math.min(1, 0.45 + excess * 5.0);
      this.snareImpulse = Math.max(this.snareImpulse, strength);
      this.snareCount++;
      this.lastSnareStrength = strength;
    }
    this._slowSnareEma += (snareEnergy - this._slowSnareEma) * slowAlpha;

    // 3. Advance continuous beat phase at estimated tempo
    if (this.beatInterval > 0) {
      this.beatPhase = (this.beatPhase + dt / this.beatInterval) % 1;
    }
  }

  _recordOnset(nowMs) {
    this._onsetTimes[this._onsetHead] = nowMs;
    this._onsetHead = (this._onsetHead + 1) % this._onsetTimes.length;
    if (this._onsetCount < this._onsetTimes.length) this._onsetCount++;
  }

  _estimateBpm() {
    if (this._onsetCount < 4) return;

    const len = this._onsetTimes.length;
    let intervalCount = 0;

    const startIdx = (this._onsetHead - this._onsetCount + len) % len;
    let prevTime = this._onsetTimes[startIdx];

    for (let i = 1; i < this._onsetCount; i++) {
      const idx = (startIdx + i) % len;
      const t = this._onsetTimes[idx];
      let diff = t - prevTime;
      prevTime = t;

      if (diff < 240 || diff > 2400) continue;

      // Fold octave into perceptual 66–166 BPM window (360ms .. 909ms)
      while (diff < 360) diff *= 2;
      while (diff > 909) diff *= 0.5;

      this._intervals[intervalCount++] = diff;
    }

    if (intervalCount < 3) return;

    for (let i = 0; i < intervalCount; i++) {
      this._clusterCounts[i] = 0;
      this._clusterSums[i] = 0;
    }

    let bestClusterIdx = 0;
    for (let i = 0; i < intervalCount; i++) {
      const base = this._intervals[i];
      let count = 0;
      let sum = 0;
      for (let j = 0; j < intervalCount; j++) {
        if (Math.abs(this._intervals[j] - base) <= 45) {
          count++;
          sum += this._intervals[j];
        }
      }
      this._clusterCounts[i] = count;
      this._clusterSums[i] = sum;
      if (count > this._clusterCounts[bestClusterIdx]) {
        bestClusterIdx = i;
      }
    }

    const bestCount = this._clusterCounts[bestClusterIdx];
    if (bestCount < 2) return;

    const avgIoiMs = this._clusterSums[bestClusterIdx] / bestCount;
    const candidateBpm = 60000 / avgIoiMs;

    if (candidateBpm >= 55 && candidateBpm <= 180) {
      this.beatConfidence = Math.min(1, bestCount / Math.max(4, intervalCount * 0.75));
      this.bpm = this.bpm === 0 ? candidateBpm : this.bpm + (candidateBpm - this.bpm) * 0.3;
      this.beatInterval = 60 / this.bpm;
    }
  }
}
