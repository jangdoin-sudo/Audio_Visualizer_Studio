import { LyricItem } from '../types';

export class AudioEngineService {
  private audioCtx: AudioContext | null = null;
  public analyser: AnalyserNode | null = null;
  public gainNode: GainNode | null = null;
  public audioStreamDest: MediaStreamAudioDestinationNode | null = null;
  
  private audioBuffer: AudioBuffer | null = null;
  private audioSource: AudioBufferSourceNode | null = null;
  
  public isPlaying: boolean = false;
  public isDemo: boolean = true;
  private _currentTime: number = 0;
  public duration: number = 90;
  private audioStartTime: number = 0;
  private synthTimer: number | null = null;

  public freqData: Uint8Array = new Uint8Array(512);
  public timeData: Uint8Array = new Uint8Array(512);

  // Recording
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  constructor() {
    // AudioContext will be initialized on user gesture
  }

  public initAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioContextClass();

      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.82;

      this.gainNode = this.audioCtx.createGain();
      this.gainNode.gain.value = 0.9;

      this.audioStreamDest = this.audioCtx.createMediaStreamDestination();

      this.gainNode.connect(this.audioCtx.destination);
      this.gainNode.connect(this.audioStreamDest);
      this.gainNode.connect(this.analyser);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  public setVolume(val: number) {
    if (this.gainNode) {
      this.gainNode.gain.value = Math.max(0, Math.min(1, val));
    }
  }

  // --- CURRENT TIME GETTER/SETTER WITH WEB AUDIO SYNC ---
  public getCurrentTime(): number {
    if (this.isDemo) {
      return this._currentTime;
    }
    if (this.isPlaying && this.audioCtx) {
      const elapsed = this.audioCtx.currentTime - this.audioStartTime;
      if (elapsed >= this.duration) {
        return this.duration;
      }
      return Math.max(0, elapsed);
    }
    return this._currentTime;
  }

  public get currentTime(): number {
    return this.getCurrentTime();
  }

  public set currentTime(val: number) {
    this._currentTime = Math.max(0, Math.min(this.duration, val));
    if (!this.isDemo && this.isPlaying && this.audioCtx) {
      this.audioStartTime = this.audioCtx.currentTime - this._currentTime;
    }
  }

  public playDemoBeat(onTimeUpdate?: (time: number) => void) {
    this.initAudioContext();
    this.isDemo = true;
    this.isPlaying = true;
    this._currentTime = 0;
    this.duration = 90;

    let step = 0;
    const bpm = 110;
    const interval = (60 / bpm) / 4; // 16th note (seconds)

    const chords = [
      [261.63, 329.63, 392.00, 493.88], // Cmaj7
      [220.00, 261.63, 329.63, 392.00], // Am7
      [174.61, 220.00, 261.63, 329.63], // Fmaj7
      [196.00, 246.94, 293.66, 349.23]  // G7
    ];

    if (this.synthTimer) {
      clearInterval(this.synthTimer);
    }

    this.synthTimer = window.setInterval(() => {
      if (!this.isPlaying) return;
      this._currentTime += interval;
      if (this._currentTime >= this.duration) {
        this._currentTime = 0;
      }
      if (onTimeUpdate) onTimeUpdate(this._currentTime);

      const beatInBar = step % 16;
      const chordIndex = Math.floor((step % 64) / 16);
      const currentChord = chords[chordIndex];

      // Kick pattern: 0, 8, 10
      if (beatInBar === 0 || beatInBar === 8 || beatInBar === 10) {
        this.triggerSynthKick();
      }
      // Snare on 4, 12
      if (beatInBar === 4 || beatInBar === 12) {
        this.triggerSynthSnare();
      }
      // Hi-hat every 2 steps
      if (beatInBar % 2 === 0) {
        this.triggerSynthHihat();
      }
      // Warm chord pad on 0
      if (beatInBar === 0) {
        this.triggerSynthChord(currentChord);
      }

      step++;
    }, interval * 1000);
  }

  public stopDemoBeat() {
    this.isPlaying = false;
    if (this.synthTimer) {
      clearInterval(this.synthTimer);
      this.synthTimer = null;
    }
  }

  private triggerSynthKick() {
    if (!this.audioCtx || !this.gainNode) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.12);

    gain.gain.setValueAtTime(1.0, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(this.gainNode);

    osc.start(now);
    osc.stop(now + 0.25);
  }

  private triggerSynthSnare() {
    if (!this.audioCtx || !this.gainNode) return;
    const now = this.audioCtx.currentTime;
    const bufferSize = this.audioCtx.sampleRate * 0.15;
    const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.audioCtx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1000;

    const gain = this.audioCtx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.gainNode);

