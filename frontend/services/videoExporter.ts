import { ResolutionConfig, VisualizerLayerData } from '../types';
import { RenderContext, VisualRenderer } from './visualRenderer';

interface StreamChunk {
  type: 'write';
  data: Uint8Array<ArrayBuffer>;
  position: number;
}

interface ExportWritable {
  write: (chunk: StreamChunk) => Promise<void>;
  close: () => Promise<void>;
  abort: (reason?: unknown) => Promise<void>;
}

export interface ExportFileHandle {
  name: string;
  createWritable: () => Promise<ExportWritable>;
}

export interface VideoExportOptions {
  fileHandle: ExportFileHandle;
  fileName: string;
  layers: VisualizerLayerData[];
  resolution: ResolutionConfig;
  audioBuffer: AudioBuffer;
  albumImage: HTMLImageElement | null;
  signal: AbortSignal;
  onProgress: (progress: number, status: string, remainingSeconds?: number) => void;
}

const FRAME_RATE = 30;
const FFT_SIZE = 1024;
const AAC_BITRATE_CANDIDATES = [320_000, 256_000, 224_000, 192_000, 160_000, 128_000, 96_000];

class AudioEncodingError extends Error {
  constructor(bitrate: number, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(`AAC ${Math.round(bitrate / 1000)} kbps 인코딩 실패: ${detail}`, { cause });
    this.name = 'AudioEncodingError';
  }
}

const getSupportedAacBitrates = async (audioBuffer: AudioBuffer): Promise<number[]> => {
  if (typeof AudioEncoder === 'undefined') {
    throw new Error('이 브라우저는 AAC 오디오 인코딩을 지원하지 않습니다. 최신 Chrome 또는 Edge를 사용해주세요.');
  }

  const codec = audioBuffer.sampleRate <= 24_000
    ? audioBuffer.numberOfChannels >= 2 ? 'mp4a.40.29' : 'mp4a.40.5'
    : 'mp4a.40.2';
  const supportedBitrates: number[] = [];
  let lastError: unknown;

  for (const bitrate of AAC_BITRATE_CANDIDATES) {
    try {
      const support = await AudioEncoder.isConfigSupported({
        codec,
        sampleRate: audioBuffer.sampleRate,
        numberOfChannels: audioBuffer.numberOfChannels,
        bitrate
      });
      if (support.supported) supportedBitrates.push(bitrate);
    } catch (error) {
      lastError = error;
    }
  }

  if (supportedBitrates.length === 0) {
    const detail = lastError instanceof Error ? ` (${lastError.message})` : '';
    throw new Error(
      `현재 브라우저에서 원본 오디오 설정(${audioBuffer.numberOfChannels}채널, ${audioBuffer.sampleRate}Hz)을 사용하는 AAC 인코더를 찾지 못했습니다.${detail}`
    );
  }
  return supportedBitrates;
};

