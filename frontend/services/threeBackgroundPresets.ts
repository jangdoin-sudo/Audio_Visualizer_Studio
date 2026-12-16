import * as THREE from 'three';
import { ThreeDBackgroundColorPreset, ThreeDBackgroundPreset, VisualizerLayerData } from '../types';
import { THREE_D_BACKGROUND_OPTIONS } from './threeBackgroundCatalog';
import type { RenderContext } from './visualRenderer';

type BackgroundUniforms = Record<string, THREE.IUniform> & {
  uTime: THREE.IUniform<number>;
  uBass: THREE.IUniform<number>;
  uMid: THREE.IUniform<number>;
  uTreble: THREE.IUniform<number>;
  uEnergy: THREE.IUniform<number>;
  uFlash: THREE.IUniform<number>;
  uBrightness: THREE.IUniform<number>;
  uDensity: THREE.IUniform<number>;
  uMotion: THREE.IUniform<number>;
  uSensitivity: THREE.IUniform<number>;
  uContrast: THREE.IUniform<number>;
  uResolution: THREE.IUniform<THREE.Vector2>;
  uCameraOffset: THREE.IUniform<THREE.Vector2>;
  uCameraZoom: THREE.IUniform<number>;
};

interface ThreeBackgroundPreset {
  id: ThreeDBackgroundPreset;
  plane: THREE.Mesh;
  spatial: THREE.Group;
  uniforms: BackgroundUniforms;
  updatePalette: (palette: ThreeDBackgroundColorPreset) => void;
  update: (time: number, audioInfo: RenderContext['audioInfo'], layer: VisualizerLayerData) => void;
}

const COLOR_PALETTES: Record<ThreeDBackgroundColorPreset, { filter: string; smoke: number }> = {
  cinematic: { filter: 'none', smoke: 0x8f69ff },
  arctic: { filter: 'hue-rotate(35deg) saturate(1.12)', smoke: 0x42dfff },
  ember: { filter: 'hue-rotate(285deg) saturate(1.35)', smoke: 0xff8c52 },
  emerald: { filter: 'hue-rotate(85deg) saturate(1.18)', smoke: 0x45e0a6 },
  mono: { filter: 'grayscale(0.82) saturate(0.3)', smoke: 0xb7c5dc }
};

