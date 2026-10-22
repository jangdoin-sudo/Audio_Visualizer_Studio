// App: Modularized React Controller delegating rendering to VisualRenderer
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Header, RESOLUTION_OPTIONS } from './components/Header';
import { LayerSidebar } from './components/LayerSidebar';
import { CanvasStage } from './components/CanvasStage';
import { Inspector } from './components/Inspector';
import { TransportBar } from './components/TransportBar';
import { ThemeModal } from './components/ThemeModal';
import { AudioEngineService } from './services/audioEngine';
import { VisualRenderer } from './services/visualRenderer';
import { ResolutionPresetKey, VisualizerLayerData } from './types';

// Default initial layers
const INITIAL_LAYERS: VisualizerLayerData[] = [
  {
    id: 'layer_bg',
    name: '사이버 네온 배경',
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

export const App: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<AudioEngineService | null>(null);
  const visualRendererRef = useRef<VisualRenderer>(new VisualRenderer());
  const albumImageRef = useRef<HTMLImageElement | null>(null);
  const cachedSubBufferRef = useRef<ArrayBuffer | null>(null);

  // Reactive UI state
  const [layers, setLayers] = useState<VisualizerLayerData[]>(INITIAL_LAYERS);
  const [selectedLayerId, setSelectedLayerId] = useState<string>('layer_album');
  const [resolution, setResolution] = useState<ResolutionPresetKey>('1080p_16x9');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(90);
  const [trackTitle, setTrackTitle] = useState<string>('MR25 - Midnight Resonance');
  const [volume, setVolume] = useState<number>(0.9);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingTimer, setRecordingTimer] = useState<string>('REC 00:00');
  const [subEncoding, setSubEncoding] = useState<string>('UTF-8');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const selectedLayer = layers.find((l) => l.id === selectedLayerId) || null;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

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
    const loop = () => {
      const canvas = canvasRef.current;
      const engine = audioEngineRef.current;
      const renderer = visualRendererRef.current;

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
            duration: engine ? engine.duration : duration,
            audioInfo,
            albumImage: albumImageRef.current
          });
        }
      }
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [layers, selectedLayerId, isPlaying, currentTime, duration]);

  // Sync Audio Engine clock to React Transport bar (smooth 100ms polling)
  useEffect(() => {
    const timer = setInterval(() => {
      const engine = audioEngineRef.current;
      if (engine && engine.isPlaying) {
        const cur = engine.getCurrentTime();
        setCurrentTime(cur);
        setDuration(engine.duration);

        if (!engine.isDemo && cur >= engine.duration) {
          setIsPlaying(false);
        }
      }
    }, 100);
    return () => clearInterval(timer);
  }, []);

  // --- CONTROLLER HANDLERS ---
  const handleToggleDemoPlay = () => {
    if (!audioEngineRef.current) return;
    if (isPlaying) {
      audioEngineRef.current.pauseAudio();
      setIsPlaying(false);
    } else {
      audioEngineRef.current.playDemoBeat((t) => setCurrentTime(t));
      setIsPlaying(true);
    }
  };

  const handleToggleMainPlay = () => {
    if (!audioEngineRef.current) return;
    if (isPlaying) {
      audioEngineRef.current.pauseAudio();
      setIsPlaying(false);
    } else {
      if (audioEngineRef.current.isDemo) {
        audioEngineRef.current.playDemoBeat((t) => setCurrentTime(t));
      } else {
        audioEngineRef.current.playLoadedAudio(() => {
          setIsPlaying(false);
          setCurrentTime(audioEngineRef.current?.duration || 0);
        });
      }
      setIsPlaying(true);
    }
  };

  const handleAudioUpload = async (file: File) => {
    if (!audioEngineRef.current) return;
    try {
      const { duration: dur, name } = await audioEngineRef.current.decodeAudioFile(file);
      setDuration(dur);
      setCurrentTime(0);
      setTrackTitle(name);

      setLayers((prev) =>
        prev.map((l) => (l.id === 'layer_title' ? { ...l, text: name } : l))
      );

      audioEngineRef.current.playLoadedAudio(() => {
        setIsPlaying(false);
        setCurrentTime(audioEngineRef.current?.duration || 0);
      });
      setIsPlaying(true);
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
        setCurrentTime(audioEngineRef.current?.duration || 0);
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
    showToast(`가사 인코딩 변경 [${encoding}]: ${lyrics.length} 라인 적용`);
  };

  const handleApplyLyricsText = (txt: string) => {
    if (!txt.trim()) return;
    const isSrt = txt.includes('-->') && !txt.match(/\[\d{1,2}:\d{2}/);
    const lyrics = isSrt ? AudioEngineService.parseSRT(txt) : AudioEngineService.parseLRC(txt);

    setLayers((prev) =>
      prev.map((l) => (l.type === 'subtitles' ? { ...l, lyrics } : l))
    );
    showToast(`가사 직접 적용: ${lyrics.length}개 라인`);
  };

  const handleToggleRecord = () => {
    if (!audioEngineRef.current || !canvasRef.current) return;
    if (isRecording) {
      audioEngineRef.current.stopRecording();
      setIsRecording(false);
    } else {
      const started = audioEngineRef.current.startRecording(
        canvasRef.current,
        (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.style.display = 'none';
          a.href = url;
          const nameSafe = trackTitle.replace(/[^a-zA-Z0-9가-힣]/g, '_');
          a.download = `MR25_${nameSafe}_${resolution}.webm`;
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
          }, 100);
          showToast('영상 다운로드가 시작되었습니다!');
        }
      );

      if (started) {
        setIsRecording(true);
        const startMs = Date.now();
        const interval = setInterval(() => {
          if (!audioEngineRef.current) return;
          const elapsed = Math.floor((Date.now() - startMs) / 1000);
          const m = String(Math.floor(elapsed / 60)).padStart(2, '0');
          const s = String(elapsed % 60).padStart(2, '0');
          setRecordingTimer(`REC ${m}:${s}`);
        }, 500);

        showToast('하드웨어 320kbps 스튜디오 녹화 시작');
      }
    }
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
        isRecording={isRecording}
        onToggleRecord={handleToggleRecord}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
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
            isRecording={isRecording}
            recordingTimerText={recordingTimer}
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
  );
};

export default App;
