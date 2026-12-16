import { VisualizerLayerData } from '../types';
import { formatTimeDisplay } from './audioEngine';
import { RenderBackend } from './renderBackend';
import type { ThreeSpectrumRenderer } from './threeSpectrumRenderer';

export interface RenderContext {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  layers: VisualizerLayerData[];
  selectedLayerId: string | null;
  isPlaying: boolean;
  currentTime: number;
  animationTimeSeconds?: number;
  duration: number;
  deltaTimeSeconds?: number;
  audioInfo: {
    freqData: Uint8Array;
    timeData: Uint8Array;
    bassEnergy: number;
    bassPercent: number;
  };
  albumImage: HTMLImageElement | null;
  onRendererError?: (error: Error) => void;
}

export class VisualRenderer implements RenderBackend<RenderContext> {
  // Animation & simulation states cached outside React
  private roadOffset: number = 0;
  private beachWaveTime: number = 0;
  private backgroundTime: number = 0;
  private vinylAngle: number = 0;
  private peaks: number[] = new Array(128).fill(0);
  private peakVel: number[] = new Array(128).fill(0);
  private smoothedSpectrum = new Map<string, Float32Array>();
  private sortedLayersSource: VisualizerLayerData[] | null = null;
  private sortedLayers: VisualizerLayerData[] = [];
  private backgroundEffectCanvas: HTMLCanvasElement | null = null;
  private backgroundEffectContext: CanvasRenderingContext2D | null = null;
  private threeSpectrumRenderer: ThreeSpectrumRenderer | null = null;
  private threeSpectrumRendererPromise: Promise<ThreeSpectrumRenderer> | null = null;
  private threeSpectrumRendererError: Error | null = null;
  private rendererGeneration = 0;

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

  private stars = Array.from({ length: 180 }, () => ({
    x: Math.random(),
    y: Math.random(),
    radius: Math.random() * 1.8 + 0.4,
    alpha: Math.random() * 0.65 + 0.2,
    phase: Math.random() * Math.PI * 2
  }));