const vertexShader = `
  varying vec2 vUv;
  uniform vec2 uCameraOffset;
  uniform float uCameraZoom;
  void main() {
    vUv = (uv - 0.5) / uCameraZoom + 0.5 + uCameraOffset;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShaders: Record<ThreeDBackgroundPreset, string> = {
  neon_void: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      vec2 p = (uv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float expansion = 1.0 + uBass * uSensitivity * 0.12;
      float vignette = 1.0 - smoothstep(0.08, 1.1, length(p) / expansion);
      float nebulaA = exp(-length(p - vec2(-0.52, 0.22)) * 2.8);
      float nebulaB = exp(-length(p - vec2(0.58, -0.34)) * 3.6);
      float distant = smoothstep(0.95, 0.2, length(p)) * 0.11;
      float stars = step(1.0 - 0.0009 * uDensity, hash(floor(uv * uResolution * 0.22)));
      stars *= 0.28 + 0.72 * hash(floor(uv * uResolution * 0.22) + 2.7);
      float gridRegion = 1.0 - smoothstep(0.3, 0.66, uv.y);
      float depth = 1.0 / max(0.08, 1.0 - uv.y);
      vec2 grid = vec2(p.x * depth * 5.0, depth * 2.4 + uTime * 0.1 * uMotion);
      float gridLines = max(
        1.0 - smoothstep(0.0, 0.035, abs(fract(grid.x) - 0.5)),
        1.0 - smoothstep(0.0, 0.04, abs(fract(grid.y) - 0.5))
      ) * gridRegion;
      vec3 color = vec3(0.008, 0.012, 0.035);
      color += vec3(0.0, 0.38, 0.62) * nebulaA * (0.5 + uMid * 0.24);
      color += vec3(0.42, 0.06, 0.66) * nebulaB * (0.45 + uBass * 0.22);
      color += vec3(0.38, 0.045, 0.3) * distant;
      color += vec3(0.0, 0.34, 0.5) * gridLines * 0.16;
      color *= 0.68 + vignette * 0.34;
      color += vec3(0.4, 0.83, 1.0) * stars * (0.16 + uTreble * 0.42);
      color += vec3(0.08, 0.48, 0.8) * exp(-length(p) * 4.0) * uFlash * 0.22;
      float centralMask = smoothstep(0.0, 0.55, length(p));
      color *= mix(0.67, 1.0, centralMask);
      color = pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5)));
      gl_FragColor = vec4(color * uBrightness * (0.82 + uEnergy * 0.14), 1.0);
    }
  `,
  cyber_grid: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    void main() {
      vec2 uv = vUv;
      float horizon = 0.42 + sin(uTime * 0.17) * 0.006 * uMotion;
      float lower = max(0.002, 1.0 - uv.y);
      float perspective = smoothstep(horizon, 0.94, uv.y);
      float depth = 1.0 / lower;
      vec2 grid = vec2((uv.x - 0.5) * depth, depth * 0.72 + uTime * 0.12 * uMotion);
      float lineX = 1.0 - smoothstep(0.0, 0.035, abs(fract(grid.x * 5.0 * uDensity) - 0.5));
      float lineY = 1.0 - smoothstep(0.0, 0.04, abs(fract(grid.y * 2.1) - 0.5));
      float gridLine = max(lineX, lineY) * perspective;
      float wave = sin(grid.x * 1.6 + uTime * 1.8 * uMotion) * 0.5 + 0.5;
      float glow = exp(-abs(uv.y - horizon) * 18.0);
      vec3 color = mix(vec3(0.008, 0.012, 0.034), vec3(0.022, 0.018, 0.064), uv.y);
      color += vec3(0.0, 0.62, 0.77) * gridLine * (0.13 + wave * 0.16 + uMid * 0.12);
      color += vec3(0.63, 0.08, 0.62) * glow * (0.2 + uBass * uSensitivity * 0.12);
      color += vec3(0.04, 0.36, 0.58) * glow * uFlash * 0.22;
      float pillar = pow(max(0.0, sin(uv.x * 49.0 + uTime * 0.13)), 44.0) * smoothstep(horizon - 0.01, horizon + 0.3, uv.y);
      color += vec3(0.08, 0.48, 0.9) * pillar * (0.035 + uTreble * 0.06);
      gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5))) * uBrightness * (0.8 + uEnergy * 0.12), 1.0);
    }
  `,
  cosmic_nebula: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float value = 0.0, amplitude = 0.5;
      for (int i = 0; i < 4; i++) {
        value += amplitude * noise(p);
        p = p * 2.03 + 7.1;
        amplitude *= 0.5;
      }
      return value;
    }
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float driftA = uTime * (0.025 + uMotion * 0.045);
      float driftB = -uTime * (0.041 + uMotion * 0.067);
      float smokeA = fbm(p * 3.4 + vec2(driftA, -driftA * 0.72) + uMid * 0.08);
      float smokeB = fbm(p * 5.7 + vec2(driftB, driftB * 0.48) + 4.2);
      float cloud = fbm(p * 2.2 + vec2(driftA * 0.46, driftB * 0.32) + 8.1);
      float band = smoothstep(0.35, 0.82, smokeA * 0.52 + smokeB * 0.38 + cloud * 0.28);
      float flare = exp(-length(p + vec2(0.18, -0.02)) * (2.2 - uBass * 0.25));
      float stars = step(1.0 - 0.0013 * uDensity, hash(floor(vUv * uResolution * 0.24)));
      vec3 color = vec3(0.005, 0.009, 0.028);
      color += vec3(0.13, 0.045, 0.36) * band * 0.56;
      color += vec3(0.04, 0.24, 0.54) * smoothstep(0.36, 0.78, smokeB) * 0.36;
      color += vec3(0.46, 0.055, 0.28) * smoothstep(0.56, 0.9, smokeA) * 0.23;
      color += vec3(0.2, 0.34, 0.64) * smoothstep(0.58, 0.9, cloud) * 0.16;
      color += vec3(0.12, 0.2, 0.48) * flare * (0.12 + uBass * uSensitivity * 0.14);
      color += vec3(0.64, 0.82, 1.0) * stars * (0.14 + uTreble * 0.32);
      color += vec3(0.16, 0.24, 0.62) * flare * uFlash * 0.18;
      color = pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5)));
      gl_FragColor = vec4(color * uBrightness * (0.86 + uEnergy * 0.12), 1.0);
    }
  `,
  energy_ring: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float radius = length(p);
      float tunnel = 0.0;
      for (int i = 0; i < 5; i++) {
        float phase = fract(float(i) * 0.2 + uTime * 0.055 * uMotion + uBass * uSensitivity * 0.025);
        float ring = abs(radius - (0.12 + phase * 1.15));
        tunnel += exp(-ring * (45.0 - float(i) * 3.0)) * (0.28 - float(i) * 0.035);
      }
      float rays = pow(max(0.0, sin(atan(p.y, p.x) * 38.0 + uTime * 0.4)), 38.0);
      float center = exp(-radius * (2.3 - uBass * 0.28));
      vec3 color = vec3(0.006, 0.01, 0.03);
      color += vec3(0.0, 0.52, 0.74) * tunnel;
      color += vec3(0.48, 0.07, 0.56) * tunnel * 0.55;
      color += vec3(0.06, 0.22, 0.48) * rays * (0.035 + uTreble * 0.06) * uDensity;
      color += vec3(0.08, 0.08, 0.24) * center * (0.3 + uBass * uSensitivity * 0.25);
      color += vec3(0.2, 0.34, 0.55) * hash(floor(vUv * uResolution * 0.2)) * 0.015 * uDensity;
      color += vec3(0.06, 0.38, 0.62) * center * uFlash * 0.2;
      gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5))) * uBrightness * (0.82 + uEnergy * 0.12), 1.0);
    }
  `,
  chrome_studio: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    void main() {
      vec2 p = (vUv - 0.5) * vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float vignette = 1.0 - smoothstep(0.08, 1.0, length(p));
      float floorLine = 1.0 - smoothstep(0.39, 0.42, vUv.y);
      float reflection = exp(-abs(vUv.y - 0.38) * 9.0);
      float sweepPosition = 0.5 + sin(uTime * (0.24 + uMotion * 0.18)) * 0.24 + uBass * uSensitivity * 0.06;
      float sweep = exp(-pow((vUv.x - sweepPosition) * 5.2, 2.0));
      float secondarySweep = exp(-pow((vUv.x - (0.5 - sin(uTime * 0.17 * uMotion + 1.3) * 0.3)) * 9.0, 2.0));
      float ceilingGlow = exp(-abs(vUv.y - 0.78) * 14.0);
      vec3 color = mix(vec3(0.012, 0.017, 0.028), vec3(0.055, 0.064, 0.088), vignette);
      color += vec3(0.22, 0.25, 0.34) * floorLine * reflection * (0.18 + sweep * 0.2 + secondarySweep * 0.08);
      color += vec3(0.14, 0.19, 0.3) * ceilingGlow * (0.12 + secondarySweep * 0.18);
      color += vec3(0.0, 0.2, 0.32) * exp(-length(p - vec2(0.65, 0.12)) * 5.0) * (0.16 + uMid * 0.08);
      color += vec3(0.22, 0.43, 0.6) * sweep * (0.035 + uTreble * 0.1) * (0.5 + floorLine);
      color += vec3(0.08, 0.3, 0.46) * exp(-length(p) * 4.5) * uFlash * 0.18;
      color *= 0.94 + uBass * uSensitivity * 0.04 + uMid * 0.025;
      gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5))) * uBrightness * (0.86 + uEnergy * 0.08), 1.0);
    }
  `,
  aurora_dream: `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uTreble;
    uniform float uEnergy;
    uniform float uFlash;
    uniform float uBrightness;
    uniform float uDensity;
    uniform float uMotion;
    uniform float uSensitivity;
    uniform float uContrast;
    uniform vec2 uResolution;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      float t = uTime * (0.32 + uMotion * 0.3);
      float wave1 = 0.59 + sin(uv.x * 5.2 + t) * 0.08 + sin(uv.x * 11.0 - t * 0.7) * 0.035 + uMid * 0.025;
      float wave2 = 0.52 + sin(uv.x * 7.4 - t * 0.73 + 1.8) * 0.07 + sin(uv.x * 12.2 + t * 0.46) * 0.032 - uMid * 0.018;
      float wave3 = 0.43 + sin(uv.x * 4.1 + t * 0.54 + 2.1) * 0.075 + sin(uv.x * 9.6 - t * 0.88) * 0.03 + uBass * 0.018;
      float wave4 = 0.66 + sin(uv.x * 6.7 - t * 0.42 + 0.6) * 0.05 + sin(uv.x * 13.4 + t * 0.65) * 0.024;
      float wave5 = 0.36 + sin(uv.x * 8.6 + t * 0.91 + 1.3) * 0.045 + sin(uv.x * 15.0 - t * 0.39) * 0.02;
      float curtain1 = exp(-pow((uv.y - wave1) * 10.5, 2.0));
      float curtain2 = exp(-pow((uv.y - wave2) * 13.0, 2.0));
      float curtain3 = exp(-pow((uv.y - wave3) * 15.0, 2.0));
      float curtain4 = exp(-pow((uv.y - wave4) * 20.0, 2.0));
      float curtain5 = exp(-pow((uv.y - wave5) * 18.0, 2.0));
      float stars = step(1.0 - 0.001 * uDensity, hash(floor(uv * uResolution * 0.2)));
      vec3 color = mix(vec3(0.004, 0.009, 0.026), vec3(0.013, 0.026, 0.064), uv.y);
      color += vec3(0.04, 0.62, 0.52) * curtain1 * (0.7 + uBass * uSensitivity * 0.18);
      color += vec3(0.04, 0.28, 0.72) * curtain2 * 0.38;
      color += vec3(0.28, 0.09, 0.58) * curtain3 * 0.34;
      color += vec3(0.25, 0.68, 0.83) * curtain4 * 0.23;
      color += vec3(0.52, 0.17, 0.63) * curtain5 * 0.2;
      color += vec3(0.56, 0.78, 1.0) * stars * (0.1 + uTreble * 0.27);
      color += vec3(0.12, 0.42, 0.58) * curtain1 * uFlash * 0.16;
      gl_FragColor = vec4(pow(max(color, 0.0), vec3(1.0 / max(uContrast, 0.5))) * uBrightness * (0.84 + uEnergy * 0.1), 1.0);
    }
  `
};

