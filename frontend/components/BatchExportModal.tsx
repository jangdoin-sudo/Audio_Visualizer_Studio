import React, { useState } from 'react';
import { FileAudio, FileText, FolderOpen, ListPlus, LoaderCircle, Minus, Play, X } from 'lucide-react';
import { ResolutionPresetKey } from '../types';
import { RESOLUTION_OPTIONS } from './Header';
import { tx, useLocale } from '../i18n';

export interface BatchTrack {
  id: string;
  artist: string;
  title: string;
  audioFile: File | null;
  subtitleFile: File | null;
}

export interface BatchExportProgress {
  state: 'idle' | 'rendering' | 'completed' | 'cancelled' | 'error';
  progress: number;
  currentTrack: number;
  totalTracks: number;
  message: string;
}

interface BatchExportModalProps {
  isOpen: boolean;
  resolution: ResolutionPresetKey;
  folderName: string | null;
  progress: BatchExportProgress;
  onChooseFolder: () => void;
  onClose: () => void;
  onStart: (tracks: BatchTrack[]) => void;
  onCancel: () => void;
}

const createTrack = (): BatchTrack => ({
  id: crypto.randomUUID(),
  artist: '',
  title: '',
  audioFile: null,
  subtitleFile: null
});

export const BatchExportModal: React.FC<BatchExportModalProps> = ({
  isOpen,
  resolution,
  folderName,
  progress,
  onChooseFolder,
  onClose,
  onStart,
  onCancel
}) => {
  const locale = useLocale();
  const [tracks, setTracks] = useState<BatchTrack[]>(() => [createTrack()]);
  const isRendering = progress.state === 'rendering';
  const canStart = tracks.length > 0
    && Boolean(folderName)
    && tracks.every((track) => track.artist.trim() && track.title.trim() && track.audioFile);

  const updateTrack = (id: string, update: Partial<BatchTrack>) => {
    setTracks((previous) => previous.map((track) => track.id === id ? { ...track, ...update } : track));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-export-title"
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-red-500/30 bg-dark-800 shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-dark-700 px-5 py-4">
          <h2 id="batch-export-title" className="flex items-center gap-2 text-sm font-bold text-slate-100">
            <ListPlus className="h-4 w-4 text-rose-400" />
            <span>{tx(locale, '앨범 연속작업')}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isRendering}
            className="text-slate-400 transition hover:text-white disabled:opacity-40"
            aria-label={tx(locale, '닫기')}
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dark-700 bg-dark-900 p-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-200">{tx(locale, '저장 폴더')}</p>
              <p className="mt-1 truncate text-[11px] text-slate-400">
                {folderName ?? tx(locale, '저장할 대표 폴더를 선택해주세요.')}
              </p>
            </div>
            <button
              type="button"
              onClick={onChooseFolder}
              disabled={isRendering}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-dark-600 bg-dark-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-dark-600 disabled:opacity-40"
            >
              <FolderOpen className="h-4 w-4 text-rose-300" />
              {tx(locale, '폴더 선택')}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-200">{tx(locale, '곡 목록')}</p>
              <p className="mt-1 text-[11px] text-slate-400">
                {tx(locale, '순서대로 렌더링합니다. 자막은 선택 사항이며 현재 캔버스 디자인을 각 곡에 적용합니다.')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTracks((previous) => [...previous, createTrack()])}
              disabled={isRendering}
              className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition hover:bg-red-500/20 disabled:opacity-40"
            >
              <ListPlus className="h-3.5 w-3.5" />
              {tx(locale, '곡 추가')}
            </button>
          </div>

          <div className="space-y-3">
            {tracks.map((track, index) => (
              <article key={track.id} className="space-y-3 rounded-lg border border-dark-700 bg-dark-900 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-300">TRACK {String(index + 1).padStart(2, '0')}</span>
                  <button
                    type="button"
                    onClick={() => setTracks((previous) => previous.filter((item) => item.id !== track.id))}
                    disabled={isRendering || tracks.length === 1}
                    className="rounded p-1 text-slate-500 transition hover:bg-dark-700 hover:text-red-300 disabled:opacity-30"
                    aria-label={`${index + 1} ${tx(locale, '작업 취소')}`}
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="text-[11px] font-medium text-slate-400">
                    {tx(locale, '아티스트명')}
                    <input
                      type="text"
                      value={track.artist}
                      onChange={(event) => updateTrack(track.id, { artist: event.target.value })}
                      disabled={isRendering}
                      placeholder={tx(locale, '아티스트명')}
                      className="mt-1 w-full rounded border border-dark-600 bg-dark-800 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-rose-400"
                    />
                  </label>
                  <label className="text-[11px] font-medium text-slate-400">
                    {tx(locale, '곡명')}
                    <input
                      type="text"
                      value={track.title}
                      onChange={(event) => updateTrack(track.id, { title: event.target.value })}
                      disabled={isRendering}
                      placeholder={tx(locale, '곡명')}
                      className="mt-1 w-full rounded border border-dark-600 bg-dark-800 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-rose-400"
                    />
                  </label>
                  <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded border border-dark-600 bg-dark-800 px-2.5 py-2 text-[11px] text-slate-300 hover:border-rose-400/60">
                    <FileAudio className="h-4 w-4 shrink-0 text-rose-300" />
                    <span className="truncate">{track.audioFile?.name ?? tx(locale, '오디오 첨부 (필수)')}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      disabled={isRendering}
                      className="hidden"
                      onChange={(event) => updateTrack(track.id, { audioFile: event.target.files?.[0] ?? null })}
                    />
                  </label>
                  <label className="flex min-w-0 cursor-pointer items-center gap-2 rounded border border-dark-600 bg-dark-800 px-2.5 py-2 text-[11px] text-slate-300 hover:border-rose-400/60">
                    <FileText className="h-4 w-4 shrink-0 text-emerald-300" />
                    <span className="truncate">{track.subtitleFile?.name ?? tx(locale, '자막 첨부 (선택)')}</span>
                    <input
                      type="file"
                      accept=".lrc,.srt,.txt"
                      disabled={isRendering}
                      className="hidden"
                      onChange={(event) => updateTrack(track.id, { subtitleFile: event.target.files?.[0] ?? null })}
                    />
                  </label>
                </div>
              </article>
            ))}
          </div>

          <div className="rounded-lg border border-dark-700 bg-dark-900 p-3 text-[11px] text-slate-400">
            {tx(locale, '출력 해상도:')} <span className="text-slate-200">{tx(locale, RESOLUTION_OPTIONS[resolution].label)}</span>
            <span className="ml-2">{tx(locale, '· 현재 캔버스 디자인과 앨범 아트를 공통 적용')}</span>
          </div>

          {progress.state !== 'idle' && (
            <div className="space-y-2 rounded-lg border border-dark-700 bg-dark-900 p-3" aria-live="polite">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="flex min-w-0 items-center gap-2 text-slate-200">
                  {isRendering && <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-rose-300" />}
                  <span className="truncate">{progress.message}</span>
                </span>
                {progress.state === 'rendering' || progress.state === 'completed'
                  ? <span className="shrink-0 font-mono text-rose-300">{progress.progress}%</span>
                  : null}
              </div>
              {(progress.state === 'rendering' || progress.state === 'completed') && (
                <div className="h-2 overflow-hidden rounded-full bg-dark-700">
                  <div className="h-full rounded-full bg-gradient-to-r from-red-500 to-rose-300 transition-[width]" style={{ width: `${progress.progress}%` }} />
                </div>
              )}
              {isRendering && (
                <p className="text-right text-[10px] text-slate-500">
                  곡 {progress.currentTrack} / {progress.totalTracks}
                </p>
              )}
            </div>
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-dark-700 p-4">
          {isRendering ? (
            <button type="button" onClick={onCancel} className="rounded-lg border border-red-500/50 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/10">
              {tx(locale, '작업 취소')}
            </button>
          ) : (
            <button type="button" onClick={onClose} className="rounded-lg border border-dark-600 px-4 py-2 text-xs text-slate-300 hover:bg-dark-700">
              {tx(locale, '닫기')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onStart(tracks)}
            disabled={isRendering || !canStart}
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-red-600 to-rose-500 px-4 py-2 text-xs font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Play className="h-3.5 w-3.5" />
            {tx(locale, isRendering ? '순차 렌더링 중...' : '연속 렌더링 시작')}
          </button>
        </footer>
      </section>
    </div>
  );
};
