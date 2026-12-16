import React from 'react';
import { Play, Pause, Upload, Settings2, Download, ListVideo, Languages } from 'lucide-react';
import { ResolutionPresetKey, ResolutionConfig } from '../types';
import { formatTimeDisplay } from '../services/audioEngine';
import { Locale, LOCALE_LABELS, t } from '../i18n';

interface HeaderProps {
  isPlaying: boolean;
  onToggleDemoPlay: () => void;
  onAudioUpload: (file: File) => void;
  trackTitle: string;
  currentTime: number;
  duration: number;
  resolution: ResolutionPresetKey;
  onResolutionChange: (key: ResolutionPresetKey) => void;
  onOpenExport: () => void;
  onOpenBatchExport: () => void;
  onOpenThemeModal: () => void;
  locale: Locale;
  onLocaleChange: (locale: Locale) => void;
}

export const RESOLUTION_OPTIONS: Record<ResolutionPresetKey, ResolutionConfig> = {
  '1080p_16x9': { label: '1080P 가로 (1920x1080 - 유튜브)', width: 1920, height: 1080, aspect: '16:9', category: 'youtube' },
  '720p_16x9': { label: '720P 가로 (1280x720)', width: 1280, height: 720, aspect: '16:9', category: 'youtube' },
  '480p_16x9': { label: '480P 가로 (854x480 - 경량)', width: 854, height: 480, aspect: '16:9', category: 'youtube' },
  '1080p_9x16': { label: '1080P 세로 (1080x1920 - 쇼츠/릴스)', width: 1080, height: 1920, aspect: '9:16', category: 'shorts' },
  '720p_9x16': { label: '720P 세로 (720x1280 - 쇼츠)', width: 720, height: 1280, aspect: '9:16', category: 'shorts' }
};

export const Header: React.FC<HeaderProps> = ({
  isPlaying,
  onToggleDemoPlay,
  onAudioUpload,
  trackTitle,
  currentTime,
  duration,
  resolution,
  onResolutionChange,
  onOpenExport,
  onOpenBatchExport,
  onOpenThemeModal,
  locale,
  onLocaleChange
}) => {
  const resolutionLabels: Record<ResolutionPresetKey, string> = {
    '1080p_16x9': t(locale, 'resolution1080'),
    '720p_16x9': t(locale, 'resolution720'),
    '480p_16x9': t(locale, 'resolution480'),
    '1080p_9x16': t(locale, 'resolution1080Short'),
    '720p_9x16': t(locale, 'resolution720Short')
  };

  return (
    <header className="bg-dark-800 border-b border-dark-700 px-4 py-2.5 flex items-center justify-between z-30 shrink-0">
      {/* Brand & App Title */}
      <div className="flex items-center space-x-3">
        <div className="w-9 h-9 rounded-lg bg-gradient-to-tr from-neon-purple to-neon-cyan flex items-center justify-center shadow-lg shadow-neon-cyan/20">
          <span className="font-display font-black text-white text-lg tracking-wider">MR</span>
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="font-bold text-base tracking-wide bg-gradient-to-r from-white via-slate-200 to-neon-cyan bg-clip-text text-transparent">
              {t(locale, 'appTitle')}
            </h1>
            <span className="text-[10px] font-display font-semibold uppercase px-1.5 py-0.5 rounded bg-neon-purple/20 text-neon-purple border border-neon-purple/40">
              MR25 STUDIO
            </span>
          </div>
          <p className="text-[11px] text-slate-400">{t(locale, 'appSubtitle')}</p>
        </div>
      </div>

      {/* Audio Controls & Track Status */}
      <div className="flex items-center space-x-3 bg-dark-900/80 px-3 py-1.5 rounded-xl border border-dark-700">
        <button
          onClick={onToggleDemoPlay}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
            isPlaying ? 'bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30' : 'bg-dark-700 hover:bg-dark-600 text-slate-200'
          }`}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5 text-neon-cyan" /> : <Play className="w-3.5 h-3.5 text-neon-cyan fill-current" />}
          <span>{isPlaying ? t(locale, 'stopDemo') : t(locale, 'playDemo')}</span>
        </button>

        <label className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-neon-purple/20 hover:bg-neon-purple/30 text-neon-purple border border-neon-purple/40 text-xs font-semibold cursor-pointer transition">
          <Upload className="w-3.5 h-3.5" />
          <span>{t(locale, 'uploadAudio')}</span>
          <input
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                onAudioUpload(e.target.files[0]);
              }
            }}
          />
        </label>

        <div className="flex flex-col text-right pl-2 border-l border-dark-700 min-w-[130px]">
          <div className="text-xs font-semibold text-slate-200 truncate max-w-[150px]">
            {trackTitle}
          </div>
          <div className="text-[11px] font-mono text-neon-cyan">
            {formatTimeDisplay(currentTime)} / {formatTimeDisplay(duration)}
          </div>
        </div>
      </div>

      {/* Resolution, Presets, Export */}
      <div className="flex items-center space-x-2">
        <div className="flex items-center space-x-1 bg-dark-900 px-2 py-1 rounded-lg border border-dark-700 text-xs">
          <span className="text-slate-400 text-[11px] font-medium">{t(locale, 'resolution')}</span>
          <select
            value={resolution}
            onChange={(e) => onResolutionChange(e.target.value as ResolutionPresetKey)}
            className="bg-dark-800 text-slate-200 text-xs rounded px-1.5 py-0.5 border border-dark-700 focus:outline-none focus:border-neon-cyan cursor-pointer"
          >
            {Object.entries(RESOLUTION_OPTIONS).map(([key]) => (
              <option key={key} value={key}>{resolutionLabels[key as ResolutionPresetKey]}</option>
            ))}
          </select>
        </div>

        <button
          onClick={onOpenThemeModal}
          className="px-3 py-1.5 rounded-lg bg-dark-700 hover:bg-dark-600 text-xs font-medium text-slate-300 flex items-center space-x-1 border border-dark-600 transition"
        >
          <Settings2 className="w-3.5 h-3.5 text-neon-amber" />
          <span>{t(locale, 'theme')}</span>
        </button>

        <button
          onClick={onOpenExport}
          className="px-4 py-1.5 rounded-lg text-white text-xs font-bold flex items-center space-x-2 shadow-lg transition transform active:scale-95 bg-gradient-to-r from-neon-purple to-neon-cyan hover:brightness-110 shadow-neon-cyan/20"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t(locale, 'export')}</span>
        </button>

        <button
          onClick={onOpenBatchExport}
          className="px-4 py-1.5 rounded-lg text-white text-xs font-bold flex items-center space-x-2 shadow-lg transition transform active:scale-95 bg-gradient-to-r from-red-600 to-rose-500 hover:brightness-110 shadow-red-500/20"
        >
          <ListVideo className="w-3.5 h-3.5" />
          <span>{t(locale, 'batch')}</span>
        </button>

        <label
          title={t(locale, 'language')}
          className="h-[32px] px-2 rounded-lg bg-dark-700 hover:bg-dark-600 text-slate-300 flex items-center space-x-1 border border-dark-600 transition cursor-pointer"
        >
          <Languages className="w-3.5 h-3.5 text-neon-cyan" />
          <select
            aria-label={t(locale, 'language')}
            value={locale}
            onChange={(e) => onLocaleChange(e.target.value as Locale)}
            className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer max-w-[74px]"
          >
            {(Object.keys(LOCALE_LABELS) as Locale[]).map((key) => (
              <option key={key} value={key} className="bg-dark-800">{LOCALE_LABELS[key]}</option>
            ))}
          </select>
        </label>
      </div>
    </header>
  );
};
