import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { audioEngine } from '../../audio/AudioEngine';
import { useAudioStore } from '../../store/audioStore';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { layoutRig } from '../../scene/layoutRig';
import {
  buildDesktopSidebarMorph,
  buildLiquidBridgePath,
  buildMobilePanelMorph,
} from '../../utils/liquidMorphPath';
import { CloseIcon, PlusIcon } from './Icons';

function getDesktopSidebarWidth() {
  if (typeof window === 'undefined') return 340;
  return window.innerWidth <= 1120 ? 300 : 340;
}

function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 768px)').matches;
}

export function LibraryDrawer({ onAddFiles, triggerRef }) {
  const drawerRef = useRef(null);
  const innerRef = useRef(null);
  const edgeSvgRef = useRef(null);
  const edgePathRef = useRef(null);
  const bridgeSvgRef = useRef(null);
  const bridgeFillRef = useRef(null);
  const bridgeRimRef = useRef(null);
  const rippleRef = useRef(null);

  const timelineRef = useRef(null);
  const gsapCtxRef = useRef(null);
  const hasOpenedOnceRef = useRef(false);
  const morphRef = useRef({ p: 0, waveAmp: 0, wavePhase: 0 });

  const reducedMotion = useReducedMotion();

  const isLibraryOpen = useAudioStore((s) => s.isLibraryOpen);
  const setLibraryOpen = useAudioStore((s) => s.setLibraryOpen);
  const tracks = useAudioStore((s) => s.tracks);
  const currentTrackId = useAudioStore((s) => s.currentTrackId);
  const isPlaying = useAudioStore((s) => s.isPlaying);

  const getTriggerCenter = useCallback(() => {
    const el =
      triggerRef?.current ||
      (typeof document !== 'undefined'
        ? document.querySelector('button[aria-label="Toggle library"]')
        : null);
    if (el) {
      const r = el.getBoundingClientRect();
      return { bx: r.left + r.width * 0.5, by: r.top + r.height * 0.5 };
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
    return { bx: vw - 60, by: vh - 52 };
  }, [triggerRef]);

  const fireTriggerPulse = useCallback(
    (reverse = false) => {
      const ripple = rippleRef.current;
      if (!ripple || reducedMotion) return;
      const { bx, by } = getTriggerCenter();
      ripple.style.left = `${bx.toFixed(1)}px`;
      ripple.style.top = `${by.toFixed(1)}px`;
      gsap.fromTo(
        ripple,
        {
          scale: reverse ? 1.85 : 0.35,
          opacity: reverse ? 0.52 : 0.72,
          visibility: 'visible',
        },
        {
          scale: reverse ? 0.25 : 2.35,
          opacity: 0,
          duration: 0.5,
          ease: reverse ? 'power2.in' : 'power2.out',
          onComplete: () => {
            ripple.style.visibility = 'hidden';
          },
        }
      );
    },
    [getTriggerCenter, reducedMotion]
  );

  const applyLiquidGeometry = useCallback(
    (mobile) => {
      const drawer = drawerRef.current;
      const edgeSvg = edgeSvgRef.current;
      const edgeNode = edgePathRef.current;
      const bridgeSvg = bridgeSvgRef.current;
      const bridgeFill = bridgeFillRef.current;
      const bridgeRim = bridgeRimRef.current;
      if (!drawer) return;

      const { p, waveAmp, wavePhase } = morphRef.current;
      const { bx, by } = getTriggerCenter();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (p >= 0.996) {
        drawer.style.clipPath = '';
        drawer.style.webkitClipPath = '';
        if (!mobile) {
          drawer.style.marginLeft = '0px';
          drawer.style.width = `${getDesktopSidebarWidth()}px`;
        }
        if (edgeSvg) edgeSvg.style.opacity = '0';
        if (bridgeSvg) bridgeSvg.style.visibility = 'hidden';
        return;
      }

      if (p <= 0.002) {
        drawer.style.clipPath = '';
        drawer.style.webkitClipPath = '';
        if (!mobile) {
          drawer.style.marginLeft = '0px';
          drawer.style.width = '0px';
        }
        if (edgeSvg) edgeSvg.style.opacity = '0';
        if (bridgeSvg) bridgeSvg.style.visibility = 'hidden';
        return;
      }

      let anchorX = vw;
      let anchorY = by;
      const edgeOpacity = Math.sin(Math.min(1, p) * Math.PI) * 0.85;

      if (mobile) {
        const dRect = drawer.getBoundingClientRect();
        const w = dRect.width;
        const h = dRect.height;
        const ox = bx - dRect.left;
        const oy = Math.min(h + 44, by - dRect.top);
        const { polygonCss, edgePath } = buildMobilePanelMorph(w, h, ox, oy, p, wavePhase, waveAmp);
        drawer.style.clipPath = polygonCss;
        drawer.style.webkitClipPath = polygonCss;
        if (edgeNode && edgeSvg) {
          edgeNode.setAttribute('d', edgePath);
          edgeSvg.style.opacity = edgeOpacity.toFixed(3);
        }
        anchorX = dRect.left + Math.max(28, Math.min(w - 28, ox));
        anchorY = dRect.top + h - 18;
      } else {
        const targetW = getDesktopSidebarWidth();
        const layoutW = Math.max(0, Math.min(targetW, p * targetW));
        const overhang = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI) * 108;
        const totalW = layoutW + overhang;

        drawer.style.width = `${totalW.toFixed(1)}px`;
        drawer.style.marginLeft = `${(-overhang).toFixed(1)}px`;
        layoutRig.sidebarProgress = Math.max(0, Math.min(1, p));

        const h = vh;
        const originYRatio = Math.max(0.08, Math.min(0.92, by / Math.max(1, vh)));
        const { polygonCss, edgePath, anchorX: lx, anchorY: ly } = buildDesktopSidebarMorph(
          totalW,
          overhang,
          h,
          originYRatio,
          p,
          wavePhase,
          waveAmp
        );
        drawer.style.clipPath = polygonCss;
        drawer.style.webkitClipPath = polygonCss;
        if (edgeNode && edgeSvg) {
          edgeNode.setAttribute('d', edgePath);
          edgeSvg.style.opacity = edgeOpacity.toFixed(3);
        }
        const dLeft = vw - totalW;
        anchorX = dLeft + lx;
        anchorY = ly;
      }

      if (bridgeSvg && bridgeFill && bridgeRim) {
        const bridgeD = buildLiquidBridgePath(bx, by, anchorX, anchorY, p, mobile);
        if (bridgeD) {
          const bridgeFade = Math.max(0, Math.min(1, 1 - (p - 0.38) / 0.32));
          bridgeSvg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
          bridgeSvg.style.visibility = 'visible';
          bridgeSvg.style.opacity = bridgeFade.toFixed(3);
          bridgeFill.setAttribute('d', bridgeD);
          bridgeRim.setAttribute('d', bridgeD);
        } else {
          bridgeSvg.style.visibility = 'hidden';
          bridgeSvg.style.opacity = '0';
        }
      }
    },
    [getTriggerCenter]
  );

  // Sync responsive width & mobile flag cleanly when viewport changes
  useEffect(() => {
    const syncResponsiveState = () => {
      const mobile = isMobileViewport();
      layoutRig.isMobileLayout = mobile;
      const drawer = drawerRef.current;
      if (!drawer) return;

      const open = useAudioStore.getState().isLibraryOpen;
      if (mobile) {
        drawer.style.width = '';
        if (open) {
          drawer.style.visibility = 'visible';
          drawer.style.pointerEvents = 'auto';
          drawer.style.opacity = '1';
          morphRef.current.p = 1;
          applyLiquidGeometry(true);
        }
      } else {
        drawer.style.pointerEvents = '';
        drawer.style.opacity = '';
        if (open) {
          drawer.style.width = `${getDesktopSidebarWidth()}px`;
          drawer.style.visibility = 'visible';
          layoutRig.sidebarProgress = 1;
          morphRef.current.p = 1;
          applyLiquidGeometry(false);
        }
      }
    };

    syncResponsiveState();
    window.addEventListener('resize', syncResponsiveState);
    gsapCtxRef.current = gsap.context(() => {}, drawerRef);

    return () => {
      window.removeEventListener('resize', syncResponsiveState);
      timelineRef.current?.kill();
      gsapCtxRef.current?.revert();
    };
  }, [applyLiquidGeometry]);

  // Coordinated GSAP Organic Liquid Morph Open / Close Timelines
  useEffect(() => {
    const drawer = drawerRef.current;
    const inner = innerRef.current;
    if (!drawer || !inner) return;

    const mobile = isMobileViewport();
    layoutRig.isMobileLayout = mobile;

    if (!isLibraryOpen && !hasOpenedOnceRef.current) {
      morphRef.current.p = 0;
      morphRef.current.waveAmp = 0;
      if (mobile) {
        gsap.set(drawer, { visibility: 'hidden', pointerEvents: 'none', opacity: 0 });
      } else {
        gsap.set(drawer, { visibility: 'hidden', width: 0 });
      }
      layoutRig.sidebarProgress = 0;
      return;
    }

    if (isLibraryOpen) {
      hasOpenedOnceRef.current = true;
    }

    timelineRef.current?.kill();

    if (reducedMotion) {
      morphRef.current.p = isLibraryOpen ? 1 : 0;
      morphRef.current.waveAmp = 0;
      drawer.style.clipPath = '';
      drawer.style.webkitClipPath = '';
      if (bridgeSvgRef.current) bridgeSvgRef.current.style.visibility = 'hidden';
      if (edgeSvgRef.current) edgeSvgRef.current.style.opacity = '0';

      if (isLibraryOpen) {
        if (mobile) {
          gsap.set(drawer, { visibility: 'visible', pointerEvents: 'auto', opacity: 1 });
        } else {
          gsap.set(drawer, { visibility: 'visible', width: getDesktopSidebarWidth() });
          layoutRig.sidebarProgress = 1;
        }
        gsap.set(inner, { opacity: 1, clearProps: 'transform' });
      } else {
        if (mobile) {
          gsap.set(drawer, { visibility: 'hidden', pointerEvents: 'none', opacity: 0 });
        } else {
          gsap.set(drawer, { visibility: 'hidden', width: 0 });
          layoutRig.sidebarProgress = 0;
        }
      }
      return;
    }

    const run = () => {
      const header = drawer.querySelector('.library-header');
      const items = drawer.querySelectorAll('.library-item');
      const thumbs = drawer.querySelectorAll('.library-item-thumb');
      const metas = drawer.querySelectorAll('.library-item-meta');

      const startP = morphRef.current.p;
      const tl = gsap.timeline({
        defaults: { overwrite: 'auto' },
      });
      timelineRef.current = tl;

      if (isLibraryOpen) {
        fireTriggerPulse(false);
        const remaining = Math.max(0.25, 1 - startP);
        const morphDuration = 0.94 * remaining;

        if (mobile) {
          gsap.set(drawer, { visibility: 'visible', pointerEvents: 'auto', opacity: 1, width: 'auto', marginLeft: 0 });
        } else {
          gsap.set(drawer, { visibility: 'visible', opacity: 1 });
        }

        // Core liquid boundary morphing + viscous wave envelope (drives width, overhang & camera together)
        tl.to(
          morphRef.current,
          {
            p: 1,
            wavePhase: morphRef.current.wavePhase + 5.6,
            duration: morphDuration,
            ease: 'power3.inOut',
            onUpdate: () => applyLiquidGeometry(mobile),
            onComplete: () => {
              morphRef.current.p = 1;
              morphRef.current.waveAmp = 0;
              applyLiquidGeometry(mobile);
            },
          },
          0
        );

        tl.fromTo(
          morphRef.current,
          { waveAmp: Math.max(morphRef.current.waveAmp, 14) },
          {
            waveAmp: mobile ? 26 : 20,
            duration: morphDuration * 0.42,
            ease: 'power2.out',
          },
          0
        );
        tl.to(
          morphRef.current,
          {
            waveAmp: 0,
            duration: morphDuration * 0.58,
            ease: 'power2.inOut',
          },
          morphDuration * 0.42
        );

        tl.fromTo(
          inner,
          { opacity: Math.max(0.15, startP) },
          { opacity: 1, duration: morphDuration * 0.5, ease: 'power2.out' },
          morphDuration * 0.14
        );

        // Reveal typography & cover thumbnails progressively after fluid edge clears them
        const contentStart = Math.max(0.08, morphDuration * 0.36);
        if (header) {
          tl.fromTo(
            header,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out', clearProps: 'transform' },
            contentStart
          );
        }
        if (items.length) {
          tl.fromTo(
            items,
            { opacity: 0, x: 14, scale: 0.97 },
            {
              opacity: 1,
              x: 0,
              scale: 1,
              duration: 0.38,
              stagger: 0.04,
              ease: 'power3.out',
              clearProps: 'transform',
            },
            contentStart + 0.05
          );
        }
        if (thumbs.length) {
          tl.fromTo(
            thumbs,
            { scale: 0.85, opacity: 0 },
            {
              scale: 1,
              opacity: 1,
              duration: 0.34,
              stagger: 0.04,
              ease: 'power2.out',
              clearProps: 'transform',
            },
            contentStart + 0.07
          );
        }
        if (metas.length) {
          tl.fromTo(
            metas,
            { opacity: 0, x: 10 },
            {
              opacity: 1,
              x: 0,
              duration: 0.34,
              stagger: 0.04,
              ease: 'power2.out',
              clearProps: 'transform',
            },
            contentStart + 0.1
          );
        }
      } else {
        // Closing: retract content cleanly first, then pull liquid membrane back into trigger
        const remaining = Math.max(0.25, startP);
        const closeDuration = 0.88 * remaining;

        if (items.length) {
          tl.to(
            items,
            {
              opacity: 0,
              x: 12,
              scale: 0.97,
              duration: 0.22,
              stagger: { each: 0.022, from: 'end' },
              ease: 'power2.in',
            },
            0
          );
        }
        if (header) {
          tl.to(header, { opacity: 0, y: 8, duration: 0.18, ease: 'power2.in' }, 0.04);
        }

        const pullStart = 0.08;
        tl.to(
          morphRef.current,
          {
            p: 0,
            wavePhase: morphRef.current.wavePhase - 5.0,
            duration: closeDuration,
            ease: 'power3.inOut',
            onUpdate: () => applyLiquidGeometry(mobile),
            onComplete: () => {
              morphRef.current.p = 0;
              morphRef.current.waveAmp = 0;
              applyLiquidGeometry(mobile);
              if (mobile) {
                gsap.set(drawer, { visibility: 'hidden', pointerEvents: 'none', opacity: 0 });
              } else {
                gsap.set(drawer, { visibility: 'hidden', width: 0, marginLeft: 0 });
                layoutRig.sidebarProgress = 0;
              }
            },
          },
          pullStart
        );

        tl.fromTo(
          morphRef.current,
          { waveAmp: Math.max(morphRef.current.waveAmp, 4) },
          { waveAmp: mobile ? 24 : 20, duration: closeDuration * 0.4, ease: 'power2.out' },
          pullStart
        );
        tl.to(
          morphRef.current,
          { waveAmp: 2, duration: closeDuration * 0.6, ease: 'power2.in' },
          pullStart + closeDuration * 0.4
        );

        tl.to(
          inner,
          { opacity: 0, duration: closeDuration * 0.45, ease: 'power2.inOut' },
          pullStart + closeDuration * 0.25
        );

        // Collapse ripple at the Library icon as membrane absorbs back into it
        tl.call(() => fireTriggerPulse(true), null, pullStart + closeDuration * 0.78);
      }
    };

    if (gsapCtxRef.current) {
      gsapCtxRef.current.add(run);
    } else {
      run();
    }
  }, [isLibraryOpen, reducedMotion, applyLiquidGeometry, fireTriggerPulse]);

  return (
    <>
      {/* Viewport-space Obsidian Liquid Bridge connecting Trigger Icon -> Sidebar Meniscus */}
      <svg ref={bridgeSvgRef} className="liquid-bridge-svg" aria-hidden="true">
        <path ref={bridgeFillRef} className="liquid-bridge-fill" />
        <path ref={bridgeRimRef} className="liquid-bridge-rim" />
      </svg>

      {/* Restrained Specular Trigger Ripple centered over Library Icon */}
      <div ref={rippleRef} className="liquid-trigger-ripple" aria-hidden="true" />

      <aside
        ref={drawerRef}
        id="library-sidebar"
        className={`library-drawer${isLibraryOpen ? ' is-open' : ''}`}
        role="region"
        aria-label="Music library"
        aria-hidden={!isLibraryOpen}
        inert={!isLibraryOpen}
      >
        <svg ref={edgeSvgRef} className="liquid-edge-svg" aria-hidden="true">
          <path ref={edgePathRef} className="liquid-edge-rim" />
        </svg>

        <div ref={innerRef} className="library-drawer-inner">
          <div className="library-header">
            <span className="library-title">Library</span>
            <div className="library-actions">
              <button
                type="button"
                className="hud-btn hud-btn--text"
                onClick={onAddFiles}
                aria-label="Add audio files"
              >
                <PlusIcon />
                <span>Add Audio</span>
              </button>
              <button
                type="button"
                className="hud-btn hud-btn--icon"
                onClick={() => setLibraryOpen(false)}
                aria-label="Close library"
              >
                <CloseIcon />
              </button>
            </div>
          </div>

          {tracks.length === 0 ? (
            <div className="library-empty">
              <button type="button" className="hud-btn hud-btn--text" onClick={onAddFiles}>
                <PlusIcon />
                <span>Select local audio files</span>
              </button>
            </div>
          ) : (
            <ul className="library-list">
              {tracks.map((track) => {
                const isActive = track.id === currentTrackId;
                return (
                  <li key={track.id}>
                    <button
                      type="button"
                      className={`library-item${isActive ? ' is-active' : ''}`}
                      onClick={() => audioEngine.loadTrack(track.id, { autoPlay: true })}
                      aria-current={isActive ? 'true' : undefined}
                    >
                      <span className="library-item-left">
                        {track.artwork && (
                          <img src={track.artwork} alt="" className="library-item-thumb" />
                        )}
                        <span className="library-item-meta">
                          <span className="library-item-name">{track.name}</span>
                          <span className="library-item-artist">
                            {isActive && isPlaying ? 'Playing' : track.artist}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
}
