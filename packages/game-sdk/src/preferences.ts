export interface HubPreferences {
  sfxMuted: boolean;
  sfxVolume: number; // 0..1
  hapticsEnabled: boolean;
  reducedMotion: boolean;
}

const PREFS_KEY = 'heid_hub_preferences';
const LEGACY_MUTE_KEY = 'heid_sfx_muted';
const CHANGE_EVENT = 'heid:preferences-changed';

export const DEFAULT_HUB_PREFERENCES: HubPreferences = {
  sfxMuted: false,
  sfxVolume: 0.8,
  hapticsEnabled: true,
  reducedMotion: false,
};

function clampVolume(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || Number.isNaN(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

export function getSavedPreferences(): HubPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_HUB_PREFERENCES };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      const legacyMuted = localStorage.getItem(LEGACY_MUTE_KEY) === '1';
      return {
        ...DEFAULT_HUB_PREFERENCES,
        sfxMuted: legacyMuted,
      };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_HUB_PREFERENCES };
    }
    const rec = parsed as Record<string, unknown>;
    return {
      sfxMuted:
        typeof rec.sfxMuted === 'boolean'
          ? rec.sfxMuted
          : localStorage.getItem(LEGACY_MUTE_KEY) === '1',
      sfxVolume: clampVolume(rec.sfxVolume, DEFAULT_HUB_PREFERENCES.sfxVolume),
      hapticsEnabled:
        typeof rec.hapticsEnabled === 'boolean'
          ? rec.hapticsEnabled
          : DEFAULT_HUB_PREFERENCES.hapticsEnabled,
      reducedMotion:
        typeof rec.reducedMotion === 'boolean'
          ? rec.reducedMotion
          : DEFAULT_HUB_PREFERENCES.reducedMotion,
    };
  } catch {
    return { ...DEFAULT_HUB_PREFERENCES };
  }
}

export function applyPreferences(prefs: HubPreferences): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('reduce-motion', Boolean(prefs.reducedMotion));
}

export function savePreferences(partial: Partial<HubPreferences>): HubPreferences {
  const current = getSavedPreferences();
  const next: HubPreferences = {
    sfxMuted: typeof partial.sfxMuted === 'boolean' ? partial.sfxMuted : current.sfxMuted,
    sfxVolume:
      partial.sfxVolume !== undefined
        ? clampVolume(partial.sfxVolume, current.sfxVolume)
        : current.sfxVolume,
    hapticsEnabled:
      typeof partial.hapticsEnabled === 'boolean'
        ? partial.hapticsEnabled
        : current.hapticsEnabled,
    reducedMotion:
      typeof partial.reducedMotion === 'boolean'
        ? partial.reducedMotion
        : current.reducedMotion,
  };

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      localStorage.setItem(LEGACY_MUTE_KEY, next.sfxMuted ? '1' : '0');
    } catch {
      // ignore blocked storage or quota errors
    }
    applyPreferences(next);
    window.dispatchEvent(new CustomEvent<HubPreferences>(CHANGE_EVENT, { detail: next }));
  }

  return next;
}

export function subscribePreferences(cb: (prefs: HubPreferences) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<HubPreferences>).detail;
    cb(detail || getSavedPreferences());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFS_KEY || e.key === LEGACY_MUTE_KEY) {
      const next = getSavedPreferences();
      applyPreferences(next);
      cb(next);
    }
  };
  window.addEventListener(CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

export function triggerHaptic(pattern: number | number[] = 15): void {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!getSavedPreferences().hapticsEnabled) return;
  const ua = (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation;
  if (ua && ua.hasBeenActive === false) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore unsupported haptic errors
  }
}
