import { useCallback, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';

/**
 * Handles local audio file selection and drag-and-drop onto the player shell.
 */
export function useAudioFileDrop() {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = useCallback((files) => {
    if (!files || files.length === 0) return;
    audioEngine.loadFiles(files, { autoPlay: true });
  }, []);

  const openFilePicker = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const onInputChange = useCallback(
    (event) => {
      handleFiles(event.target.files);
      event.target.value = '';
    },
    [handleFiles]
  );

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const onDragLeave = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget === event.target) {
      setIsDragging(false);
    }
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);
      handleFiles(event.dataTransfer?.files);
    },
    [handleFiles]
  );

  return {
    inputRef,
    isDragging,
    openFilePicker,
    onInputChange,
    dragHandlers: {
      onDragOver,
      onDragLeave,
      onDrop,
    },
  };
}
