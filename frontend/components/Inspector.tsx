import React, { useState } from 'react';
import { Sliders, Activity, Disc, AlignLeft, Sparkles, FileText } from 'lucide-react';
import { VisualizerLayerData } from '../types';

interface InspectorProps {
  layer: VisualizerLayerData | null;
  onUpdateLayer: (updated: Partial<VisualizerLayerData>) => void;
  onImageFileChange: (file: File) => void;
  onSubFileChange: (file: File) => void;
  onApplyLyricsText: (text: string) => void;
  currentEncoding: string;
  onForcedEncoding: (enc: string | null) => void;
}

export const Inspector: React.FC<InspectorProps> = ({
  layer,
  onUpdateLayer,
  onImageFileChange,
  onSubFileChange,
  onApplyLyricsText,
  currentEncoding,
  onForcedEncoding
}) => {
  const [activeTab, setActiveTab] = useState<'transform' | 'style' | 'subtitles'>('transform');
  const [subText, setSubText] = useState<string>('');

  if (!layer) {
    return (
      <aside className="w-80 bg-dark-800 border-l border-dark-700 p-4 text-center text-slate-500 text-xs flex items-center justify-center">
        선택된 레이어가 없습니다.
      </aside>
    );
  }

  return (
    <aside className="w-80 bg-dark-800 border-l border-dark-700 flex flex-col shrink-0 overflow-y-auto">
      {/* Header */}
      <div className="p-3 border-b border-dark-700 bg-dark-900/60 flex items-center justify-between">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center space-x-1.5">
          <Sliders className="w-4 h-4 text-neon-cyan" />
          <span>속성 인스펙터</span>
        </span>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/30 truncate max-w-[130px]">
          {layer.name}
        </span>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-dark-700 bg-dark-900/40 text-xs">
        <button
          onClick={() => setActiveTab('transform')}
          className={`flex-1 py-2 font-medium text-center transition ${
            activeTab === 'transform' ? 'text-neon-cyan border-b-2 border-neon-cyan' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          좌표/변형
        </button>
        <button
          onClick={() => setActiveTab('style')}
          className={`flex-1 py-2 font-medium text-center transition ${
            activeTab === 'style' ? 'text-neon-cyan border-b-2 border-neon-cyan' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          스타일/효과
        </button>
        <button
          onClick={() => setActiveTab('subtitles')}
          className={`flex-1 py-2 font-medium text-center transition ${
            activeTab === 'subtitles' ? 'text-neon-cyan border-b-2 border-neon-cyan' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          자막(LRC/SRT)
        </button>
      </div>

      {/* TAB 1: Transform & Coordinate Controls */}
      {activeTab === 'transform' && (
        <div className="p-4 space-y-4">
          <div>
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-2">
              2D/3D 위치 및 각도 좌표
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-dark-900 p-2 rounded border border-dark-700">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>X 좌표</span>
                  <span className="font-mono text-neon-cyan">{Math.round(layer.x)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1920"
                  value={layer.x}
                  onChange={(e) => onUpdateLayer({ x: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div className="bg-dark-900 p-2 rounded border border-dark-700">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Y 좌표</span>
                  <span className="font-mono text-neon-cyan">{Math.round(layer.y)}</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1920"
                  value={layer.y}
                  onChange={(e) => onUpdateLayer({ y: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div className="bg-dark-900 p-2 rounded border border-dark-700">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Z 순서 (깊이)</span>
                  <span className="font-mono text-neon-cyan">{layer.z}</span>
                </div>
                <input
                  type="number"
                  min="0"
                  max="50"
                  value={layer.z}
                  onChange={(e) => onUpdateLayer({ z: parseInt(e.target.value, 10) || 0 })}
                  className="w-full bg-dark-800 text-slate-200 text-xs px-2 py-0.5 rounded border border-dark-600 focus:outline-none"
                />
              </div>

              <div className="bg-dark-900 p-2 rounded border border-dark-700">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>회전각</span>
                  <span className="font-mono text-neon-cyan">{Math.round(layer.rotation || 0)}°</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  value={layer.rotation || 0}
                  onChange={(e) => onUpdateLayer({ rotation: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          </div>

          {/* Scale & Opacity */}
          <div className="bg-dark-900 p-3 rounded-lg border border-dark-700 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-slate-300">크기 스케일 (Scale)</span>
              <span className="text-xs font-mono text-neon-cyan">{layer.scaleX.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="3.0"
              step="0.05"
              value={layer.scaleX}
              onChange={(e) => {
                const s = parseFloat(e.target.value);
                onUpdateLayer({ scaleX: s, scaleY: s });
              }}
              className="w-full"
            />

            <div className="flex justify-between items-center pt-2 border-t border-dark-700">
              <span className="text-xs font-semibold text-slate-300">투명도 (Opacity)</span>
              <span className="text-xs font-mono text-neon-cyan">{Math.round(layer.opacity * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={layer.opacity}
              onChange={(e) => onUpdateLayer({ opacity: parseFloat(e.target.value) })}
              className="w-full"
            />
          </div>

          {/* Audio Beat Reactivity */}
          <div className="bg-gradient-to-br from-neon-purple/10 to-neon-cyan/10 p-3 rounded-lg border border-neon-purple/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1.5">
                <Activity className="w-4 h-4 text-neon-cyan animate-pulse" />
                <span className="text-xs font-bold text-slate-200">음악 비트 연동 (Reactivity)</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={layer.reactive}
                  onChange={(e) => onUpdateLayer({ reactive: e.target.checked })}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-dark-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-neon-cyan"></div>
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              오디오 베이스 파형 에너지에 반응하여 스케일 및 발광 효과가 자동으로 펄스됩니다.
            </p>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>반응 강도 (Multiplier)</span>
              <span className="font-mono text-neon-cyan">{layer.reactiveWeight.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min="0"
              max="3"
              step="0.1"
              value={layer.reactiveWeight}
              onChange={(e) => onUpdateLayer({ reactiveWeight: parseFloat(e.target.value) })}
              className="w-full"
            />
          </div>
        </div>
      )}

      {/* TAB 2: Style & Specific Attributes */}
      {activeTab === 'style' && (
        <div className="p-4 space-y-4">
          {/* Album Art specific */}
          {layer.type === 'album_art' && (
            <div className="space-y-3 bg-dark-900 p-3 rounded-lg border border-dark-700">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wide flex items-center space-x-1.5">
                <Disc className="w-4 h-4 text-neon-cyan" />
                <span>앨범 아트 커버 스타일</span>
              </span>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">커버 디자인 테마</label>
                <select
                  value={layer.theme || 'vinyl'}
                  onChange={(e) => onUpdateLayer({ theme: e.target.value })}
                  className="w-full bg-dark-800 text-slate-200 text-xs rounded p-2 border border-dark-600 focus:outline-none focus:border-neon-cyan"
                >
                  <option value="vinyl">회전 바이닐 LP 레코드판 (Spinning Vinyl)</option>
                  <option value="rounded">모던 라운드 카드 (Glass Card)</option>
                  <option value="neon_ring">네온 펄스 링 (Cyber Neon)</option>
                  <option value="square">미니멀 스튜디오 스퀘어 (Clean Square)</option>
                </select>
              </div>

              <div className="pt-2 border-t border-dark-700">
                <label className="text-[11px] text-slate-400 block mb-1.5">앨범 아트 이미지 변경</label>
                <label className="w-full py-2 px-3 rounded bg-dark-800 hover:bg-dark-700 border border-dashed border-dark-600 text-center block text-xs text-neon-cyan cursor-pointer transition">
                  <span>이미지 파일 선택 (PNG/JPG)</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        onImageFileChange(e.target.files[0]);
                      }
                    }}
                  />
                </label>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300 pt-1">
                <span>비트 연동 바이닐 회전</span>
                <input
                  type="checkbox"
                  checked={layer.spin !== false}
                  onChange={(e) => onUpdateLayer({ spin: e.target.checked })}
                  className="rounded bg-dark-800 border-dark-600 text-neon-cyan focus:ring-0"
                />
              </div>
            </div>
          )}

          {/* Spectrum Visualizer specific */}
          {layer.type === 'spectrum' && (
            <div className="space-y-3 bg-dark-900 p-3 rounded-lg border border-dark-700">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wide flex items-center space-x-1.5">
                <Activity className="w-4 h-4 text-neon-purple" />
                <span>오디오 스펙트럼 비주얼라이저</span>
              </span>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">스펙트럼 형태</label>
                <select
                  value={layer.spectrumType || 'circular'}
                  onChange={(e) => onUpdateLayer({ spectrumType: e.target.value as any })}
                  className="w-full bg-dark-800 text-slate-200 text-xs rounded p-2 border border-dark-600 focus:outline-none focus:border-neon-cyan"
                >
                  <option value="bars">이퀄라이저 막대 바 (Equalizer Bars)</option>
                  <option value="circular">원형 방사형 스펙트럼 (Radial Circular)</option>
                  <option value="wave">부드러운 베지어 파형 (Smooth Wave)</option>
                  <option value="mirror">대칭 미러형 바 (Mirrored Bars)</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>스펙트럼 바 개수</span>
                  <span className="font-mono text-neon-cyan">{layer.barCount || 64}</span>
                </div>
                <input
                  type="range"
                  min="16"
                  max="128"
                  step="8"
                  value={layer.barCount || 64}
                  onChange={(e) => onUpdateLayer({ barCount: parseInt(e.target.value, 10) })}
                  className="w-full"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">컬러 그라데이션</label>
                <select
                  value={layer.colorPreset || 'cyan_purple'}
                  onChange={(e) => onUpdateLayer({ colorPreset: e.target.value as any })}
                  className="w-full bg-dark-800 text-slate-200 text-xs rounded p-2 border border-dark-600 focus:outline-none focus:border-neon-cyan"
                >
                  <option value="cyan_purple">네온 사이언 & 퍼플 (MR25 시그니처)</option>
                  <option value="magenta_amber">선셋 마젠타 & 앰버 골드</option>
                  <option value="emerald_cyan">일렉트릭 에메랄드 & 민트</option>
                  <option value="rainbow">다이내믹 레인보우 RGB</option>
                  <option value="pure_white">스튜디오 퓨어 화이트</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>피크 캡(낙하 닷) 표시</span>
                <input
                  type="checkbox"
                  checked={layer.peakCaps !== false}
                  onChange={(e) => onUpdateLayer({ peakCaps: e.target.checked })}
                  className="rounded bg-dark-800 border-dark-600 text-neon-cyan focus:ring-0"
                />
              </div>
            </div>
          )}

          {/* Background Layer specific */}
          {layer.type === 'background' && (
            <div className="space-y-3 bg-dark-900 p-3 rounded-lg border border-dark-700">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wide flex items-center space-x-1.5">
                <Sparkles className="w-4 h-4 text-neon-amber" />
                <span>배경 이펙트 설정</span>
              </span>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">배경 테마 모드</label>
                <select
                  value={layer.bgMode || 'neon_racing'}
                  onChange={(e) => onUpdateLayer({ bgMode: e.target.value as any })}
                  className="w-full bg-dark-800 text-slate-200 text-xs rounded p-2 border border-dark-600 focus:outline-none focus:border-neon-cyan"
                >
                  <option value="neon_racing">네온 레이싱 (Neon Highway Racing)</option>
                  <option value="sunset_beach">선셋 비치 (Sunset Ocean Beach)</option>
                  <option value="snow_white">스노우 화이트 (Holiday Snow & Lights)</option>
                  <option value="grid">사이버 네온 그리드 (Perspective Grid)</option>
                  <option value="particles">비트 반응형 파티클 스타필드 (Particles)</option>
                  <option value="blurred_cover">앨범 아트 반응형 블러 백드롭 (Blurred Cover)</option>
                  <option value="aurora">네온 오로라 펄스 (Aurora Pulse)</option>
                  <option value="solid">미니멀 스튜디오 다크 (Clean Dark)</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>파티클 / 이펙트 속도</span>
                  <span className="font-mono text-neon-cyan">{(layer.speed || 1.0).toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="3.0"
                  step="0.1"
                  value={layer.speed || 1.0}
                  onChange={(e) => onUpdateLayer({ speed: parseFloat(e.target.value) })}
                  className="w-full"
                />
              </div>
            </div>
          )}

          {/* Text Layer specific */}
          {layer.type === 'text' && (
            <div className="space-y-3 bg-dark-900 p-3 rounded-lg border border-dark-700">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wide flex items-center space-x-1.5">
                <AlignLeft className="w-4 h-4 text-neon-cyan" />
                <span>텍스트 레이어 내용 & 폰트</span>
              </span>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">텍스트 내용</label>
                <input
                  type="text"
                  value={layer.text || ''}
                  onChange={(e) => onUpdateLayer({ text: e.target.value })}
                  className="w-full bg-dark-800 text-slate-200 text-xs rounded p-2 border border-dark-600 focus:outline-none focus:border-neon-cyan"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">폰트 서체</label>
                  <select
                    value={layer.fontFamily || 'Montserrat'}
                    onChange={(e) => onUpdateLayer({ fontFamily: e.target.value })}
                    className="w-full bg-dark-800 text-slate-200 text-xs rounded p-1.5 border border-dark-600 focus:outline-none"
                  >
                    <option value="Montserrat">Montserrat (영문)</option>
                    <option value="Orbitron">Orbitron (사이버펑크)</option>
                    <option value="'Noto Sans KR'">Noto Sans KR (한글)</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">글자 크기 (px)</label>
                  <input
                    type="number"
                    min="12"
                    max="140"
                    value={layer.fontSize || 36}
                    onChange={(e) => onUpdateLayer({ fontSize: parseInt(e.target.value, 10) || 24 })}
                    className="w-full bg-dark-800 text-slate-200 text-xs rounded p-1.5 border border-dark-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-400 block mb-1">텍스트 색상 및 글로우</label>
                <div className="flex items-center space-x-2">
                  <input
                    type="color"
                    value={layer.color || '#ffffff'}
                    onChange={(e) => onUpdateLayer({ color: e.target.value })}
                    className="w-8 h-8 rounded bg-dark-800 border border-dark-600 cursor-pointer"
                  />
                  <label className="flex items-center space-x-1.5 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={layer.glow !== false}
                      onChange={(e) => onUpdateLayer({ glow: e.target.checked })}
                      className="rounded bg-dark-800 border-dark-600 text-neon-cyan focus:ring-0"
                    />
                    <span>네온 발광 효과</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Progress Bar specific */}
          {layer.type === 'progress_bar' && (
            <div className="space-y-3 bg-dark-900 p-3 rounded-lg border border-dark-700">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wide block">
                프로그래스바 설정
              </span>
              <div>
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>바 너비 (Width px)</span>
                  <span className="font-mono text-neon-cyan">{layer.width || 800}px</span>
                </div>
                <input
                  type="range"
                  min="200"
                  max="1800"
                  step="20"
                  value={layer.width || 800}
                  onChange={(e) => onUpdateLayer({ width: parseInt(e.target.value, 10) })}
                  className="w-full"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>시간 텍스트 표시</span>
                <input
                  type="checkbox"
                  checked={layer.showTimeText !== false}
                  onChange={(e) => onUpdateLayer({ showTimeText: e.target.checked })}
                  className="rounded bg-dark-800 border-dark-600 text-neon-cyan focus:ring-0"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Subtitles / Lyrics (LRC & SRT) */}
      {activeTab === 'subtitles' && (
        <div className="p-4 space-y-4">
          <div className="bg-dark-900 p-3 rounded-lg border border-dark-700 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase flex items-center space-x-1.5">
                <FileText className="w-4 h-4 text-emerald-400" />
                <span>자막 & 가사 연동</span>
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                LRC / SRT 지원
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              자막 파일을 업로드하면 오디오 재생 시간에 맞추어 실시간으로 싱크되어 캔버스에 표시됩니다.
            </p>

            <label className="w-full py-2 px-3 rounded bg-dark-800 hover:bg-dark-700 border border-dashed border-neon-cyan/50 text-center block text-xs text-neon-cyan cursor-pointer transition">
              <span>자막 파일 업로드 (.lrc / .srt)</span>
              <input
                type="file"
                accept=".lrc,.srt,.txt"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    onSubFileChange(e.target.files[0]);
                  }
                }}
              />
            </label>

            {/* Subtitle Encoding Switcher */}
            <div className="bg-dark-800/80 p-2 rounded border border-dark-600 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 font-medium">한글 텍스트 인코딩:</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-dark-900 text-neon-cyan border border-neon-cyan/30">
                  {currentEncoding}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={() => onForcedEncoding(null)}
                  className="py-1 px-1 rounded bg-neon-cyan/20 text-neon-cyan border border-neon-cyan/40 text-[10px] font-semibold hover:bg-neon-cyan/30 transition text-center"
                >
                  자동 감지
                </button>
                <button
                  type="button"
                  onClick={() => onForcedEncoding('utf-8')}
                  className="py-1 px-1 rounded bg-dark-900 text-slate-300 border border-dark-700 text-[10px] font-medium hover:bg-dark-700 hover:text-white transition text-center"
                >
                  UTF-8
                </button>
                <button
                  type="button"
                  onClick={() => onForcedEncoding('euc-kr')}
                  className="py-1 px-1 rounded bg-dark-900 text-slate-300 border border-dark-700 text-[10px] font-medium hover:bg-dark-700 hover:text-white transition text-center"
                >
                  EUC-KR(CP949)
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] text-slate-400 block mb-1">자막 직접 편집 & 적용</label>
              <textarea
                rows={6}
                value={subText}
                onChange={(e) => setSubText(e.target.value)}
                placeholder="[00:10.00] 첫 번째 가사 라인&#10;[00:18.50] 두 번째 가사 라인"
                className="w-full bg-dark-800 text-slate-200 font-mono text-[11px] p-2 rounded border border-dark-600 focus:outline-none focus:border-neon-cyan"
              />
            </div>

            <button
              onClick={() => onApplyLyricsText(subText)}
              className="w-full py-1.5 rounded bg-neon-cyan/20 hover:bg-neon-cyan/30 text-neon-cyan border border-neon-cyan/40 text-xs font-medium transition"
            >
              가사 데이터 적용하기
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
