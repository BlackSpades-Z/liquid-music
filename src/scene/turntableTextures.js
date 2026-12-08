import * as THREE from 'three';

/**
 * Generates radial concentric vinyl groove bump & roughness textures on an offscreen canvas.
 * Called once and disposed on unmount.
 */
export function createVinylGrooveTextures(size = 1024) {
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.495;
  const labelR = size * 0.165;

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#2a2c32';
  rCtx.fillRect(0, 0, size, size);

  // Anisotropic-like radial sheen wedges in roughness map for crisp groove highlights
  for (let a = 0; a < 360; a += 1.5) {
    const rad = (a * Math.PI) / 180;
    const sheen = Math.sin(rad * 2.0 + 0.7) * 0.5 + 0.5;
    const alpha = 0.05 + sheen * 0.12;
    rCtx.strokeStyle = `rgba(225, 220, 228, ${alpha.toFixed(3)})`;
    rCtx.lineWidth = 3;
    rCtx.beginPath();
    rCtx.moveTo(cx + Math.cos(rad) * labelR, cy + Math.sin(rad) * labelR);
    rCtx.lineTo(cx + Math.cos(rad) * maxR, cy + Math.sin(rad) * maxR);
    rCtx.stroke();
  }

  // Concentric micro-grooves + silent track gaps
  const trackGaps = new Set([0.42, 0.65, 0.85]);
  for (let r = labelR + 10; r < maxR; r += 2.0) {
    const normR = (r - labelR) / (maxR - labelR);
    const isLeadInOrOut = normR < 0.05 || normR > 0.96;
    let isGap = false;
    for (const g of trackGaps) {
      if (Math.abs(normR - g) < 0.012) {
        isGap = true;
        break;
      }
    }

    const grooveVal = isLeadInOrOut || isGap ? 150 : 88 + Math.floor(Math.sin(r * 2.1) * 68);
    bCtx.strokeStyle = `rgb(${grooveVal}, ${grooveVal}, ${grooveVal})`;
    bCtx.lineWidth = isGap ? 1.6 : 1.05;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bCtx.stroke();

    if (isGap || isLeadInOrOut) {
      rCtx.strokeStyle = 'rgba(14, 15, 19, 0.65)';
      rCtx.lineWidth = 2;
      rCtx.beginPath();
      rCtx.arc(cx, cy, r, 0, Math.PI * 2);
      rCtx.stroke();
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.anisotropy = 8;

  return { bumpMap, roughnessMap };
}

/**
 * Generates a restrained vinyl center-label texture blending the track's cover artwork
 * with palette-tuned rings so the center label feels cohesive and physical.
 */
export function createVinylLabelTexture({
  artworkImage = null,
  palette = null,
  size = 512,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const cx = size / 2;
  const cy = size / 2;

  const dom = palette?.dominant || '#cf748c';
  const sec = palette?.secondary || '#5c2839';
  const acc = palette?.accent || '#eb9bb0';

  const bg = ctx.createRadialGradient(cx, cy, size * 0.04, cx, cy, size * 0.5);
  bg.addColorStop(0, acc);
  bg.addColorStop(0.55, dom);
  bg.addColorStop(1, sec);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  if (artworkImage) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.52;
    ctx.drawImage(artworkImage, size * 0.06, size * 0.06, size * 0.88, size * 0.88);
    ctx.restore();

    // Subtle dark matte glaze to keep the center label restrained
    ctx.fillStyle = 'rgba(10, 10, 14, 0.24)';
    ctx.fillRect(0, 0, size, size);
  }

  // Palette accent hairline ring
  ctx.strokeStyle = acc;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Minimalist 4-point star emblem below spindle
  const sy = cy + size * 0.2;
  const sr = size * 0.036;
  ctx.fillStyle = 'rgba(255, 244, 247, 0.88)';
  ctx.beginPath();
  ctx.moveTo(cx, sy - sr);
  ctx.quadraticCurveTo(cx, sy, cx + sr, sy);
  ctx.quadraticCurveTo(cx, sy, cx, sy + sr);
  ctx.quadraticCurveTo(cx, sy, cx - sr, sy);
  ctx.quadraticCurveTo(cx, sy, cx, sy - sr);
  ctx.fill();

  // Center spindle hole
  ctx.fillStyle = '#121318';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.036, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Generates the physical album-sleeve texture for the upright turntable lid.
 * Preserves the complete 1:1 square artwork inside a recessed frame without stretching
 * or cropping, paired with integrated editorial title/artist typography.
 */
export function createAlbumLidTexture({
  title = 'LIQUID EDITION',
  artist = 'INSTANT PRESSING',
  album = null,
  artworkImage = null,
  palette = null,
  width = 1024,
  height = 640,
} = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const darkBg = palette?.darkBg || '#140c10';
  const secondary = palette?.secondary || '#48222e';
  const dominant = palette?.dominant || '#c76882';
  const accent = palette?.accent || '#eb9bb0';
  const highlight = palette?.highlight || '#f4dce3';

  // Physical matte sleeve backing gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, secondary);
  bg.addColorStop(0.55, darkBg);
  bg.addColorStop(1, '#09090d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient wash from dominant artwork hue across right panel
  const glow = ctx.createRadialGradient(
    width * 0.34,
    height * 0.5,
    40,
    width * 0.45,
    height * 0.5,
    width * 0.65
  );
  glow.addColorStop(0, dominant);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 1;

  // Left-edge subtle OBI spine detail
  ctx.fillStyle = 'rgba(240, 236, 238, 0.08)';
  ctx.fillRect(28, 0, 18, height);
  ctx.fillStyle = accent;
  ctx.fillRect(46, 0, 2, height);

  // Left Column: Recessed 1:1 Square Artwork Frame (exact 1:1 aspect ratio, zero crop/stretch)
  const artSize = 376;
  const artX = 96;
  const artY = 198;

  // Soft physical drop shadow behind square sleeve
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(artX - 6, artY - 6, artSize + 12, artSize + 12);
  ctx.restore();

  if (artworkImage) {
    ctx.drawImage(artworkImage, artX, artY, artSize, artSize);
  } else {
    const ph = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
    ph.addColorStop(0, dominant);
    ph.addColorStop(1, secondary);
    ctx.fillStyle = ph;
    ctx.fillRect(artX, artY, artSize, artSize);
  }

  // Hairline bezel border around 1:1 square frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(artX, artY, artSize, artSize);

  // Right Column: Balanced Editorial Metadata Stack Vertically Aligned to Artwork Center
  const colX = artX + artSize + 56;
  const colW = 344;

  const displayTitle = (title || 'LIQUID EDITION').toUpperCase();
  let fontSize = displayTitle.length > 14 ? 32 : 42;
  ctx.font = `500 ${fontSize}px Georgia, "Times New Roman", serif`;

  const words = displayTitle.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? `${line} ${w}` : w;
    if (ctx.measureText(candidate).width <= colW) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);

  while (lines.some((l) => ctx.measureText(l).width > colW) && fontSize > 22) {
    fontSize -= 2;
    ctx.font = `500 ${fontSize}px Georgia, "Times New Roman", serif`;
  }

  const clampedLines = lines.slice(0, 3);
  const lineHeight = fontSize * 1.18;

  // Pre-compute total stack height so typography aligns vertically with artwork midpoint
  const ruleH = 2;
  const gapRuleTitle = 18;
  const titleBlockH = clampedLines.length * lineHeight;
  const gapTitleArtist = artist ? 14 : 0;
  const artistBlockH = artist ? 20 : 0;
  const gapArtistAlbum = album ? 10 : 0;
  const albumBlockH = album ? 18 : 0;
  const gapBeforeEdition = 28;
  const editionBlockH = 14;

  const totalStackH =
    ruleH +
    gapRuleTitle +
    titleBlockH +
    gapTitleArtist +
    artistBlockH +
    gapArtistAlbum +
    albumBlockH +
    gapBeforeEdition +
    editionBlockH;

  let cursorY = artY + (artSize - totalStackH) * 0.5;

  // Small accent divider bar
  ctx.fillStyle = accent;
  ctx.fillRect(colX, cursorY, 38, ruleH);
  cursorY += ruleH + gapRuleTitle;

  // Integrated Title
  ctx.fillStyle = highlight;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `500 ${fontSize}px Georgia, "Times New Roman", serif`;
  for (const l of clampedLines) {
    ctx.fillText(l, colX, cursorY);
    cursorY += lineHeight;
  }

  // Artist line
  if (artist) {
    cursorY += gapTitleArtist;
    ctx.fillStyle = 'rgba(232, 237, 242, 0.78)';
    ctx.font = '500 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(artist.toUpperCase(), colX, cursorY);
    cursorY += artistBlockH;
  }

  // Album line (only shown when explicitly known)
  if (album) {
    cursorY += gapArtistAlbum;
    ctx.fillStyle = accent;
    ctx.font = 'italic 400 15px Georgia, "Times New Roman", serif';
    ctx.fillText(album, colX, cursorY);
    cursorY += albumBlockH;
  }

  // Subtle hairline & edition mark anchored cleanly to the metadata stack
  cursorY += gapBeforeEdition - 10;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(colX, cursorY, 160, 1);
  cursorY += 11;

  ctx.fillStyle = 'rgba(232, 237, 242, 0.42)';
  ctx.font = '500 11.5px system-ui, -apple-system, sans-serif';
  ctx.fillText('33⅓ RPM · STEREO', colX, cursorY);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
