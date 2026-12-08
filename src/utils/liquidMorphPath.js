/**
 * Pure SVG & CSS polygon() organic liquid-morph path generators for Stage 4.4.
 * Computes C1-continuous cubic Bezier curves for edge highlights/bridges and dense
 * sampled CSS polygon() boundaries so backdrop-filter + dynamic flex-width resizing
 * clip at native 60fps in Chromium without SVG clipPath bounding-box caching bugs.
 */

function catmullRomToBezierSegment(p0, p1, p2, p3, tension = 0.54) {
  const cp1x = p1.x + ((p2.x - p0.x) / 6) * tension * 2;
  const cp1y = p1.y + ((p2.y - p0.y) / 6) * tension * 2;
  const cp2x = p2.x - ((p3.x - p1.x) / 6) * tension * 2;
  const cp2y = p2.y - ((p3.y - p1.y) / 6) * tension * 2;
  return `C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

function buildSmoothCurveCommands(pts) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += ' ' + catmullRomToBezierSegment(p0, p1, p2, p3, 0.54);
  }
  return d;
}

function sampleMeniscusPoint(totalW, overhang, h, originYRatio, p, wavePhase, waveAmp, v) {
  const clampedP = Math.max(0, Math.min(1, p));
  const morphEnvelope = Math.sin(clampedP * Math.PI);
  const distFromOrigin = Math.abs(v - originYRatio);

  // Fluid surge strongest near the trigger height, curving smoothly toward top/bottom
  const surgeReach = Math.max(0.06, 1 - distFromOrigin * 0.85);
  const wave =
    Math.sin(v * Math.PI * 2.4 - wavePhase) * Math.min(overhang * 0.25, waveAmp) * morphEnvelope;

  const rawX = overhang * (1 - surgeReach * 0.9 * morphEnvelope) + wave;
  const x = Math.max(2, Math.min(Math.max(2, overhang), rawX));
  return { x, y: v * h };
}

/**
 * Generates CSS `polygon(...)` clip and matching SVG specular meniscus highlight path
 * for the desktop/tablet right-side liquid sidebar.
 */
export function buildDesktopSidebarMorph(totalW, overhang, h, originYRatio, p, wavePhase, waveAmp) {
  if (totalW <= 1 || h <= 1) {
    return {
      polygonCss: 'polygon(100% 0%, 100% 0%, 100% 100%)',
      edgePath: '',
      anchorY: h * originYRatio,
      anchorX: 0,
    };
  }

  // Dense 28-point smooth curve for pixel-clean CSS polygon() clipping
  const polySamples = 28;
  const leftPoly = [];
  for (let i = 0; i <= polySamples; i++) {
    leftPoly.push(
      sampleMeniscusPoint(totalW, overhang, h, originYRatio, p, wavePhase, waveAmp, i / polySamples)
    );
  }

  const coords = [
    `${totalW.toFixed(1)}px 0px`,
    `${totalW.toFixed(1)}px ${h.toFixed(1)}px`,
  ];
  for (let i = leftPoly.length - 1; i >= 0; i--) {
    coords.push(`${leftPoly[i].x.toFixed(1)}px ${leftPoly[i].y.toFixed(1)}px`);
  }
  const polygonCss = `polygon(${coords.join(', ')})`;

  // 9-knot smooth Bezier curve for crisp vector meniscus rim
  const edgePts = [];
  for (let i = 0; i <= 8; i++) {
    edgePts.push(sampleMeniscusPoint(totalW, overhang, h, originYRatio, p, wavePhase, waveAmp, i / 8));
  }
  const edgePath =
    `M ${edgePts[0].x.toFixed(1)} ${edgePts[0].y.toFixed(1)}` + buildSmoothCurveCommands(edgePts);

  const anchor = sampleMeniscusPoint(
    totalW,
    overhang,
    h,
    originYRatio,
    p,
    wavePhase,
    waveAmp,
    originYRatio
  );

  return {
    polygonCss,
    edgePath,
    anchorX: anchor.x,
    anchorY: anchor.y,
  };
}

/**
 * Generates CSS `polygon(...)` clip and matching SVG edge path inside the mobile drawer box,
 * growing organically from the trigger anchor and settling into a rounded panel.
 */
export function buildMobilePanelMorph(w, h, originX, originY, p, wavePhase, waveAmp) {
  const clampedP = Math.max(0, Math.min(1, p));
  if (clampedP <= 0.002 || w <= 1 || h <= 1) {
    return {
      polygonCss: `polygon(${originX.toFixed(1)}px ${originY.toFixed(1)}px, ${originX.toFixed(1)}px ${originY.toFixed(1)}px, ${originX.toFixed(1)}px ${originY.toFixed(1)}px)`,
      edgePath: '',
    };
  }

  const N = 36;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const hw = w * 0.5;
  const hh = h * 0.5;

  const pts = [];
  const eased = Math.pow(clampedP, 0.72);
  const morphPhase = Math.sin(clampedP * Math.PI);

  for (let i = 0; i < N; i++) {
    const theta = (i / N) * Math.PI * 2;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    const tx = Math.abs(cosT) > 1e-4 ? hw / Math.abs(cosT) : 1e6;
    const ty = Math.abs(sinT) > 1e-4 ? hh / Math.abs(sinT) : 1e6;
    const boxR = Math.min(tx, ty);

    const ellipseR = (hw * hh) / Math.hypot(hh * cosT, hw * sinT);
    const targetR = ellipseR * (1 - clampedP * clampedP) + boxR * (clampedP * clampedP);

    const ripple =
      (Math.sin(theta * 3 - wavePhase) * 0.6 + Math.cos(theta * 5 + wavePhase * 0.7) * 0.4) *
      waveAmp *
      morphPhase;

    const r = Math.max(4, targetR * eased + ripple);
    const startX = originX + (cx - originX) * eased;
    const startY = originY + (cy - originY) * eased;

    pts.push({
      x: Math.max(0, Math.min(w, startX + cosT * r)),
      y: Math.max(0, Math.min(h, startY + sinT * r)),
    });
  }

  const polygonCss = `polygon(${pts.map((pt) => `${pt.x.toFixed(1)}px ${pt.y.toFixed(1)}px`).join(', ')})`;

  let edgePath = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % N];
    const p3 = pts[(i + 2) % N];
    edgePath += ' ' + catmullRomToBezierSegment(p0, p1, p2, p3, 0.55);
  }
  edgePath += ' Z';

  return { polygonCss, edgePath };
}

/**
 * Generates an organic C1-smooth obsidian liquid droplet/tendril connecting the Library icon
 * trigger (bx, by) cleanly into the sidebar (ax, ay) with zero sharp polygonal cuts.
 */
export function buildLiquidBridgePath(bx, by, ax, ay, p, isMobile = false) {
  if (p <= 0.008 || p >= 0.72) return '';

  const life = Math.sin(Math.min(1, p / 0.72) * Math.PI);
  const dx = ax - bx;
  const dy = ay - by;
  const len = Math.hypot(dx, dy);

  const rStart = 5 + life * 7;
  const rEnd = isMobile ? 16 + life * 24 : 18 + life * 28;

  if (len < 4) {
    return (
      `M ${(bx - rStart).toFixed(1)} ${by.toFixed(1)} ` +
      `A ${rStart.toFixed(1)} ${rStart.toFixed(1)} 0 1 0 ${(bx + rStart).toFixed(1)} ${by.toFixed(1)} ` +
      `A ${rStart.toFixed(1)} ${rStart.toFixed(1)} 0 1 0 ${(bx - rStart).toFixed(1)} ${by.toFixed(1)} Z`
    );
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  // Slightly overshoot anchor inside the sidebar body so seam hides cleanly behind sidebar layer
  const ex = ax + ux * 18;
  const ey = ay + uy * 18;

  const midX = (bx + ex) * 0.5;
  const midY = (by + ey) * 0.5;
  const neck = Math.max(3.5, (rStart + rEnd) * 0.24 * life);

  const pts = [
    { x: bx - ux * rStart * 0.9, y: by - uy * rStart * 0.9 },
    { x: bx + nx * rStart, y: by + ny * rStart },
    { x: midX + nx * neck, y: midY + ny * neck },
    { x: ex + nx * rEnd, y: ey + ny * rEnd },
    { x: ex + ux * rEnd * 0.45, y: ey + uy * rEnd * 0.45 },
    { x: ex - nx * rEnd, y: ey - ny * rEnd },
    { x: midX - nx * neck, y: midY - ny * neck },
    { x: bx - nx * rStart, y: by - ny * rStart },
  ];

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const N = pts.length;
  for (let i = 0; i < N; i++) {
    const p0 = pts[(i - 1 + N) % N];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % N];
    const p3 = pts[(i + 2) % N];
    d += ' ' + catmullRomToBezierSegment(p0, p1, p2, p3, 0.56);
  }
  d += ' Z';

  return d;
}
