import type {
  BackgroundMediaItem,
  BgTransitionStyle,
  BgZoomStyle,
  CaptionStyleId,
  ExportAspectRatio,
  TimedLineWindow,
} from '../types/studio';

export const EXPORT_DIMENSIONS: Record<
  ExportAspectRatio,
  { width: number; height: number; label: string; shortLabel: string; tag: string }
> = {
  '9:16': { width: 1080, height: 1920, label: '9:16 Reel / Short', shortLabel: '9:16', tag: '9x16' },
  '16:9': { width: 1920, height: 1080, label: '16:9 Widescreen', shortLabel: '16:9', tag: '16x9' },
  '4:5': { width: 1080, height: 1350, label: '4:5 Portrait', shortLabel: '4:5', tag: '4x5' },
  '1:1': { width: 1080, height: 1080, label: '1:1 Square', shortLabel: '1:1', tag: '1x1' },
};

export interface ReelExportOptions {
  audioBlob: Blob;
  durationSeconds: number;
  windows: TimedLineWindow[];
  peaks: number[];
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  logoDataUrl: string | null;
  captionStyle: CaptionStyleId;
  brandTitle: string;
  aspectRatio?: ExportAspectRatio;
  bgMedia?: BackgroundMediaItem[];
  bgZoom?: BgZoomStyle;
  bgTransition?: BgTransitionStyle;
  bgOverlayOpacity?: number;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export interface ReelExportResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  width: number;
  height: number;
}

type LoadedMedia =
  | { kind: 'image'; el: HTMLImageElement; width: number; height: number }
  | { kind: 'video'; el: HTMLVideoElement; width: number; height: number };

function pickSupportedVideoMimeType(): { mimeType: string; extension: 'mp4' | 'webm' } {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Video export is not supported in this browser.');
  }
  const candidates: { mimeType: string; extension: 'mp4' | 'webm' }[] = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

function loadLogoImage(dataUrl: string | null): Promise<HTMLImageElement | null> {
  if (!dataUrl || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(dataUrl)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function loadBgMediaElements(items: BackgroundMediaItem[]): Promise<LoadedMedia[]> {
  const loaded: LoadedMedia[] = [];
  for (const item of items) {
    if (item.kind === 'image') {
      if (!/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(item.dataUrl)) continue;
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = item.dataUrl;
      });
      if (img && img.naturalWidth > 0) {
        loaded.push({ kind: 'image', el: img, width: img.naturalWidth, height: img.naturalHeight });
      }
    } else if (item.kind === 'video') {
      if (!/^(data:video\/|blob:)/i.test(item.dataUrl)) continue;
      const vid = await new Promise<HTMLVideoElement | null>((resolve) => {
        const el = document.createElement('video');
        el.src = item.dataUrl;
        el.muted = true;
        el.loop = true;
        el.playsInline = true;
        el.onloadeddata = () => resolve(el);
        el.onerror = () => resolve(null);
        el.load();
      });
      if (vid && vid.videoWidth > 0) {
        loaded.push({ kind: 'video', el: vid, width: vid.videoWidth, height: vid.videoHeight });
      }
    }
  }
  return loaded;
}

function drawCoverMedia(
  ctx: CanvasRenderingContext2D,
  media: LoadedMedia,
  canvasW: number,
  canvasH: number,
  zoomScale: number,
  offsetX = 0,
  alpha = 1
): void {
  const mediaRatio = media.width / Math.max(1, media.height);
  const canvasRatio = canvasW / Math.max(1, canvasH);
  let drawW = canvasW;
  let drawH = canvasH;
  if (mediaRatio > canvasRatio) {
    drawH = canvasH * zoomScale;
    drawW = drawH * mediaRatio;
  } else {
    drawW = canvasW * zoomScale;
    drawH = drawW / mediaRatio;
  }
  const dx = (canvasW - drawW) / 2 + offsetX;
  const dy = (canvasH - drawH) / 2;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(media.el, dx, dy, drawW, drawH);
  ctx.restore();
}

