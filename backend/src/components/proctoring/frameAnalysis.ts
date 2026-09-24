export function analyzeFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  if (!video) return { obstructed: false, reason: 'no_video' };

  // Check if media stream track is active
  if (video.srcObject && 'getVideoTracks' in (video.srcObject as MediaStream)) {
    const track = (video.srcObject as MediaStream).getVideoTracks()[0];
    if (!track || !track.enabled || track.readyState === 'ended' || track.muted) {
      return { obstructed: true, reason: 'track_inactive' };
    }
  }

  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0 || video.paused) {
    return { obstructed: true, reason: 'video_not_ready' };
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { obstructed: false, reason: 'no_ctx' };

  canvas.width = 32;
  canvas.height = 24;
  ctx.drawImage(video, 0, 0, 32, 24);
  const imageData = ctx.getImageData(0, 0, 32, 24);
  const data = imageData.data;

  let sum = 0;
  let sumSq = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += lum;
    sumSq += lum * lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const n = data.length / 4;
  const mean = sum / n;
  const variance = (sumSq / n) - (mean * mean);
  const lumRange = maxLum - minLum;

  // Obstructed criteria:
  // 1. Shutter closed / pitch dark: mean < 50
  // 2. Covered with sticker/tape/finger: flat color with variance < 300 or lumRange < 80
  // 3. Low-light obstruction: mean < 100 && variance < 200
  const isObstructed = mean < 50 || (variance < 300 && lumRange < 80) || (mean < 100 && Math.sqrt(variance) < 15);

  return {
    obstructed: isObstructed,
    mean,
    variance,
    lumRange
  };
}
