export type SfxKind = 'card' | 'reveal' | 'correct' | 'wrong' | 'tick' | 'win';

const STORAGE_KEY = 'heid_sfx_muted';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isSfxMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function toggleSfxMuted(): boolean {
  const next = !isSfxMuted();
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playSfx(kind: SfxKind): void {
  if (isSfxMuted()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (kind) {
      case 'card':
        playTone(ctx, 520, 0, 0.07, 'triangle', 0.05);
        playTone(ctx, 680, 0.03, 0.06, 'triangle', 0.04);
        break;
      case 'reveal':
        playTone(ctx, 392, 0, 0.12, 'sine', 0.07);
        playTone(ctx, 523.25, 0.08, 0.16, 'sine', 0.08);
        playTone(ctx, 659.25, 0.16, 0.22, 'triangle', 0.07);
        break;
      case 'correct':
        playTone(ctx, 523.25, 0, 0.11, 'triangle', 0.08);
        playTone(ctx, 659.25, 0.09, 0.12, 'triangle', 0.08);
        playTone(ctx, 783.99, 0.18, 0.26, 'triangle', 0.09);
        break;
      case 'wrong':
        playTone(ctx, 260, 0, 0.14, 'sawtooth', 0.045);
        playTone(ctx, 195, 0.12, 0.22, 'sawtooth', 0.045);
        break;
      case 'tick':
        playTone(ctx, 880, 0, 0.045, 'square', 0.03);
        break;
      case 'win':
        playTone(ctx, 523.25, 0, 0.12, 'triangle', 0.08);
        playTone(ctx, 659.25, 0.1, 0.12, 'triangle', 0.08);
        playTone(ctx, 783.99, 0.2, 0.14, 'triangle', 0.09);
        playTone(ctx, 1046.5, 0.32, 0.42, 'triangle', 0.1);
        break;
    }
  } catch {
    // ignore Web Audio failure
  }
}
