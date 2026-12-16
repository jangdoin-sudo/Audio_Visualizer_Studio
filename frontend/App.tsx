// App: Modularized React Controller delegating rendering to VisualRenderer
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header, RESOLUTION_OPTIONS } from './components/Header';
import { LayerSidebar } from './components/LayerSidebar';
import { CanvasStage } from './components/CanvasStage';
import { Inspector } from './components/Inspector';
import { TransportBar } from './components/TransportBar';
import { ThemeModal } from './components/ThemeModal';
import { ExportModal, ExportProgress } from './components/ExportModal';
import { BatchExportModal, BatchExportProgress, BatchTrack } from './components/BatchExportModal';
import { AudioEngineService } from './services/audioEngine';
import { VisualRenderer } from './services/visualRenderer';
import { ExportFileHandle, exportVideoAsMp4 } from './services/videoExporter';
import { ResolutionPresetKey, VisualizerLayerData } from './types';
import { I18nProvider, Locale } from './i18n';

interface BatchOutputDirectory {
  name: string;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    name: string;
    createWritable: () => Promise<{
      write: (chunk: { type: 'write'; data: Uint8Array<ArrayBuffer>; position: number }) => Promise<void>;
      close: () => Promise<void>;
      abort: (reason?: unknown) => Promise<void>;
    }>;
  }>;
}

// Default initial layers
const INITIAL_LAYERS: VisualizerLayerData[] = [
  {
    id: 'layer_bg',
    name: '배경화면',
    type: 'background',
    z: 0,
    x: 960,
    y: 540,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: true,
    reactiveWeight: 1,
    bgMode: 'neon_racing',
    speed: 1.0
  },
  {
    id: 'layer_spectrum',
    name: '원형/바 스펙트럼 파형',
    type: 'spectrum',
    z: 2,
    x: 960,
    y: 470,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: true,
    reactiveWeight: 1,
    spectrumType: 'circular',
    barCount: 64,
    colorPreset: 'cyan_purple',
    peakCaps: true
  },
  {
    id: 'layer_album',
    name: '바이닐 앨범 아트',
    type: 'album_art',
    z: 3,
    x: 960,
    y: 470,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: true,
    reactiveWeight: 1.2,
    theme: 'vinyl',
    spin: true,
    size: 360
  },
  {
    id: 'layer_title',
    name: '곡 명 (Title)',
    type: 'text',
    z: 4,
    x: 960,
    y: 770,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: true,
    reactiveWeight: 0.8,
    text: 'Midnight Resonance (MR Ver.)',
    fontSize: 40,
    fontFamily: 'Montserrat',
    color: '#ffffff',
    glow: true,
    glowColor: '#00f0ff'
  },
  {
    id: 'layer_artist',
    name: '아티스트 / 태그',
    type: 'text',
    z: 5,
    x: 960,
    y: 825,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: false,
    reactiveWeight: 0.5,
    text: 'MR25 STUDIO • 120 BPM • Inst Original',
    fontSize: 20,
    fontFamily: 'Montserrat',
    color: '#94a3b8',
    glow: false
  },
  {
    id: 'layer_subtitles',
    name: '자막 & 가사 (Lyrics)',
    type: 'subtitles',
    z: 6,
    x: 960,
    y: 890,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: false,
    reactiveWeight: 1,
    fontSize: 26,
    showBackground: true,
    highlight: true,
    lyrics: [
      { time: 0, text: '♪ MR25 Official High Quality Instrumental ♪' },
      { time: 6, text: '깊은 밤 울려 퍼지는 선율의 여운' },
      { time: 14, text: '네온 불빛 속에 스며드는 멜로디' },
      { time: 22, text: '리듬을 타고 흘러가는 감성의 파동' },
      { time: 30, text: 'MR25 스튜디오와 함께하는 특별한 순간' },
      { time: 45, text: '♪ [Guitar & Synth Solo Drop] ♪' },
      { time: 60, text: '마지막 순간까지 아름답게 울려 퍼지길' }
    ]
  },
  {
    id: 'layer_progress',
    name: '오디오 프로그래스바',
    type: 'progress_bar',
    z: 7,
    x: 960,
    y: 980,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    visible: true,
    reactive: false,
    reactiveWeight: 1,
    width: 840,
    height: 6,
    showTimeText: true
  },
  {
    id: 'layer_badge',
    name: 'MR25 워터마크',
    type: 'badge',
    z: 8,
    x: 1800,
    y: 60,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 0.9,
    visible: true,
    reactive: false,
    reactiveWeight: 1,
    channelName: 'MR25 STUDIO'
  }
];

