import { useAudioStore } from '../store/audioStore';
import {
  FREQUENCY_BAND_DEFS,
  computeBandRanges,
  sampleBandAverage,
  shapeAndSmooth,
  decayMetric,
} from './frequencyBands';
import { BeatDetector } from './beatDetector';
import { extractArtworkPalette } from '../utils/artworkPalette';

const SUPPORTED_EXTENSIONS = new Set(['mp3', 'wav', 'flac', 'ogg', 'm4a']);
const SUPPORTED_MIME_PREFIXES = [
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
];

const TIME_SYNC_INTERVAL_MS = 200;
const BPM_SYNC_INTERVAL_MS = 750;

/**
 * Checks if a File is a supported local audio format (MP3, WAV, FLAC, OGG, M4A).
 * @param {File} file
 * @returns {boolean}
 */
export function isSupportedAudioFile(file) {
  if (!file || !file.name) return false;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (SUPPORTED_EXTENSIONS.has(ext)) return true;
  if (file.type) {
    return SUPPORTED_MIME_PREFIXES.some((mime) => file.type.toLowerCase().startsWith(mime));
  }
  return false;
}

function parseTrackMeta(filename) {
  const base = filename.replace(/\.[^/.]+$/, '');
  const parts = base.split(' - ');
  if (parts.length >= 2) {
    return {
      artist: parts[0].trim() || 'Local Audio',
      name: parts.slice(1).join(' - ').trim() || base,
    };
  }
  return { artist: 'Local Audio', name: base };
}

/**
 * AudioEngine — Native Web Audio API playback, FFT analysis & beat/BPM tracking.
 * Owns AudioContext, reusable HTMLAudioElement, MediaElementAudioSourceNode,
 * AnalyserNode (fftSize 2048), GainNode, and pre-allocated Uint8Array buffers.
 */
export class AudioEngine {
  constructor() {
    this.context = null;
    this.analyser = null;
    this.gainNode = null;
    this.sourceNode = null;
    this.audioElement = null;

    this.frequencyData = null;
    this.timeDomainData = null;
    this.bandRanges = null;
    this._kickBins = null;
    this._snareBins = null;

    this._lastTimeSync = 0;
    this._lastBpmSync = 0;
    this._prevEnergy = 0;
    this._boundListeners = null;

    this.beatDetector = new BeatDetector();

    // Mutable high-frequency metrics read directly inside useFrame (zero React re-renders)
    this.metrics = {
      bass: 0,
      lowMid: 0,
      highMid: 0,
      treble: 0,
      energy: 0,
      flux: 0,
      kickImpulse: 0,
      snareImpulse: 0,
      kickCount: 0,
      snareCount: 0,
      lastKickStrength: 0,
      lastSnareStrength: 0,
      bpm: 0,
      beatPhase: 0,
    };

    if (import.meta.env?.DEV && typeof window !== 'undefined') {
      window.__liquidAudio = this;
    }
  }

  ensureAudioElement() {
    if (!this.audioElement) {
      this._createAudioElement();
    }
  }

  /**
   * Lazily creates AudioContext and AnalyserNode graph inside a user gesture.
   * @param {number} fftSize
   */
  init(fftSize = 2048) {
    this.ensureAudioElement();

    if (!this.context) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.context = new AudioCtx();

      this.analyser = this.context.createAnalyser();
      this.analyser.fftSize = fftSize;
      this.analyser.smoothingTimeConstant = 0.78;

      this.gainNode = this.context.createGain();
      const { volume, isMuted } = useAudioStore.getState();
      this.gainNode.gain.value = isMuted ? 0 : volume;

      // MediaElementAudioSourceNode can only be created once per HTMLAudioElement
      this.sourceNode = this.context.createMediaElementSource(this.audioElement);
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.gainNode);
      this.gainNode.connect(this.context.destination);

      const binCount = this.analyser.frequencyBinCount;
      this.frequencyData = new Uint8Array(binCount);
      this.timeDomainData = new Uint8Array(binCount);
      this.bandRanges = computeBandRanges(this.context.sampleRate, this.analyser.fftSize);

