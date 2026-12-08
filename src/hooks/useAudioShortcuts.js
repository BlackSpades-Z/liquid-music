import { useEffect } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import { useAudioStore } from '../store/audioStore';

/**
 * Global keyboard shortcuts for accessible player control.
 * Avoids hijacking native range slider or button interactions.
 */
export function useAudioShortcuts() {
  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      const isRangeInput = tag === 'input' && target?.type === 'range';
      const isTextInput =
        tag === 'textarea' ||
        (tag === 'input' && !isRangeInput && target?.type !== 'button') ||
        target?.isContentEditable;

      if (isTextInput) return;

      const key = event.key;

      if (key === 'Escape') {
        const { isLibraryOpen, setLibraryOpen } = useAudioStore.getState();
        if (isLibraryOpen) {
          event.preventDefault();
          setLibraryOpen(false);
        }
        return;
      }

      if (key === ' ' && tag !== 'button' && !isRangeInput) {
        event.preventDefault();
        audioEngine.togglePlay();
        return;
      }

      if (key.toLowerCase() === 'k') {
        event.preventDefault();
        audioEngine.togglePlay();
        return;
      }

      if (key.toLowerCase() === 'm') {
        event.preventDefault();
        audioEngine.toggleMute();
        return;
      }

      if (key.toLowerCase() === 'l') {
        event.preventDefault();
        useAudioStore.getState().toggleLibrary();
        return;
      }

      if (!isRangeInput) {
        if (key === 'ArrowLeft') {
          event.preventDefault();
          const { currentTime } = useAudioStore.getState();
          audioEngine.seek(currentTime - 5);
        } else if (key === 'ArrowRight') {
          event.preventDefault();
          const { currentTime } = useAudioStore.getState();
          audioEngine.seek(currentTime + 5);
        } else if (key === 'ArrowUp') {
          event.preventDefault();
          const { volume } = useAudioStore.getState();
          audioEngine.setVolume(volume + 0.05);
        } else if (key === 'ArrowDown') {
          event.preventDefault();
          const { volume } = useAudioStore.getState();
          audioEngine.setVolume(volume - 0.05);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
