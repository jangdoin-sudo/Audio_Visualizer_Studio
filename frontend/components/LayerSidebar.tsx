import React from 'react';
import { Layers, Eye, EyeOff, ChevronUp, ChevronDown, RotateCcw } from 'lucide-react';
import { VisualizerLayerData } from '../types';
import { tx, useLocale } from '../i18n';

interface LayerSidebarProps {
  layers: VisualizerLayerData[];
  selectedLayerId: string;
  onSelectLayer: (layer: VisualizerLayerData) => void;
  onToggleVisibility: (id: string) => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onResetLayout: () => void;
}

export const LayerSidebar: React.FC<LayerSidebarProps> = ({
  layers,
  selectedLayerId,
  onSelectLayer,
  onToggleVisibility,
  onBringForward,
  onSendBackward,
  onResetLayout
}) => {
  const locale = useLocale();
  // Sort descending by Z index for top-to-bottom list
  const sortedLayers = [...layers].sort((a, b) => b.z - a.z);

  return (
    <aside className="w-72 bg-dark-800 border-r border-dark-700 flex flex-col shrink-0">
      <div className="p-3 border-b border-dark-700 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-1.5">
          <Layers className="w-4 h-4 text-neon-purple" />
          <span>{tx(locale, '레이어 오브젝트 (OOP)')}</span>
        </span>
        <button
          onClick={onResetLayout}
          className="text-[11px] text-slate-400 hover:text-neon-cyan px-2 py-0.5 rounded hover:bg-dark-700 transition flex items-center space-x-1"
          title={tx(locale, '기본 배치로 리셋')}
        >
          <RotateCcw className="w-3 h-3" />
          <span>{tx(locale, '초기화')}</span>
        </button>
      </div>

      {/* Layer List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {sortedLayers.map((layer) => {
          const isSelected = layer.id === selectedLayerId;
          return (
            <div
              key={layer.id}
              onClick={() => onSelectLayer(layer)}
              className={`p-2 rounded-lg flex items-center justify-between text-xs transition cursor-pointer ${
                isSelected
                  ? 'bg-neon-cyan/20 border border-neon-cyan/50 text-white font-semibold'
                  : 'bg-dark-900/70 hover:bg-dark-700/80 text-slate-300 border border-transparent'
              }`}
            >
              <div className="flex items-center space-x-2 truncate">
                <span className={`w-2 h-2 rounded-full ${layer.visible ? 'bg-neon-cyan' : 'bg-slate-600'}`}></span>
                <span className="truncate">{tx(locale, layer.name)}</span>
              </div>
              <div className="flex items-center space-x-1 shrink-0">
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-dark-800 text-slate-400">
                  Z:{layer.z}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleVisibility(layer.id);
                  }}
                  className="p-1 hover:text-neon-cyan text-slate-400 transition"
                  title={tx(locale, '가시성 토글')}
                >
                  {layer.visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-slate-600" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Layer Action Tools */}
      <div className="p-2.5 border-t border-dark-700 bg-dark-900/50 flex items-center justify-between">
        <div className="flex items-center space-x-1">
          <button
            onClick={onBringForward}
            className="p-1.5 rounded hover:bg-dark-700 text-slate-400 hover:text-white transition"
            title={tx(locale, '위로 올리기 (Z+1)')}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            onClick={onSendBackward}
            className="p-1.5 rounded hover:bg-dark-700 text-slate-400 hover:text-white transition"
            title={tx(locale, '아래로 내리기 (Z-1)')}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
        <div className="text-[11px] text-slate-400">
          {tx(locale, 'Z좌표 깊이 기준 렌더링')}
        </div>
      </div>
    </aside>
  );
};
