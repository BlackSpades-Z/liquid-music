import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { audioEngine } from '../../audio/AudioEngine';
import { useAudioStore } from '../../store/audioStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { formatRemaining, formatTime } from '../../utils/formatTime';
import {
  FullscreenIcon,
  HeartIcon,
  LibraryIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  RepeatIcon,
  ShuffleIcon,
  VolumeIcon,
} from './Icons';

export function TransportBar({
  isFullscreen = false,
  canFullscreen = false,
  onToggleFullscreen,
  libraryBtnRef,
}) {
  const barRef = useRef(null);
  const reducedMotion = useReducedMotion();

  const tracks = useAudioStore((s) => s.tracks);
  const currentTrackId = useAudioStore((s) => s.currentTrackId);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const currentTime = useAudioStore((s) => s.currentTime);
  const duration = useAudioStore((s) => s.duration);
  const volume = useAudioStore((s) => s.volume);
  const isMuted = useAudioStore((s) => s.isMuted);
  const shuffle = useAudioStore((s) => s.shuffle);
  const repeat = useAudioStore((s) => s.repeat);
  const favorites = useAudioStore((s) => s.favorites);
  const isLibraryOpen = useAudioStore((s) => s.isLibraryOpen);
  const toggleShuffle = useAudioStore((s) => s.toggleShuffle);
  const cycleRepeat = useAudioStore((s) => s.cycleRepeat);
  const toggleFavorite = useAudioStore((s) => s.toggleFavorite);
  const toggleLibrary = useAudioStore((s) => s.toggleLibrary);

  const currentTrack = tracks.find((t) => t.id === currentTrackId) ?? null;
  const isFavorited = Boolean(currentTrackId && favorites[currentTrackId]);
  const hasTrack = Boolean(currentTrack);

  const seekMax = duration > 0 ? duration : 1;
  const seekValue = duration > 0 ? Math.min(currentTime, duration) : 0;
  const seekPct = duration > 0 ? (seekValue / duration) * 100 : 0;
  const volumePct = (isMuted ? 0 : volume) * 100;

  useEffect(() => {
    if (reducedMotion || !barRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        barRef.current,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, ease: 'power2.out', clearProps: 'transform' }
      );
    }, barRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  const repeatLabel =
    repeat === 'off' ? 'Repeat: off' : repeat === 'all' ? 'Repeat: all' : 'Repeat: one';

  return (
    <nav ref={barRef} className="hud-bar" aria-label="Player controls">
      {/* Track Identity + Favourite */}
      <div className="hud-track">
        <div className="hud-thumb" aria-hidden="true">
          {currentTrack?.artwork ? (
            <img src={currentTrack.artwork} alt="" className="hud-thumb-img" />
          ) : (
            <svg viewBox="0 0 36 36" className="hud-thumb-disc">
              <circle cx="18" cy="18" r="16" fill="#0f1219" stroke="rgba(255,255,255,0.1)" />
              <circle cx="18" cy="18" r="10.5" fill="none" stroke="rgba(255,255,255,0.06)" />
              <circle cx="18" cy="18" r="5" fill="#181b24" stroke="var(--hud-rose)" strokeWidth="1" />
              <circle cx="18" cy="18" r="1.5" fill="#e8edf2" />
            </svg>
          )}
        </div>

        <div className="hud-meta">
          <div className="hud-title" title={currentTrack ? currentTrack.name : 'No track loaded'}>
            {currentTrack ? currentTrack.name : 'No track loaded'}
          </div>
          <div className="hud-artist">
            {currentTrack ? currentTrack.artist : 'Local Audio'}
          </div>
        </div>

        <button
          type="button"
          className={`hud-btn hud-btn--icon${isFavorited ? ' is-active' : ''}`}
          onClick={() => toggleFavorite(currentTrackId)}
          disabled={!hasTrack}
          aria-pressed={isFavorited}
          aria-label={isFavorited ? 'Remove from favorites' : 'Favorite track'}
        >
          <HeartIcon filled={isFavorited} />
        </button>
      </div>

      {/* Transport & Seekbar */}
      <div className="hud-center">
        <div className="hud-transport">
          <button
            type="button"
            className={`hud-btn hud-btn--icon${shuffle ? ' is-active' : ''}`}
            onClick={toggleShuffle}
            aria-pressed={shuffle}
            aria-label="Toggle shuffle"
          >
            <ShuffleIcon />
          </button>

          <button
            type="button"
            className="hud-btn hud-btn--icon"
            onClick={() => audioEngine.prevTrack()}
            disabled={!hasTrack}
            aria-label="Previous track"
          >
            <PrevIcon />
          </button>

          <button
            type="button"
            className="hud-btn hud-btn--play"
            onClick={() => audioEngine.togglePlay()}
            disabled={!hasTrack}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <PauseIcon /> : <PlayIcon />}
          </button>

          <button
            type="button"
            className="hud-btn hud-btn--icon"
            onClick={() => audioEngine.nextTrack()}
            disabled={!hasTrack}
            aria-label="Next track"
          >
            <NextIcon />
          </button>

          <button
            type="button"
            className={`hud-btn hud-btn--icon${repeat !== 'off' ? ' is-active' : ''}`}
            onClick={cycleRepeat}
            aria-label={repeatLabel}
            title={repeatLabel}
          >
            <RepeatIcon mode={repeat} />
          </button>
        </div>

        <div className="hud-progress-row">
          <span className="hud-time" aria-hidden="true">
            {formatTime(seekValue)}
          </span>
          <input
            type="range"
            className="hud-range hud-seekbar"
            min={0}
            max={seekMax}
            step={0.1}
            value={seekValue}
            disabled={!hasTrack || duration <= 0}
            onChange={(e) => audioEngine.seek(Number(e.target.value))}
            aria-label="Seek playback"
            aria-valuetext={`${formatTime(seekValue)} of ${formatTime(duration)}`}
            style={{ '--progress': `${seekPct}%` }}
          />
          <span className="hud-time" aria-hidden="true">
            {formatRemaining(seekValue, duration)}
          </span>
        </div>
      </div>

      {/* Volume, Fullscreen & Library */}
      <div className="hud-right">
        <div className="hud-volume-group">
          <button
            type="button"
            className={`hud-btn hud-btn--icon${isMuted ? ' is-active' : ''}`}
            onClick={() => audioEngine.toggleMute()}
            aria-pressed={isMuted}
            aria-label={isMuted ? 'Unmute' : 'Mute'}
          >
            <VolumeIcon muted={isMuted} level={volume} />
          </button>
          <input
            type="range"
            className="hud-range hud-volume"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => audioEngine.setVolume(Number(e.target.value))}
            aria-label="Volume"
            aria-valuetext={`${Math.round(volumePct)}%`}
            style={{ '--progress': `${volumePct}%` }}
          />
        </div>

        <button
          type="button"
          className={`hud-btn hud-btn--icon${isFullscreen ? ' is-active' : ''}`}
          onClick={onToggleFullscreen}
          disabled={!canFullscreen}
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          title={
            !canFullscreen
              ? 'Fullscreen unavailable in this browser'
              : isFullscreen
              ? 'Exit fullscreen'
              : 'Enter fullscreen'
          }
        >
          <FullscreenIcon active={isFullscreen} />
        </button>

        <button
          ref={libraryBtnRef}
          type="button"
          className={`hud-btn hud-btn--icon${isLibraryOpen ? ' is-active' : ''}`}
          onClick={toggleLibrary}
          aria-expanded={isLibraryOpen}
          aria-controls="library-sidebar"
          aria-label="Toggle library"
        >
          <LibraryIcon />
        </button>
      </div>
    </nav>
  );
}