  public render(rc: RenderContext) {
    const { canvas, ctx, layers, selectedLayerId, isPlaying, currentTime, duration, audioInfo, albumImage } = rc;
    const w = canvas.width;
    const h = canvas.height;

    // Clear frame
    ctx.clearRect(0, 0, w, h);

    if (this.sortedLayersSource !== layers) {
      this.sortedLayersSource = layers;
      this.sortedLayers = [...layers].sort((a, b) => a.z - b.z);
    }

    for (const l of this.sortedLayers) {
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
        ctx.translate(-l.x, -l.y);
        const blur = Math.max(0, Math.min(20, l.backgroundBlur ?? 0));
        if (blur > 0) {
          if (!this.backgroundEffectCanvas || !this.backgroundEffectContext) {
            this.backgroundEffectCanvas = document.createElement('canvas');
            this.backgroundEffectContext = this.backgroundEffectCanvas.getContext('2d');
          }
          const effectCanvas = this.backgroundEffectCanvas;
          const effectCtx = this.backgroundEffectContext;
          if (!effectCtx) throw new Error('배경 효과용 캔버스 컨텍스트를 만들 수 없습니다.');
          if (effectCanvas.width !== w || effectCanvas.height !== h) {
            effectCanvas.width = w;
            effectCanvas.height = h;
          }
          effectCtx.clearRect(0, 0, w, h);
          effectCtx.globalAlpha = 1;
          effectCtx.filter = 'none';
          this.renderBackground(
            effectCtx, l, w, h, isPlaying, audioInfo, albumImage,
            rc.animationTimeSeconds ?? currentTime, rc.onRendererError
          );
          ctx.save();
          ctx.filter = `blur(${blur}px)`;
          ctx.drawImage(effectCanvas, 0, 0);
          ctx.restore();
        } else {
          this.renderBackground(
            ctx, l, w, h, isPlaying, audioInfo, albumImage,
            rc.animationTimeSeconds ?? currentTime, rc.onRendererError
          );
        }
      }

      // LAYER 2: SPECTRUM VISUALIZER
      if (l.type === 'spectrum') {
        this.renderSpectrum(
          ctx, l, audioInfo, rc.deltaTimeSeconds, currentTime, rc.onRendererError,
          rc.animationTimeSeconds ?? currentTime
        );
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
    const selectedLayer = selectedLayerId === null
      ? undefined
      : layers.find((l) => l.id === selectedLayerId);
    if (selectedLayer && selectedLayer.visible && selectedLayer.type !== 'background') {
      this.drawSelectionGizmo(ctx, selectedLayer);
    }
  }

  public dispose() {
    this.rendererGeneration++;
    this.threeSpectrumRenderer?.dispose();
    this.threeSpectrumRenderer = null;
    this.threeSpectrumRendererPromise = null;
    this.threeSpectrumRendererError = null;
    this.backgroundEffectCanvas = null;
    this.backgroundEffectContext = null;
  }

  public async prepare(layers: VisualizerLayerData[]) {
    if (layers.some((layer) => layer.visible && (
      (layer.type === 'spectrum' && layer.spectrumType === 'three_d') ||
      (layer.type === 'background' && layer.bgMode === 'three_d')
    ))) {
      await this.loadThreeSpectrumRenderer();
    }
  }

  private renderBackground(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    w: number,
    h: number,
    isPlaying: boolean,
    audioInfo: RenderContext['audioInfo'],
    albumImage: HTMLImageElement | null,
    currentTime = 0,
    onRendererError?: (error: Error) => void
  ) {
    if (l.bgMode === 'three_d') {
      if (this.threeSpectrumRendererError) {
        if (!onRendererError) throw this.threeSpectrumRendererError;
        onRendererError(this.threeSpectrumRendererError);
        ctx.fillStyle = '#050817';
        ctx.fillRect(0, 0, w, h);
        return;
      }
      if (this.threeSpectrumRenderer) {
        try {
          this.threeSpectrumRenderer.renderBackground(ctx, l, audioInfo, currentTime);
          return;
        } catch (error) {
          this.threeSpectrumRendererError = error instanceof Error ? error : new Error(String(error));
          if (!onRendererError) throw this.threeSpectrumRendererError;
          onRendererError(this.threeSpectrumRendererError);
          ctx.fillStyle = '#050817';
          ctx.fillRect(0, 0, w, h);
          return;
        }
      }
      if (!onRendererError) {
        throw new Error('Three.js 배경 렌더러가 준비되지 않았습니다. 렌더링 전에 prepare()를 호출해야 합니다.');
      }
      const generation = this.rendererGeneration;
      if (!this.threeSpectrumRendererPromise) {
        void this.loadThreeSpectrumRenderer().catch((error: unknown) => {
          if (generation === this.rendererGeneration) {
            onRendererError(error instanceof Error ? error : new Error(String(error)));
          }
        });
      }
      ctx.fillStyle = '#050817';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    this.threeSpectrumRenderer?.clearBackground();

    const baseAlpha = ctx.globalAlpha;
    if (isPlaying) {
      this.backgroundTime += 0.016 * (l.speed || 1.0) * audioInfo.bassEnergy;
    }
    const time = this.backgroundTime;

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

      this.drawStarfield(ctx, w, h, time, 0.85);
      const sunRadius = Math.min(w, h) * 0.14;
      const sunGlow = ctx.createRadialGradient(vanishX, horizonY, 2, vanishX, horizonY, sunRadius * 2.4);
      sunGlow.addColorStop(0, 'rgba(255, 0, 127, 0.55)');
      sunGlow.addColorStop(0.35, 'rgba(139, 92, 246, 0.22)');
      sunGlow.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(vanishX - sunRadius * 2.4, horizonY - sunRadius * 2.4, sunRadius * 4.8, sunRadius * 4.8);
      ctx.save();
      ctx.beginPath();
      ctx.arc(vanishX, horizonY, sunRadius, Math.PI, 0);
      ctx.lineTo(vanishX + sunRadius, horizonY);
      ctx.lineTo(vanishX - sunRadius, horizonY);
      ctx.closePath();
      ctx.clip();
      const sunGradient = ctx.createLinearGradient(0, horizonY - sunRadius, 0, horizonY);
      sunGradient.addColorStop(0, '#fff7ad');
      sunGradient.addColorStop(0.48, '#ff4da6');
      sunGradient.addColorStop(1, '#8b5cf6');
      ctx.fillStyle = sunGradient;
      ctx.fillRect(vanishX - sunRadius, horizonY - sunRadius, sunRadius * 2, sunRadius);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      for (let i = 0; i < 5; i++) {
        const stripeY = horizonY - sunRadius * 0.65 + i * sunRadius * 0.14;
        ctx.fillRect(vanishX - sunRadius, stripeY, sunRadius * 2, Math.max(2, sunRadius * 0.035));
      }
      ctx.restore();

      // Layered skyline silhouettes add depth behind the road.
      for (let i = 0; i < 34; i++) {
        const buildingX = (i / 34) * w;
        const buildingW = w / 34 * (0.45 + ((i * 17) % 10) / 18);
        const buildingH = h * (0.025 + ((i * 29) % 13) / 100);
        const buildingY = horizonY - buildingH;
        ctx.fillStyle = i % 3 === 0 ? '#11152a' : '#0b1020';
        ctx.fillRect(buildingX, buildingY, buildingW, buildingH);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,240,255,0.55)' : 'rgba(255,0,127,0.48)';
        for (let row = 0; row < Math.floor(buildingH / 18); row++) {
          for (let column = 0; column < Math.floor(buildingW / 20); column++) {
            if ((row * 7 + column * 3 + i) % 4 === 0) {
              const flicker = 0.55 + Math.sin(time * 4 + i + row) * 0.2;
              ctx.globalAlpha = baseAlpha * flicker;
              ctx.fillRect(buildingX + 5 + column * 20, buildingY + 7 + row * 18, 4, 7);
            }
          }
        }
        ctx.globalAlpha = baseAlpha;
      }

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

      for (const line of this.racingLines) {
        const travel = (line.dist + this.roadOffset / 100 * (0.7 + line.speed * 8)) % 1;
        const perspective = Math.pow(travel, 2.4);
        const y = horizonY + perspective * (h - horizonY);
        const edge = roadTopHalfW + perspective * (roadBottomHalfW - roadTopHalfW);
        const x = vanishX + line.side * (edge + w * 0.025 * perspective);
        const length = line.length * perspective;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + line.side * length * 0.12, y + length);
        ctx.strokeStyle = `hsla(${line.hue}, 100%, 65%, ${Math.min(0.9, perspective * 1.2)})`;
        ctx.lineWidth = Math.max(1, perspective * 5);
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 12 * perspective;
        ctx.stroke();
      }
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

      this.drawStarfield(ctx, w, h, time, 0.55);
      const sunsetGlow = ctx.createRadialGradient(sunCenterX, horizonY - 15, 2, sunCenterX, horizonY - 15, sunRadius * 2.5);
      sunsetGlow.addColorStop(0, 'rgba(255, 244, 180, 0.55)');
      sunsetGlow.addColorStop(0.35, 'rgba(255, 99, 71, 0.22)');
      sunsetGlow.addColorStop(1, 'rgba(255, 99, 71, 0)');
      ctx.fillStyle = sunsetGlow;
      ctx.fillRect(sunCenterX - sunRadius * 2.5, horizonY - sunRadius * 2.5, sunRadius * 5, sunRadius * 5);
      for (let cloud = 0; cloud < 5; cloud++) {
        const cloudY = horizonY * (0.25 + cloud * 0.11);
        const cloudX = ((cloud * 0.29 + time * 0.012) % 1.4 - 0.2) * w;
        const cloudWidth = w * (0.12 + (cloud % 3) * 0.035);
        const cloudGradient = ctx.createLinearGradient(cloudX, cloudY, cloudX + cloudWidth, cloudY);
        cloudGradient.addColorStop(0, 'rgba(255, 0, 127, 0)');
        cloudGradient.addColorStop(0.5, 'rgba(255, 126, 95, 0.17)');
        cloudGradient.addColorStop(1, 'rgba(255, 0, 127, 0)');
        ctx.fillStyle = cloudGradient;
        ctx.fillRect(cloudX, cloudY, cloudWidth, Math.max(3, h * 0.006));
      }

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
      const reflectionY = horizonY + (h - horizonY) * 0.16;
      for (let i = 0; i < 90; i++) {
        const phase = (i * 37.7 + time * 2.2) % w;
        const depth = (i * 0.618) % 1;
        const y = reflectionY + depth * (h - reflectionY);
        const spread = Math.max(8, w * (0.015 + depth * 0.12));
        const x = sunCenterX + Math.sin(i * 12.3 + time) * spread;
        const glintW = Math.max(2, w * (0.002 + depth * 0.008));
        ctx.globalAlpha = 0.18 + (1 - depth) * 0.55;
        ctx.strokeStyle = i % 4 === 0 ? '#fff7ad' : '#fb7185';
        ctx.lineWidth = Math.max(1, depth * 2.5);
        ctx.beginPath();
        ctx.moveTo(x + phase * 0.02, y);
        ctx.lineTo(x + phase * 0.02 + glintW, y);
        ctx.stroke();
      }
      ctx.globalAlpha = baseAlpha;
    } else if (l.bgMode === 'snow_white') {
      const winterSky = ctx.createLinearGradient(0, 0, 0, h);
      winterSky.addColorStop(0, '#07152d');
      winterSky.addColorStop(0.55, '#142b4d');
      winterSky.addColorStop(1, '#080d1b');
      ctx.fillStyle = winterSky;
      ctx.fillRect(0, 0, w, h);
      this.drawStarfield(ctx, w, h, time, 0.72);
      for (let band = 0; band < 3; band++) {
        ctx.save();
        ctx.beginPath();
        const baseY = h * (0.24 + band * 0.065);
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 24) {
          const wave = Math.sin(x * 0.004 + time * (0.35 + band * 0.1) + band * 1.8) * h * 0.07;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(w, baseY + h * 0.18);
        ctx.lineTo(0, baseY + h * 0.18);
        ctx.closePath();
        const aurora = ctx.createLinearGradient(0, baseY - h * 0.08, 0, baseY + h * 0.16);
        const hue = [165, 190, 275][band];
        aurora.addColorStop(0, `hsla(${hue}, 100%, 65%, 0)`);
        aurora.addColorStop(0.5, `hsla(${hue}, 100%, 62%, ${0.09 + audioInfo.bassPercent / 1000})`);
        aurora.addColorStop(1, `hsla(${hue + 30}, 100%, 55%, 0)`);
        ctx.fillStyle = aurora;
        ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
        ctx.shadowBlur = h * 0.035;
        ctx.fill();
        ctx.restore();
      }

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
      ctx.globalAlpha = baseAlpha;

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
        ctx.beginPath();
        ctx.arc(bx, by, Math.max(3, bulb.glowSize * 0.18), 0, Math.PI * 2);
        ctx.fillStyle = bulb.color;
        ctx.shadowColor = bulb.color;
        ctx.shadowBlur = bulb.glowSize;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    } else if (l.bgMode === 'grid') {
      const gridSky = ctx.createLinearGradient(0, 0, 0, h);
      gridSky.addColorStop(0, '#09051a');
      gridSky.addColorStop(0.5, '#101027');
      gridSky.addColorStop(1, '#050812');
      ctx.fillStyle = gridSky;
      ctx.fillRect(0, 0, w, h);
      this.drawStarfield(ctx, w, h, time, 0.9);
      const horizonY = h * 0.65;
      const horizonGlow = ctx.createRadialGradient(w / 2, horizonY, 2, w / 2, horizonY, w * 0.55);
      horizonGlow.addColorStop(0, 'rgba(255, 0, 127, 0.28)');
      horizonGlow.addColorStop(0.35, 'rgba(139, 92, 246, 0.14)');
      horizonGlow.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, horizonY - h * 0.28, w, h * 0.56);

