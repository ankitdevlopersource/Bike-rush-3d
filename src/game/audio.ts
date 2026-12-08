class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;

  private sfxEnabled = true;
  private musicEnabled = true;
  private initialized = false;
  private isRacingActive = false;

  public setSettings(sfx: boolean, music: boolean): void {
    this.sfxEnabled = sfx;
    this.musicEnabled = music;
    if (!sfx && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.nitroGain?.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    if (!music) {
      this.stopMusicLoop();
    } else if (this.isRacingActive && this.initialized) {
      this.startMusicLoop();
    }
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.42;
        this.masterGain.connect(this.ctx.destination);
        this.setupEngineNodes();
        this.setupNitroNodes();
        this.initialized = true;
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private setupEngineNodes(): void {
    if (!this.ctx || !this.masterGain) return;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineFilter.Q.value = 2.4;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 124;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc.start();
    this.engineSubOsc.start();
  }

  private setupNitroNodes(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    this.nitroFilter = this.ctx.createBiquadFilter();
    this.nitroFilter.type = 'bandpass';
    this.nitroFilter.frequency.value = 950;
    this.nitroFilter.Q.value = 1.1;

    this.nitroGain = this.ctx.createGain();
    this.nitroGain.gain.value = 0;

    noise.connect(this.nitroFilter);
    this.nitroFilter.connect(this.nitroGain);
    this.nitroGain.connect(this.masterGain);
    noise.start();
  }

  public setRaceActive(active: boolean): void {
    this.isRacingActive = active;
    if (!active) {
      this.muteContinuous();
      this.stopMusicLoop();
    } else if (this.musicEnabled && this.initialized) {
      this.startMusicLoop();
    }
  }

  public muteContinuous(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, now, 0.04);
    this.nitroGain?.gain.setTargetAtTime(0, now, 0.04);
  }

  public updateEngine(speedRatio: number, isNitro: boolean, isBraking: boolean): void {
    if (!this.ctx || !this.initialized || !this.sfxEnabled || !this.isRacingActive) {
      return;
    }
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.25, speedRatio));
    const baseFreq = 58 + clamped * 165 + (isNitro ? 36 : 0);
    this.engineOsc?.frequency.setTargetAtTime(baseFreq, now, 0.04);
    this.engineSubOsc?.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.04);
    this.engineFilter?.frequency.setTargetAtTime(
      260 + clamped * 1100 + (isNitro ? 650 : 0),
      now,
      0.05
    );
    this.engineGain?.gain.setTargetAtTime(0.06 + clamped * 0.08, now, 0.05);

    const nitroTarget = isNitro ? 0.12 : isBraking && clamped > 0.25 ? 0.045 : 0;
    this.nitroFilter?.frequency.setTargetAtTime(isNitro ? 1200 : 2100, now, 0.05);
    this.nitroGain?.gain.setTargetAtTime(nitroTarget, now, 0.04);
  }

  public playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.18
  ): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playCountdownBeep(isGo: boolean): void {
    this.playTone(isGo ? 880 : 440, isGo ? 0.34 : 0.16, 'triangle', isGo ? 0.24 : 0.18);
  }

  public playCheckpoint(): void {
    this.playTone(587.33, 0.11, 'triangle', 0.14);
    window.setTimeout(() => this.playTone(880, 0.16, 'triangle', 0.15), 70);
  }

  public playCrash(): void {
    if (!this.sfxEnabled) return;
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      window.setTimeout(() => this.playTone(n, 0.24, 'triangle', 0.18), idx * 110);
    });
  }

  public playClick(): void {
    this.playTone(620, 0.06, 'sine', 0.09);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null || !this.musicEnabled) return;
    const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    const leadNotes = [440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25];
    this.musicTimer = window.setInterval(() => {
      if (!this.isRacingActive || !this.musicEnabled || !this.ctx || !this.masterGain) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const step = this.musicStep % bassNotes.length;
      this.musicStep += 1;
      const bass = bassNotes[step];
      this.playTone(bass, 0.16, 'triangle', 0.055);
      const lead = leadNotes[step];
      if (lead > 0) {
        this.playTone(lead, 0.12, 'sine', 0.035);
      }
    }, 210);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