function computeZoomScale(style: BgZoomStyle, localProgress: number, slideIndex: number): number {
  const p = Math.max(0, Math.min(1, localProgress));
  if (style === 'zoom-in') return 1 + p * 0.14;
  if (style === 'zoom-out') return 1.14 - p * 0.14;
  if (style === 'ken-burns') {
    return slideIndex % 2 === 0 ? 1 + p * 0.15 : 1.15 - p * 0.15;
  }
  return 1;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[][] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[][] = [];
  let current: string[] = [];

  for (const word of words) {
    const testLine = [...current, word].join(' ');
    if (ctx.measureText(testLine).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = [word];
    } else {
      current.push(word);
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  currentTime: number,
  duration: number,
  options: {
    windows: TimedLineWindow[];
    peaks: number[];
    primaryColor: string;
    backgroundColor: string;
    textColor: string;
    logoImg: HTMLImageElement | null;
    captionStyle: CaptionStyleId;
    brandTitle: string;
    bgLoaded?: LoadedMedia[];
    bgZoom?: BgZoomStyle;
    bgTransition?: BgTransitionStyle;
    bgOverlayOpacity?: number;
  }
): void {
  const {
    windows,
    peaks,
    primaryColor,
    backgroundColor,
    textColor,
    logoImg,
    captionStyle,
    brandTitle,
    bgLoaded = [],
    bgZoom = 'ken-burns',
    bgTransition = 'crossfade',
    bgOverlayOpacity = 0.55,
  } = options;

  const isTall = height > width * 1.4;
  const isWide = width > height * 1.2;
  const isSquare = !isTall && !isWide;
  const minDim = Math.min(width, height);

  // Base background colour
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);

  // Optional product photos / video clips with zoom & transitions
  if (bgLoaded.length > 0 && duration > 0) {
    const segDur = duration / bgLoaded.length;
    const rawIdx = Math.min(bgLoaded.length - 1, Math.floor(currentTime / segDur));
    const localTime = currentTime - rawIdx * segDur;
    const localProgress = Math.max(0, Math.min(1, localTime / Math.max(0.1, segDur)));
    const transitionDur = Math.min(0.65, segDur * 0.25);

    const active = bgLoaded[rawIdx];
    const activeScale = computeZoomScale(bgZoom, localProgress, rawIdx);

    if (
      bgLoaded.length > 1 &&
      rawIdx > 0 &&
      localTime < transitionDur &&
      bgTransition !== 'none'
    ) {
      const prev = bgLoaded[rawIdx - 1];
      const t = localTime / Math.max(0.05, transitionDur);
      const prevScale = computeZoomScale(bgZoom, 1, rawIdx - 1);
      if (bgTransition === 'crossfade') {
        drawCoverMedia(ctx, prev, width, height, prevScale, 0, 1);
        drawCoverMedia(ctx, active, width, height, activeScale, 0, t);
      } else if (bgTransition === 'slide') {
        const eased = 1 - Math.pow(1 - t, 3);
        drawCoverMedia(ctx, prev, width, height, prevScale, -width * eased, 1);
        drawCoverMedia(ctx, active, width, height, activeScale, width * (1 - eased), 1);
      }
    } else {
      drawCoverMedia(ctx, active, width, height, activeScale, 0, 1);
    }

    // Contrast scrim over media so captions & waveform always read cleanly
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0.15, Math.min(0.85, bgOverlayOpacity))})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.25,
      width * 0.08,
      width * 0.5,
      height * 0.45,
      height * 0.72
    );
    grad.addColorStop(0, `${primaryColor}33`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Top progress bar
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const barTop = isTall ? height * 0.055 : height * 0.06;
  ctx.fillStyle = `${textColor}22`;
  drawRoundedRect(ctx, width * 0.08, barTop, width * 0.84, Math.max(6, height * 0.006), 6);
  ctx.fill();
  ctx.fillStyle = primaryColor;
  drawRoundedRect(
    ctx,
    width * 0.08,
    barTop,
    Math.max(8, width * 0.84 * progress),
    Math.max(6, height * 0.006),
    6
  );
  ctx.fill();

  // Logo & brand title
  const logoCenterY = isWide ? height * 0.2 : isTall ? height * 0.19 : isSquare ? height * 0.21 : height * 0.20;
  const logoSize = isWide ? minDim * 0.14 : isTall ? width * 0.18 : isSquare ? width * 0.14 : width * 0.16;
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, width / 2 - logoSize / 2, logoCenterY - logoSize / 2, logoSize, logoSize, logoSize * 0.22);
    ctx.clip();
    ctx.drawImage(logoImg, width / 2 - logoSize / 2, logoCenterY - logoSize / 2, logoSize, logoSize);
    ctx.restore();
  } else {
    const monogram = (brandTitle.trim().slice(0, 2) || 'VS').toUpperCase();
    ctx.fillStyle = primaryColor;
    drawRoundedRect(ctx, width / 2 - logoSize / 2, logoCenterY - logoSize / 2, logoSize, logoSize, logoSize * 0.24);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(logoSize * 0.38)}px "Inter", "Noto Sans Tamil", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(monogram, width / 2, logoCenterY + 2);
  }

  ctx.fillStyle = `${textColor}dd`;
  ctx.font = `600 ${Math.round(minDim * 0.036)}px "Inter", "Noto Sans Tamil", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(brandTitle || 'Voice Studio', width / 2, logoCenterY + logoSize * 0.78);

  // Animated waveform bars
  const barCount = Math.min(48, Math.max(28, peaks.length || 40));
  const waveWidth = isWide ? width * 0.56 : width * 0.78;
  const waveLeft = (width - waveWidth) / 2;
  const waveCenterY = isWide ? height * 0.46 : isTall ? height * 0.44 : isSquare ? height * 0.46 : height * 0.45;
  const maxBarHeight = isTall ? height * 0.15 : height * 0.13;
  const gap = waveWidth / barCount;
  const barWidth = Math.max(4, gap * 0.54);

  for (let i = 0; i < barCount; i += 1) {
    const ratio = i / Math.max(1, barCount - 1);
    const peakIndex = Math.min(peaks.length - 1, Math.floor(ratio * Math.max(1, peaks.length)));
    const basePeak = peaks.length > 0 ? peaks[peakIndex] ?? 0.35 : 0.25 + Math.sin(i * 0.7) * 0.18;
    const pulse = 0.78 + 0.22 * Math.sin(currentTime * 9 + i * 0.65);
    const h = Math.max(10, basePeak * pulse * maxBarHeight);
    const x = waveLeft + i * gap + (gap - barWidth) / 2;

    ctx.fillStyle = ratio <= progress ? primaryColor : `${textColor}44`;
    drawRoundedRect(ctx, x, waveCenterY - h / 2, barWidth, h, barWidth / 2);
    ctx.fill();
  }

  // Active caption window
  const activeWin =
    windows.find((w) => currentTime >= w.startSeconds && currentTime <= w.endSeconds) ||
    windows.find((w, idx) =>
      idx < windows.length - 1
        ? currentTime > w.endSeconds && currentTime < windows[idx + 1].startSeconds
        : currentTime >= w.endSeconds
    ) ||
    windows[0];

  if (activeWin) {
    const words = activeWin.text.split(/\s+/).filter(Boolean);
    const winDuration = Math.max(0.1, activeWin.endSeconds - activeWin.startSeconds);
    const winProgress = Math.min(0.999, Math.max(0, (currentTime - activeWin.startSeconds) / winDuration));
    const activeWordIdx = Math.min(words.length - 1, Math.floor(winProgress * words.length));

    const fontSize = Math.round(isTall ? width * 0.056 : isWide ? minDim * 0.052 : width * 0.05);
    const lineHeight = fontSize * 1.45;
    ctx.font = `700 ${fontSize}px "Noto Sans Tamil", "Inter", sans-serif`;
    ctx.textBaseline = 'middle';

    const wrappedLines = wrapTextLines(ctx, activeWin.text, width * 0.78);
    const blockHeight = wrappedLines.length * lineHeight;
    const captionCenterY = isWide ? height * 0.73 : isTall ? height * 0.69 : isSquare ? height * 0.72 : height * 0.70;
    const blockTop = captionCenterY - blockHeight / 2;

    if (captionStyle === 'bold-box') {
      const padY = fontSize * 0.55;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      drawRoundedRect(
        ctx,
        width * 0.07,
        blockTop - padY,
        width * 0.86,
        blockHeight + padY * 2,
        minDim * 0.032
      );
      ctx.fill();
    } else if (captionStyle === 'brand-bar') {
      const padY = fontSize * 0.6;
      ctx.fillStyle = primaryColor;
      drawRoundedRect(
        ctx,
        width * 0.05,
        blockTop - padY,
        width * 0.9,
        blockHeight + padY * 2,
        minDim * 0.025
      );
      ctx.fill();
    }

    let globalWordIndex = 0;
    wrappedLines.forEach((lineWords, lineIdx) => {
      const y = blockTop + lineIdx * lineHeight + lineHeight / 2;
      const spaceWidth = ctx.measureText(' ').width;
      const wordWidths = lineWords.map((w) => ctx.measureText(w).width);
      const totalLineWidth =
        wordWidths.reduce((s, w) => s + w, 0) + Math.max(0, lineWords.length - 1) * spaceWidth;

      let x = (width - totalLineWidth) / 2;
      lineWords.forEach((word, wIdx) => {
        const wWidth = wordWidths[wIdx];
        const isCurrent = globalWordIndex === activeWordIdx;

        if (isCurrent && captionStyle === 'karaoke-glow') {
          ctx.fillStyle = primaryColor;
          drawRoundedRect(ctx, x - 12, y - fontSize * 0.72, wWidth + 24, fontSize * 1.44, 14);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
        } else if (isCurrent && captionStyle === 'bold-box') {
          ctx.fillStyle = primaryColor;
        } else if (isCurrent && captionStyle === 'brand-bar') {
          ctx.fillStyle = '#fde68a';
        } else if (isCurrent && captionStyle === 'minimal-clean') {
          ctx.fillStyle = primaryColor;
        } else if (captionStyle === 'bold-box' || captionStyle === 'brand-bar') {
          ctx.fillStyle = '#ffffff';
        } else {
          ctx.fillStyle = textColor;
        }

        ctx.textAlign = 'left';
        ctx.fillText(word, x, y);
        x += wWidth + spaceWidth;
        globalWordIndex += 1;
      });
    });
  }

  // Footer timecode
  ctx.fillStyle = `${textColor}99`;
  ctx.font = `500 ${Math.round(minDim * 0.025)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `${currentTime.toFixed(1)}s / ${Math.max(0.1, duration).toFixed(1)}s`,
    width / 2,
    height * 0.92
  );
}

