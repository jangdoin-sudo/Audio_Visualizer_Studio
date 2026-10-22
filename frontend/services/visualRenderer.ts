import { VisualizerLayerData } from '../types';
import { formatTimeDisplay } from './audioEngine';

export interface RenderContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  layers: VisualizerLayerData[];
  selectedLayerId: string | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  audioInfo: {
    freqData: Uint8Array;
    timeData: Uint8Array;
    bassEnergy: number;
    bassPercent: number;
  };
  albumImage: HTMLImageElement | null;
}

export class VisualRenderer {
  // Animation & simulation states cached outside React
  private roadOffset: number = 0;
  private beachWaveTime: number = 0;
  private vinylAngle: number = 0;
  private peaks: number[] = new Array(128).fill(0);
  private peakVel: number[] = new Array(128).fill(0);

  private racingLines = Array.from({ length: 35 }, () => ({
    side: Math.random() > 0.5 ? 1 : -1,
    dist: Math.random(),
    speed: Math.random() * 0.02 + 0.015,
    length: Math.random() * 80 + 40,
    hue: Math.random() > 0.4 ? 180 : 315
  }));

  private snowflakes = Array.from({ length: 140 }, () => ({
    x: Math.random() * 1920,
    y: Math.random() * 1080,
    radius: Math.random() * 3.5 + 1.2,
    speedY: Math.random() * 1.6 + 0.8,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: Math.random() * 0.03 + 0.01,
    alpha: Math.random() * 0.6 + 0.4
  }));

  private holidayLights = Array.from({ length: 28 }, (_, i) => ({
    ratio: (i + 0.5) / 28,
    color: ['#ff0055', '#10b981', '#f59e0b', '#00f0ff', '#8b5cf6', '#ffffff'][i % 6],
    glowSize: Math.random() * 8 + 14,
    pulseOffset: Math.random() * Math.PI * 2
  }));

  private particles = Array.from({ length: 120 }, () => ({
    x: Math.random() * 1920,
    y: Math.random() * 1080,
    radius: Math.random() * 2.5 + 1,
    speed: Math.random() * 1.5 + 0.5,
    hue: Math.random() * 60 + 180,
    alpha: Math.random() * 0.7 + 0.3
  }));