      ctx.fillStyle = 'rgba(3, 5, 16, 0.9)';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      for (let x = 0; x <= w; x += w / 16) {
        const ridge = horizonY - h * (0.018 + (Math.sin(x * 0.017) + 1) * 0.025);
        ctx.lineTo(x, ridge);
      }
      ctx.lineTo(w, horizonY + 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(0, 240, 255, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 8;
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
      ctx.shadowBlur = 0;
      const pulse = 0.5 + (Math.sin(time * 2.4) + 1) * 0.25;
      ctx.fillStyle = `rgba(255, 0, 127, ${pulse})`;
      ctx.shadowColor = '#ff007f';
      ctx.shadowBlur = 24 * audioInfo.bassEnergy;
      ctx.beginPath();
      ctx.ellipse(vanishingX, horizonY, w * 0.12, h * 0.008, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    } else if (l.bgMode === 'particles') {
      const particleBackground = ctx.createLinearGradient(0, 0, w, h);
      particleBackground.addColorStop(0, '#08091b');
      particleBackground.addColorStop(0.5, '#11102b');
      particleBackground.addColorStop(1, '#06131c');
      ctx.fillStyle = particleBackground;
      ctx.fillRect(0, 0, w, h);
      this.drawStarfield(ctx, w, h, time, 0.4);
      const nebula = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.45, w * 0.62);
      nebula.addColorStop(0, `rgba(139,92,246,${0.12 + audioInfo.bassPercent / 1200})`);
      nebula.addColorStop(0.45, 'rgba(0,240,255,0.07)');
      nebula.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = nebula;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < this.particles.length - 1; i++) {
        const p = this.particles[i];
        const next = this.particles[i + 1];
        const dx = p.x - next.x;
        const dy = p.y - next.y;
        if (dx * dx + dy * dy < (w * 0.09) ** 2) {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(next.x, next.y);
          ctx.strokeStyle = `hsla(${p.hue}, 100%, 70%, ${0.08 + p.alpha * 0.12})`;
          ctx.lineWidth = Math.max(1, p.radius * 0.35);
          ctx.stroke();
        }
      }
      for (const p of this.particles) {
        if (isPlaying) {
          p.y -= p.speed * (l.speed || 1.0) * audioInfo.bassEnergy;
          if (p.y < 0) { p.y = h; p.x = Math.random() * w; }
        }
        ctx.save();
        ctx.shadowColor = `hsl(${p.hue}, 100%, 65%)`;
        ctx.shadowBlur = p.radius * 5 * audioInfo.bassEnergy;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 100%, 70%, ${p.alpha})`;
        ctx.fill();
        ctx.restore();
      }
    } else if (l.bgMode === 'aurora') {
      const auroraSky = ctx.createLinearGradient(0, 0, 0, h);
      auroraSky.addColorStop(0, '#030817');
      auroraSky.addColorStop(0.55, '#08172a');
      auroraSky.addColorStop(1, '#030811');
      ctx.fillStyle = auroraSky;
      ctx.fillRect(0, 0, w, h);
      this.drawStarfield(ctx, w, h, time, 1);

      for (let ribbon = 0; ribbon < 5; ribbon++) {
        const baseY = h * (0.24 + ribbon * 0.085);
        const hue = [160, 178, 192, 275, 315][ribbon];
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 18) {
          const wave = Math.sin(x * (0.003 + ribbon * 0.0004) + time * (0.45 + ribbon * 0.08) + ribbon * 1.7)
            * h * (0.055 + ribbon * 0.006);
          const secondaryWave = Math.sin(x * 0.008 - time * 0.7 + ribbon) * h * 0.018;
          ctx.lineTo(x, baseY + wave + secondaryWave);
        }
        for (let x = w; x >= 0; x -= 18) {
          const wave = Math.sin(x * (0.003 + ribbon * 0.0004) + time * (0.45 + ribbon * 0.08) + ribbon * 1.7)
            * h * (0.055 + ribbon * 0.006);
          const secondaryWave = Math.sin(x * 0.008 - time * 0.7 + ribbon) * h * 0.018;
          ctx.lineTo(x, baseY + wave - h * (0.07 + ribbon * 0.008) + secondaryWave);
        }
        ctx.closePath();
        const curtain = ctx.createLinearGradient(0, baseY - h * 0.11, 0, baseY + h * 0.11);
        curtain.addColorStop(0, `hsla(${hue}, 100%, 68%, 0)`);
        curtain.addColorStop(0.45, `hsla(${hue}, 100%, 62%, ${0.18 + audioInfo.bassPercent / 800})`);
        curtain.addColorStop(0.72, `hsla(${hue + 24}, 100%, 55%, 0.08)`);
        curtain.addColorStop(1, `hsla(${hue}, 100%, 55%, 0)`);
        ctx.fillStyle = curtain;
        ctx.shadowColor = `hsl(${hue}, 100%, 60%)`;
        ctx.shadowBlur = h * 0.045;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fill();
        ctx.restore();
      }

      const groundY = h * 0.82;
      ctx.fillStyle = '#020711';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, groundY + h * 0.04);
      for (let x = 0; x <= w; x += w / 18) {
        const mountain = groundY - h * (0.025 + (Math.sin(x * 0.012 + 1) + 1) * 0.035);
        ctx.lineTo(x, mountain);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.3)';
      ctx.lineWidth = Math.max(1, h * 0.002);
      ctx.beginPath();
      ctx.moveTo(0, groundY + h * 0.03);
      for (let x = 0; x <= w; x += w / 18) {
        const mountain = groundY - h * (0.025 + (Math.sin(x * 0.012 + 1) + 1) * 0.035);
        ctx.lineTo(x, mountain);
      }
      ctx.stroke();
    } else if (l.bgMode === 'blurred_cover' && albumImage) {
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.filter = 'blur(40px) brightness(0.4)';
      const zoom = 1.2 + (audioInfo.bassEnergy - 1.0) * 0.15;
      ctx.drawImage(albumImage, (w - w * zoom) / 2, (h - h * zoom) / 2, w * zoom, h * zoom);
      ctx.restore();
    } else if (l.bgMode === 'solid') {
      const studio = ctx.createLinearGradient(0, 0, w, h);
      studio.addColorStop(0, '#070b16');
      studio.addColorStop(0.5, '#101426');
      studio.addColorStop(1, '#080b13');
      ctx.fillStyle = studio;
      ctx.fillRect(0, 0, w, h);
      const centerGlow = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.48, w * 0.55);
      centerGlow.addColorStop(0, `rgba(0,240,255,${0.08 + audioInfo.bassPercent / 1500})`);
      centerGlow.addColorStop(0.5, 'rgba(139,92,246,0.05)');
      centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, w, h);
      this.drawStarfield(ctx, w, h, time, 0.35);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      const spacing = Math.max(36, Math.round(Math.min(w, h) / 22));
      for (let x = spacing; x < w; x += spacing) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = spacing; y < h; y += spacing) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#0a0d14';
      ctx.fillRect(0, 0, w, h);
    }
  }

  private drawStarfield(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    time: number,
    intensity: number
  ) {
    ctx.save();
    const baseAlpha = ctx.globalAlpha;
    for (let index = 0; index < this.stars.length; index++) {
      const star = this.stars[index];
      const twinkle = 0.45 + (Math.sin(time * 1.8 + star.phase) + 1) * 0.275;
      const alpha = baseAlpha * star.alpha * twinkle * intensity;
      const x = star.x * w;
      const y = star.y * h;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = index % 9 === 0 ? '#a5f3fc' : '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, Math.PI * 2);
      ctx.fill();
      if (index % 19 === 0) {
        const flare = star.radius * (3 + twinkle * 2);
        ctx.strokeStyle = `rgba(186, 230, 253, ${alpha * 0.7})`;
        ctx.lineWidth = Math.max(1, star.radius * 0.45);
        ctx.beginPath();
        ctx.moveTo(x - flare, y);
        ctx.lineTo(x + flare, y);
        ctx.moveTo(x, y - flare);
        ctx.lineTo(x, y + flare);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private renderSpectrum(
    ctx: CanvasRenderingContext2D,
    l: VisualizerLayerData,
    audioInfo: RenderContext['audioInfo'],
    deltaTimeSeconds = 1 / 60,
    currentTime = 0,
    onRendererError?: (error: Error) => void,
    animationTimeSeconds = currentTime
  ) {
    if (l.spectrumType === 'three_d') {
      if (this.threeSpectrumRendererError) {
        if (!onRendererError) throw this.threeSpectrumRendererError;
        onRendererError(this.threeSpectrumRendererError);
        l = { ...l, spectrumType: 'bars' };
      } else if (this.threeSpectrumRenderer) {
        try {
          this.threeSpectrumRenderer.render({ ctx, layer: l, audioInfo, time: animationTimeSeconds });
          return;
        } catch (error) {
          this.threeSpectrumRendererError = error instanceof Error ? error : new Error(String(error));
          if (!onRendererError) throw error;
          onRendererError(this.threeSpectrumRendererError);
          l = { ...l, spectrumType: 'bars' };
        }
      } else {
        if (!onRendererError) {
          throw new Error('Three.js 렌더러가 준비되지 않았습니다. 렌더링 전에 prepare()를 호출해야 합니다.');
        }
        const generation = this.rendererGeneration;
        if (!this.threeSpectrumRendererPromise) {
          void this.loadThreeSpectrumRenderer().catch((error: unknown) => {
            if (generation !== this.rendererGeneration || !onRendererError) return;
            onRendererError(error instanceof Error ? error : new Error(String(error)));
          });
        }
        l = { ...l, spectrumType: 'bars' };
      }
    }

    const bars = l.barCount || 64;
    const step = Math.floor(audioInfo.freqData.length / (bars * 1.5)) || 1;
    const colorPreset = l.colorPreset || 'cyan_purple';
    const sensitivity = l.spectrumSensitivity ?? 1;
    const smoothing = l.spectrumSmoothing ?? 0.55;
    let smoothedValues = this.smoothedSpectrum.get(l.id);
    if (!smoothedValues || smoothedValues.length !== bars) {
      smoothedValues = new Float32Array(bars);
      this.smoothedSpectrum.set(l.id, smoothedValues);
    }
    const frameDelta = Math.max(0, Math.min(0.1, deltaTimeSeconds));
    const response = smoothing <= 0
      ? 1
      : 1 - Math.exp(-frameDelta / (smoothing * 0.45));
    for (let i = 0; i < bars; i++) {
      const rawValue = Math.min(1, (audioInfo.freqData[i * step] / 255) * sensitivity);
      smoothedValues[i] += (rawValue - smoothedValues[i]) * response;
    }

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
        const val = smoothedValues[i];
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
        const val = smoothedValues[i];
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
        const val = smoothedValues[i];
        const py = -val * 180 * (i % 2 === 0 ? 1 : -0.8);
        ctx.lineTo(startX + i * stepX, py);
      }
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#00f0ff';
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = 12;
      ctx.stroke();
    } else {
      const totalWidth = l.spectrumType === 'center_mirror' || l.spectrumType === 'mirror' ? 900 : 800;
      const barWidth = (totalWidth / bars) * 0.7;
      const gap = (totalWidth / bars) * 0.3;
      const startX = -totalWidth / 2;
      const segmentCount = 12;
      const segmentGap = 3;
      const segmentHeight = 8;

      if (l.spectrumType === 'center_mirror' || l.spectrumType === 'mirror') {
        const reflectionHeight = 180;
        const baseAlpha = ctx.globalAlpha;
        ctx.save();
        ctx.beginPath();
        ctx.rect(startX, 0, totalWidth, reflectionHeight);
        ctx.clip();
        for (let i = 0; i < bars; i++) {
          const height = Math.max(3, smoothedValues[i] * 160);
          const bx = startX + i * (barWidth + gap);
          const color = getColor(i);
          for (let depthY = 0; depthY < height; depthY += 4) {
            const depth = depthY / reflectionHeight;
            const ripple = Math.sin(depthY * 0.08 - currentTime * 3.2 + i * 0.72) * (2 + depth * 8);
            const reflectedY = depthY;
            ctx.globalAlpha = baseAlpha * 0.48 * (1 - depth) ** 2;
            ctx.fillStyle = color;
            ctx.fillRect(bx + ripple, reflectedY, barWidth, Math.min(4, height - depthY));
          }
          ctx.globalAlpha = baseAlpha;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(bx, -height, barWidth, height, [3, 3, 0, 0]);
          ctx.fill();
        }

        ctx.globalAlpha = baseAlpha * 0.55;
        ctx.strokeStyle = '#a5f3fc';
        ctx.lineWidth = 1.5;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 10;
        for (let ripple = 0; ripple < 4; ripple++) {
          const y = 14 + ripple * 38;
          ctx.beginPath();
          for (let x = startX; x <= startX + totalWidth; x += 12) {
            const waveY = y + Math.sin(x * 0.025 - currentTime * 2 + ripple * 1.7) * (2 + ripple);
            if (x === startX) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
          }
          ctx.stroke();
        }
        ctx.restore();
        return;
      }

      for (let i = 0; i < bars; i++) {
        const val = smoothedValues[i];
        const bx = startX + i * (barWidth + gap);
        const color = getColor(i);

        if (l.spectrumType === 'segmented') {
          const activeSegments = Math.ceil(val * segmentCount);
          for (let segment = 0; segment < segmentCount; segment++) {
            const y = -(segment + 1) * (segmentHeight + segmentGap);
            const activeColor = segment < 4 ? '#22d3ee' : segment < 8 ? '#a3e635' : '#fb7185';
            ctx.fillStyle = segment < activeSegments ? activeColor : 'rgba(71, 85, 105, 0.35)';
            ctx.beginPath();
            ctx.roundRect(bx + barWidth * 0.12, y, barWidth * 0.76, segmentHeight, 2);
            ctx.fill();
          }
        } else if (l.spectrumType === 'dots') {
          const activeSegments = Math.ceil(val * segmentCount);
          const dotRadius = Math.min(2.7, barWidth * 0.34);
          for (let row = 0; row < segmentCount; row++) {
            const y = -(row + 1) * (segmentHeight + segmentGap) + segmentHeight / 2;
            const isActive = row < activeSegments;
            ctx.beginPath();
            ctx.arc(bx + barWidth / 2, y, dotRadius, 0, Math.PI * 2);
            ctx.fillStyle = isActive ? color : 'rgba(71, 85, 105, 0.28)';
            ctx.shadowColor = isActive ? color : 'transparent';
            ctx.shadowBlur = isActive ? 8 : 0;
            ctx.fill();
          }
        } else if (l.spectrumType === 'twin') {
          const height = Math.max(3, val * 150);
          const gradient = ctx.createLinearGradient(0, -height, 0, height);
          gradient.addColorStop(0, getColor(i));
          gradient.addColorStop(1, getColor((i + Math.floor(bars / 3)) % bars));
          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.roundRect(bx, -height / 2, barWidth, height, 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.fillRect(bx, -1, barWidth, 2);
        } else {
          const height = Math.max(4, val * 150);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.roundRect(bx, -height / 2, barWidth, height, 3);
          ctx.fill();
        }
      }
    }
  }

  private loadThreeSpectrumRenderer(): Promise<ThreeSpectrumRenderer> {
    if (this.threeSpectrumRenderer) return Promise.resolve(this.threeSpectrumRenderer);
    if (this.threeSpectrumRendererPromise) return this.threeSpectrumRendererPromise;
    if (this.threeSpectrumRendererError) return Promise.reject(this.threeSpectrumRendererError);
    const generation = this.rendererGeneration;
    this.threeSpectrumRendererPromise = import('./threeSpectrumRenderer')
      .then(({ ThreeSpectrumRenderer: Renderer }) => {
        const renderer = new Renderer();
        if (generation !== this.rendererGeneration) {
          renderer.dispose();
          throw new Error('Three.js 렌더러 초기화가 취소되었습니다.');
        }
        this.threeSpectrumRenderer = renderer;
        return renderer;
      })
      .catch((error: unknown) => {
        if (generation === this.rendererGeneration) {
          this.threeSpectrumRendererError = error instanceof Error ? error : new Error(String(error));
        }
        throw error;
      });
    return this.threeSpectrumRendererPromise;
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
      this.vinylAngle += (0.015 + audioInfo.bassEnergy * 0.02) * (l.rotationSpeed ?? 1);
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
    const subtitleTime = curTime - (l.subtitleOffsetSeconds ?? 0);
    let activeLyric = '';
    for (let i = 0; i < l.lyrics.length; i++) {
      if (l.lyrics[i].time <= subtitleTime) {
        activeLyric = l.lyrics[i].text;
      } else {
        break;
      }
    }
    if (!activeLyric && subtitleTime < l.lyrics[0].time) {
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
    const startX = -barW / 2;
    const fillW = barW * progress;
    const theme = l.progressBarTheme || 'normal';

    ctx.beginPath();
    ctx.roundRect(startX, -barH / 2, barW, barH, barH / 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fill();

    if (theme === 'normal') {
      if (fillW > 0) {
        ctx.beginPath();
        ctx.roundRect(startX, -barH / 2, fillW, barH, barH / 2);
        const grad = ctx.createLinearGradient(startX, 0, barW / 2, 0);
        grad.addColorStop(0, '#00f0ff');
        grad.addColorStop(1, '#ff007f');
        ctx.fillStyle = grad;
        ctx.shadowColor = '#00f0ff';
        ctx.shadowBlur = 8;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(startX + fillW, 0, barH + 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.fill();
    } else if (theme === 'sparkle') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, -barH, Math.max(fillW, 1), barH * 2, barH);
      ctx.clip();
      const emberGradient = ctx.createLinearGradient(startX, 0, startX + Math.max(fillW, 1), 0);
      emberGradient.addColorStop(0, '#7c2d12');
      emberGradient.addColorStop(0.75, '#f97316');
      emberGradient.addColorStop(1, '#fff7ae');
      ctx.fillStyle = emberGradient;
      ctx.fillRect(startX, -barH, fillW, barH * 2);
      ctx.restore();

      if (progress > 0 && progress < 1) {
        const tipX = startX + fillW;
        const flicker = Math.sin(curTime * 19) * 0.25 + Math.cos(curTime * 31) * 0.15;
        ctx.save();
        ctx.shadowColor = '#fb923c';
        ctx.shadowBlur = barH * 4;
        ctx.fillStyle = '#fff1a6';
        ctx.beginPath();
        ctx.ellipse(tipX, 0, barH * (1.5 + flicker), barH * (1.2 + flicker), 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 7; i++) {
          const seed = curTime * 13 + i * 2.4;
          const drift = Math.sin(seed) * barH * 3;
          const rise = (seed % 1) * barH * 7;
          ctx.globalAlpha = 1 - rise / (barH * 7);
          ctx.fillStyle = i % 2 === 0 ? '#fde68a' : '#fb923c';
          ctx.beginPath();
          ctx.arc(tipX - (i % 3) * barH * 1.5 + drift, -rise, Math.max(1, barH * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (theme === 'aqua') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, -barH * 1.5, barW, barH * 3, barH * 1.5);
      ctx.clip();
      const waterGradient = ctx.createLinearGradient(0, -barH * 1.5, 0, barH * 1.5);
      waterGradient.addColorStop(0, 'rgba(186, 245, 255, 0.95)');
      waterGradient.addColorStop(0.35, 'rgba(34, 211, 238, 0.92)');
      waterGradient.addColorStop(1, 'rgba(8, 145, 178, 0.95)');
      ctx.fillStyle = waterGradient;
      ctx.fillRect(startX, -barH * 1.5, fillW, barH * 3);
      if (fillW > barH * 2) {
        const surfaceY = -barH * 0.45;
        ctx.beginPath();
        ctx.moveTo(startX, surfaceY);
        for (let x = startX; x <= startX + fillW; x += 5) {
          ctx.lineTo(x, surfaceY + Math.sin(x * 0.08 + curTime * 5) * barH * 0.25);
        }
        ctx.lineTo(startX + fillW, -barH * 1.5);
        ctx.lineTo(startX, -barH * 1.5);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.fill();
      }
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(startX, -barH * 1.5, barW, barH * 3, barH * 1.5);
      ctx.strokeStyle = 'rgba(207, 250, 254, 0.75)';
      ctx.lineWidth = Math.max(1, barH * 0.25);
      ctx.shadowColor = '#67e8f9';
      ctx.shadowBlur = barH * 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(startX + barH, -barH * 0.9);
      ctx.lineTo(startX + Math.max(barH, fillW - barH), -barH * 0.9);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(1, barH * 0.2);
      ctx.stroke();
    } else if (theme === 'fire') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, -barH * 1.8, Math.max(fillW, 1), barH * 3.6, barH);
      ctx.clip();
      const fireGradient = ctx.createLinearGradient(0, barH * 1.8, 0, -barH * 1.8);
      fireGradient.addColorStop(0, '#b91c1c');
      fireGradient.addColorStop(0.45, '#f97316');
      fireGradient.addColorStop(1, '#fef08a');
      ctx.fillStyle = fireGradient;
      ctx.fillRect(startX, -barH * 1.8, fillW, barH * 3.6);
      const flicker = Math.sin(curTime * 17) * 0.3 + Math.cos(curTime * 11) * 0.2;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      for (let x = startX; x <= startX + fillW; x += Math.max(4, barH)) {
        const wave = Math.sin(x * 0.12 + curTime * 13) * barH * (0.7 + flicker);
        ctx.lineTo(x, wave);
      }
      ctx.lineTo(startX + fillW, barH * 1.8);
      ctx.lineTo(startX, barH * 1.8);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 213, 79, 0.8)';
      ctx.fill();
      ctx.restore();
      if (progress > 0 && progress < 1) {
        const tipX = startX + fillW;
        ctx.save();
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = barH * 4;
        ctx.fillStyle = '#fff7ae';
        ctx.beginPath();
        ctx.ellipse(tipX, 0, barH * 1.8, barH * (1.4 + Math.sin(curTime * 18) * 0.3), 0, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 5; i++) {
          const seed = curTime * 7 + i * 1.7;
          ctx.globalAlpha = 0.8 - (seed % 1) * 0.7;
          ctx.fillStyle = i % 2 ? '#ef4444' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(tipX - (seed % 3) * barH, -((seed * 2) % (barH * 4)), barH * 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    } else if (theme === 'racing') {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, -barH * 1.8, barW, barH * 3.6, barH);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.setLineDash([barH * 2, barH * 1.5]);
      ctx.lineWidth = Math.max(1, barH * 0.15);
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(barW / 2, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      if (fillW > 0) {
        const trail = ctx.createLinearGradient(startX, 0, startX + fillW, 0);
        trail.addColorStop(0, 'rgba(0,240,255,0.15)');
        trail.addColorStop(1, 'rgba(0,240,255,0.8)');
        ctx.fillStyle = trail;
        ctx.fillRect(startX, -barH * 0.45, fillW, barH * 0.9);
      }
      const carX = Math.min(startX + fillW, barW / 2 - barH * 1.5);
      const carY = Math.sin(curTime * 12) * barH * 0.2;
      ctx.shadowColor = '#00f0ff';
      ctx.shadowBlur = barH * 2;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(carX - barH * 1.5, carY);
      ctx.lineTo(carX - barH * 0.8, carY - barH * 0.8);
      ctx.lineTo(carX + barH * 0.8, carY - barH * 0.8);
      ctx.lineTo(carX + barH * 1.5, carY);
      ctx.lineTo(carX + barH * 0.9, carY + barH * 0.55);
      ctx.lineTo(carX - barH * 0.9, carY + barH * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0f172a';
      for (const wheelX of [carX - barH, carX + barH * 0.65]) {
        ctx.beginPath();
        ctx.roundRect(wheelX, carY + barH * 0.25, barH * 0.55, barH * 0.75, barH * 0.2);
        ctx.fill();
      }
      ctx.restore();
    } else if (theme === 'gradient' || theme === 'pulse') {
      if (fillW > 0) {
        ctx.beginPath();
        ctx.roundRect(startX, -barH / 2, fillW, barH, barH / 2);
        const gradient = ctx.createLinearGradient(startX, 0, startX + barW, 0);
        gradient.addColorStop(0, theme === 'pulse' ? '#a855f7' : '#22d3ee');
        gradient.addColorStop(0.5, theme === 'pulse' ? '#ec4899' : '#3b82f6');
        gradient.addColorStop(1, theme === 'pulse' ? '#f97316' : '#34d399');
        ctx.fillStyle = gradient;
        if (theme === 'pulse') {
          ctx.shadowColor = '#d946ef';
          ctx.shadowBlur = barH * (2 + (Math.sin(curTime * 5) + 1) * 2);
        }
        ctx.fill();
      }
      if (theme === 'pulse') {
        ctx.beginPath();
        ctx.arc(startX + fillW, 0, barH * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = '#f0abfc';
        ctx.shadowBlur = barH * 3;
        ctx.fill();
      }
    } else if (theme === 'segmented') {
      const segmentCount = 32;
      const gap = Math.max(2, barH * 0.35);
      const segmentWidth = (barW - gap * (segmentCount - 1)) / segmentCount;
      for (let i = 0; i < segmentCount; i++) {
        const x = startX + i * (segmentWidth + gap);
        const active = (i + 1) / segmentCount <= progress;
        ctx.beginPath();
        ctx.roundRect(x, -barH, segmentWidth, barH * 2, barH * 0.5);
        ctx.fillStyle = active
          ? `hsl(${190 - (i / segmentCount) * 120} 95% 60%)`
          : 'rgba(255,255,255,0.12)';
        ctx.fill();
      }
    }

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