/**
 * Renders a cover/thumbnail PNG image with headline, logo, brand colours, and optional background photo.
 */
export async function exportCoverThumbnail(options: {
  headline: string;
  brandTitle: string;
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  logoDataUrl: string | null;
  aspectRatio: ExportAspectRatio;
  bgMedia?: BackgroundMediaItem[];
  bgOverlayOpacity?: number;
}): Promise<Blob> {
  const { width, height } = EXPORT_DIMENSIONS[options.aspectRatio];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize cover canvas.');

  const logoImg = await loadLogoImage(options.logoDataUrl);
  const firstImage = (options.bgMedia || []).filter((m) => m.kind === 'image').slice(0, 1);
  const loadedBg = await loadBgMediaElements(firstImage);

  ctx.fillStyle = options.backgroundColor;
  ctx.fillRect(0, 0, width, height);

  if (loadedBg.length > 0) {
    drawCoverMedia(ctx, loadedBg[0], width, height, 1.04, 0, 1);
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0.35, Math.min(0.85, options.bgOverlayOpacity ?? 0.58))})`;
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.25,
      width * 0.06,
      width * 0.5,
      height * 0.5,
      height * 0.8
    );
    grad.addColorStop(0, `${options.primaryColor}66`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  // Accent frame bar at top
  ctx.fillStyle = options.primaryColor;
  ctx.fillRect(0, 0, width, 18);

  // Logo badge
  const baseDim = Math.min(width, height);
  const logoSize = Math.round(baseDim * 0.16);
  const logoY = Math.round(height * 0.24);
  if (logoImg) {
    ctx.save();
    drawRoundedRect(ctx, width / 2 - logoSize / 2, logoY - logoSize / 2, logoSize, logoSize, logoSize * 0.22);
    ctx.clip();
    ctx.drawImage(logoImg, width / 2 - logoSize / 2, logoY - logoSize / 2, logoSize, logoSize);
    ctx.restore();
  } else {
    ctx.fillStyle = options.primaryColor;
    drawRoundedRect(ctx, width / 2 - logoSize / 2, logoY - logoSize / 2, logoSize, logoSize, logoSize * 0.24);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(logoSize * 0.38)}px "Inter", "Noto Sans Tamil", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((options.brandTitle.trim().slice(0, 2) || 'VS').toUpperCase(), width / 2, logoY + 2);
  }

  // Brand name pill-free eyebrow
  ctx.fillStyle = `${options.textColor}cc`;
  ctx.font = `600 ${Math.round(baseDim * 0.036)}px "Inter", "Noto Sans Tamil", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(options.brandTitle || 'Voice Studio', width / 2, logoY + logoSize * 0.85);

  // Bold headline
  const headlineText = options.headline.trim() || options.brandTitle || 'Voiceover';
  const fontSize = Math.round(baseDim * 0.088);
  const lineHeight = fontSize * 1.28;
  ctx.font = `800 ${fontSize}px "Noto Sans Tamil", "Inter", sans-serif`;
  const lines = wrapTextLines(ctx, headlineText, width * 0.82).slice(0, 4);
  const blockH = lines.length * lineHeight;
  const startY = height * 0.62 - blockH / 2;

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((lineWords, i) => {
    const y = startY + i * lineHeight + lineHeight / 2;
    ctx.fillText(lineWords.join(' '), width / 2, y);
  });

  // Accent divider bar under headline
  ctx.fillStyle = options.primaryColor;
  drawRoundedRect(ctx, width / 2 - width * 0.14, startY + blockH + 40, width * 0.28, 12, 6);
  ctx.fill();

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not encode thumbnail image.'));
      },
      'image/png'
    );
  });
}