  public render(rc: RenderContext) {
    const { canvas, ctx, layers, selectedLayerId, isPlaying, currentTime, duration, audioInfo, albumImage } = rc;
    const w = canvas.width;
    const h = canvas.height;

    // Clear frame
    ctx.clearRect(0, 0, w, h);

    // Render layers sorted by ascending Z index
    const sorted = [...layers].sort((a, b) => a.z - b.z);

    for (const l of sorted) {
      if (!l.visible) continue;
      ctx.save();

      // Transform calculation
      ctx.translate(l.x, l.y);
      ctx.rotate((l.rotation * Math.PI) / 180);
      let sX = l.scaleX;
      let sY = l.scaleY;
      if (l.reactive) {
        const beatMult = 1.0 + (audioInfo.bassEnergy - 1.0) * l.reactiveWeight;
        sX *= beatMult;
        sY *= beatMult;
      }
      ctx.scale(sX, sY);
      ctx.globalAlpha = Math.max(0, Math.min(1, l.opacity));

      // LAYER 1: BACKGROUND
      if (l.type === 'background') {
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = l.opacity;
        this.renderBackground(ctx, l, w, h, isPlaying, audioInfo, albumImage);
      }

      // LAYER 2: SPECTRUM VISUALIZER
      if (l.type === 'spectrum') {
        this.renderSpectrum(ctx, l, audioInfo);
      }

      // LAYER 3: ALBUM ART COVER
      if (l.type === 'album_art') {
        this.renderAlbumArt(ctx, l, isPlaying, audioInfo, albumImage);
      }

      // LAYER 4: TEXT LAYER
      if (l.type === 'text') {
        this.renderText(ctx, l, audioInfo);
      }

      // LAYER 5: SUBTITLES / LYRICS
      if (l.type === 'subtitles') {
        this.renderSubtitles(ctx, l, currentTime);
      }

      // LAYER 6: PROGRESS BAR
      if (l.type === 'progress_bar') {
        this.renderProgressBar(ctx, l, currentTime, duration);
      }

      // LAYER 7: WATERMARK BADGE
      if (l.type === 'badge') {
        this.renderBadge(ctx, l);
      }

      ctx.restore();
    }

    // Draw Selected Layer Gizmo Bounds
    const selectedLayer = layers.find((l) => l.id === selectedLayerId);
    if (selectedLayer && selectedLayer.visible && selectedLayer.type !== 'background') {
      this.drawSelectionGizmo(ctx, selectedLayer);
    }
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    w: number,
    h: number,
    isPlaying: boolean,
    audioInfo: RenderContext['audioInfo'],
    albumImage: HTMLImageElement | null
  ) {
    if (l.bgMode === 'neon_racing') {
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, w, h);
      const horizonY = h * 0.48;
      const vanishX = w / 2;

      const skyGlow = ctx.createRadialGradient(vanishX, horizonY, 20, vanishX, horizonY, w * 0.75);
      skyGlow.addColorStop(0, 'rgba(139, 92, 246, 0.4)');
      skyGlow.addColorStop(0.35, 'rgba(255, 0, 127, 0.25)');
      skyGlow.addColorStop(0.7, 'rgba(0, 240, 255, 0.08)');
      skyGlow.addColorStop(1, 'transparent');
      ctx.fillStyle = skyGlow;
      ctx.fillRect(0, 0, w, horizonY + 20);

      // Road
      const roadTopHalfW = w * 0.04;
      const roadBottomHalfW = w * 0.46;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(vanishX - roadTopHalfW, horizonY);
      ctx.lineTo(vanishX + roadTopHalfW, horizonY);
      ctx.lineTo(vanishX + roadBottomHalfW, h);
      ctx.lineTo(vanishX - roadBottomHalfW, h);
      ctx.closePath();
      ctx.fill();

      if (isPlaying) {
        this.roadOffset = (this.roadOffset + 5.5 * (l.speed || 1.0) * audioInfo.bassEnergy) % 100;
      }

      // Rails
      ctx.lineWidth = 4 * audioInfo.bassEnergy;
      ctx.strokeStyle = '#00f0ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 18 * audioInfo.bassEnergy;
      ctx.beginPath();
      ctx.moveTo(vanishX - roadTopHalfW, horizonY);
      ctx.lineTo(vanishX - roadBottomHalfW, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(vanishX + roadTopHalfW, horizonY);
      ctx.lineTo(vanishX + roadBottomHalfW, h);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Road Dashes
      const totalRungs = 20;
      for (let i = 0; i < totalRungs; i++) {
        const prog = ((i + this.roadOffset / 100) % totalRungs) / totalRungs;
        const curve = Math.pow(prog, 2.8);
        const curY = horizonY + curve * (h - horizonY);
        if (curY > horizonY && curY <= h) {
          const currentHalfW = roadTopHalfW + curve * (roadBottomHalfW - roadTopHalfW);
          ctx.beginPath();
          ctx.moveTo(vanishX - currentHalfW, curY);
          ctx.lineTo(vanishX + currentHalfW, curY);
          ctx.strokeStyle = `rgba(0, 240, 255, ${Math.min(1, curve * 1.5)})`;
          ctx.lineWidth = Math.max(1, curve * 4.5);
          ctx.stroke();
        }
      }

      // Center Dash
      const laneDashes = 16;
      for (let j = 0; j < laneDashes; j++) {
        const prog = ((j + this.roadOffset / 100) % laneDashes) / laneDashes;
        const curve = Math.pow(prog, 2.5);
        const curY = horizonY + curve * (h - horizonY);
        const nextCurve = Math.pow(Math.min(1, prog + 0.04), 2.5);
        const nextY = horizonY + nextCurve * (h - horizonY);
        if (curY > horizonY && nextY <= h) {
          ctx.beginPath();
          ctx.moveTo(vanishX, curY);
          ctx.lineTo(vanishX, nextY);
          ctx.lineWidth = Math.max(2, curve * 8 * audioInfo.bassEnergy);
          ctx.strokeStyle = '#ff007f';
          ctx.shadowColor = '#ff007f';
          ctx.shadowBlur = 14 * audioInfo.bassEnergy;
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
    } else if (l.bgMode === 'sunset_beach') {
      const horizonY = h * 0.52;
      const sunCenterX = w / 2;
      const sunRadius = Math.min(w, h) * 0.22;

      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, '#120b22');
      skyGrad.addColorStop(0.35, '#3b0764');
      skyGrad.addColorStop(0.65, '#991b1b');
      skyGrad.addColorStop(0.85, '#ea580c');
      skyGrad.addColorStop(1, '#fbbf24');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, horizonY);

      // Sliced Sun
      ctx.save();
      ctx.beginPath();
      ctx.arc(sunCenterX, horizonY - 15, sunRadius, Math.PI, 0, false);
      ctx.lineTo(sunCenterX + sunRadius, horizonY);
      ctx.lineTo(sunCenterX - sunRadius, horizonY);
      ctx.closePath();
      ctx.clip();

      const sunGrad = ctx.createLinearGradient(0, horizonY - sunRadius * 2, 0, horizonY);
      sunGrad.addColorStop(0, '#fef08a');
      sunGrad.addColorStop(0.5, '#f97316');
      sunGrad.addColorStop(1, '#ff007f');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(sunCenterX - sunRadius, horizonY - sunRadius * 2, sunRadius * 2, sunRadius * 2);

      ctx.fillStyle = '#1e1135';
      for (let s = 0; s < 7; s++) {
        const sliceY = horizonY - 15 - s * (sunRadius / 7.5);
        ctx.fillRect(sunCenterX - sunRadius, sliceY, sunRadius * 2, Math.max(3, s * 2.8));
      }
      ctx.restore();

      // Ocean Water
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, horizonY, w, h - horizonY);

      if (isPlaying) this.beachWaveTime += 0.03 * (l.speed || 1.0);
      for (let k = 0; k < 18; k++) {
        const waveProgress = k / 18;
        const wy = horizonY + Math.pow(waveProgress, 1.8) * (h - horizonY);
        const waveAmp = (4 + waveProgress * 16) * audioInfo.bassEnergy;
        ctx.beginPath();
        ctx.moveTo(0, wy);
        for (let wx = 0; wx <= w; wx += 30) {
          const offsetY = Math.sin(wx * 0.01 + this.beachWaveTime + k * 0.8) * waveAmp;
          ctx.lineTo(wx, wy + offsetY);
        }
        ctx.lineWidth = Math.max(1.5, waveProgress * 3.5);
        ctx.strokeStyle = `rgba(0, 240, 255, ${0.2 + waveProgress * 0.5})`;
        ctx.stroke();
      }
    } else if (l.bgMode === 'snow_white') {
      ctx.fillStyle = '#0a1226';
      ctx.fillRect(0, 0, w, h);

      // Snowflakes
      for (const sf of this.snowflakes) {
        if (isPlaying) {
          sf.y += sf.speedY * (l.speed || 1.0) * audioInfo.bassEnergy;
          sf.sway += sf.swaySpeed;
          if (sf.y > h + 10) {
            sf.y = -10;
            sf.x = Math.random() * w;
          }
        }
        const currentX = sf.x + Math.sin(sf.sway) * 12;
        ctx.beginPath();
        ctx.arc(currentX, sf.y, sf.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${sf.alpha})`;
        ctx.fill();
      }

      // Top Lights Garland
      const garlandY = h * 0.07;
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.6)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, garlandY);
      const scallops = 7;
      const scallopW = w / scallops;
      for (let sc = 0; sc < scallops; sc++) {
        ctx.quadraticCurveTo(sc * scallopW + scallopW / 2, garlandY + 45, (sc + 1) * scallopW, garlandY);
      }
      ctx.stroke();

      const nowMs = Date.now() * 0.003;
      for (const bulb of this.holidayLights) {
        const bx = bulb.ratio * w;
        const scProg = (bulb.ratio * scallops) % 1;
        const by = garlandY + Math.sin(scProg * Math.PI) * 45 + 10;
        const glowR = bulb.glowSize * (1.0 + Math.sin(nowMs + bulb.pulseOffset) * 0.35 * audioInfo.bassEnergy);

        const bGlow = ctx.createRadialGradient(bx, by, 2, bx, by, glowR);
        bGlow.addColorStop(0, bulb.color);
        bGlow.addColorStop(1, 'transparent');
        ctx.fillStyle = bGlow;
        ctx.beginPath();
        ctx.arc(bx, by, glowR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (l.bgMode === 'grid') {
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);
      const horizonY = h * 0.65;

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
      ctx.lineWidth = 1.5;
      const vanishingX = w / 2;
      for (let x = -w; x < w * 2; x += 120) {
        ctx.beginPath();
        ctx.moveTo(vanishingX, horizonY);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      if (isPlaying) this.roadOffset = (this.roadOffset + 1.5 * audioInfo.bassEnergy) % 40;
      for (let y = horizonY; y < h; y += 25) {
        const curY = y + this.roadOffset;
        if (curY <= h) {
          const progress = (curY - horizonY) / (h - horizonY);
          ctx.strokeStyle = `rgba(139, 92, 246, ${progress * 0.4})`;
          ctx.beginPath();
          ctx.moveTo(0, curY);
          ctx.lineTo(w, curY);
          ctx.stroke();
        }
      }
    } else if (l.bgMode === 'particles') {
      ctx.fillStyle = '#080a0f';
      ctx.fillRect(0, 0, w, h);
      for (const p of this.particles) {
        if (isPlaying) {
          p.y -= p.speed * (l.speed || 1.0) * audioInfo.bassEnergy;
          if (p.y < 0) { p.y = h; p.x = Math.random() * w; }
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 100%, 70%, ${p.alpha})`;
        ctx.fill();
      }
    } else if (l.bgMode === 'blurred_cover' && albumImage) {
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.filter = 'blur(40px) brightness(0.4)';
      const zoom = 1.2 + (audioInfo.bassEnergy - 1.0) * 0.15;
      ctx.drawImage(albumImage, (w - w * zoom) / 2, (h - h * zoom) / 2, w * zoom, h * zoom);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);
    }
  }

  private renderSpectrum(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    audioInfo: RenderContext['audioInfo']
  ) {
    const bars = l.barCount || 64;
    const step = Math.floor(audioInfo.freqData.length / (bars * 1.5)) || 1;
    const colorPreset = l.colorPreset || 'cyan_purple';

    const getColor = (idx: number) => {
      const ratio = bars > 1 ? idx / (bars - 1) : 0;
      if (colorPreset === 'magenta_amber') return `hsl(${(330 + ratio * 75) % 360}, 100%, 55%)`;
      if (colorPreset === 'emerald_cyan') return `hsl(${150 + ratio * 45}, 100%, 50%)`;
      if (colorPreset === 'rainbow') return `hsl(${(ratio * 360) % 360}, 100%, 55%)`;
      if (colorPreset === 'pure_white') return 'rgba(255, 255, 255, 0.95)';
      return `hsl(${180 + ratio * 100}, 100%, 55%)`; // cyan_purple
    };

    if (l.spectrumType === 'circular') {
      const radius = 270;
      const angleStep = (Math.PI * 2) / bars;
      for (let i = 0; i < bars; i++) {
        const val = audioInfo.freqData[i * step] / 255;
        const barHeight = Math.max(6, val * 160 * audioInfo.bassEnergy);
        const angle = i * angleStep;

        const x1 = Math.cos(angle) * radius;
        const y1 = Math.sin(angle) * radius;
        const x2 = Math.cos(angle) * (radius + barHeight);
        const y2 = Math.sin(angle) * (radius + barHeight);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineWidth = Math.max(3, (2 * Math.PI * radius / bars) * 0.6);
        ctx.lineCap = 'round';
        const bCol = getColor(i);
        ctx.strokeStyle = bCol;
        ctx.shadowColor = bCol;
        ctx.shadowBlur = 10;
        ctx.stroke();

        // Peak cap dot
        if (l.peakCaps) {
          if (barHeight > this.peaks[i]) {
            this.peaks[i] = barHeight;
            this.peakVel[i] = 0;
          } else {
            this.peakVel[i] += 0.4;
            this.peaks[i] = Math.max(0, this.peaks[i] - this.peakVel[i]);
          }
          const px = Math.cos(angle) * (radius + this.peaks[i] + 8);
          const py = Math.sin(angle) * (radius + this.peaks[i] + 8);
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ffffff';
          ctx.shadowColor = '#ffffff';
          ctx.shadowBlur = 6;
          ctx.fill();
        }
      }
    } else if (l.spectrumType === 'bars') {
      const totalWidth = 900;
      const barWidth = (totalWidth / bars) * 0.75;
      const gap = (totalWidth / bars) * 0.25;
      const startX = -totalWidth / 2;

      for (let i = 0; i < bars; i++) {
        const val = audioInfo.freqData[i * step] / 255;
        const barHeight = Math.max(4, val * 240);
        const bx = startX + i * (barWidth + gap);

        ctx.fillStyle = getColor(i);
        ctx.beginPath();
        ctx.roundRect(bx, 0, barWidth, -barHeight, [4, 4, 0, 0]);
        ctx.fill();
      }
    } else if (l.spectrumType === 'wave') {
      const totalWidth = 1000;
      const stepX = totalWidth / bars;
      const startX = -totalWidth / 2;

      ctx.beginPath();
      ctx.moveTo(startX, 0);
      for (let i = 0; i < bars; i++) {
        const val = audioInfo.freqData[i * step] / 255;
        const py = -val * 180 * (i % 2 === 0 ? 1 : -0.8);
        ctx.lineTo(startX + i * stepX, py);
      }
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#00f0ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.stroke();
    } else {
      // Mirror Bars
      const totalWidth = 800;
      const barWidth = (totalWidth / bars) * 0.7;
      const gap = (totalWidth / bars) * 0.3;
      const startX = -totalWidth / 2;

      for (let i = 0; i < bars; i++) {
        const val = audioInfo.freqData[i * step] / 255;
        const barHeight = Math.max(4, val * 150);
        const bx = startX + i * (barWidth + gap);

        ctx.fillStyle = getColor(i);
        ctx.beginPath();
        ctx.roundRect(bx, -barHeight / 2, barWidth, barHeight, 3);
        ctx.fill();
      }
    }
  }

  private renderAlbumArt(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    isPlaying: boolean,
    audioInfo: RenderContext['audioInfo'],
    albumImage: HTMLImageElement | null
  ) {
    const size = l.size || 360;
    const half = size / 2;
    if (l.spin && isPlaying) {
      this.vinylAngle += 0.015 + audioInfo.bassEnergy * 0.02;
    }

    if (l.theme === 'vinyl') {
      ctx.save();
      ctx.rotate(this.vinylAngle);

      // Outer Vinyl disc
      ctx.beginPath();
      ctx.arc(0, 0, half + 70, 0, Math.PI * 2);
      ctx.fillStyle = '#0c0f17';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1e293b';
      ctx.stroke();

      // Concentric grooves
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
      for (let r = half - 30; r < half + 65; r += 8) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Center Label Image
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, half, 0, Math.PI * 2);
      ctx.clip();
      if (albumImage && albumImage.complete) {
        ctx.drawImage(albumImage, -half, -half, size, size);
      } else {
        const g = ctx.createLinearGradient(-half, -half, half, half);
        g.addColorStop(0, '#8b5cf6');
        g.addColorStop(1, '#00f0ff');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 36px Orbitron';
        ctx.textAlign = 'center';
        ctx.fillText('MR25', 0, 12);
      }
      ctx.restore();

      // Spindle hole
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#0a0d14';
      ctx.fill();
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.restore();
    } else if (l.theme === 'neon_ring') {
      const glowRadius = half + 10 + audioInfo.bassEnergy * 25;
      ctx.beginPath();
      ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 25;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, half, 0, Math.PI * 2);
      ctx.clip();
      if (albumImage && albumImage.complete) {
        ctx.drawImage(albumImage, -half, -half, size, size);
      }
      ctx.restore();
    } else if (l.theme === 'rounded') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-half, -half, size, size, 24);
      ctx.clip();
      if (albumImage && albumImage.complete) {
        ctx.drawImage(albumImage, -half, -half, size, size);
      }
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(-half, -half, size, size, 24);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      // Clean Square
      if (albumImage && albumImage.complete) {
        ctx.drawImage(albumImage, -half, -half, size, size);
      }
      ctx.strokeStyle = '#00f0ff';
      ctx.lineWidth = 2;
      ctx.strokeRect(-half, -half, size, size);
    }
  }

  private renderText(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    audioInfo: RenderContext['audioInfo']
  ) {
    ctx.font = `bold ${l.fontSize || 36}px ${l.fontFamily || 'Montserrat'}`;
    ctx.textAlign = l.align || 'center';
    ctx.textBaseline = 'middle';

    if (l.glow) {
      ctx.shadowColor = l.glowColor || '#00f0ff';
      ctx.shadowBlur = 12 * audioInfo.bassEnergy;
    }
    ctx.fillStyle = l.color || '#ffffff';
    ctx.fillText(l.text || '', 0, 0);
  }

  private renderSubtitles(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    curTime: number
  ) {
    if (!l.lyrics || l.lyrics.length === 0) return;
    let activeLyric = '';
    for (let i = 0; i < l.lyrics.length; i++) {
      if (l.lyrics[i].time <= curTime) {
        activeLyric = l.lyrics[i].text;
      } else {
        break;
      }
    }
    if (!activeLyric && curTime < l.lyrics[0].time) {
      activeLyric = '♪ ... ♪';
    }

    if (activeLyric) {
      ctx.font = `600 ${l.fontSize || 28}px 'Noto Sans KR', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const metrics = ctx.measureText(activeLyric);
      const bgW = metrics.width + 48;
      const bgH = (l.fontSize || 28) + 24;

      if (l.showBackground) {
        ctx.beginPath();
        ctx.roundRect(-bgW / 2, -bgH / 2, bgW, bgH, 12);
        ctx.fillStyle = 'rgba(10, 13, 20, 0.75)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (l.highlight) {
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 10;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(activeLyric, 0, 0);
    }
  }

  private renderProgressBar(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    curTime: number,
    dur: number
  ) {
    const barW = l.width || 800;
    const barH = l.height || 6;
    const progress = Math.max(0, Math.min(1, curTime / (dur || 90)));

    ctx.beginPath();
    ctx.roundRect(-barW / 2, -barH / 2, barW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fill();

    const fillW = barW * progress;
    if (fillW > 0) {
      ctx.beginPath();
      ctx.roundRect(-barW / 2, -barH / 2, fillW, barH, barH / 2);
      const grad = ctx.createLinearGradient(-barW / 2, 0, barW / 2, 0);
      grad.addColorStop(0, '#00f0ff');
      grad.addColorStop(1, '#ff007f');
      ctx.fillStyle = grad;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
      ctx.fill();
    }

    // Head glowing pin
    ctx.beginPath();
    ctx.arc(-barW / 2 + fillW, 0, barH + 2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.fill();

    if (l.showTimeText) {
      ctx.font = '500 16px Orbitron, monospace';
      ctx.fillStyle = '#94a3b8';
      ctx.textAlign = 'right';
      ctx.fillText(formatTimeDisplay(curTime), -barW / 2 - 20, 2);
      ctx.textAlign = 'left';
      ctx.fillText(formatTimeDisplay(dur), barW / 2 + 20, 2);
    }
  }

  private renderBadge(ctx: CanvasRenderingContext2D, l: VisualizerLayerData) {
    ctx.beginPath();
    ctx.roundRect(-80, -20, 160, 40, 8);
    ctx.fillStyle = 'rgba(10, 13, 20, 0.7)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(139, 92, 246, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = 'bold 15px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#00f0ff';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 6;
    ctx.fillText(l.channelName || 'MR25 STUDIO', 0, 0);
  }

  private drawSelectionGizmo(ctx: CanvasRenderingContext2D, selectedLayer: VisualizerLayerData) {
    ctx.save();
    ctx.translate(selectedLayer.x, selectedLayer.y);
    ctx.rotate((selectedLayer.rotation * Math.PI) / 180);
    ctx.scale(selectedLayer.scaleX, selectedLayer.scaleY);

    const radius = selectedLayer.type === 'spectrum' ? 300 : selectedLayer.type === 'album_art' ? 200 : 150;
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(-radius, -radius, radius * 2, radius * 2);
    ctx.setLineDash([]);

    ctx.fillStyle = '#00f0ff';
    const hs = 10;
    ctx.fillRect(-radius - hs / 2, -radius - hs / 2, hs, hs);
    ctx.fillRect(radius - hs / 2, -radius - hs / 2, hs, hs);
    ctx.fillRect(-radius - hs / 2, radius - hs / 2, hs, hs);
    ctx.fillRect(radius - hs / 2, radius - hs / 2, hs, hs);

    ctx.restore();
  }
}
