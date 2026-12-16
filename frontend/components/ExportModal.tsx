import React, { useEffect, useState } from 'react';
import { Download, LoaderCircle, X } from 'lucide-react';
import { ResolutionPresetKey } from '../types';
import { RESOLUTION_OPTIONS } from './Header';
import { tx, useLocale } from '../i18n';

export interface ExportProgress {
  state: 'idle' | 'choosing' | 'rendering' | 'completed' | 'cancelled' | 'error';
  progress: number;
  message: string;
  fileName?: string;
  remainingSeconds?: number;
}

interface ExportModalProps {
  isOpen: boolean;
  initialResolution: ResolutionPresetKey;
  initialFileName: string;
  progress: ExportProgress;
  onClose: () => void;
  onStartExport: (resolution: ResolutionPresetKey, fileName: string) => void;
  onCancelExport: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  initialResolution,
  initialFileName,
  progress,
  onClose,
  onStartExport,
  onCancelExport
}) => {
  const locale = useLocale();
  const [resolution, setResolution] = useState<ResolutionPresetKey>(initialResolution);
  const [fileName, setFileName] = useState(initialFileName);
  const isBusy = progress.state === 'choosing' || progress.state === 'rendering';
  const canCancel = progress.state === 'choosing'
    || (progress.state === 'rendering' && progress.progress < 96);
  const isFinished = progress.state === 'completed' || progress.state === 'cancelled' || progress.state === 'error';

  const formatRemainingTime = (seconds: number) => {
    const remaining = Math.ceil(seconds);
    if (remaining < 60) return `약 ${remaining}초 남음`;
    const minutes = Math.floor(remaining / 60);
    const rest = remaining % 60;
    return rest === 0 ? `약 ${minutes}분 남음` : `약 ${minutes}분 ${rest}초 남음`;
  };

  useEffect(() => {
    if (isOpen) {
      setResolution(initialResolution);
      setFileName(initialFileName);
    }
  }, [initialFileName, initialResolution, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-dark-700 bg-dark-800 shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-dark-700 px-5 py-4">
          <h2 id="export-modal-title" className="flex items-center space-x-2 text-sm font-bold text-slate-100">
            <Download className="h-4 w-4 text-neon-cyan" />
            <span>{tx(locale, '영상 내보내기')}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="text-slate-400 transition hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={tx(locale, '닫기')}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5 p-5">
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-300">
              {tx(locale, '해상도')}
              <select
                value={resolution}
                onChange={(event) => setResolution(event.target.value as ResolutionPresetKey)}
                disabled={isBusy}
                className="mt-1.5 w-full rounded border border-dark-600 bg-dark-900 p-2 text-sm text-slate-100"
              >
                {Object.entries(RESOLUTION_OPTIONS).map(([key, item]) => (
                  <option key={key} value={key}>{tx(locale, item.label)}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-300">
              {tx(locale, '파일명')}
              <div className="mt-1.5 flex items-center rounded border border-dark-600 bg-dark-900 pr-3">
                <input
                  type="text"
                  value={fileName}
                  onChange={(event) => setFileName(event.target.value)}
                  disabled={isBusy}
                  className="min-w-0 flex-1 bg-transparent p-2 text-sm text-slate-100 outline-none"
                  placeholder="MR25_video"
                />
                <span className="text-xs text-slate-500">.mp4</span>
              </div>
            </label>
          </div>

          <p className="text-[11px] leading-relaxed text-slate-400">
            {tx(locale, '저장 위치는 렌더링 시작 후 파일 저장 대화상자에서 선택합니다. 30fps H.264 + AAC MP4로 전체 오디오 길이를 내보냅니다. 원본 오디오의 채널 수와 샘플레이트를 유지하고, 브라우저가 지원하는 가장 높은 AAC 음질을 우선 사용합니다. 오디오 인코더 호환성 문제가 있으면 낮은 비트레이트로 자동 재시도하며, 영상은 하드웨어 인코더를 우선 사용합니다.')}
          </p>

          {progress.state !== 'idle' && (
            <div className="space-y-2 rounded-lg border border-dark-700 bg-dark-900 p-3" aria-live="polite">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center space-x-2 text-slate-200">
                  {isBusy && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-neon-cyan" />}
                  <span>{progress.message}</span>
                </span>
                {(progress.state === 'rendering' || progress.state === 'completed') && (
                  <span className="font-mono text-neon-cyan">{progress.progress}%</span>
                )}
              </div>
              {(progress.state === 'rendering' || progress.state === 'completed') && (
                <div
                  className="h-2 overflow-hidden rounded-full bg-dark-700"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={progress.progress}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-neon-purple to-neon-cyan transition-[width]"
                    style={{ width: `${progress.progress}%` }}
                  />
                </div>
              )}
              {progress.state === 'rendering' && (
                <p className="text-right text-[11px] text-slate-400">
                  {progress.remainingSeconds !== undefined
                    ? formatRemainingTime(progress.remainingSeconds)
                    : progress.progress >= 96 ? '최종 파일 저장 중...' : '잔여 시간 계산 중...'}
                </p>
              )}
              {progress.fileName && (
                <p className="truncate text-[11px] text-slate-400">저장 파일: {progress.fileName}</p>
              )}
            </div>
          )}

          <div className="flex justify-end space-x-2">
            <button
              type="button"
              onClick={canCancel ? onCancelExport : onClose}
              disabled={isBusy && !canCancel}
              className={`rounded-lg border px-4 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
                isBusy
                  ? 'border-red-500/50 text-red-300 hover:bg-red-500/10'
                  : 'border-dark-600 text-slate-300 hover:bg-dark-700'
              }`}
            >
              {tx(locale, canCancel ? '취소하기' : isFinished ? '닫기' : '취소')}
            </button>
            <button
              type="button"
              onClick={() => onStartExport(resolution, fileName)}
              disabled={isBusy || progress.state === 'completed' || !fileName.trim()}
              className="flex items-center space-x-2 rounded-lg bg-gradient-to-r from-neon-purple to-neon-cyan px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{tx(locale, isBusy ? '내보내는 중...' : '렌더링 시작')}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