const createUniforms = (): BackgroundUniforms => ({
  uTime: { value: 0 },
  uBass: { value: 0 },
  uMid: { value: 0 },
  uTreble: { value: 0 },
  uEnergy: { value: 0 },
  uFlash: { value: 0 },
  uBrightness: { value: 0.72 },
  uDensity: { value: 0.65 },
  uMotion: { value: 0.55 },
  uSensitivity: { value: 1 },
  uContrast: { value: 1 },
  uResolution: { value: new THREE.Vector2(16 / 9, 1) },
  uCameraOffset: { value: new THREE.Vector2() },
  uCameraZoom: { value: 1 }
});

const getBandEnergy = (data: Uint8Array, from: number, to: number) => {
  const start = Math.max(0, Math.floor(data.length * from));
  const end = Math.min(data.length, Math.max(start + 1, Math.floor(data.length * to)));
  let sum = 0;
  for (let index = start; index < end; index++) {
    const value = data[index] / 255;
    sum += value * value;
  }
  return Math.min(1, Math.pow(Math.sqrt(sum / Math.max(1, end - start)), 0.72) * 2.4);
};

const makeDust = (group: THREE.Group, count = 280) => {
  const capacity = Math.ceil(count * 1.5);
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);
  const seeds = new Float32Array(capacity * 4);
  for (let index = 0; index < capacity; index++) {
    const offset = index * 3;
    const seed = index * 17.173 + 0.31;
    seeds[index * 4] = Math.sin(seed * 2.1);
    seeds[index * 4 + 1] = Math.cos(seed * 1.7);
    seeds[index * 4 + 2] = (Math.sin(seed * 0.41) + 1) * 0.5;
    seeds[index * 4 + 3] = seed;
    positions[offset] = seeds[index * 4] * 7;
    positions[offset + 1] = seeds[index * 4 + 1] * 4;
    positions[offset + 2] = -1 - seeds[index * 4 + 2] * 10;
    const color = new THREE.Color().setHSL(0.49 + (index % 5) * 0.085, 0.88, 0.62);
    colors[offset] = color.r;
    colors[offset + 1] = color.g;
    colors[offset + 2] = color.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 2.2,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0.38,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const points = new THREE.Points(geometry, material);
  group.add(points);

  return (time: number, bass: number, treble: number, density: number, motion: number) => {
    const visibleCount = Math.min(capacity, Math.floor(count * density));
    points.geometry.setDrawRange(0, visibleCount);
    for (let index = 0; index < visibleCount; index++) {
      const offset = index * 3;
      const seed = seeds[index * 4 + 3];
      const phase = time * motion * (0.08 + seeds[index * 4 + 2] * 0.22);
      positions[offset] = seeds[index * 4] * 7 + Math.sin(phase + seed) * (0.08 + treble * 0.08);
      positions[offset + 1] = seeds[index * 4 + 1] * 4 + Math.cos(phase * 0.7 + seed) * (0.08 + bass * 0.1);
      positions[offset + 2] = -1 - seeds[index * 4 + 2] * 10;
    }
    (geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    material.opacity = 0.28 + treble * 0.18;
  };
};

const addPillars = (group: THREE.Group) => {
  const geometry = new THREE.CylinderGeometry(0.035, 0.1, 2.4, 8);
  const material = new THREE.MeshBasicMaterial({
    color: 0x1aaacb,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  for (let index = 0; index < 12; index++) {
    const pillar = new THREE.Mesh(geometry, material);
    const side = index % 2 === 0 ? 1 : -1;
    pillar.position.set(side * (3.3 + Math.floor(index / 2) * 0.55), -0.15 + (index % 3) * 0.18, -3 - Math.floor(index / 2) * 1.25);
    pillar.scale.y = 0.35 + ((index * 17) % 9) * 0.1;
    group.add(pillar);
  }
};

const addEnergyTunnel = (group: THREE.Group) => {
  const materials = [0x00d7ef, 0x7653ff, 0xd840b2, 0x2b92ff].map((color, index) =>
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.18 - (index % 2) * 0.035,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
  );
  for (let index = 0; index < 11; index++) {
    const radius = 1.7 + (index % 3) * 0.19;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 6, 96), materials[index % materials.length]);
    ring.position.z = -1.2 - index * 1.32;
    ring.rotation.z = index % 2 === 0 ? 0 : Math.PI * 0.13;
    ring.userData.baseZ = ring.position.z;
    ring.userData.phase = index * 0.71;
    group.add(ring);
  }
};

const createSmokeLayers = (group: THREE.Group) => {
  const materials: THREE.ShaderMaterial[] = [];
  const layers: THREE.Mesh[] = [];
  for (let index = 0; index < 3; index++) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0.13 - index * 0.025 },
        uColor: { value: new THREE.Color(0x8f69ff) },
        uBass: { value: 0 },
        uMid: { value: 0 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uOpacity;
        uniform float uBass;
        uniform float uMid;
        uniform vec3 uColor;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec2 p = vUv;
          float flow = uTime * (0.018 + uMid * 0.012);
          float cloud = noise(vec2(p.x * 3.2 + flow, p.y * 2.1 - flow * 0.63));
          cloud += noise(vec2(p.x * 6.1 - flow * 0.72, p.y * 3.4 + flow)) * 0.42;
          float wisps = smoothstep(0.46, 1.05, cloud);
          float edge = smoothstep(0.0, 0.22, p.x) * (1.0 - smoothstep(0.78, 1.0, p.x));
          float vertical = exp(-pow((p.y - 0.52 + sin(p.x * 5.4 + flow) * 0.13) * 2.6, 2.0));
          float alpha = wisps * edge * vertical * uOpacity * (0.82 + uBass * 0.34);
          gl_FragColor = vec4(uColor * (0.42 + wisps * 0.62), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 6.8), material);
    mesh.position.set(index % 2 === 0 ? -0.35 : 0.42, 0.4 - index * 0.18, -2.5 - index * 2.4);
    mesh.rotation.z = (index - 1) * 0.045;
    mesh.userData.depthIndex = index;
    group.add(mesh);
    materials.push(material);
    layers.push(mesh);
  }
  return {
    materials,
    update: (time: number, bass: number, mid: number, motion: number, count: number) => {
      materials.forEach((material, index) => {
        material.uniforms.uTime.value = time * motion * (0.7 + index * 0.31) * (index % 2 ? -1 : 1);
        material.uniforms.uBass.value = bass;
        material.uniforms.uMid.value = mid;
        layers[index].visible = index < count;
        layers[index].position.x = (index % 2 === 0 ? -0.35 : 0.42) + Math.sin(time * motion * (0.12 + index * 0.07)) * (0.24 + index * 0.15);
      });
    },
    setColor: (color: number) => materials.forEach((material) => material.uniforms.uColor.value.setHex(color))
  };
};

