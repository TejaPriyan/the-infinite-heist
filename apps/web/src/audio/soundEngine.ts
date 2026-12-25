class SoundEngine {
  private ctx: AudioContext | null = null;
  public masterVolume = 0.7;
  public sfxVolume = 0.8;
  public voiceVolume = 0.9;
  private lastAnnouncementAt = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public playTone(freq: number, durationSec: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(this.masterVolume * this.sfxVolume * 0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
  }

  public playDoorSound(): void {
    this.playTone(140, 0.25, 'triangle');
  }

  public playObjectiveComplete(): void {
    this.playTone(520, 0.15, 'sine');
    setTimeout(() => this.playTone(780, 0.25, 'sine'), 140);
  }

  public playAlertSiren(): void {
    this.playTone(320, 0.35, 'sawtooth');
  }

  public speakWardenAnnouncement(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const now = Date.now();
    if (now - this.lastAnnouncementAt < 3500) return;
    this.lastAnnouncementAt = now;

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.pitch = 0.65;
      utterance.rate = 0.95;
      utterance.volume = Math.min(1, this.masterVolume * this.voiceVolume);
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore synthesis errors on restricted browsers
    }
  }
}

export const soundEngine = new SoundEngine();