const createBatchTrackLayers = (
  sourceLayers: VisualizerLayerData[],
  track: BatchTrack
): VisualizerLayerData[] => {
  let foundTitle = false;
  let foundArtist = false;
  const title = track.title.trim();
  const artist = track.artist.trim();
  const trackLayers = sourceLayers.map((layer) => {
    const isTitle = layer.id === 'layer_title' || layer.name === '곡 명 (Title)';
    const isArtist = layer.id === 'layer_artist' || layer.name === '아티스트 / 태그';
    if (isTitle) foundTitle = true;
    if (isArtist) foundArtist = true;
    return {
      ...layer,
      ...(layer.lyrics ? { lyrics: layer.lyrics.map((lyric) => ({ ...lyric })) } : {}),
      ...(isTitle ? { text: title } : {}),
      ...(isArtist ? { text: artist } : {})
    };
  });

  if (!foundTitle || !foundArtist) {
    const missing = [
      !foundTitle ? '곡명 텍스트 레이어' : '',
      !foundArtist ? '아티스트 텍스트 레이어' : ''
    ].filter(Boolean).join(', ');
    throw new Error(`연속작업에 필요한 ${missing}를 찾을 수 없습니다.`);
  }

  return trackLayers;
};

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<AudioEngineService | null>(null);
  const visualRendererRef = useRef<VisualRenderer>(new VisualRenderer());
  const albumImageRef = useRef<HTMLImageElement | null>(null);
  const cachedSubBufferRef = useRef<ArrayBuffer | null>(null);
  const exportAbortControllerRef = useRef<AbortController | null>(null);
  const batchDirectoryRef = useRef<BatchOutputDirectory | null>(null);
  const webglFallbackNotifiedRef = useRef<boolean>(false);

  // Reactive UI state
  const [layers, setLayers] = useState<VisualizerLayerData[]>(INITIAL_LAYERS);
  const [selectedLayerId, setSelectedLayerId] = useState<string>('layer_album');
  const [resolution, setResolution] = useState<ResolutionPresetKey>('1080p_16x9');
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem('mr25studio.locale');
    return saved === 'en' || saved === 'ja' || saved === 'zh' || saved === 'ko' ? saved : 'ko';
  });
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(90);
  const [trackTitle, setTrackTitle] = useState<string>('MR25 - Midnight Resonance');
  const [volume, setVolume] = useState<number>(0.9);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [isBatchExportModalOpen, setIsBatchExportModalOpen] = useState<boolean>(false);
  const [batchFolderName, setBatchFolderName] = useState<string | null>(null);
  const [batchExportProgress, setBatchExportProgress] = useState<BatchExportProgress>({
    state: 'idle',
    progress: 0,
    currentTrack: 0,
    totalTracks: 0,
    message: ''
  });
  const [exportProgress, setExportProgress] = useState<ExportProgress>({
    state: 'idle',
    progress: 0,
    message: ''
  });
  const [subEncoding, setSubEncoding] = useState<string>('UTF-8');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  useEffect(() => {
    localStorage.setItem('mr25studio.locale', locale);
    document.documentElement.lang = locale;
  }, [locale]);

  // Initialize AudioEngine & default image
  useEffect(() => {
    audioEngineRef.current = new AudioEngineService();
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = 'https://picsum.photos/800/800?blur=1';
    img.onload = () => {
      albumImageRef.current = img;
    };
  }, []);

  // High-performance 60fps Loop using external VisualRenderer
  useEffect(() => {
    let animId: number;
    let previousFrameTime: number | null = null;
    const loop = (timestamp: number) => {
      const canvas = canvasRef.current;
      const engine = audioEngineRef.current;
      const renderer = visualRendererRef.current;
      const deltaTimeSeconds = previousFrameTime === null
        ? 1 / 60
        : Math.min(0.1, Math.max(0, (timestamp - previousFrameTime) / 1000));
      previousFrameTime = timestamp;

      if (canvas && renderer) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const audioInfo = engine ? engine.getAudioData() : {
            freqData: new Uint8Array(512),
            timeData: new Uint8Array(512),
            bassEnergy: 1.0,
            bassPercent: 0
          };

          renderer.render({
            canvas,
            ctx,
            layers,
            selectedLayerId,
            isPlaying: engine ? engine.isPlaying : isPlaying,
            currentTime: engine ? engine.getCurrentTime() : currentTime,
            animationTimeSeconds: engine?.isPlaying ? engine.getCurrentTime() : timestamp / 1000,
            duration: engine ? engine.duration : duration,
            deltaTimeSeconds,
            audioInfo,
            albumImage: albumImageRef.current,
            onRendererError: (error) => {
              if (webglFallbackNotifiedRef.current) return;
              webglFallbackNotifiedRef.current = true;
              showToast(`Three.js 렌더링을 사용할 수 없어 2D 스펙트럼으로 대체했습니다: ${error.message}`);
            }
          });
        }
      }
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [layers, selectedLayerId, isPlaying, currentTime, duration, showToast]);

  useEffect(() => () => visualRendererRef.current.dispose(), []);

  // Sync Audio Engine clock to React Transport bar (smooth 100ms polling)
  useEffect(() => {
    const timer = setInterval(() => {
      const engine = audioEngineRef.current;
      if (engine) {
        if (engine.isPlaying) {
          const cur = engine.getCurrentTime();
          setCurrentTime(cur);
          setDuration(engine.duration);

          if (!engine.isDemo && cur >= engine.duration) {
            engine.stopAudio();
            setCurrentTime(0);
            setIsPlaying(false);
          }
        } else if (!engine.isDemo && engine.currentTime >= engine.duration) {
          engine.stopAudio();
          setCurrentTime(0);
          setIsPlaying(false);
        }
      }
    }, 100);
    return () => clearInterval(timer);
  }, []);

  // --- CONTROLLER HANDLERS ---
  const handleToggleDemoPlay = () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (engine.isPlaying) {
      engine.pauseAudio();
      setIsPlaying(false);
    } else {
      engine.playDemoBeat(
        (t) => setCurrentTime(t),
        () => {
          setCurrentTime(0);
          setIsPlaying(false);
        }
      );
      setIsPlaying(true);
    }
  };

  const handleToggleMainPlay = () => {
    const engine = audioEngineRef.current;
    if (!engine) return;
    if (engine.isPlaying) {
      engine.pauseAudio();
      setIsPlaying(false);
    } else {
      if (engine.isDemo) {
        engine.playDemoBeat(
          (t) => setCurrentTime(t),
          () => {
            setCurrentTime(0);
            setIsPlaying(false);
          }
        );
      } else {
        engine.playLoadedAudio(() => {
          setIsPlaying(false);
          setCurrentTime(0);
        });
      }
      setIsPlaying(true);
    }
  };

  const handleAudioUpload = async (file: File) => {
    if (!audioEngineRef.current) return;
    audioEngineRef.current.pauseAudio();
    setIsPlaying(false);
    setCurrentTime(0);
    try {
      const { duration: dur, name } = await audioEngineRef.current.decodeAudioFile(file);
      setDuration(dur);
      setCurrentTime(0);
      setTrackTitle(name);

      setLayers((prev) =>
        prev.map((l) => (l.id === 'layer_title' ? { ...l, text: name } : l))
      );

      showToast(`오디오 로드 완료: ${file.name}`);
    } catch {
      showToast('오디오 디코딩 오류 발생');
    }
  };

  const handleSeek = (targetTime: number) => {
    setCurrentTime(targetTime);
    if (audioEngineRef.current) {
      audioEngineRef.current.seekAudio(targetTime, () => {
        setIsPlaying(false);
        setCurrentTime(0);
      });
    }
  };

  const handleImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.src = ev.target?.result as string;
      img.onload = () => {
        albumImageRef.current = img;
        showToast('앨범 아트 이미지가 교체되었습니다.');
      };
    };
    reader.readAsDataURL(file);
  };

  const handleSubFileUpload = async (file: File) => {
    const buf = await file.arrayBuffer();
    cachedSubBufferRef.current = buf;
    const { encoding, lyrics } = AudioEngineService.decodeSubtitleBuffer(buf, null);
    setSubEncoding(encoding);

    setLayers((prev) =>
      prev.map((l) => (l.type === 'subtitles' ? { ...l, lyrics } : l))
    );
    setSelectedLayerId('layer_subtitles');
    showToast(`가사 동기화 [${encoding}]: ${lyrics.length} 라인 적용 완료`);
  };

  const handleForcedEncoding = (enc: string | null) => {
    if (!cachedSubBufferRef.current) {
      showToast('먼저 자막 파일을 업로드해주세요.');
      return;
    }
    const { encoding, lyrics } = AudioEngineService.decodeSubtitleBuffer(
      cachedSubBufferRef.current,
      enc
    );
    setSubEncoding(encoding);
    setLayers((prev) =>
      prev.map((l) => (l.type === 'subtitles' ? { ...l, lyrics } : l))
    );
    setSelectedLayerId('layer_subtitles');
    showToast(`가사 인코딩 변경 [${encoding}]: ${lyrics.length} 라인 적용`);
  };

  const handleApplyLyricsText = (txt: string) => {
    if (!txt.trim()) return;
    const isSrt = txt.includes('-->') && !txt.match(/\[\d{1,2}:\d{2}/);
    const lyrics = isSrt ? AudioEngineService.parseSRT(txt) : AudioEngineService.parseLRC(txt);

    setLayers((prev) =>
      prev.map((l) => (
        l.type === 'subtitles'
          ? { ...l, lyrics }
          : l
      ))
    );
    showToast(`가사 적용 및 미리보기 갱신: ${lyrics.length}개 라인`);
  };

  const handleOpenExport = () => {
    const engine = audioEngineRef.current;
    if (engine?.isPlaying) {
      engine.pauseAudio();
      setIsPlaying(false);
      setCurrentTime(engine.getCurrentTime());
    }
    setExportProgress({ state: 'idle', progress: 0, message: '' });
    setIsExportModalOpen(true);
  };

  const handleOpenBatchExport = () => {
    const engine = audioEngineRef.current;
    if (engine?.isPlaying) {
      engine.pauseAudio();
      setIsPlaying(false);
      setCurrentTime(engine.getCurrentTime());
    }
    setBatchExportProgress({
      state: 'idle',
      progress: 0,
      currentTrack: 0,
      totalTracks: 0,
      message: ''
    });
    setIsBatchExportModalOpen(true);
  };

  const handleChooseBatchFolder = async () => {
    const pickerWindow = window as Window & {
      showDirectoryPicker?: () => Promise<BatchOutputDirectory>;
    };
    if (!pickerWindow.showDirectoryPicker) {
      setBatchExportProgress({
        state: 'error',
        progress: 0,
        currentTrack: 0,
        totalTracks: 0,
        message: '폴더 선택을 지원하지 않습니다. 최신 Chrome 또는 Edge 데스크톱에서 열어주세요.'
      });
      return;
    }
    try {
      const directory = await pickerWindow.showDirectoryPicker();
      batchDirectoryRef.current = directory;
      setBatchFolderName(directory.name);
      setBatchExportProgress({
        state: 'idle',
        progress: 0,
        currentTrack: 0,
        totalTracks: 0,
        message: ''
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setBatchExportProgress({
          state: 'error',
          progress: 0,
          currentTrack: 0,
          totalTracks: 0,
          message: error instanceof Error ? `폴더 선택 실패: ${error.message}` : '폴더를 선택하지 못했습니다.'
        });
      }
    }
  };

  const createBatchOutputFile = async (
    directory: BatchOutputDirectory,
    artist: string,
    title: string
  ): Promise<ExportFileHandle> => {
    const safeSegment = (value: string) => value
      .trim()
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/[. ]+$/g, '')
      .slice(0, 100);
    const baseName = [safeSegment(artist), safeSegment(title)].filter(Boolean).join(' - ') || 'MR25_video';

    for (let suffix = 1; suffix <= 1000; suffix++) {
      const candidate = `${baseName}${suffix === 1 ? '' : ` (${suffix})`}.mp4`;
      try {
        await directory.getFileHandle(candidate);
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'NotFoundError')) throw error;
        const fileHandle = await directory.getFileHandle(candidate, { create: true });
        return {
          name: fileHandle.name,
          createWritable: async () => {
            const writable = await fileHandle.createWritable();
            return {
              write: (chunk) => writable.write(chunk),
              close: () => writable.close(),
              abort: (reason) => writable.abort(reason)
            };
          }
        };
      }
    }
    throw new Error(`중복되지 않는 파일명을 만들 수 없습니다: ${baseName}`);
  };

  const handleStartBatchExport = async (tracks: BatchTrack[]) => {
    const directory = batchDirectoryRef.current;
    const engine = audioEngineRef.current;
    if (!directory) {
      setBatchExportProgress({
        state: 'error',
        progress: 0,
        currentTrack: 0,
        totalTracks: tracks.length,
        message: '먼저 저장 폴더를 선택해주세요.'
      });
      return;
    }
    if (!engine) {
      setBatchExportProgress({
        state: 'error',
        progress: 0,
        currentTrack: 0,
        totalTracks: tracks.length,
        message: '오디오 엔진이 아직 준비되지 않았습니다.'
      });
      return;
    }

    const abortController = new AbortController();
    exportAbortControllerRef.current = abortController;
    const baseLayers = layers.map((layer) => ({
      ...layer,
      ...(layer.lyrics ? { lyrics: layer.lyrics.map((lyric) => ({ ...lyric })) } : {})
    }));
    const batchTracks = tracks.map((track) => ({ ...track }));
    setBatchExportProgress({
      state: 'rendering',
      progress: 0,
      currentTrack: 1,
      totalTracks: batchTracks.length,
      message: '연속 렌더링 작업을 준비합니다.'
    });

    try {
      for (let index = 0; index < batchTracks.length; index++) {
        if (abortController.signal.aborted) throw new DOMException('작업이 취소되었습니다.', 'AbortError');
        const track = batchTracks[index];
        if (!track.audioFile) throw new Error(`${track.title || `곡 ${index + 1}`}의 오디오 파일이 없습니다.`);

        setBatchExportProgress({
          state: 'rendering',
          progress: Math.floor((index / batchTracks.length) * 100),
          currentTrack: index + 1,
          totalTracks: batchTracks.length,
          message: `오디오 준비 중: ${track.artist} - ${track.title}`
        });

        const audioBuffer = await engine.createExportAudioBufferFromFile(track.audioFile);
        if (abortController.signal.aborted) throw new DOMException('작업이 취소되었습니다.', 'AbortError');
        let lyrics: VisualizerLayerData['lyrics'] = [];
        if (track.subtitleFile) {
          const subtitleBuffer = await track.subtitleFile.arrayBuffer();
          lyrics = AudioEngineService.decodeSubtitleBuffer(subtitleBuffer, null).lyrics;
        }
        const trackLayers = createBatchTrackLayers(baseLayers, track).map((layer) =>
          layer.type === 'subtitles' ? { ...layer, lyrics: lyrics.map((lyric) => ({ ...lyric })) } : layer
        );
        const fileHandle = await createBatchOutputFile(directory, track.artist, track.title);

        await exportVideoAsMp4({
          fileHandle,
          fileName: fileHandle.name,
          layers: trackLayers,
          resolution: RESOLUTION_OPTIONS[resolution],
          audioBuffer,
          albumImage: albumImageRef.current,
          signal: abortController.signal,
          onProgress: (trackProgress, message) => {
            const progress = Math.min(
              99,
              Math.floor(((index + trackProgress / 100) / batchTracks.length) * 100)
            );
            setBatchExportProgress({
              state: 'rendering',
              progress,
              currentTrack: index + 1,
              totalTracks: batchTracks.length,
              message: `${track.artist} - ${track.title}: ${message}`
            });
          }
        });
      }
      setBatchExportProgress({
        state: 'completed',
        progress: 100,
        currentTrack: batchTracks.length,
        totalTracks: batchTracks.length,
        message: `${batchTracks.length}곡의 연속 렌더링 및 저장이 완료되었습니다.`
      });
    } catch (error) {
      if (abortController.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        setBatchExportProgress((previous) => ({
          ...previous,
          state: 'cancelled',
          message: '연속 렌더링이 취소되었습니다. 이미 완료된 파일은 저장되어 있습니다.'
        }));
      } else {
        setBatchExportProgress((previous) => ({
          ...previous,
          state: 'error',
          message: `연속 렌더링 실패: ${error instanceof Error ? error.message : '알 수 없는 오류'}`
        }));
      }
    } finally {
      if (exportAbortControllerRef.current === abortController) {
        exportAbortControllerRef.current = null;
      }
    }
  };

  const handleStartExport = async (exportResolution: ResolutionPresetKey, requestedName: string) => {
    const pickerWindow = window as Window & {
      showSaveFilePicker?: (options: {
        suggestedName: string;
        types: Array<{ description: string; accept: Record<string, string[]> }>;
      }) => Promise<ExportFileHandle>;
    };
    if (!pickerWindow.showSaveFilePicker) {
      setExportProgress({
        state: 'error',
        progress: 0,
        message: '파일 저장 대화상자를 사용할 수 없습니다. 최신 Chrome 또는 Edge 데스크톱에서 열어주세요.'
      });
      return;
    }

    const safeBaseName = requestedName
      .trim()
      .replace(/\.mp4$/i, '')
      .replace(/[<>:"/\\|?*]/g, '_') || 'MR25_video';
    const abortController = new AbortController();
    exportAbortControllerRef.current = abortController;
    setExportProgress({ state: 'choosing', progress: 0, message: '저장 위치 선택 대기 중' });

    try {
      const fileHandle = await pickerWindow.showSaveFilePicker({
        suggestedName: `${safeBaseName}.mp4`,
        types: [{ description: 'MP4 Video', accept: { 'video/mp4': ['.mp4'] } }]
      });
      if (abortController.signal.aborted) {
        setExportProgress({ state: 'cancelled', progress: 0, message: '내보내기가 취소되었습니다.' });
        return;
      }
      const engine = audioEngineRef.current;
      if (!engine) {
        throw new Error('오디오 엔진이 아직 준비되지 않았습니다.');
      }

      setExportProgress({
        state: 'rendering',
        progress: 0,
        message: '오디오 트랙 준비 중',
        fileName: fileHandle.name
      });
      const audioBuffer = await engine.createExportAudioBuffer();
      const exportStartedAt = performance.now();
      const exportConfig = RESOLUTION_OPTIONS[exportResolution];
      await exportVideoAsMp4({
        fileHandle,
        fileName: fileHandle.name,
        layers,
        resolution: exportConfig,
        audioBuffer,
        albumImage: albumImageRef.current,
        signal: abortController.signal,
        onProgress: (progress, message) => {
          const elapsedSeconds = (performance.now() - exportStartedAt) / 1000;
          const remainingSeconds = progress > 0 && progress < 96
            ? elapsedSeconds * (100 - progress) / progress
            : undefined;
          setExportProgress({
            state: 'rendering',
            progress,
            message,
            fileName: fileHandle.name,
            remainingSeconds
          });
        }
      });
      setExportProgress({
        state: 'completed',
        progress: 100,
        message: '렌더링 및 저장이 완료되었습니다.',
        fileName: fileHandle.name
      });
    } catch (error) {
      if (abortController.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
        setExportProgress({
          state: 'cancelled',
          progress: 0,
          message: '내보내기가 취소되었습니다.'
        });
        return;
      }
      setExportProgress({
        state: 'error',
        progress: 0,
        message: error instanceof Error ? `내보내기 실패: ${error.message}` : '알 수 없는 오류로 내보내기에 실패했습니다.'
      });
    } finally {
      if (exportAbortControllerRef.current === abortController) {
        exportAbortControllerRef.current = null;
      }
    }
  };

  const handleCancelExport = () => {
    exportAbortControllerRef.current?.abort();
  };

  const handleUpdateLayer = (updated: Partial<VisualizerLayerData>) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayerId ? { ...l, ...updated } : l))
    );
  };

  const handleUpdateLayerPosition = (id: string, x: number, y: number) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, x, y } : l))
    );
  };

  const handleToggleVisibility = (id: string) => {
    setLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l))
    );
  };

  const handleBringForward = () => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayerId ? { ...l, z: l.z + 1 } : l))
    );
  };

  const handleSendBackward = () => {
    if (!selectedLayerId) return;
    setLayers((prev) =>
      prev.map((l) => (l.id === selectedLayerId ? { ...l, z: Math.max(0, l.z - 1) } : l))
    );
  };

  const handleAutoArrangeShorts = () => {
    setResolution('1080p_9x16');
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id === 'layer_album' || l.id === 'layer_spectrum') return { ...l, x: 540, y: 650, scaleX: 0.95, scaleY: 0.95 };
        if (l.id === 'layer_title') return { ...l, x: 540, y: 1180, fontSize: 44 };
        if (l.id === 'layer_artist') return { ...l, x: 540, y: 1250, fontSize: 24 };
        if (l.id === 'layer_subtitles') return { ...l, x: 540, y: 1400, fontSize: 32 };
        if (l.id === 'layer_progress') return { ...l, x: 540, y: 1580, width: 720 };
        if (l.id === 'layer_badge') return { ...l, x: 540, y: 160 };
        return l;
      })
    );
    showToast('유튜브 쇼츠 9:16 레이아웃으로 자동 재배치되었습니다.');
  };

  const handleAutoArrangeLandscape = () => {
    setResolution('1080p_16x9');
    setLayers((prev) =>
      prev.map((l) => {
        if (l.id === 'layer_album' || l.id === 'layer_spectrum') return { ...l, x: 960, y: 470, scaleX: 1.0, scaleY: 1.0 };
        if (l.id === 'layer_title') return { ...l, x: 960, y: 770, fontSize: 40 };
        if (l.id === 'layer_artist') return { ...l, x: 960, y: 825, fontSize: 20 };
        if (l.id === 'layer_subtitles') return { ...l, x: 960, y: 890, fontSize: 26 };
        if (l.id === 'layer_progress') return { ...l, x: 960, y: 980, width: 840 };
        if (l.id === 'layer_badge') return { ...l, x: 1800, y: 60 };
        return l;
      })
    );
    showToast('가로형 16:9 표준 레이아웃으로 자동 재배치되었습니다.');
  };

  const handleApplyPreset = (presetName: string) => {
    setLayers((prev) =>
      prev.map((l) => {
        if (presetName === 'mr25_cyber') {
          if (l.id === 'layer_bg') return { ...l, bgMode: 'neon_racing' };
          if (l.id === 'layer_spectrum') return { ...l, spectrumType: 'circular', colorPreset: 'cyan_purple' };
          if (l.id === 'layer_album') return { ...l, theme: 'vinyl' };
          if (l.id === 'layer_title') return { ...l, color: '#ffffff', glowColor: '#00f0ff' };
        } else if (presetName === 'lofi_chill') {
          if (l.id === 'layer_bg') return { ...l, bgMode: 'particles' };
          if (l.id === 'layer_spectrum') return { ...l, spectrumType: 'wave', colorPreset: 'emerald_cyan' };
          if (l.id === 'layer_album') return { ...l, theme: 'rounded' };
          if (l.id === 'layer_title') return { ...l, color: '#fde68a', glowColor: '#f59e0b' };
        } else if (presetName === 'trap_energy') {
          if (l.id === 'layer_bg') return { ...l, bgMode: 'aurora' };
          if (l.id === 'layer_spectrum') return { ...l, spectrumType: 'bars', colorPreset: 'magenta_amber', peakCaps: true };
          if (l.id === 'layer_album') return { ...l, theme: 'neon_ring' };
        }
        return l;
      })
    );
    if (presetName === 'shorts_viral') {
      handleAutoArrangeShorts();
    }
    showToast(`테마 프리셋 적용 완료: ${presetName}`);
  };

  const handleExportTheme = () => {
    const exportData = {
      name: 'MR25 Theme',
      resolution,
      layers
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MR25_Theme_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
    showToast('테마 설정 파일(.json) 내보내기 성공!');
  };

  const handleImportThemeFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed.layers) {
        setLayers(parsed.layers);
      }
      if (parsed.resolution) {
        setResolution(parsed.resolution);
      }
      showToast('테마 불러오기 및 적용 성공!');
    } catch {
      showToast('테마 파일 파싱 오류');
    }
  };

  return (
    <I18nProvider locale={locale}>
      <div className="h-full flex flex-col overflow-hidden bg-dark-900 text-slate-100">
      {/* Top Header */}
      <Header
        isPlaying={isPlaying}
        onToggleDemoPlay={handleToggleDemoPlay}
        onAudioUpload={handleAudioUpload}
        trackTitle={trackTitle}
        currentTime={currentTime}
        duration={duration}
        resolution={resolution}
        onResolutionChange={(res) => setResolution(res)}
        onOpenExport={handleOpenExport}
        onOpenBatchExport={handleOpenBatchExport}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        locale={locale}
        onLocaleChange={setLocale}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <LayerSidebar
          layers={layers}
          selectedLayerId={selectedLayerId}
          onSelectLayer={(l) => setSelectedLayerId(l.id)}
          onToggleVisibility={handleToggleVisibility}
          onBringForward={handleBringForward}
          onSendBackward={handleSendBackward}
          onResetLayout={() => {
            setLayers(INITIAL_LAYERS);
            showToast('레이아웃이 기본값으로 초기화되었습니다.');
          }}
        />

        {/* Center Stage */}
        <div className="flex-1 flex flex-col overflow-hidden">
          <CanvasStage
            canvasRef={canvasRef}
            resolutionConfig={RESOLUTION_OPTIONS[resolution]}
            layers={layers}
            selectedLayerId={selectedLayerId}
            onSelectLayer={(l) => setSelectedLayerId(l.id)}
            onUpdateLayerPosition={handleUpdateLayerPosition}
            onAutoArrangeShorts={handleAutoArrangeShorts}
            onAutoArrangeLandscape={handleAutoArrangeLandscape}
          />

          {/* Bottom Audio Transport */}
          <TransportBar
            isPlaying={isPlaying}
            onTogglePlay={handleToggleMainPlay}
            currentTime={currentTime}
            duration={duration}
            onSeek={handleSeek}
            volume={volume}
            onVolumeChange={(v) => {
              setVolume(v);
              if (audioEngineRef.current) audioEngineRef.current.setVolume(v);
            }}
          />
          </div>

        {/* Right Inspector */}
        <Inspector
          layer={selectedLayer}
          onUpdateLayer={handleUpdateLayer}
          onImageFileChange={handleImageUpload}
          onSubFileChange={handleSubFileUpload}
          onSelectSubtitleLayer={() => setSelectedLayerId('layer_subtitles')}
          onApplyLyricsText={handleApplyLyricsText}
          currentEncoding={subEncoding}
          onForcedEncoding={handleForcedEncoding}
        />
      </div>

      {/* Theme Modal */}
      <ThemeModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        onApplyPreset={handleApplyPreset}
        onExportTheme={handleExportTheme}
        onImportThemeFile={handleImportThemeFile}
      />

      <ExportModal
        isOpen={isExportModalOpen}
        initialResolution={resolution}
        initialFileName={`MR25_${trackTitle.replace(/[^a-zA-Z0-9가-힣_-]/g, '_')}`}
        progress={exportProgress}
        onClose={() => {
          setIsExportModalOpen(false);
          setExportProgress({ state: 'idle', progress: 0, message: '' });
        }}
        onStartExport={handleStartExport}
        onCancelExport={handleCancelExport}
      />

      <BatchExportModal
        isOpen={isBatchExportModalOpen}
        resolution={resolution}
        folderName={batchFolderName}
        progress={batchExportProgress}
        onChooseFolder={handleChooseBatchFolder}
        onClose={() => setIsBatchExportModalOpen(false)}
        onStart={handleStartBatchExport}
        onCancel={handleCancelExport}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-14 right-6 z-50 pointer-events-none">
          <div className="bg-dark-800/95 border border-neon-cyan/40 text-slate-100 text-xs px-4 py-2.5 rounded-lg shadow-xl shadow-black/50 flex items-center space-x-2 transition-all transform translate-y-0 opacity-100">
            <span className="w-2 h-2 rounded-full bg-neon-cyan"></span>
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
      </div>
    </I18nProvider>
  );
};

export default App;
