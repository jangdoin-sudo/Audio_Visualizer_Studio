export type ResolutionPresetKey = '1080p_16x9' | '720p_16x9' | '480p_16x9' | '1080p_9x16' | '720p_9x16';

export interface ResolutionConfig {
  label: string;
  width: number;
  height: number;
  aspect: string;
  category: 'youtube' | 'shorts';
}

export type LayerType = 
  | 'background'
  | 'spectrum'
  | 'album_art'
  | 'text'
  | 'subtitles'
  | 'progress_bar'
  | 'badge';

export interface LyricItem {
  time: number;
  text: string;
}

export type ProgressBarTheme = 'normal' | 'sparkle' | 'aqua' | 'fire' | 'racing' | 'gradient' | 'segmented' | 'pulse';

export type Visualizer3DPreset = 'full' | 'equalizer' | 'particles' | 'energy_rings';
export type Visualizer3DLayout = 'grid' | 'circular';
export type Visualizer3DQuality = 'low' | 'medium' | 'high';
export type ThreeDBackgroundPreset =
  | 'neon_void'
  | 'cyber_grid'
  | 'cosmic_nebula'
  | 'energy_ring'
  | 'chrome_studio'
  | 'aurora_dream';
export type ThreeDBackgroundColorPreset = 'cinematic' | 'arctic' | 'ember' | 'emerald' | 'mono';

export interface VisualizerLayerData {
  id: string;
  name: string;
  type: LayerType;
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  opacity: number;
  visible: boolean;
  locked?: boolean;
  reactive: boolean;
  reactiveWeight: number;

  // Specific properties
  theme?: string; // vinyl, rounded, neon_ring, square
  spin?: boolean;
  rotationSpeed?: number;
  size?: number;
  spectrumType?: 'circular' | 'bars' | 'wave' | 'mirror' | 'segmented' | 'dots' | 'center_mirror' | 'twin' | 'three_d';
  barCount?: number;
  spectrumSensitivity?: number;
  spectrumSmoothing?: number;
  colorPreset?: 'cyan_purple' | 'magenta_amber' | 'emerald_cyan' | 'rainbow' | 'pure_white';
  threeDPreset?: Visualizer3DPreset;
  threeDLayout?: Visualizer3DLayout;
  threeDQuality?: Visualizer3DQuality;
  threeDParticleDensity?: number;
  peakCaps?: boolean;
  bgMode?: 'neon_racing' | 'sunset_beach' | 'snow_white' | 'grid' | 'particles' | 'blurred_cover' | 'aurora' | 'solid' | 'three_d';
  threeDBackgroundPreset?: ThreeDBackgroundPreset;
  threeDBackgroundColorPreset?: ThreeDBackgroundColorPreset;
  threeDBackgroundQuality?: Visualizer3DQuality;
  threeDBackgroundBrightness?: number;
  threeDBackgroundParticleDensity?: number;
  threeDBackgroundSmokeLayers?: number;
  threeDBackgroundMotion?: number;
  threeDBackgroundSensitivity?: number;
  threeDBackgroundCameraMotion?: number;
  threeDBackgroundContrast?: number;
  backgroundBlur?: number;
  speed?: number;
  text?: string;
  fontSize?: number;
  fontFamily?: string;
  color?: string;
  glow?: boolean;
  glowColor?: string;
  align?: CanvasTextAlign;
  width?: number;
  height?: number;
  showTimeText?: boolean;
  progressBarTheme?: ProgressBarTheme;
  lyrics?: LyricItem[];
  subtitleOffsetSeconds?: number;
  showBackground?: boolean;
  highlight?: boolean;
  channelName?: string;
}

export interface EngineState {
  canvasWidth: number;
  canvasHeight: number;
  bassEnergy: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  albumImage: HTMLImageElement | null;
}

export interface AudioFrequencyBundle {
  frequencyData: Uint8Array;
  timeData: Uint8Array;
}
