/**
 * Shared mutable layout/transition rig driven directly by GSAP timelines
 * and read at 60fps inside Three.js useFrame without React re-renders.
 */
export const layoutRig = {
  sidebarProgress: 0, // 0 = closed, 1 = fully expanded on desktop/tablet
  isMobileLayout: false,
};
