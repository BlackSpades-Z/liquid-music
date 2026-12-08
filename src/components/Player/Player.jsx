import { useCallback, useEffect, useRef, useState } from 'react';
import { Visualizer } from '../Visualizer/Visualizer';
import { TransportBar } from '../Controls/TransportBar';
import { LibraryDrawer } from '../Controls/LibraryDrawer';
import { PortalLoader } from '../Loader/PortalLoader';
import { audioEngine } from '../../audio/AudioEngine';
import { MUSIC_LIBRARY } from '../../audio/musicLibrary';
import { useAudioStore } from '../../store/audioStore';
import { useAudioFileDrop } from '../../hooks/useAudioFileDrop';
import { useAudioShortcuts } from '../../hooks/useAudioShortcuts';
import { useFullscreen } from '../../hooks/useFullscreen';

export function Player() {
  const shellRef = useRef(null);
  const libraryBtnRef = useRef(null);
  const [isSceneReady, setIsSceneReady] = useState(false);
  const [loaderDone, setLoaderDone] = useState(false);

  const { inputRef, isDragging, openFilePicker, onInputChange, dragHandlers } =
    useAudioFileDrop();
  const { isFullscreen, isSupported, toggleFullscreen } = useFullscreen(shellRef);

  const isLibraryOpen = useAudioStore((s) => s.isLibraryOpen);
  const accentColor = useAudioStore((s) => {
    const track = s.tracks.find((t) => t.id === s.currentTrackId);
    return track?.palette?.accent ?? '#dc4549';
  });

  useAudioShortcuts();

  useEffect(() => {
    audioEngine.loadLibrary(MUSIC_LIBRARY, '02-the-moon');
    return () => {
      audioEngine.dispose();
    };
  }, []);

  const handleSceneReady = useCallback(() => {
    setIsSceneReady(true);
  }, []);

  const handleLoaderComplete = useCallback(() => {
    setLoaderDone(true);
  }, []);

  return (
    <main
      ref={shellRef}
      className={`player-shell${isLibraryOpen ? ' is-library-open' : ''}${
        isDragging ? ' is-dragging' : ''
      }`}
      style={{ '--hud-rose': accentColor }}
      {...dragHandlers}
    >
      <div className="player-stage">
        <Visualizer onSceneReady={handleSceneReady} />

        <div className="hud-dock">
          <TransportBar
            isFullscreen={isFullscreen}
            canFullscreen={isSupported}
            onToggleFullscreen={toggleFullscreen}
            libraryBtnRef={libraryBtnRef}
          />
        </div>
      </div>

      <LibraryDrawer onAddFiles={openFilePicker} triggerRef={libraryBtnRef} />

      {!loaderDone && (
        <PortalLoader isSceneReady={isSceneReady} onComplete={handleLoaderComplete} />
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".mp3,.wav,.flac,.ogg,.m4a,audio/*"
        multiple
        onChange={onInputChange}
        aria-label="Upload audio files"
        style={{ display: 'none' }}
      />
    </main>
  );
}