/**
 * Renders a vertical/portrait/square Reel video with audio, optional product photos/videos,
 * zoom & transitions, animated waveform, synced captions, logo, and brand colours.
 */
export async function exportReelVideo(
  options: ReelExportOptions
): Promise<ReelExportResult> {
  const {
    audioBlob,
    durationSeconds,
    windows,
    peaks,
    primaryColor,
    backgroundColor,
    textColor,
    logoDataUrl,
    captionStyle,
    brandTitle,
    aspectRatio = '9:16',
    bgMedia = [],
    bgZoom = 'ken-burns',
    bgTransition = 'crossfade',
    bgOverlayOpacity = 0.55,
    onProgress,
    signal,
  } = options;

  const { width, height } = EXPORT_DIMENSIONS[aspectRatio];
  const { mimeType, extension } = pickSupportedVideoMimeType();
  const [logoImg, bgLoaded] = await Promise.all([
    loadLogoImage(logoDataUrl),
    loadBgMediaElements(bgMedia),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize video canvas.');
  }

  const audioUrl = URL.createObjectURL(audioBlob);
  const audioEl = document.createElement('audio');
  audioEl.src = audioUrl;
  audioEl.crossOrigin = 'anonymous';
  audioEl.preload = 'auto';

  await new Promise<void>((resolve, reject) => {
    audioEl.oncanplaythrough = () => resolve();
    audioEl.onerror = () => reject(new Error('Could not load audio for video export.'));
    audioEl.load();
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const sourceNode = audioCtx.createMediaElementSource(audioEl);
  const destNode = audioCtx.createMediaStreamDestination();
  sourceNode.connect(destNode);

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ]);

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 4_000_000,
    audioBitsPerSecond: 128_000,
  });

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const cleanup = () => {
    audioEl.pause();
    bgLoaded.forEach((m) => {
      if (m.kind === 'video') m.el.pause();
    });
    URL.revokeObjectURL(audioUrl);
    canvasStream.getTracks().forEach((t) => t.stop());
    destNode.stream.getTracks().forEach((t) => t.stop());
    void audioCtx.close();
  };

  return new Promise<ReelExportResult>((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') recorder.stop();
      cleanup();
      reject(new Error('Video export cancelled.'));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(rafId);
      cleanup();
      onProgress?.(100);
      resolve({
        blob: new Blob(chunks, { type: mimeType }),
        mimeType,
        extension,
        width,
        height,
      });
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      cancelAnimationFrame(rafId);
      cleanup();
      reject(new Error('Browser video recording failed.'));
    };

    const drawLoop = () => {
      if (settled) return;
      const t = audioEl.currentTime;
      const dur = Math.max(0.1, durationSeconds || audioEl.duration || 1);
      drawReelFrame(ctx, canvas.width, canvas.height, t, dur, {
        windows,
        peaks,
        primaryColor,
        backgroundColor,
        textColor,
        logoImg,
        captionStyle,
        brandTitle,
        bgLoaded,
        bgZoom,
        bgTransition,
        bgOverlayOpacity,
      });
      onProgress?.(Math.min(99, Math.round((t / dur) * 100)));

      if (!audioEl.ended) {
        rafId = requestAnimationFrame(drawLoop);
      }
    };

    audioEl.onended = () => {
      onProgress?.(99);
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') recorder.stop();
      }, 180);
    };

    // Start background videos muted & in sync
    bgLoaded.forEach((m) => {
      if (m.kind === 'video') {
        m.el.currentTime = 0;
        void m.el.play().catch(() => {});
      }
    });

    drawReelFrame(ctx, canvas.width, canvas.height, 0, Math.max(0.1, durationSeconds), {
      windows,
      peaks,
      primaryColor,
      backgroundColor,
      textColor,
      logoImg,
      captionStyle,
      brandTitle,
      bgLoaded,
      bgZoom,
      bgTransition,
      bgOverlayOpacity,
    });

    recorder.start(200);
    audioEl
      .play()
      .then(() => {
        rafId = requestAnimationFrame(drawLoop);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        if (recorder.state !== 'inactive') recorder.stop();
        cleanup();
        reject(
          err instanceof Error
            ? err
            : new Error('Browser blocked media playback during video export.')
        );
      });
  });
}