const createNeonGrid = (group: THREE.Group) => {
  const grid = new THREE.GridHelper(44, 44, 0x20d9ef, 0x155375);
  grid.position.set(0, -4.25, -9);
  grid.scale.set(1.7, 1, 1);
  const gridMaterial = grid.material as THREE.Material;
  gridMaterial.transparent = true;
  gridMaterial.opacity = 0.42;
  gridMaterial.depthWrite = false;
  group.add(grid);
  return (time: number, motion: number, bass: number) => {
    grid.position.z = -9 + ((time * motion * 1.8) % 4);
    grid.position.y = -4.25 - bass * 0.16;
    grid.rotation.y = Math.sin(time * motion * 0.07) * 0.035;
  };
};

const createEnergyGlobe = (group: THREE.Group) => {
  const globe = new THREE.Group();
  group.add(globe);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x96eaff, wireframe: true, transparent: true, opacity: 0.76 })
  );
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x3b8fff, transparent: true, opacity: 0.42 })
  );
  globe.add(core, sphere);

  const ringMaterials = [0x00eaff, 0x9b59ff, 0xff4ca7, 0x55baff].map((color) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  const rings: THREE.Mesh[] = [];
  for (let index = 0; index < 6; index++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15 + (index % 3) * 0.2, 0.018 + (index % 2) * 0.008, 6, 96),
      ringMaterials[index % ringMaterials.length]
    );
    ring.rotation.set(index * 0.59, index * 0.83, index * 0.37);
    ring.userData.phase = index * 1.13;
    globe.add(ring);
    rings.push(ring);
  }

  const arcGeometry = new THREE.BufferGeometry();
  const arcSegments = 8;
  const arcCount = 7;
  const arcPositions = new Float32Array(arcCount * arcSegments * 2 * 3);
  arcGeometry.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3).setUsage(THREE.DynamicDrawUsage));
  const arcs = new THREE.LineSegments(
    arcGeometry,
    new THREE.LineBasicMaterial({ color: 0x91eaff, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  globe.add(arcs);
  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const next = new THREE.Vector3();

  return (time: number, bass: number, treble: number, motion: number) => {
    const beat = 1 + bass * 0.12;
    core.scale.setScalar(beat);
    sphere.rotation.set(time * motion * 0.16, time * motion * 0.23, time * motion * 0.1);
    rings.forEach((ring, index) => {
      const phase = ring.userData.phase as number;
      ring.rotation.x = index * 0.59 + Math.sin(time * motion * 0.23 + phase) * 0.22;
      ring.rotation.y = index * 0.83 + time * motion * (index % 2 ? -0.18 : 0.16);
      ring.scale.setScalar(beat + Math.sin(time * motion * 0.8 + phase) * 0.025);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.35 + bass * 0.35 + treble * 0.2;
    });

    for (let arc = 0; arc < arcCount; arc++) {
      const angle = time * motion * (0.24 + arc * 0.013) + arc * Math.PI * 2 / arcCount;
      start.set(Math.cos(angle) * 0.65, Math.sin(angle) * 0.65, Math.sin(angle * 1.7) * 0.4);
      end.set(Math.cos(angle + 0.7) * 1.42, Math.sin(angle + 0.7) * 1.42, Math.cos(angle * 1.4) * 0.5);
      previous.copy(start);
      for (let segment = 0; segment < arcSegments; segment++) {
        const fraction = (segment + 1) / arcSegments;
        next.lerpVectors(start, end, fraction);
        next.x += Math.sin(time * 14 + arc * 7 + segment * 5) * (0.07 + treble * 0.12);
        next.y += Math.cos(time * 12 + arc * 4 + segment * 6) * (0.07 + treble * 0.12);
        const offset = (arc * arcSegments + segment) * 6;
        arcPositions[offset] = previous.x;
        arcPositions[offset + 1] = previous.y;
        arcPositions[offset + 2] = previous.z;
        arcPositions[offset + 3] = next.x;
        arcPositions[offset + 4] = next.y;
        arcPositions[offset + 5] = next.z;
        previous.copy(next);
      }
    }
    arcGeometry.attributes.position.needsUpdate = true;
    (arcs.material as THREE.LineBasicMaterial).opacity = 0.45 + bass * 0.4 + treble * 0.25;
  };
};

const createPreset = (
  id: ThreeDBackgroundPreset,
  perspectiveScene: THREE.Scene,
  fullscreenScene: THREE.Scene
): ThreeBackgroundPreset => {
  const uniforms = createUniforms();
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: fragmentShaders[id],
    depthWrite: false,
    depthTest: false,
    toneMapped: false
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  plane.frustumCulled = false;
  fullscreenScene.add(plane);

  const spatial = new THREE.Group();
  perspectiveScene.add(spatial);
  const smokeLayers = createSmokeLayers(spatial);
  const chromeStructures: THREE.Mesh[] = [];
  const chromeLights: THREE.PointLight[] = [];
  let updateNeonGrid = (_time: number, _motion: number, _bass: number) => {};
  let updateEnergyGlobe = (_time: number, _bass: number, _treble: number, _motion: number) => {};
  let updateDust = (_time: number, _bass: number, _treble: number, _density: number, _motion: number) => {};

  if (id === 'neon_void') {
    updateNeonGrid = createNeonGrid(spatial);
    updateDust = makeDust(spatial, 420);
  } else if (id === 'cyber_grid') {
    addPillars(spatial);
    updateDust = makeDust(spatial, 200);
  } else if (id === 'cosmic_nebula') {
    updateDust = makeDust(spatial, 560);
  } else if (id === 'energy_ring') {
    addEnergyTunnel(spatial);
    updateEnergyGlobe = createEnergyGlobe(spatial);
    updateDust = makeDust(spatial, 350);
  } else if (id === 'chrome_studio') {
    const chromeMaterial = new THREE.MeshStandardMaterial({
      color: 0xbac5d8,
      metalness: 0.92,
      roughness: 0.17,
      envMapIntensity: 0.75
    });
    for (let index = 0; index < 5; index++) {
      const structure = new THREE.Mesh(
        new THREE.TorusGeometry(2.1 + index * 0.52, 0.035 + (index % 2) * 0.018, 8, 96),
        chromeMaterial
      );
      structure.position.set(index % 2 === 0 ? -3.7 : 3.7, 0.15, -2.5 - index * 1.5);
      structure.rotation.set(0.2 + index * 0.17, index * 0.24, index % 2 ? 0.4 : -0.24);
      structure.userData.phase = index * 1.17;
      spatial.add(structure);
      chromeStructures.push(structure);
    }
    [0x9ccfff, 0xffd8f0, 0x74e9ff].forEach((color, index) => {
      const light = new THREE.PointLight(color, 28, 15);
      light.position.set(-5 + index * 5, 1.8 - index * 1.2, 1.5 - index * 2);
      spatial.add(light);
      chromeLights.push(light);
    });
    updateDust = makeDust(spatial, 100);
  } else {
    updateDust = makeDust(spatial, 300);
  }

  return {
    id,
    plane,
    spatial,
    uniforms,
    updatePalette: (palette) => {
      smokeLayers.setColor(COLOR_PALETTES[palette].smoke);
    },
    update: (time, audioInfo, layer) => {
      const density = Math.max(0, Math.min(1.5, layer.threeDBackgroundParticleDensity ?? 0.65));
      const motion = Math.max(0, Math.min(2, layer.threeDBackgroundMotion ?? 0.55));
      const sensitivity = Math.max(0.1, Math.min(2, layer.threeDBackgroundSensitivity ?? 1));
      const bass = Math.min(1, getBandEnergy(audioInfo.freqData, 0, 0.08) * sensitivity);
      const mid = Math.min(1, getBandEnergy(audioInfo.freqData, 0.08, 0.35) * sensitivity);
      const treble = Math.min(1, getBandEnergy(audioInfo.freqData, 0.35, 0.92) * sensitivity);
      const smokeCount = Math.max(1, Math.min(3, Math.round(layer.threeDBackgroundSmokeLayers ?? 2)));

      uniforms.uTime.value = time * (0.25 + motion * 1.2);
      uniforms.uBass.value = bass;
      uniforms.uMid.value = mid;
      uniforms.uTreble.value = treble;
      uniforms.uEnergy.value = Math.min(1, bass * 0.6 + mid * 0.27 + treble * 0.13);
      uniforms.uFlash.value = Math.max(0, Math.min(1, (bass - 0.32) * 2.5));
      uniforms.uBrightness.value = Math.max(0.2, Math.min(1.4, layer.threeDBackgroundBrightness ?? 0.72));
      uniforms.uDensity.value = density;
      uniforms.uMotion.value = motion;
      uniforms.uSensitivity.value = sensitivity;
      uniforms.uContrast.value = Math.max(0.65, Math.min(1.5, layer.threeDBackgroundContrast ?? 1));
      updateDust(time, bass, treble, density, motion);
      smokeLayers.update(time, bass, mid, motion, smokeCount);
      updateNeonGrid(time, motion, bass);
      updateEnergyGlobe(time, bass, treble, motion);

      if (id === 'energy_ring') {
        spatial.children.forEach((child, index) => {
          if (!(child instanceof THREE.Mesh) || child.userData.baseZ === undefined) return;
          const distance = Math.abs(child.userData.baseZ) - 1.2;
          child.position.z = -1.2 - ((distance - time * motion * (0.7 + bass * 0.32)) % 14 + 14) % 14;
          const flash = uniforms.uFlash.value;
          const pulse = 1 + bass * sensitivity * 0.1 + flash * 0.055;
          child.scale.setScalar(pulse);
          child.rotation.z = Math.sin(time * 0.16 + child.userData.phase) * 0.12;
          const mat = child.material as THREE.MeshBasicMaterial;
          mat.opacity = 0.13 + bass * sensitivity * 0.13 + flash * 0.12;
        });
      }
      if (id === 'chrome_studio') {
        const motionAmount = 0.25 + motion;
        const animatedTime = time * motionAmount;
        const bassPulse = bass;
        spatial.rotation.y = Math.sin(animatedTime * 0.48) * (0.1 + motion * 0.2);
        spatial.rotation.x = Math.sin(animatedTime * 0.31) * (0.06 + motion * 0.12);
        spatial.position.y = Math.sin(animatedTime * 0.62) * (0.12 + motion * 0.2) + bassPulse * 0.2;
        chromeStructures.forEach((structure, index) => {
          const phase = structure.userData.phase as number;
          structure.rotation.x = 0.2 + index * 0.17 + Math.sin(animatedTime * (0.4 + index * 0.055) + phase) * (0.12 + motion * 0.22);
          structure.rotation.y = index * 0.24 + Math.cos(animatedTime * 0.34 + phase) * (0.16 + motion * 0.25);
          structure.rotation.z = (index % 2 ? 0.4 : -0.24) + Math.sin(animatedTime * 0.47 + phase) * (0.1 + motion * 0.2);
          const pulse = 1 + bassPulse * (0.16 + (index % 2) * 0.06);
          structure.scale.setScalar(pulse);
        });
        chromeLights.forEach((light, index) => {
          const phase = index * (Math.PI * 2 / chromeLights.length);
          light.position.x = Math.sin(animatedTime * (0.62 + index * 0.08) + phase) * (4.2 + motion * 1.8);
          light.position.y = 1.9 + Math.sin(animatedTime * 0.74 + phase) * 1.8 + bassPulse * 0.7;
          light.position.z = 1.2 - index * 2 + Math.cos(animatedTime * 0.52 + phase) * 2;
          light.intensity = 20 + bassPulse * 30 + mid * 18 + treble * 12;
        });
      }
    }
  };
};

export class ThreeBackgroundPresets {
  private readonly presets = new Map<ThreeDBackgroundPreset, ThreeBackgroundPreset>();
  private readonly fullscreenScene = new THREE.Scene();
  private readonly fullscreenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  private activePreset: ThreeDBackgroundPreset | null = null;
  private rendererWidth = 0;
  private rendererHeight = 0;

  constructor(private readonly perspectiveScene: THREE.Scene) {
    this.fullscreenCamera.position.z = 1;
    THREE_D_BACKGROUND_OPTIONS.forEach(({ value }) => {
      this.presets.set(value, createPreset(value, perspectiveScene, this.fullscreenScene));
    });
  }

  render(
    renderer: THREE.WebGLRenderer,
    perspectiveCamera: THREE.Camera,
    ctx: CanvasRenderingContext2D,
    layer: VisualizerLayerData,
    audioInfo: RenderContext['audioInfo'],
    time: number
  ) {
    const requestedPreset = layer.threeDBackgroundPreset ?? 'cosmic_nebula';
    const selected = this.presets.has(requestedPreset) ? requestedPreset : 'cosmic_nebula';
    const preset = this.presets.get(selected);
    if (!preset) throw new Error(`Three.js 배경 프리셋을 초기화하지 못했습니다: ${selected}`);
    if (this.activePreset !== selected) {
      this.presets.forEach((entry, id) => {
        entry.plane.visible = id === selected;
        entry.spatial.visible = id === selected;
      });
      this.activePreset = selected;
    }

    const width = ctx.canvas.width;
    const height = ctx.canvas.height;
    const quality = layer.threeDBackgroundQuality ?? 'medium';
    const pixelRatio = quality === 'high' ? 1.15 : quality === 'low' ? 0.65 : 0.85;
    const renderWidth = Math.max(1, Math.floor(width * pixelRatio));
    const renderHeight = Math.max(1, Math.floor(height * pixelRatio));
    if (renderWidth !== this.rendererWidth || renderHeight !== this.rendererHeight) {
      renderer.setSize(renderWidth, renderHeight, false);
      this.rendererWidth = renderWidth;
      this.rendererHeight = renderHeight;
    }
    preset.uniforms.uResolution.value.set(width / Math.max(1, height), 1);
    const palette = layer.threeDBackgroundColorPreset ?? 'cinematic';
    preset.updatePalette(COLOR_PALETTES[palette] ? palette : 'cinematic');
    preset.update(time, audioInfo, layer);

    const perspective = perspectiveCamera as THREE.PerspectiveCamera;
    if (perspective.aspect !== width / Math.max(1, height)) {
      perspective.aspect = width / Math.max(1, height);
      perspective.updateProjectionMatrix();
    }
    const cameraMovement = Math.max(0, Math.min(1, layer.threeDBackgroundCameraMotion ?? 0.25));
    const motion = Math.max(0, Math.min(2, layer.threeDBackgroundMotion ?? 0.55));
    const cameraSpeed: Record<ThreeDBackgroundPreset, number> = {
      neon_void: 1.55,
      cyber_grid: 0.85,
      cosmic_nebula: 0.48,
      energy_ring: 1.12,
      chrome_studio: 0.62,
      aurora_dream: 0.34
    };
    const cameraTime = time * (0.3 + motion * 0.9) * cameraSpeed[selected];
    const cameraWave = Math.sin(cameraTime * 0.72);
    const cameraCrossWave = Math.cos(cameraTime * 0.49);
    perspective.position.set(
      cameraWave * cameraMovement * 1.35,
      -3.1 + cameraCrossWave * cameraMovement * 0.75,
      13 - cameraMovement * (0.45 + cameraWave * 0.35) -
        (selected === 'neon_void' ? (time * motion * 0.22) % 4 : 0)
    );
    perspective.lookAt(
      cameraCrossWave * cameraMovement * 0.3,
      cameraWave * cameraMovement * 0.22,
      -1
    );
    preset.uniforms.uCameraOffset.value.set(
      cameraWave * cameraMovement * 0.035,
      cameraCrossWave * cameraMovement * 0.022
    );
    preset.uniforms.uCameraZoom.value = 1 + cameraMovement * (0.012 + cameraWave * 0.008);

    renderer.autoClear = true;
    try {
      renderer.render(this.fullscreenScene, this.fullscreenCamera);
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(this.perspectiveScene, perspectiveCamera);
    } finally {
      renderer.autoClear = true;
    }
    ctx.save();
    ctx.filter = COLOR_PALETTES[palette].filter;
    ctx.drawImage(renderer.domElement, 0, 0, width, height);
    ctx.restore();
  }

  setForegroundMode(active: boolean) {
    if (this.activePreset) {
      this.presets.forEach((preset, id) => {
        preset.plane.visible = !active && id === this.activePreset;
        preset.spatial.visible = !active && id === this.activePreset;
      });
    }
  }

  dispose() {
    this.presets.forEach(({ plane, spatial }) => {
      plane.geometry.dispose();
      (plane.material as THREE.Material).dispose();
      spatial.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Points || object instanceof THREE.Line) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((material) => material.dispose());
        }
      });
      spatial.removeFromParent();
    });
    this.presets.clear();
    this.fullscreenScene.clear();
  }
}