      const binHz = this.context.sampleRate / this.analyser.fftSize;
      const maxBin = binCount - 1;
      this._kickBins = {
        startBin: Math.max(0, Math.floor(20 / binHz)),
        endBin: Math.min(maxBin, Math.ceil(180 / binHz)),
      };
      this._snareBins = {
        startBin: Math.max(0, Math.floor(1000 / binHz)),
        endBin: Math.min(maxBin, Math.ceil(5500 / binHz)),
      };

      useAudioStore.getState().setReady(true);
    }
  }

  _createAudioElement() {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.preload = 'metadata';

    const onLoadedMetadata = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
      useAudioStore.getState().setDuration(duration);
      useAudioStore.getState().setLoading(false);
    };

    const onTimeUpdate = () => {
      const now = performance.now();
      if (now - this._lastTimeSync >= TIME_SYNC_INTERVAL_MS) {
        this._lastTimeSync = now;
        useAudioStore.getState().setCurrentTime(audio.currentTime || 0);
      }
    };

    const onPlay = () => {
      useAudioStore.getState().setPlaying(true);
    };

    const onPause = () => {
      useAudioStore.getState().setPlaying(false);
    };

    const onEnded = () => {
      const { tracks, currentTrackId, repeat, shuffle } = useAudioStore.getState();
      if (repeat === 'one' && currentTrackId) {
        this.seek(0);
        this.play();
        return;
      }

      useAudioStore.getState().setPlaying(false);
      useAudioStore.getState().setCurrentTime(0);

      if (tracks.length === 0 || !currentTrackId) return;
      const idx = tracks.findIndex((t) => t.id === currentTrackId);

      if (shuffle && tracks.length > 1) {
        let nextIdx = idx;
        while (nextIdx === idx) {
          nextIdx = Math.floor(Math.random() * tracks.length);
        }
        this.loadTrack(tracks[nextIdx].id, { autoPlay: true });
        return;
      }

      if (idx >= 0 && idx < tracks.length - 1) {
        this.loadTrack(tracks[idx + 1].id, { autoPlay: true });
      } else if (repeat === 'all' && tracks.length > 0) {
        this.loadTrack(tracks[0].id, { autoPlay: true });
      }
    };

    const onError = () => {
      useAudioStore.getState().setLoading(false);
      useAudioStore.getState().setPlaying(false);
      useAudioStore.getState().setError('Unable to decode or play the selected audio track.');
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    this._boundListeners = {
      onLoadedMetadata,
      onTimeUpdate,
      onPlay,
      onPause,
      onEnded,
      onError,
    };
    this.audioElement = audio;
  }

  async resume() {
    if (this.context && this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  /**
   * Loads the pre-configured music library manifest and extracts Canvas artwork palettes.
   * Does not create AudioContext before a user gesture.
   * @param {Array} libraryEntries
   * @param {string} defaultTrackId
   */
  loadLibrary(libraryEntries, defaultTrackId = '02-the-moon') {
    if (!Array.isArray(libraryEntries) || libraryEntries.length === 0) return;

    const store = useAudioStore.getState();
    if (store.tracks.length > 0) return;

    const initialTracks = libraryEntries.map((entry) => ({
      id: entry.id,
      name: entry.name,
      artist: entry.artist,
      album: entry.album ?? null,
      audioSrc: entry.audioSrc,
      artwork: entry.coverSrc,
      palette: entry.defaultPalette ?? null,
      isLocalUpload: false,
    }));

    const initialTrack =
      initialTracks.find((t) => t.id === defaultTrackId) ?? initialTracks[0];

    store.setTracks(initialTracks);
    this.loadTrack(initialTrack.id, { autoPlay: false });

    // Extract client-side Canvas palettes asynchronously for each cover
    for (const entry of libraryEntries) {
      extractArtworkPalette(entry.coverSrc, entry.defaultPalette).then((palette) => {
        if (palette) {
          useAudioStore.getState().setTrackPalette(entry.id, palette);
        }
      });
    }
  }

  /**
   * Validates and queues local audio files uploaded by the user.
   * @param {FileList | File[]} fileList
   * @param {{ autoPlay?: boolean }} options
   * @returns {Array} added tracks
   */
  loadFiles(fileList, { autoPlay = true } = {}) {
    const files = Array.from(fileList || []);
    const validFiles = files.filter(isSupportedAudioFile);

    if (files.length > 0 && validFiles.length === 0) {
      useAudioStore
        .getState()
        .setError('Unsupported file format. Please use MP3, WAV, FLAC, OGG, or M4A.');
      return [];
    }

    if (validFiles.length === 0) return [];

    useAudioStore.getState().setError(null);

    const newTracks = validFiles.map((file) => {
      const meta = parseTrackMeta(file.name);
      return {
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        name: meta.name,
        artist: meta.artist,
        album: null,
        fileName: file.name,
        size: file.size,
        type: file.type,
        artwork: null,
        palette: null,
        audioSrc: URL.createObjectURL(file),
        isLocalUpload: true,
      };
    });

    const store = useAudioStore.getState();
    const hadTrack = Boolean(store.currentTrackId);
    store.addTracks(newTracks);

    if (!hadTrack || autoPlay) {
      this.loadTrack(newTracks[0].id, { autoPlay });
    }

    return newTracks;
  }

  _resetAnalysisState() {
    this.beatDetector.reset();
    this._prevEnergy = 0;
    this.metrics.bass = 0;
    this.metrics.lowMid = 0;
    this.metrics.highMid = 0;
    this.metrics.treble = 0;
    this.metrics.energy = 0;
    this.metrics.flux = 0;
    this.metrics.kickImpulse = 0;
    this.metrics.snareImpulse = 0;
    this.metrics.kickCount = 0;
    this.metrics.snareCount = 0;
    this.metrics.lastKickStrength = 0;
    this.metrics.lastSnareStrength = 0;
    this.metrics.bpm = 0;
    this.metrics.beatPhase = 0;
    useAudioStore.getState().setBpm(0);
  }

  /**
   * Switches the active audio source to a track in the store.
   * @param {string} trackId
   * @param {{ autoPlay?: boolean }} options
   */
  async loadTrack(trackId, { autoPlay = false } = {}) {
    const store = useAudioStore.getState();
    const track = store.tracks.find((t) => t.id === trackId);
    if (!track) return;

    this.ensureAudioElement();
    if (autoPlay) {
      this.init();
    }

    const wasPlaying = !this.audioElement.paused;
    this.audioElement.pause();

    this._resetAnalysisState();

    store.setError(null);
    store.setLoading(true);
    store.setCurrentTrackId(track.id);
    store.setCurrentTime(0);
    store.setDuration(0);

    this.audioElement.src = track.audioSrc;
    this.audioElement.load();

    if (autoPlay || wasPlaying) {
      await this.play();
    }
  }

  async play() {
    const { currentTrackId, tracks } = useAudioStore.getState();
    if (!currentTrackId) return;

    this.init();
    await this.resume();

    if (this.audioElement) {
      const track = tracks.find((t) => t.id === currentTrackId);
      if (track && !this.audioElement.src) {
        this.audioElement.src = track.audioSrc;
        this.audioElement.load();
      }
      try {
        await this.audioElement.play();
      } catch (err) {
        useAudioStore.getState().setPlaying(false);
        useAudioStore.getState().setError(err?.message || 'Playback was blocked by the browser.');
      }
    }
  }

  pause() {
    if (this.audioElement && !this.audioElement.paused) {
      this.audioElement.pause();
    }
  }

  async togglePlay() {
    if (!this.audioElement || this.audioElement.paused) {
      await this.play();
    } else {
      this.pause();
    }
  }

  seek(timeSeconds) {
    if (!this.audioElement || !Number.isFinite(this.audioElement.duration)) return;
    const clamped = Math.max(0, Math.min(timeSeconds, this.audioElement.duration));
    this.audioElement.currentTime = clamped;
    this._lastTimeSync = performance.now();
    useAudioStore.getState().setCurrentTime(clamped);
  }

  setVolume(value) {
    const clamped = Math.max(0, Math.min(1, value));
    const store = useAudioStore.getState();
    store.setVolume(clamped);

    if (clamped > 0 && store.isMuted) {
      store.setMuted(false);
    }

    if (this.gainNode && this.context) {
      const target = useAudioStore.getState().isMuted ? 0 : clamped;
      this.gainNode.gain.setTargetAtTime(target, this.context.currentTime, 0.015);
    }
  }

  setMuted(muted) {
    const store = useAudioStore.getState();
    store.setMuted(Boolean(muted));

    if (this.gainNode && this.context) {
      const target = muted ? 0 : store.volume;
      this.gainNode.gain.setTargetAtTime(target, this.context.currentTime, 0.015);
    }
  }

  toggleMute() {
    const { isMuted } = useAudioStore.getState();
    this.setMuted(!isMuted);
  }

  async nextTrack() {
    const { tracks, currentTrackId, shuffle } = useAudioStore.getState();
    if (tracks.length === 0) return;
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    let nextIdx = idx < 0 ? 0 : (idx + 1) % tracks.length;
    if (shuffle && tracks.length > 1) {
      nextIdx = idx;
      while (nextIdx === idx) {
        nextIdx = Math.floor(Math.random() * tracks.length);
      }
    }
    await this.loadTrack(tracks[nextIdx].id, { autoPlay: true });
  }

  async prevTrack() {
    const { tracks, currentTrackId } = useAudioStore.getState();
    if (tracks.length === 0) return;
    if (this.audioElement && this.audioElement.currentTime > 3) {
      this.seek(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = idx <= 0 ? tracks.length - 1 : idx - 1;
    await this.loadTrack(tracks[prevIdx].id, { autoPlay: true });
  }

  /**
   * Samples FFT frequency data, runs onset/BPM tracking, and updates metrics in-place.
   * Called once per animation frame; performs zero heap allocations.
   * @param {number} delta Frame delta in seconds
   */
  update(delta = 1 / 60) {
    const nowMs = performance.now();
    const isPlaying = Boolean(this.audioElement && !this.audioElement.paused && this.analyser);

    if (!isPlaying || !this.frequencyData || !this.bandRanges) {
      this.metrics.bass = decayMetric(this.metrics.bass, delta);
      this.metrics.lowMid = decayMetric(this.metrics.lowMid, delta);
      this.metrics.highMid = decayMetric(this.metrics.highMid, delta);
      this.metrics.treble = decayMetric(this.metrics.treble, delta);
      this.metrics.energy = decayMetric(this.metrics.energy, delta);
      this.metrics.flux = decayMetric(this.metrics.flux, delta, 8.0);
      this._prevEnergy = this.metrics.energy;

      this.beatDetector.update(0, 0, delta, nowMs, false);
      this.metrics.kickImpulse = this.beatDetector.kickImpulse;
      this.metrics.snareImpulse = this.beatDetector.snareImpulse;
      return;
    }

    this.analyser.getByteFrequencyData(this.frequencyData);

    const rawBass = sampleBandAverage(
      this.frequencyData,
      this.bandRanges.bass.startBin,
      this.bandRanges.bass.endBin
    );
    const rawLowMid = sampleBandAverage(
      this.frequencyData,
      this.bandRanges.lowMid.startBin,
      this.bandRanges.lowMid.endBin
    );
    const rawHighMid = sampleBandAverage(
      this.frequencyData,
      this.bandRanges.highMid.startBin,
      this.bandRanges.highMid.endBin
    );
    const rawTreble = sampleBandAverage(
      this.frequencyData,
      this.bandRanges.treble.startBin,
      this.bandRanges.treble.endBin
    );

    this.metrics.bass = shapeAndSmooth(this.metrics.bass, rawBass, delta, FREQUENCY_BAND_DEFS.bass);
    this.metrics.lowMid = shapeAndSmooth(
      this.metrics.lowMid,
      rawLowMid,
      delta,
      FREQUENCY_BAND_DEFS.lowMid
    );
    this.metrics.highMid = shapeAndSmooth(
      this.metrics.highMid,
      rawHighMid,
      delta,
      FREQUENCY_BAND_DEFS.highMid
    );
    this.metrics.treble = shapeAndSmooth(
      this.metrics.treble,
      rawTreble,
      delta,
      FREQUENCY_BAND_DEFS.treble
    );

    const energy =
      this.metrics.bass * 0.35 +
      this.metrics.lowMid * 0.25 +
      this.metrics.highMid * 0.25 +
      this.metrics.treble * 0.15;

    const rawFlux = Math.max(0, energy - this._prevEnergy) * 4.0;
    this.metrics.energy = energy;
    this.metrics.flux = shapeAndSmooth(this.metrics.flux, Math.min(1, rawFlux), delta, {
      floor: 0,
      exponent: 1,
      attack: 20,
      release: 8,
    });
    this._prevEnergy = energy;

    // Beat / onset detection & tempo estimation
    const kickEnergy = this._kickBins
      ? sampleBandAverage(this.frequencyData, this._kickBins.startBin, this._kickBins.endBin)
      : rawBass;
    const snareEnergy = this._snareBins
      ? sampleBandAverage(this.frequencyData, this._snareBins.startBin, this._snareBins.endBin)
      : rawHighMid;

    this.beatDetector.update(kickEnergy, snareEnergy, delta, nowMs, true);
    this.metrics.kickImpulse = this.beatDetector.kickImpulse;
    this.metrics.snareImpulse = this.beatDetector.snareImpulse;
    this.metrics.kickCount = this.beatDetector.kickCount;
    this.metrics.snareCount = this.beatDetector.snareCount;
    this.metrics.lastKickStrength = this.beatDetector.lastKickStrength;
    this.metrics.lastSnareStrength = this.beatDetector.lastSnareStrength;
    this.metrics.bpm = this.beatDetector.bpm;
    this.metrics.beatPhase = this.beatDetector.beatPhase;

    if (nowMs - this._lastBpmSync >= BPM_SYNC_INTERVAL_MS) {
      this._lastBpmSync = nowMs;
      const roundedBpm = Math.round(this.beatDetector.bpm);
      const storeBpm = useAudioStore.getState().bpm;
      if (roundedBpm > 0 && Math.abs(roundedBpm - storeBpm) >= 1) {
        useAudioStore.getState().setBpm(roundedBpm);
      }
    }
  }

  removeTrack(trackId) {
    const store = useAudioStore.getState();
    const target = store.tracks.find((t) => t.id === trackId);
    if (!target) return;

    if (store.currentTrackId === trackId && this.audioElement) {
      this.audioElement.pause();
      this.audioElement.removeAttribute('src');
      this.audioElement.load();
      this._resetAnalysisState();
      store.setCurrentTrackId(null);
      store.setCurrentTime(0);
      store.setDuration(0);
      store.setPlaying(false);
    }

    if (target.isLocalUpload && target.audioSrc?.startsWith('blob:')) {
      URL.revokeObjectURL(target.audioSrc);
    }
    store.removeTrack(trackId);
  }

  dispose() {
    if (this.audioElement) {
      this.audioElement.pause();
      if (this._boundListeners) {
        const l = this._boundListeners;
        this.audioElement.removeEventListener('loadedmetadata', l.onLoadedMetadata);
        this.audioElement.removeEventListener('timeupdate', l.onTimeUpdate);
        this.audioElement.removeEventListener('play', l.onPlay);
        this.audioElement.removeEventListener('pause', l.onPause);
        this.audioElement.removeEventListener('ended', l.onEnded);
        this.audioElement.removeEventListener('error', l.onError);
        this._boundListeners = null;
      }
      this.audioElement.removeAttribute('src');
      this.audioElement.load();
      this.audioElement = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }
    if (this.context && this.context.state !== 'closed') {
      this.context.close();
      this.context = null;
    }

    const { tracks, clearTracks, setReady, setPlaying, setCurrentTime, setDuration } =
      useAudioStore.getState();
    for (const track of tracks) {
      if (track.isLocalUpload && track.audioSrc?.startsWith('blob:')) {
        URL.revokeObjectURL(track.audioSrc);
      }
    }
    clearTracks();
    setReady(false);
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);

    this.frequencyData = null;
    this.timeDomainData = null;
    this.bandRanges = null;
    this._kickBins = null;
    this._snareBins = null;
  }
}

export const audioEngine = new AudioEngine();
