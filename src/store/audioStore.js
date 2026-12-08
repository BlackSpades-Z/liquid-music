import { create } from 'zustand';

/**
 * Discrete UI playback, library, BPM, and palette state (decoupled from 60fps FFT loops).
 */
export const useAudioStore = create((set) => ({
  tracks: [],
  currentTrackId: null,
  isReady: false,
  isPlaying: false,
  isLoading: false,
  currentTime: 0,
  duration: 0,
  volume: 0.85,
  isMuted: false,
  shuffle: false,
  repeat: 'off', // 'off' | 'all' | 'one'
  favorites: {},
  isLibraryOpen: false,
  bpm: 0,
  error: null,

  setReady: (isReady) => set({ isReady }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setLoading: (isLoading) => set({ isLoading }),
  setCurrentTrackId: (currentTrackId) => set({ currentTrackId }),
  setCurrentTime: (currentTime) => set({ currentTime }),
  setDuration: (duration) => set({ duration }),
  setVolume: (volume) => set({ volume }),
  setMuted: (isMuted) => set({ isMuted }),
  setBpm: (bpm) => set({ bpm }),
  toggleShuffle: () => set((state) => ({ shuffle: !state.shuffle })),
  cycleRepeat: () =>
    set((state) => ({
      repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off',
    })),
  toggleFavorite: (trackId) =>
    set((state) => {
      if (!trackId) return state;
      return {
        favorites: {
          ...state.favorites,
          [trackId]: !state.favorites[trackId],
        },
      };
    }),
  setLibraryOpen: (isLibraryOpen) => set({ isLibraryOpen }),
  toggleLibrary: () => set((state) => ({ isLibraryOpen: !state.isLibraryOpen })),
  setError: (error) => set({ error }),

  setTracks: (tracks) => set({ tracks }),

  addTracks: (newTracks) =>
    set((state) => ({
      tracks: [...state.tracks, ...newTracks],
    })),

  setTrackPalette: (trackId, palette) =>
    set((state) => ({
      tracks: state.tracks.map((track) =>
        track.id === trackId ? { ...track, palette } : track
      ),
    })),

  removeTrack: (trackId) =>
    set((state) => ({
      tracks: state.tracks.filter((track) => track.id !== trackId),
    })),

  clearTracks: () =>
    set({
      tracks: [],
      currentTrackId: null,
      bpm: 0,
    }),
}));
