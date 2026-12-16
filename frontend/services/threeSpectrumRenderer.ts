import * as THREE from 'three';
import { VisualizerLayerData } from '../types';
import { RenderBackend } from './renderBackend';
import { ThreeBackgroundPresets } from './threeBackgroundPresets';
import type { RenderContext } from './visualRenderer';

const WIDTH = 900;
const HEIGHT = 520;
const MAX_BARS = 128;
const MAX_PARTICLES = 1200;

interface ThreeSpectrumRenderContext {
  ctx: CanvasRenderingContext2D;
  layer: VisualizerLayerData;
  audioInfo: RenderContext['audioInfo'];
  time: number;
}

export class ThreeSpectrumRenderer implements RenderBackend<ThreeSpectrumRenderContext> {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, WIDTH / HEIGHT, 0.1, 100);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly environmentTexture: THREE.CanvasTexture;
  private readonly backgroundPresets: ThreeBackgroundPresets;
  private readonly foregroundGroup = new THREE.Group();
  private readonly barGeometry = new THREE.BoxGeometry(0.11, 0.11, 1);
  private readonly bars: THREE.InstancedMesh;
  private readonly barGlow: THREE.InstancedMesh;
  private readonly rings: THREE.Mesh[] = [];
  private readonly particleGeometry = new THREE.BufferGeometry();
  private readonly particlePositions = new Float32Array(MAX_PARTICLES * 3);
  private readonly particles: THREE.Points;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly direction = new THREE.Vector3();
  private readonly forward = new THREE.Vector3(0, 0, 1);
  private quality: VisualizerLayerData['threeDQuality'] = undefined;
  private contextLost = false;
  private readonly handleContextLost = (event: Event) => {
    event.preventDefault();
    this.contextLost = true;
  };
  private readonly handleContextRestored = () => {
    this.contextLost = false;
  };

  constructor() {
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setSize(WIDTH, HEIGHT, false);
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
    const environmentCanvas = document.createElement('canvas');
    environmentCanvas.width = 512;
    environmentCanvas.height = 256;
    const environmentContext = environmentCanvas.getContext('2d');
    if (!environmentContext) throw new Error('Three.js 환경 조명 텍스처를 만들 수 없습니다.');
    const environmentGradient = environmentContext.createLinearGradient(0, 0, 0, environmentCanvas.height);
    environmentGradient.addColorStop(0, '#b8c5dc');
    environmentGradient.addColorStop(0.28, '#353e56');
    environmentGradient.addColorStop(0.52, '#d9e8ff');
    environmentGradient.addColorStop(0.72, '#293047');
    environmentGradient.addColorStop(1, '#697790');
    environmentContext.fillStyle = environmentGradient;
    environmentContext.fillRect(0, 0, environmentCanvas.width, environmentCanvas.height);
    this.environmentTexture = new THREE.CanvasTexture(environmentCanvas);
    this.environmentTexture.mapping = THREE.EquirectangularReflectionMapping;
    this.scene.environment = this.environmentTexture;

    this.camera.position.set(0, -3.1, 13);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.AmbientLight(0x8abfff, 1.25));
    const keyLight = new THREE.PointLight(0x7b61ff, 32, 20);
    keyLight.position.set(-3, 2, 5);
    this.scene.add(keyLight);
    const fillLight = new THREE.PointLight(0x00eaff, 25, 20);
    fillLight.position.set(4, -2, 4);
    this.scene.add(fillLight);
    this.scene.add(this.foregroundGroup);
    this.backgroundPresets = new ThreeBackgroundPresets(this.scene);

    const barMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x263cff,
      emissiveIntensity: 0.65,
      metalness: 0.3,
      roughness: 0.24,
      vertexColors: true
    });
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.bars = new THREE.InstancedMesh(this.barGeometry, barMaterial, MAX_BARS);
    this.barGlow = new THREE.InstancedMesh(this.barGeometry, glowMaterial, MAX_BARS);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.barGlow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foregroundGroup.add(this.barGlow, this.bars);

    const ringColors = [0x00eaff, 0x9457ff, 0xff3db8];
    ringColors.forEach((ringColor, index) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.018, 8, 128),
        new THREE.MeshBasicMaterial({
          color: ringColor,
          transparent: true,
          opacity: 0.48 - index * 0.08,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      ring.position.z = -0.3 - index * 0.12;
      this.foregroundGroup.add(ring);
      this.rings.push(ring);
    });

    this.particleGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particlePositions, 3).setUsage(THREE.DynamicDrawUsage)
    );
    const particleMaterial = new THREE.PointsMaterial({
      color: 0x7deaff,
      size: 2.4,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.particles = new THREE.Points(this.particleGeometry, particleMaterial);
    this.foregroundGroup.add(this.particles);
  }

  render({ ctx, layer, audioInfo, time }: ThreeSpectrumRenderContext) {
    if (this.contextLost) throw new Error('Three.js WebGL 컨텍스트가 손실되었습니다.');
    this.backgroundPresets.setForegroundMode(true);
    this.foregroundGroup.visible = true;
    this.applyQuality(layer.threeDQuality ?? 'medium');
    const count = Math.max(16, Math.min(MAX_BARS, layer.barCount ?? 64));
    const preset = layer.threeDPreset ?? 'full';
    const layout = layer.threeDLayout ?? 'circular';
    const sensitivity = layer.spectrumSensitivity ?? 1;
    const bass = this.mean(audioInfo.freqData, 0.005, 0.08);
    const mid = this.mean(audioInfo.freqData, 0.08, 0.35);
    const treble = this.mean(audioInfo.freqData, 0.35, 0.92);

    this.bars.visible = preset !== 'particles' && preset !== 'energy_rings';
    this.barGlow.visible = this.bars.visible;
    this.rings.forEach((ring, index) => {
      ring.visible = preset !== 'particles' && preset !== 'equalizer';
      const pulse = 1 + bass * 0.2 + Math.sin(time * 2.2 - index * 0.8) * 0.018;
      const scale = (1.5 + index * 0.62) * pulse;
      ring.scale.setScalar(scale);
      ring.rotation.z = time * (0.08 + index * 0.025) * (index % 2 === 0 ? 1 : -1);
    });

    if (this.bars.visible) {
      this.updateBars(count, layout, audioInfo.freqData, sensitivity, bass, mid, treble, layer.colorPreset ?? 'cyan_purple');
    }

    const density = Math.max(0, Math.min(1.5, layer.threeDParticleDensity ?? 0.65));
    const qualityLimit = layer.threeDQuality === 'low' ? 360 : layer.threeDQuality === 'high' ? MAX_PARTICLES : 720;
    const particleCount = preset === 'equalizer' || preset === 'energy_rings'
      ? 0
      : Math.floor(Math.min(MAX_PARTICLES, qualityLimit) * density);
    this.particles.visible = particleCount > 0;
    if (particleCount > 0) this.updateParticles(particleCount, time, bass, mid, treble);

    this.renderer.render(this.scene, this.camera);
    ctx.drawImage(this.renderer.domElement, -WIDTH / 2, -HEIGHT / 2, WIDTH, HEIGHT);
  }

  renderBackground(
    ctx: CanvasRenderingContext2D,
    layer: VisualizerLayerData,
    audioInfo: RenderContext['audioInfo'],
    time: number
  ) {
    if (this.contextLost) throw new Error('Three.js WebGL 컨텍스트가 손실되었습니다.');
    this.foregroundGroup.visible = false;
    this.backgroundPresets.setForegroundMode(false);
    this.applyQuality(layer.threeDBackgroundQuality ?? 'medium');
    this.backgroundPresets.render(this.renderer, this.camera, ctx, layer, audioInfo, time);
  }

  clearBackground() {
    this.backgroundPresets.setForegroundMode(true);
    this.foregroundGroup.visible = true;
  }

  dispose() {
    this.backgroundPresets.dispose();
    this.scene.environment = null;
    this.environmentTexture.dispose();
    this.barGeometry.dispose();
    this.disposeMesh(this.bars);
    this.disposeMesh(this.barGlow);
    this.rings.forEach((ring) => this.disposeMesh(ring));
    this.particleGeometry.dispose();
    (this.particles.material as THREE.Material).dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private updateBars(
    count: number,
    layout: 'grid' | 'circular',
    frequencyData: Uint8Array,
    sensitivity: number,
    bass: number,
    mid: number,
    treble: number,
    preset: NonNullable<VisualizerLayerData['colorPreset']>
  ) {
    this.bars.count = count;
    this.barGlow.count = count;
    const columns = Math.ceil(Math.sqrt(count * 3.2));
    const rows = Math.ceil(count / columns);
    for (let index = 0; index < count; index++) {
      const ratio = count > 1 ? index / (count - 1) : 0;
      const bin = Math.min(
        frequencyData.length - 1,
        Math.floor(Math.pow(ratio, 2.2) * frequencyData.length * 0.88)
      );
      const energy = Math.min(1, (frequencyData[bin] / 255) * sensitivity);
      const lowMidHigh = ratio < 0.22 ? bass : ratio < 0.58 ? mid : treble;
      const length = 0.18 + energy * (1.25 + lowMidHigh * 1.65);
      this.dummy.position.set(0, 0, 0);
      if (layout === 'circular') {
        const angle = ratio * Math.PI * 2;
        this.direction.set(Math.cos(angle), Math.sin(angle), 0);
        this.dummy.quaternion.setFromUnitVectors(this.forward, this.direction);
        this.dummy.position.set(
          this.direction.x * (1.65 + length / 2),
          this.direction.y * (1.65 + length / 2),
          0
        );
      } else {
        const column = index % columns;
        const row = Math.floor(index / columns);
        this.dummy.position.set(
          ((column + 0.5) / columns - 0.5) * 8.2,
          ((row + 0.5) / rows - 0.5) * 3.8,
          length / 2 - 0.7
        );
        this.dummy.quaternion.identity();
      }
      this.dummy.scale.set(layout === 'circular' ? 0.92 : 1, layout === 'circular' ? 0.92 : 1, length);
      this.dummy.updateMatrix();
      this.bars.setMatrixAt(index, this.dummy.matrix);
      this.dummy.scale.set(1.7, 1.7, length * 1.06);
      this.dummy.updateMatrix();
      this.barGlow.setMatrixAt(index, this.dummy.matrix);

      const hue = this.hueFor(preset, ratio);
      this.color.setHSL(hue, preset === 'pure_white' ? 0 : 0.92, preset === 'pure_white' ? 0.9 : 0.58);
      this.bars.setColorAt(index, this.color);
      this.barGlow.setColorAt(index, this.color);
    }
    this.bars.instanceMatrix.needsUpdate = true;
    this.barGlow.instanceMatrix.needsUpdate = true;
    if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    if (this.barGlow.instanceColor) this.barGlow.instanceColor.needsUpdate = true;
  }

  private updateParticles(count: number, time: number, bass: number, mid: number, treble: number) {
    for (let index = 0; index < count; index++) {
      const seed = index * 12.9898;
      const angle = index * 2.39996 + time * (0.035 + (index % 7) * 0.003);
      const radius = 1.9 + ((Math.sin(seed) + 1) * 0.5) * 3.2 + bass * 0.5;
      const vertical = Math.sin(index * 0.731 + time * (0.28 + treble * 0.4)) * (1.45 + mid * 0.35);
      const offset = index * 3;
      this.particlePositions[offset] = Math.cos(angle) * radius;
      this.particlePositions[offset + 1] = vertical;
      this.particlePositions[offset + 2] = Math.sin(angle) * radius * 0.32;
    }
    this.particleGeometry.setDrawRange(0, count);
    const position = this.particleGeometry.getAttribute('position') as THREE.BufferAttribute;
    position.needsUpdate = true;
  }

  private applyQuality(quality: NonNullable<VisualizerLayerData['threeDQuality']>) {
    if (this.quality === quality) return;
    this.quality = quality;
    const pixelRatio = quality === 'low' ? 0.75 : quality === 'high' ? 1.5 : 1;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(WIDTH, HEIGHT, false);
    (this.bars.material as THREE.MeshStandardMaterial).emissiveIntensity = quality === 'high' ? 0.9 : 0.62;
  }

  private mean(data: Uint8Array, from: number, to: number) {
    const start = Math.max(0, Math.floor(data.length * from));
    const end = Math.max(start + 1, Math.floor(data.length * to));
    let total = 0;
    for (let index = start; index < Math.min(end, data.length); index++) total += data[index];
    return total / Math.max(1, Math.min(end, data.length) - start) / 255;
  }

  private hueFor(preset: NonNullable<VisualizerLayerData['colorPreset']>, ratio: number) {
    if (preset === 'magenta_amber') return (330 + ratio * 75) / 360;
    if (preset === 'emerald_cyan') return (150 + ratio * 45) / 360;
    if (preset === 'rainbow') return ratio;
    if (preset === 'pure_white') return 0;
    return (180 + ratio * 100) / 360;
  }

  private disposeMesh(mesh: THREE.Mesh | THREE.InstancedMesh) {
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => material.dispose());
  }
}
