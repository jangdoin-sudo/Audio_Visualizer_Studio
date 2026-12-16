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

  public freqData = new Uint8Array(512);
  public timeData = new Uint8Array(512);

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

  public async createExportAudioBuffer(): Promise<AudioBuffer> {
    if (this.audioBuffer) {
      return this.applyExportVolume(this.audioBuffer);
    }

    return this.createDemoAudioBuffer();
  }

  public async createExportAudioBufferFromFile(file: File): Promise<AudioBuffer> {
    const audioContext = this.initAudioContext();
    const sourceBuffer = await audioContext.decodeAudioData(await file.arrayBuffer());
    return this.applyExportVolume(sourceBuffer);
  }

  private applyExportVolume(source: AudioBuffer): AudioBuffer {
    const volume = this.gainNode?.gain.value ?? 1;
    const output = this.initAudioContext().createBuffer(
      source.numberOfChannels,
      source.length,
      source.sampleRate
    );
    for (let channel = 0; channel < source.numberOfChannels; channel++) {
      const sourceData = source.getChannelData(channel);
      const outputData = output.getChannelData(channel);
      for (let sample = 0; sample < source.length; sample++) {
        outputData[sample] = sourceData[sample] * volume;
      }
    }
    return output;
  }

  private async createDemoAudioBuffer(): Promise<AudioBuffer> {
    const sampleRate = 44100;
    const duration = 90;
    const frameCount = sampleRate * duration;
    const offlineContext = new OfflineAudioContext(2, frameCount, sampleRate);
    const masterGain = offlineContext.createGain();
    masterGain.gain.value = this.gainNode?.gain.value ?? 0.9;
    masterGain.connect(offlineContext.destination);

    const playTone = (
      frequency: number,
      startTime: number,
      length: number,
      type: OscillatorType,
      peak: number,
      endGain: number,
      endFrequency?: number
    ) => {
      const oscillator = offlineContext.createOscillator();
      const gain = offlineContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, startTime);
      if (endFrequency !== undefined) {
        oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + length);
      }
      gain.gain.setValueAtTime(peak, startTime);
      gain.gain.exponentialRampToValueAtTime(endGain, startTime + length);
      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start(startTime);
      oscillator.stop(startTime + length);
    };

    const noiseLength = Math.floor(sampleRate * 0.15);
    const noiseBuffer = offlineContext.createBuffer(1, noiseLength, sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
      noiseData[i] = Math.random() * 2 - 1;
    }

    const chords = [
      [261.63, 329.63, 392, 493.88],
      [220, 261.63, 329.63, 392],
      [174.61, 220, 261.63, 329.63],
      [196, 246.94, 293.66, 349.23]
    ];
    const interval = 60 / 110 / 4;

    for (let step = 0, startTime = 0; startTime < duration; step++, startTime = step * interval) {
      const beatInBar = step % 16;
      const chord = chords[Math.floor((step % 64) / 16)];

      if (beatInBar === 0 || beatInBar === 8 || beatInBar === 10) {
        playTone(140, startTime, 0.25, 'sine', 1, 0.001, 32);
      }
      if (beatInBar === 4 || beatInBar === 12) {
        const noise = offlineContext.createBufferSource();
        const filter = offlineContext.createBiquadFilter();
        const gain = offlineContext.createGain();
        noise.buffer = noiseBuffer;
        filter.type = 'highpass';
        filter.frequency.value = 1000;
        gain.gain.setValueAtTime(0.4, startTime);
        gain.gain.exponentialRampToValueAtTime(0.01, startTime + 0.15);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(masterGain);
        noise.start(startTime);
      }
      if (beatInBar % 2 === 0) {
        playTone(8000, startTime, 0.04, 'square', 0.08, 0.001);
      }
      if (beatInBar === 0) {
        for (const frequency of chord) {
          const oscillator = offlineContext.createOscillator();
          const gain = offlineContext.createGain();
          oscillator.type = 'triangle';
          oscillator.frequency.setValueAtTime(frequency, startTime);
          gain.gain.setValueAtTime(0, startTime);
          gain.gain.linearRampToValueAtTime(0.09, startTime + 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + 1.8);
          oscillator.connect(gain);
          gain.connect(masterGain);
          oscillator.start(startTime);
          oscillator.stop(startTime + 1.8);
        }
      }
    }

    return offlineContext.startRendering();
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

  public playDemoBeat(onTimeUpdate?: (time: number) => void, onEndedCallback?: () => void) {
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
        this.stopDemoBeat();
        this._currentTime = 0;
        onTimeUpdate?.(0);
        onEndedCallback?.();
        return;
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
    this.pauseAudio();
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

    const source = this.audioCtx.createBufferSource();
    this.audioSource = source;
    source.buffer = this.audioBuffer;
    source.connect(this.gainNode!);

    if (this._currentTime >= this.duration) {
      this._currentTime = 0;
    }
    const startOffset = Math.max(0, Math.min(this._currentTime, this.duration - 0.05));
    this.audioStartTime = this.audioCtx.currentTime - startOffset;
    this.isPlaying = true;

    source.onended = () => {
      if (this.audioSource === source && !this.isDemo && this.isPlaying) {
        const cur = this.getCurrentTime();
        if (cur >= this.duration - 0.2) {
          this._currentTime = 0;
          this.isPlaying = false;
          this.audioSource = null;
          if (onEndedCallback) onEndedCallback();
        }
      }
    };

    source.start(0, startOffset);
  }

  public stopAudio() {
    this.stopDemoBeat();
    this.isPlaying = false;
    this._currentTime = 0;
    if (this.audioSource) {
      this.audioSource.onended = null;
      try {
        this.audioSource.stop();
      } catch { /* ignore */ }
      this.audioSource = null;
    }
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
      this.audioSource = null;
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

}

export const formatTimeDisplay = (sec: number): string => {
  if (!sec || isNaN(sec)) return '00:00';
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(Math.floor(sec % 60)).padStart(2, '0');
  return `${m}:${s}`;
};
