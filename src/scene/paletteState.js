import * as THREE from 'three';

export const DEFAULT_PALETTE = {
  dominant: '#cf748c',
  secondary: '#5c2839',
  accent: '#eb9bb0',
  darkBg: '#0c0609',
  highlight: '#f7d0da',
  temperature: 'warm',
};

/**
 * Pre-allocated mutable palette colors shared imperatively across all 3D useFrame loops.
 * Avoids React re-renders and per-frame allocations during track color transitions.
 */
export const paletteRig = {
  current: {
    dominant: new THREE.Color(DEFAULT_PALETTE.dominant),
    secondary: new THREE.Color(DEFAULT_PALETTE.secondary),
    accent: new THREE.Color(DEFAULT_PALETTE.accent),
    darkBg: new THREE.Color(DEFAULT_PALETTE.darkBg),
    highlight: new THREE.Color(DEFAULT_PALETTE.highlight),
  },
  target: {
    dominant: new THREE.Color(DEFAULT_PALETTE.dominant),
    secondary: new THREE.Color(DEFAULT_PALETTE.secondary),
    accent: new THREE.Color(DEFAULT_PALETTE.accent),
    darkBg: new THREE.Color(DEFAULT_PALETTE.darkBg),
    highlight: new THREE.Color(DEFAULT_PALETTE.highlight),
  },
  setTarget(palette) {
    const p = palette || DEFAULT_PALETTE;
    this.target.dominant.set(p.dominant || DEFAULT_PALETTE.dominant);
    this.target.secondary.set(p.secondary || DEFAULT_PALETTE.secondary);
    this.target.accent.set(p.accent || DEFAULT_PALETTE.accent);
    this.target.darkBg.set(p.darkBg || DEFAULT_PALETTE.darkBg);
    this.target.highlight.set(p.highlight || DEFAULT_PALETTE.highlight);
  },
  snapTo(palette) {
    this.setTarget(palette);
    this.current.dominant.copy(this.target.dominant);
    this.current.secondary.copy(this.target.secondary);
    this.current.accent.copy(this.target.accent);
    this.current.darkBg.copy(this.target.darkBg);
    this.current.highlight.copy(this.target.highlight);
  },
  step(delta) {
    const alpha = 1 - Math.exp(-Math.min(delta, 0.05) * 2.5);
    this.current.dominant.lerp(this.target.dominant, alpha);
    this.current.secondary.lerp(this.target.secondary, alpha);
    this.current.accent.lerp(this.target.accent, alpha);
    this.current.darkBg.lerp(this.target.darkBg, alpha);
    this.current.highlight.lerp(this.target.highlight, alpha);
  },
};
