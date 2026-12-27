const MUTE_KEY = 'heid_monopoly_muted';

class MonopolySound {
  private ctx: AudioContext | null = null;
  private muted = typeof window !== 'undefined' && localStorage.getItem(MUTE_KEY) === 'true';

  private getCtx() {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, String(this.muted));
    return this.muted;
  }

  private tone(freq: number, dur = 0.1, type: OscillatorType = 'sine', vol = 0.12, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {
      // ignore
    }
  }

  dice() {
    this.tone(420, 0.06, 'triangle', 0.1, 0);
    this.tone(540, 0.06, 'triangle', 0.1, 0.06);
    this.tone(680, 0.08, 'triangle', 0.11, 0.12);
  }

  buy() {
    this.tone(523, 0.09, 'sine', 0.13, 0);
    this.tone(784, 0.14, 'sine', 0.14, 0.07);
  }

  pay() {
    this.tone(330, 0.1, 'triangle', 0.12, 0);
    this.tone(240, 0.16, 'triangle', 0.11, 0.08);
  }

  jail() {
    this.tone(200, 0.18, 'sawtooth', 0.11, 0);
    this.tone(150, 0.25, 'sawtooth', 0.11, 0.14);
  }

  bid() {
    this.tone(720, 0.07, 'sine', 0.12, 0);
  }
}

export const monopolySound = new MonopolySound();