const createAudioAnalyzer = (audioBuffer: AudioBuffer) => {
  const frequencyData = new Uint8Array(FFT_SIZE / 2);
  const timeData = new Uint8Array(FFT_SIZE / 2);
  const real = new Float64Array(FFT_SIZE);
  const imaginary = new Float64Array(FFT_SIZE);
  const windowCoefficients = new Float64Array(FFT_SIZE);
  const bitReversalIndices = new Uint16Array(FFT_SIZE);
  for (let index = 0; index < FFT_SIZE; index++) {
    windowCoefficients[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (FFT_SIZE - 1));
  }
  for (let index = 1, reversed = 0; index < FFT_SIZE; index++) {
    let bit = FFT_SIZE >> 1;
    for (; reversed & bit; bit >>= 1) reversed ^= bit;
    reversed ^= bit;
    bitReversalIndices[index] = reversed;
  }
  const fftStages: Array<{
    size: number;
    halfSize: number;
    twiddleReal: Float64Array;
    twiddleImaginary: Float64Array;
  }> = [];
  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const halfSize = size >> 1;
    const angle = (-2 * Math.PI) / size;
    const twiddleReal = new Float64Array(halfSize);
    const twiddleImaginary = new Float64Array(halfSize);
    for (let index = 0; index < halfSize; index++) {
      twiddleReal[index] = Math.cos(angle * index);
      twiddleImaginary[index] = Math.sin(angle * index);
    }
    fftStages.push({ size, halfSize, twiddleReal, twiddleImaginary });
  }
  const channels = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index)
  );

  return (time: number): RenderContext['audioInfo'] => {
    const start = Math.max(0, Math.min(
      audioBuffer.length - FFT_SIZE,
      Math.floor(time * audioBuffer.sampleRate) - FFT_SIZE / 2
    ));

    for (let i = 0; i < FFT_SIZE; i++) {
      let sample = 0;
      for (const channel of channels) {
        sample += channel[start + i] || 0;
      }
      sample /= channels.length;
      if (i < timeData.length) {
        timeData[i] = Math.max(0, Math.min(255, Math.round(sample * 128 + 128)));
      }
      real[i] = sample * windowCoefficients[i];
      imaginary[i] = 0;
    }

    for (let i = 1; i < FFT_SIZE; i++) {
      const j = bitReversalIndices[i];
      if (i < j) {
        [real[i], real[j]] = [real[j], real[i]];
        [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
      }
    }

    for (const { size, halfSize, twiddleReal, twiddleImaginary } of fftStages) {
      for (let offset = 0; offset < FFT_SIZE; offset += size) {
        for (let index = 0; index < halfSize; index++) {
          const evenIndex = offset + index;
          const oddIndex = evenIndex + halfSize;
          const oddReal = real[oddIndex] * twiddleReal[index] - imaginary[oddIndex] * twiddleImaginary[index];
          const oddImaginary = real[oddIndex] * twiddleImaginary[index] + imaginary[oddIndex] * twiddleReal[index];
          real[oddIndex] = real[evenIndex] - oddReal;
          imaginary[oddIndex] = imaginary[evenIndex] - oddImaginary;
          real[evenIndex] += oddReal;
          imaginary[evenIndex] += oddImaginary;
        }
      }
    }

    let bassTotal = 0;
    for (let bin = 0; bin < frequencyData.length; bin++) {
      const magnitude = (2 * Math.hypot(real[bin], imaginary[bin])) / FFT_SIZE;
      const decibels = 20 * Math.log10(Math.max(magnitude, 1e-5));
      frequencyData[bin] = Math.max(0, Math.min(255, Math.round(((decibels + 100) / 70) * 255)));
      if (bin < 12) bassTotal += frequencyData[bin];
    }

    const bassPercent = Math.min(100, (bassTotal / 12 / 255) * 100);
    return {
      freqData: frequencyData,
      timeData,
      bassEnergy: 1 + (bassPercent / 100) * 0.45,
      bassPercent
    };
  };
};

