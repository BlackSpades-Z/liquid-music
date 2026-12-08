import { useCallback, useEffect, useState } from 'react';

function getFullscreenElement() {
  if (typeof document === 'undefined') return null;
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}

function getFullscreenSupported() {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement;
  return Boolean(
    document.fullscreenEnabled ||
      document.webkitFullscreenEnabled ||
      root?.requestFullscreen ||
      root?.webkitRequestFullscreen
  );
}

/**
 * Manages Fullscreen API state with graceful handling of browser limitations,
 * headless restrictions, and native Escape exits.
 */
export function useFullscreen(targetRef) {
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(getFullscreenElement()));
  const [isSupported] = useState(() => getFullscreenSupported());

  useEffect(() => {
    const syncState = () => {
      setIsFullscreen(Boolean(getFullscreenElement()));
    };
    document.addEventListener('fullscreenchange', syncState);
    document.addEventListener('webkitfullscreenchange', syncState);
    return () => {
      document.removeEventListener('fullscreenchange', syncState);
      document.removeEventListener('webkitfullscreenchange', syncState);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const current = getFullscreenElement();
      if (current) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
        return;
      }

      const el = targetRef?.current || document.documentElement;
      if (!el) return;

      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        el.webkitRequestFullscreen();
      }
    } catch {
      // Handle browser permission / iframe / sandbox limitations silently without crashing
      setIsFullscreen(Boolean(getFullscreenElement()));
    }
  }, [targetRef]);

  return { isFullscreen, isSupported, toggleFullscreen };
}
