import { getSavedPreferences, savePreferences, triggerHaptic } from '../preferences';

export type SfxKind = 'card' | 'reveal' | 'correct' | 'wrong' | 'tick' | 'win' | 'turn';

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
  return getSavedPreferences().sfxMuted;
}

export function toggleSfxMuted(): boolean {
  const next = savePreferences({ sfxMuted: !getSavedPreferences().sfxMuted });
  return next.sfxMuted;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  volumeScale = 1
) {
  const scaledGain = Math.max(0.0001, gainPeak * volumeScale);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(scaledGain, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

export function playSfx(kind: SfxKind): void {
  const prefs = getSavedPreferences();

  switch (kind) {
    case 'correct':
      triggerHaptic(18);
      break;
    case 'wrong':
      triggerHaptic([20, 30, 20]);
      break;
    case 'win':
      triggerHaptic([25, 40, 25, 40, 45]);
      break;
    case 'turn':
      triggerHaptic([15, 25, 15]);
      break;
    default:
      break;
  }

  if (prefs.sfxMuted || prefs.sfxVolume <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const v = prefs.sfxVolume;

  try {
    switch (kind) {
      case 'card':
        playTone(ctx, 520, 0, 0.07, 'triangle', 0.05, v);
        playTone(ctx, 680, 0.03, 0.06, 'triangle', 0.04, v);
        break;
      case 'reveal':
        playTone(ctx, 392, 0, 0.12, 'sine', 0.07, v);
        playTone(ctx, 523.25, 0.08, 0.16, 'sine', 0.08, v);
        playTone(ctx, 659.25, 0.16, 0.22, 'triangle', 0.07, v);
        break;
      case 'correct':
        playTone(ctx, 523.25, 0, 0.11, 'triangle', 0.08, v);
        playTone(ctx, 659.25, 0.09, 0.12, 'triangle', 0.08, v);
        playTone(ctx, 783.99, 0.18, 0.26, 'triangle', 0.09, v);
        break;
      case 'wrong':
        playTone(ctx, 260, 0, 0.14, 'sawtooth', 0.045, v);
        playTone(ctx, 195, 0.12, 0.22, 'sawtooth', 0.045, v);
        break;
      case 'tick':
        playTone(ctx, 880, 0, 0.045, 'square', 0.03, v);
        break;
      case 'win':
        playTone(ctx, 523.25, 0, 0.12, 'triangle', 0.08, v);
        playTone(ctx, 659.25, 0.1, 0.12, 'triangle', 0.08, v);
        playTone(ctx, 783.99, 0.2, 0.14, 'triangle', 0.09, v);
        playTone(ctx, 1046.5, 0.32, 0.42, 'triangle', 0.1, v);
        break;
      case 'turn':
        playTone(ctx, 587.33, 0, 0.11, 'sine', 0.06, v);
        playTone(ctx, 880, 0.11, 0.19, 'sine', 0.06, v);
        break;
    }
  } catch {
    // ignore Web Audio failure
  }
}
