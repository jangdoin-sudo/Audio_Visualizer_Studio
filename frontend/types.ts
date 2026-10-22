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
  size?: number;
  spectrumType?: 'circular' | 'bars' | 'wave' | 'mirror';
  barCount?: number;
  colorPreset?: 'cyan_purple' | 'magenta_amber' | 'emerald_cyan' | 'rainbow' | 'pure_white';
  peakCaps?: boolean;
  bgMode?: 'neon_racing' | 'sunset_beach' | 'snow_white' | 'grid' | 'particles' | 'blurred_cover' | 'aurora' | 'solid';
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
  lyrics?: LyricItem[];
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
