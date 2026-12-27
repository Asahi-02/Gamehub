const MUTE_KEY = 'guesswho_sound_muted';

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === 'true';
  }

  getContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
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

  playTone(freq, duration = 0.12, type = 'sine', volume = 0.14, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // ignore audio errors
    }
  }

  vibrate(pattern) {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // ignore unsupported
      }
    }
  }

  playTick(urgent = false) {
    this.playTone(urgent ? 880 : 620, 0.07, 'triangle', urgent ? 0.16 : 0.09);
    if (urgent) this.vibrate(25);
  }

  playCorrect() {
    this.playTone(523.25, 0.1, 'sine', 0.15, 0);
    this.playTone(659.25, 0.12, 'sine', 0.15, 0.07);
    this.playTone(783.99, 0.18, 'sine', 0.16, 0.14);
    this.vibrate(35);
  }

  playPass() {
    this.playTone(360, 0.1, 'triangle', 0.12, 0);
    this.playTone(280, 0.14, 'triangle', 0.11, 0.07);
    this.vibrate([25, 30, 25]);
  }

  playFoul() {
    this.playTone(190, 0.18, 'sawtooth', 0.13, 0);
    this.playTone(150, 0.28, 'sawtooth', 0.13, 0.14);
    this.vibrate([60, 40, 60]);
  }

  playTurnEnd() {
    this.playTone(440, 0.14, 'square', 0.11, 0);
    this.playTone(349.23, 0.14, 'square', 0.11, 0.15);
    this.playTone(261.63, 0.32, 'square', 0.12, 0.3);
    this.vibrate([120, 60, 120]);
  }

  playFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, i === 3 ? 0.4 : 0.14, 'triangle', 0.15, i * 0.11);
    });
  }
}

export const sound = new SoundManager();
