import React from 'react';
import { Play, Pause, Volume2 } from 'lucide-react';
import { formatTimeDisplay } from '../services/audioEngine';

interface TransportBarProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  currentTime: number;
  duration: number;
  onSeek: (targetTime: number) => void;
  volume: number;
  onVolumeChange: (vol: number) => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  isPlaying,
  onTogglePlay,
  currentTime,
  duration,
  onSeek,
  volume,
  onVolumeChange
}) => {
  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="bg-dark-800 border-t border-dark-700 px-4 py-2 flex items-center space-x-4 z-10 shrink-0">
      <button
        onClick={onTogglePlay}
        className="w-9 h-9 rounded-full bg-neon-cyan hover:bg-cyan-300 text-dark-900 flex items-center justify-center font-bold shadow-lg shadow-neon-cyan/30 transition transform active:scale-95"
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current text-dark-900" />
        ) : (
          <Play className="w-4 h-4 fill-current text-dark-900 ml-0.5" />
        )}
      </button>

      <span className="text-xs font-mono text-slate-300 min-w-[40px]">
        {formatTimeDisplay(currentTime)}
      </span>

      {/* Progress timeline */}
      <div className="flex-1 flex items-center">
        <input
          type="range"
          min="0"
          max="100"
          step="0.1"
          value={progressPercent || 0}
          onChange={(e) => {
            const pct = parseFloat(e.target.value) / 100;
            onSeek(pct * duration);
          }}
          className="w-full cursor-pointer"
        />
      </div>

      <span className="text-xs font-mono text-slate-400 min-w-[40px]">
        {formatTimeDisplay(duration)}
      </span>

      {/* Master Volume */}
      <div className="flex items-center space-x-1.5 pl-3 border-l border-dark-700">
        <Volume2 className="w-4 h-4 text-slate-400" />
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
          className="w-16 cursor-pointer"
        />
      </div>
    </div>
  );
};
