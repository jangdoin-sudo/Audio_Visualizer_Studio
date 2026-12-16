import { ThreeDBackgroundPreset } from '../types';

export const THREE_D_BACKGROUND_OPTIONS: Array<{
  value: ThreeDBackgroundPreset;
  label: string;
  swatch: string;
}> = [
  { value: 'cosmic_nebula', label: 'COSMIC NEBULA', swatch: 'radial-gradient(ellipse,#bf3e9a,#342979 48%,#05091b)' },
  { value: 'aurora_dream', label: 'AURORA DREAM', swatch: 'linear-gradient(160deg,#04091b,#08756f,#251a66)' }
];
