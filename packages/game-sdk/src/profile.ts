import type { PlayerProfile } from './types';

const PROFILE_KEY = 'heid_gameboard_profile';
const LEGACY_PROFILE_KEY = 'guesswho_player_profile';

export const HUB_AVATAR_ICONS = [
  '🦊', '🐼', '🦁', '🐙', '🦄', '🐸',
  '🚀', '⚡', '🎭', '🎸', '👑', '💎',
  '🌟', '🔥', '🎯', '🧩',
];

export const HUB_AVATAR_COLORS = [
  '#7C3AED',
  '#10B981',
  '#C084FC',
  '#6D28D9',
  '#059669',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
];

export function getSavedProfile(): PlayerProfile {
  const fallback: PlayerProfile = {
    name: '',
    avatarIcon: HUB_AVATAR_ICONS[0],
    avatarColor: HUB_AVATAR_COLORS[0],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw =
      localStorage.getItem(PROFILE_KEY) || localStorage.getItem(LEGACY_PROFILE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    const rec = parsed as Record<string, unknown>;
    return {
      name: typeof rec.name === 'string' ? rec.name : '',
      avatarIcon:
        typeof rec.avatarIcon === 'string' && rec.avatarIcon
          ? rec.avatarIcon
          : fallback.avatarIcon,
      avatarColor:
        typeof rec.avatarColor === 'string' && rec.avatarColor
          ? rec.avatarColor
          : fallback.avatarColor,
    };
  } catch {
    return fallback;
  }
}

export function saveProfile(profile: PlayerProfile): PlayerProfile {
  const clean: PlayerProfile = {
    name: (profile?.name || '').trim(),
    avatarIcon: profile?.avatarIcon || HUB_AVATAR_ICONS[0],
    avatarColor: profile?.avatarColor || HUB_AVATAR_COLORS[0],
  };
  if (typeof window !== 'undefined') {
    try {
      const str = JSON.stringify(clean);
      localStorage.setItem(PROFILE_KEY, str);
      localStorage.setItem(LEGACY_PROFILE_KEY, str);
    } catch {
      // ignore blocked storage or quota errors
    }
  }
  return clean;
}