export const exportVideoAsMp4 = async ({
  fileHandle,
  fileName,
  layers,
  resolution,
  audioBuffer,
  albumImage,
  signal,
  onProgress
}: VideoExportOptions): Promise<void> => {
  const duration = audioBuffer.duration;
  const totalFrames = Math.ceil(duration * FRAME_RATE);
  const frameDuration = 1 / FRAME_RATE;
  const canvas = document.createElement('canvas');
  canvas.width = resolution.width;
  canvas.height = resolution.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('캔버스 렌더링 컨텍스트를 만들 수 없습니다.');

  const attemptExport = async (
    hardwareAcceleration: 'prefer-hardware' | 'prefer-software',
    audioBitrate: number
  ): Promise<void> => {
    const {
      AudioBufferSource,
      CanvasSource,
      Mp4OutputFormat,
      Output,
      Quality,
      StreamTarget
    } = await import('mediabunny');
    const diskWritable = await fileHandle.createWritable();
    let discardOutput = false;
    const writable = new WritableStream<StreamChunk>({
      write: (chunk) => diskWritable.write(chunk),
      close: () => discardOutput || signal.aborted ? diskWritable.abort() : diskWritable.close(),
      abort: (reason) => diskWritable.abort(reason)
    });
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: false }),
      target: new StreamTarget(writable, { chunked: true })
    });
    const videoSource = new CanvasSource(canvas, {
      codec: 'avc',
      quality: new Quality({ bitrate: 8_000_000 }),
      hardwareAcceleration,
      latencyMode: 'quality'
    });
    const audioSource = new AudioBufferSource({
      codec: 'aac',
      quality: new Quality({ bitrate: audioBitrate })
    });
    output.addVideoTrack(videoSource, { frameRate: FRAME_RATE });
    output.addAudioTrack(audioSource);

    let outputClosed = false;
    let cancelPromise: Promise<void> | null = null;
    const cancelOutput = () => {
      if (!cancelPromise) {
        discardOutput = true;
        cancelPromise = output.cancel();
      }
      return cancelPromise;
    };
    const handleAbort = () => {
      void cancelOutput().catch(() => {});
    };
    const renderer = new VisualRenderer();
    try {
      await renderer.prepare(layers);
      if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
      await output.start();
      if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
      signal.addEventListener('abort', handleAbort, { once: true });
      const getAudioInfo = createAudioAnalyzer(audioBuffer);

      const renderFrame = (frame: number) => {
        const time = frame / FRAME_RATE;
        const audioInfo = getAudioInfo(time);
        renderer.render({
          canvas,
          ctx,
          layers,
          selectedLayerId: null,
          isPlaying: true,
          currentTime: time,
          animationTimeSeconds: time,
          duration,
          deltaTimeSeconds: frameDuration,
          audioInfo,
          albumImage
        });
      };

      renderFrame(0);
      try {
        await videoSource.add(0, frameDuration);
      } catch (error) {
        if (signal.aborted) throw error;
        if (hardwareAcceleration === 'prefer-hardware') {
          onProgress(0, '하드웨어 인코더를 사용할 수 없어 소프트웨어 인코더로 전환합니다.');
          signal.removeEventListener('abort', handleAbort);
          await cancelOutput();
          outputClosed = true;
          return attemptExport('prefer-software', audioBitrate);
        }
        throw error;
      }

      const audioEncoding = audioSource.add(audioBuffer);
      void audioEncoding.catch(() => {});
      try {
        await audioEncoding;
      } catch (error) {
        throw new AudioEncodingError(audioBitrate, error);
      }

      for (let frame = 1; frame < totalFrames; frame++) {
        if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
        const time = frame / FRAME_RATE;
        renderFrame(frame);
        await videoSource.add(time, Math.min(frameDuration, duration - time));
        if (frame % 15 === 0 || frame === totalFrames - 1) {
          const progress = Math.min(94, Math.floor(((frame + 1) / totalFrames) * 94));
          onProgress(progress, '전체 타임라인 렌더링 및 인코딩 중');
        }
        if (frame % 15 === 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }

      if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
      onProgress(96, '오디오 트랙 및 MP4 파일 마무리 중');
      await output.finalize();
      outputClosed = true;
      onProgress(100, `${fileName} 저장 완료`);
    } finally {
      signal.removeEventListener('abort', handleAbort);
      renderer.dispose();
      if (!outputClosed) {
        await (cancelPromise ?? cancelOutput());
      }
    }
  };

  if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
  const supportedBitrates = await getSupportedAacBitrates(audioBuffer);
  if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');

  for (let index = 0; index < supportedBitrates.length; index++) {
    if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
    const bitrate = supportedBitrates[index];
    onProgress(0, index === 0
      ? `원본 오디오 설정을 유지하고 AAC ${Math.round(bitrate / 1000)} kbps 인코더를 초기화합니다.`
      : `AAC 인코더 호환성을 위해 ${Math.round(bitrate / 1000)} kbps로 재시도합니다.`);
    try {
      await attemptExport('prefer-hardware', bitrate);
      return;
    } catch (error) {
      if (signal.aborted) throw new DOMException('내보내기가 취소되었습니다.', 'AbortError');
      if (!(error instanceof AudioEncodingError) || index === supportedBitrates.length - 1) {
        throw error;
      }
    }
  }
};