    noise.start(now);
  }

  private triggerSynthHihat() {
    if (!this.audioCtx || !this.gainNode) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(8000, now);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    osc.connect(gain);
    gain.connect(this.gainNode);

    osc.start(now);
    osc.stop(now + 0.04);
  }

  private triggerSynthChord(freqs: number[]) {
    if (!this.audioCtx || !this.gainNode) return;
    const now = this.audioCtx.currentTime;
    for (const f of freqs) {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);

      osc.connect(gain);
      gain.connect(this.gainNode);

      osc.start(now);
      osc.stop(now + 1.8);
    }
  }

  public async decodeAudioFile(file: File): Promise<{ buffer: AudioBuffer; duration: number; name: string }> {
    this.initAudioContext();
    this.stopDemoBeat();
    this.isDemo = false;

    const arrayBuffer = await file.arrayBuffer();
    return new Promise((resolve, reject) => {
      this.audioCtx!.decodeAudioData(
        arrayBuffer,
        (decodedBuffer) => {
          this.audioBuffer = decodedBuffer;
          this.duration = decodedBuffer.duration;
          this._currentTime = 0;
          resolve({
            buffer: decodedBuffer,
            duration: decodedBuffer.duration,
            name: file.name.replace(/\.[^/.]+$/, "")
          });
        },
        (err) => reject(err)
      );
    });
  }

  public playLoadedAudio(onEndedCallback?: () => void) {
    if (!this.audioBuffer || !this.audioCtx) return;
    if (this.audioSource) {
      try {
        this.audioSource.onended = null;
        this.audioSource.stop();
      } catch { /* ignore */ }
    }

    this.audioSource = this.audioCtx.createBufferSource();
    this.audioSource.buffer = this.audioBuffer;
    this.audioSource.connect(this.gainNode!);

    const startOffset = Math.max(0, Math.min(this._currentTime, this.duration - 0.05));
    this.audioStartTime = this.audioCtx.currentTime - startOffset;
    this.isPlaying = true;

    this.audioSource.onended = () => {
      if (!this.isDemo && this.isPlaying) {
        const cur = this.getCurrentTime();
        if (cur >= this.duration - 0.2) {
          this._currentTime = this.duration;
          this.isPlaying = false;
          if (onEndedCallback) onEndedCallback();
        }
      }
    };

    this.audioSource.start(0, startOffset);
  }

  public pauseAudio() {
    if (this.isDemo) {
      this.stopDemoBeat();
    } else if (this.audioSource && this.audioCtx) {
      this._currentTime = this.getCurrentTime();
      try {
        this.audioSource.onended = null;
        this.audioSource.stop();
      } catch { /* ignore */ }
    }
    this.isPlaying = false;
  }

  public seekAudio(targetTime: number, onEndedCallback?: () => void) {
    const clampedTime = Math.max(0, Math.min(this.duration, targetTime));
    this._currentTime = clampedTime;

    if (this.isDemo) {
      // Demo beat resumes from target time modulo duration
      return;
    }

    if (this.isPlaying) {
      this.playLoadedAudio(onEndedCallback);
    }
  }

  public getAudioData() {
    if (this.analyser) {
      this.analyser.getByteFrequencyData(this.freqData);
      this.analyser.getByteTimeDomainData(this.timeData);
    }
    let bassSum = 0;
    for (let i = 0; i < 12; i++) {
      bassSum += this.freqData[i];
    }
    const avgBass = bassSum / 12;
    const bassEnergy = 1.0 + (avgBass / 255) * 0.45;
    return {
      freqData: this.freqData,
      timeData: this.timeData,
      bassEnergy,
      bassPercent: Math.min(100, (avgBass / 255) * 100)
    };
  }

  // --- SUBTITLE DECODING SUPPORT (UTF-8, EUC-KR / CP949) ---
  public static decodeSubtitleBuffer(buffer: ArrayBuffer, forcedEnc: string | null = null): { text: string; encoding: string; lyrics: LyricItem[] } {
    let decodedText = '';
    let detectedEnc = 'UTF-8';

    if (forcedEnc) {
      try {
        const dec = new TextDecoder(forcedEnc);
        decodedText = dec.decode(buffer);
        detectedEnc = forcedEnc.toUpperCase();
      } catch {
        detectedEnc = 'UTF-8';
        decodedText = new TextDecoder('utf-8').decode(buffer);
      }
    } else {
      const bytes = new Uint8Array(buffer);
      // Check UTF-8 BOM
      if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
        decodedText = new TextDecoder('utf-8').decode(buffer);
        detectedEnc = 'UTF-8 (BOM)';
      } else {
        try {
          const utf8Decoder = new TextDecoder('utf-8', { fatal: true });
          decodedText = utf8Decoder.decode(buffer);
          detectedEnc = 'UTF-8';
        } catch {
          // Fallback to Korean Windows CP949 / EUC-KR
          try {
            const eucDecoder = new TextDecoder('euc-kr');
            decodedText = eucDecoder.decode(buffer);
            detectedEnc = 'EUC-KR (CP949)';
          } catch {
            decodedText = new TextDecoder('utf-8').decode(buffer);
            detectedEnc = 'UTF-8';
          }
        }
      }
    }

    if (decodedText.charCodeAt(0) === 0xFEFF) {
      decodedText = decodedText.slice(1);
    }

    const isSrt = decodedText.includes('-->') && !decodedText.match(/\[\d{1,2}:\d{2}/);
    const lyrics = isSrt ? this.parseSRT(decodedText) : this.parseLRC(decodedText);

    return { text: decodedText, encoding: detectedEnc, lyrics };
  }

  public static parseLRC(content: string): LyricItem[] {
    const list: LyricItem[] = [];
    if (!content) return list;
    const lines = content.split(/\r?\n/);
    let offsetMs = 0;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      const offsetMatch = trimmed.match(/^\[offset:\s*([+-]?\d+)\]/i);
      if (offsetMatch) {
        offsetMs = parseInt(offsetMatch[1], 10) || 0;
      }
    }

    const tagRegex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || /^\[[a-zA-Z]{2,10}:/i.test(line)) continue;

      const timestamps: number[] = [];
      let match;
      tagRegex.lastIndex = 0;
      while ((match = tagRegex.exec(line)) !== null) {
        const min = parseInt(match[1], 10);
        const sec = parseInt(match[2], 10);
        let frac = 0;
        if (match[3]) {
          if (match[3].length === 1) frac = parseInt(match[3], 10) / 10;
          else if (match[3].length === 2) frac = parseInt(match[3], 10) / 100;
          else frac = parseInt(match[3], 10) / 1000;
        }
        let timeSec = min * 60 + sec + frac + (offsetMs / 1000);
        if (timeSec < 0) timeSec = 0;
        timestamps.push(timeSec);
      }

      if (timestamps.length > 0) {
        const text = line.replace(tagRegex, '').trim();
        if (text) {
          for (const t of timestamps) {
            list.push({ time: t, text });
          }
        }
      }
    }
    list.sort((a, b) => a.time - b.time);
    return list;
  }

  public static parseSRT(content: string): LyricItem[] {
    const list: LyricItem[] = [];
    const blocks = content.split(/\r?\n\r?\n/);
    for (const block of blocks) {
      const lines = block.trim().split(/\r?\n/);
      if (lines.length >= 2) {
        const timeLine = lines[1].includes('-->') ? lines[1] : (lines[0].includes('-->') ? lines[0] : null);
        if (timeLine) {
          const parts = timeLine.split('-->');
          const tParts = parts[0].trim().split(':');
          if (tParts.length === 3) {
            const h = parseInt(tParts[0], 10);
            const m = parseInt(tParts[1], 10);
            const s = parseFloat(tParts[2].replace(',', '.'));
            const time = h * 3600 + m * 60 + s;
            const text = lines.slice(timeLine === lines[1] ? 2 : 1).join(' ').trim();
            if (text) {
              list.push({ time, text });
            }
          }
        }
      }
    }
    list.sort((a, b) => a.time - b.time);
    return list;
  }

  // --- HARDWARE 60FPS RECORDING ---
  public startRecording(
    canvas: HTMLCanvasElement,
    onFinish: (blob: Blob) => void
  ): boolean {
    this.initAudioContext();
    if (!this.isPlaying) {
      if (this.isDemo) {
        this.playDemoBeat();
      } else {
        this.playLoadedAudio();
      }
    }

    const canvasStream = canvas.captureStream(60);
    if (this.audioStreamDest) {
      const audioTracks = this.audioStreamDest.stream.getAudioTracks();
      if (audioTracks.length > 0) {
        canvasStream.addTrack(audioTracks[0]);
      }
    }

    let mimeType = 'video/webm;codecs=vp9,opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'video/webm;codecs=h264';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = 'video/webm';
      }
    }

    try {
      this.recordedChunks = [];
      this.mediaRecorder = new MediaRecorder(canvasStream, {
        mimeType: mimeType,
        videoBitsPerSecond: 12000000, // 12 Mbps
        audioBitsPerSecond: 320000   // 320 kbps high fidelity
      });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          this.recordedChunks.push(e.data);
        }
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        onFinish(blob);
      };

      this.mediaRecorder.start(500);
      return true;
    } catch (err) {
      console.error('Failed to start recording:', err);
      return false;
    }
  }

  public stopRecording() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }
}

export const formatTimeDisplay = (sec: number): string => {
  if (!sec || isNaN(sec)) return '00:00';
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${m}:${s}`;
};
