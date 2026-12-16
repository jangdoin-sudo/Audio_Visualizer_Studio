import React from 'react';
import { Palette, Download, Upload, X } from 'lucide-react';
import { tx, useLocale } from '../i18n';

interface ThemeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyPreset: (name: string) => void;
  onExportTheme: () => void;
  onImportThemeFile: (file: File) => void;
}

export const ThemeModal: React.FC<ThemeModalProps> = ({
  isOpen,
  onClose,
  onApplyPreset,
  onExportTheme,
  onImportThemeFile
}) => {
  const locale = useLocale();
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-dark-800 border border-dark-700 rounded-xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-dark-700 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-200 flex items-center space-x-2">
            <Palette className="w-4 h-4 text-neon-amber" />
            <span>{tx(locale, '테마 프리셋 및 파일 저장/불러오기')}</span>
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-2">{tx(locale, 'MR25 기본 테마 프리셋')}</label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                onClick={() => { onApplyPreset('mr25_cyber'); onClose(); }}
                className="p-2.5 rounded-lg bg-dark-900 hover:bg-dark-700 border border-dark-600 hover:border-neon-cyan text-left transition"
              >
                <div className="font-bold text-neon-cyan mb-0.5">{tx(locale, 'MR25 사이버 네온')}</div>
                <div className="text-[10px] text-slate-400">{tx(locale, '바이닐 + 방사형 스펙트럼')}</div>
              </button>

              <button
                onClick={() => { onApplyPreset('lofi_chill'); onClose(); }}
                className="p-2.5 rounded-lg bg-dark-900 hover:bg-dark-700 border border-dark-600 hover:border-neon-purple text-left transition"
              >
                <div className="font-bold text-neon-purple mb-0.5">{tx(locale, '로파이 어쿠스틱 칠')}</div>
                <div className="text-[10px] text-slate-400">{tx(locale, '모던 카드 + 웨이브 파형')}</div>
              </button>

              <button
                onClick={() => { onApplyPreset('trap_energy'); onClose(); }}
                className="p-2.5 rounded-lg bg-dark-900 hover:bg-dark-700 border border-dark-600 hover:border-neon-magenta text-left transition"
              >
                <div className="font-bold text-neon-magenta mb-0.5">{tx(locale, '딥 베이스 트랩/EDM')}</div>
                <div className="text-[10px] text-slate-400">{tx(locale, '파워풀 비트 셰이크 + 바')}</div>
              </button>

              <button
                onClick={() => { onApplyPreset('shorts_viral'); onClose(); }}
                className="p-2.5 rounded-lg bg-dark-900 hover:bg-dark-700 border border-dark-600 hover:border-neon-amber text-left transition"
              >
                <div className="font-bold text-neon-amber mb-0.5">{tx(locale, '유튜브 쇼츠 세로형')}</div>
                <div className="text-[10px] text-slate-400">{tx(locale, '9:16 모바일 최적 레이아웃')}</div>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-dark-700 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">{tx(locale, '현재 스타일 테마 파일로 저장')}</div>
              <div className="text-[11px] text-slate-400">{tx(locale, '모든 좌표, 크기, 색상, 효과를 JSON으로 저장')}</div>
            </div>
            <button
              onClick={onExportTheme}
              className="px-3 py-1.5 rounded-lg bg-neon-cyan/20 hover:bg-neon-cyan/30 text-neon-cyan border border-neon-cyan/40 text-xs font-bold transition flex items-center space-x-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tx(locale, '테마 내보내기 (.json)')}</span>
            </button>
          </div>

          <div className="pt-2 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-200">{tx(locale, '저장된 테마 파일 불러오기')}</div>
              <div className="text-[11px] text-slate-400">{tx(locale, '이전에 저장한 .json 파일 적용')}</div>
            </div>
            <label className="px-3 py-1.5 rounded-lg bg-dark-700 hover:bg-dark-600 text-slate-200 border border-dark-600 text-xs font-bold cursor-pointer transition flex items-center space-x-1">
              <Upload className="w-3.5 h-3.5" />
              <span>{tx(locale, '테마 파일 열기')}</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    onImportThemeFile(e.target.files[0]);
                  }
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};
