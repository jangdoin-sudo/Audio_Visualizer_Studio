import React, { useRef, useEffect } from 'react';
import { Smartphone, Monitor } from 'lucide-react';
import { VisualizerLayerData, ResolutionConfig } from '../types';

interface CanvasStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  resolutionConfig: ResolutionConfig;
  layers: VisualizerLayerData[];
  selectedLayerId: string;
  onSelectLayer: (layer: VisualizerLayerData) => void;
  onUpdateLayerPosition: (id: string, x: number, y: number) => void;
  onAutoArrangeShorts: () => void;
  onAutoArrangeLandscape: () => void;
  isRecording: boolean;
  recordingTimerText: string;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  canvasRef,
  resolutionConfig,
  layers,
  selectedLayerId,
  onSelectLayer,
  onUpdateLayerPosition,
  onAutoArrangeShorts,
  onAutoArrangeLandscape,
  isRecording,
  recordingTimerText
}) => {
  const isDraggingRef = useRef<boolean>(false);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; elemX: number; elemY: number }>({
    mouseX: 0,
    mouseY: 0,
    elemX: 0,
    elemY: 0
  });

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = resolutionConfig.width / rect.width;
    const scaleY = resolutionConfig.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    // Find topmost hit layer (highest Z)
    const sorted = [...layers].sort((a, b) => b.z - a.z);
    let hit: VisualizerLayerData | null = null;

    for (const l of sorted) {
      if (l.visible && l.type !== 'background') {
        const radius = (l.type === 'spectrum' ? 300 : l.type === 'album_art' ? 200 : 150) * Math.max(l.scaleX, l.scaleY);
        const dx = x - l.x;
        const dy = y - l.y;
        if (dx * dx + dy * dy <= radius * radius) {
          hit = l;
          break;
        }
      }
    }

    if (hit) {
      onSelectLayer(hit);
      isDraggingRef.current = true;
      dragStartRef.current = {
        mouseX: x,
        mouseY: y,
        elemX: hit.x,
        elemY: hit.y
      };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current || !selectedLayerId) return;
    const { x, y } = getCanvasCoords(e);
    const dx = x - dragStartRef.current.mouseX;
    const dy = y - dragStartRef.current.mouseY;

    const newX = Math.round(dragStartRef.current.elemX + dx);
    const newY = Math.round(dragStartRef.current.elemY + dy);
    onUpdateLayerPosition(selectedLayerId, newX, newY);
  };

  const handleMouseUp = () => {
    isDraggingRef.current = false;
  };

  return (
    <main className="flex-1 flex flex-col bg-dark-900 relative overflow-hidden">
      {/* Sub-Bar */}
      <div className="bg-dark-800/80 backdrop-blur px-4 py-1.5 border-b border-dark-700 flex items-center justify-between text-xs text-slate-300 z-10 shrink-0">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-mono font-medium text-slate-200">
              {resolutionConfig.width} × {resolutionConfig.height} ({resolutionConfig.aspect} {resolutionConfig.category.toUpperCase()})
            </span>
          </div>
          <span className="text-dark-600">|</span>
          <span className="text-slate-400 text-[11px]">마우스로 요소를 클릭/드래그하여 자유롭게 이동 및 배치</span>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={onAutoArrangeShorts}
            className="px-2.5 py-1 rounded bg-dark-700 hover:bg-dark-600 text-[11px] font-medium text-slate-200 flex items-center space-x-1 transition"
          >
            <Smartphone className="w-3.5 h-3.5 text-neon-cyan" />
            <span>쇼츠 최적화 배치</span>
          </button>
          <button
            onClick={onAutoArrangeLandscape}
            className="px-2.5 py-1 rounded bg-dark-700 hover:bg-dark-600 text-[11px] font-medium text-slate-200 flex items-center space-x-1 transition"
          >
            <Monitor className="w-3.5 h-3.5 text-neon-purple" />
            <span>가로형 최적화 배치</span>
          </button>
        </div>
      </div>

      {/* Viewport */}
      <div className="flex-1 flex items-center justify-center p-4 relative overflow-hidden bg-[radial-gradient(#1a2238_1px,transparent_1px)] [background-size:16px_16px]">
        <div
          id="canvasWrapper"
          style={{
            aspectRatio: `${resolutionConfig.width} / ${resolutionConfig.height}`,
            maxHeight: resolutionConfig.height > resolutionConfig.width ? '72vh' : '68vh',
            maxWidth: resolutionConfig.height > resolutionConfig.width ? '42vh' : '100%'
          }}
          className="relative shadow-2xl rounded-lg overflow-hidden border border-dark-700 ring-1 ring-white/10 transition-all"
        >
          <canvas
            ref={canvasRef}
            width={resolutionConfig.width}
            height={resolutionConfig.height}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="block w-full h-full bg-black cursor-crosshair"
          />

          {/* Active Recording Overlay Badge */}
          {isRecording && (
            <div className="absolute top-3 right-3 bg-red-600/90 text-white font-mono text-xs px-3 py-1 rounded-full flex items-center space-x-2 shadow-lg animate-pulse pointer-events-none">
              <span className="w-2 h-2 rounded-full bg-white"></span>
              <span>{recordingTimerText}</span>
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
