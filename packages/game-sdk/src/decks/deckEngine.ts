export interface DeckPackMeta {
  id: string;
  name: string;
  description?: string;
  language?: string;
  version?: string;
  rating?: 'leve' | '18+' | 'misto';
  tags?: string[];
  totalItems?: number;
}

export interface CustomDeckPack<TItem = Record<string, unknown>> {
  meta: DeckPackMeta;
  items: TItem[];
  isDefault?: boolean;
}

export interface ValidateDeckOptions<TItem = Record<string, unknown>> {
  normalizeRaw?: (raw: unknown) => unknown;
  validateItem?: (item: TItem, index: number) => string | null;
}

function storageKey(gameId: string) {
  return `heid_deck_packs_${gameId}`;
}

export function validateDeckPack<TItem extends Record<string, unknown>>(
  raw: unknown,
  requiredItemFields: string[],
  options?: ValidateDeckOptions<TItem>
): { valid: boolean; errors: string[]; pack?: CustomDeckPack<TItem> } {
  const errors: string[] = [];
  const source = options?.normalizeRaw ? options.normalizeRaw(raw) : raw;

  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    return { valid: false, errors: ['O JSON do baralho deve ser um objeto com "meta" e "items".'] };
  }

  const obj = source as { meta?: Partial<DeckPackMeta>; items?: unknown };
  if (!obj.meta || typeof obj.meta.name !== 'string' || !obj.meta.name.trim()) {
    errors.push('Campo "meta.name" é obrigatório.');
  }

  if (!Array.isArray(obj.items) || obj.items.length === 0) {
    errors.push('Campo "items" deve ser uma lista com pelo menos 1 item.');
  } else {
    obj.items.forEach((entry, idx) => {
      if (!entry || typeof entry !== 'object') {
        errors.push(`Item #${idx + 1}: formato inválido.`);
        return;
      }
      const rec = entry as Record<string, unknown>;
      const missing = requiredItemFields.filter((f) => {
        const val = rec[f];
        if (val === undefined || val === null) return true;
        if (Array.isArray(val)) return val.length === 0;
        return String(val).trim() === '';
      });
      if (missing.length > 0) {
        errors.push(`Item #${idx + 1}: campos ausentes (${missing.join(', ')}).`);
        return;
      }
      if (options?.validateItem) {
        const customErr = options.validateItem(entry as TItem, idx);
        if (customErr) errors.push(`Item #${idx + 1}: ${customErr}`);
      }
    });
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 12) };
  }

  const items = obj.items as TItem[];
  return {
    valid: true,
    errors: [],
    pack: {
      meta: {
        id: obj.meta?.id || `pack_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: obj.meta!.name!.trim(),
        description: obj.meta?.description || '',
        language: obj.meta?.language || 'pt-BR',
        version: obj.meta?.version || '1.0.0',
        rating: obj.meta?.rating || 'leve',
        tags: Array.isArray(obj.meta?.tags) ? obj.meta!.tags : [],
        totalItems: items.length,
      },
      items,
      isDefault: false,
    },
  };
}

export function loadCustomDeckPacks<TItem = Record<string, unknown>>(
  gameId: string
): CustomDeckPack<TItem>[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(storageKey(gameId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomDeckPack<TItem>[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomDeckPack<TItem = Record<string, unknown>>(
  gameId: string,
  pack: CustomDeckPack<TItem>
): CustomDeckPack<TItem>[] {
  const existing = loadCustomDeckPacks<TItem>(gameId);
  const normalized: CustomDeckPack<TItem> = {
    ...pack,
    meta: {
      ...pack.meta,
      totalItems: pack.items.length,
    },
    isDefault: false,
  };
  const idx = existing.findIndex((p) => p.meta.id === normalized.meta.id);
  if (idx >= 0) existing[idx] = normalized;
  else existing.unshift(normalized);

  if (typeof window !== 'undefined') {
    localStorage.setItem(storageKey(gameId), JSON.stringify(existing));
  }
  return existing;
}

export function deleteCustomDeckPack(gameId: string, packId: string): void {
  const existing = loadCustomDeckPacks(gameId).filter((p) => p.meta.id !== packId);
  if (typeof window !== 'undefined') {
    localStorage.setItem(storageKey(gameId), JSON.stringify(existing));
  }
}

export function exportDeckPackAsJson<TItem>(pack: CustomDeckPack<TItem>): void {
  const payload = {
    meta: { ...pack.meta, totalItems: pack.items.length },
    items: pack.items,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safe = (pack.meta.name || 'baralho')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_');
  a.href = url;
  a.download = `${safe}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function parseImportedDeckFile<TItem extends Record<string, unknown>>(
  file: File,
  requiredItemFields: string[],
  options?: ValidateDeckOptions<TItem>
): Promise<{ valid: boolean; errors: string[]; pack?: CustomDeckPack<TItem> }> {
  try {
    const text = await file.text();
    const json = JSON.parse(text);
    return validateDeckPack<TItem>(json, requiredItemFields, options);
  } catch {
    return { valid: false, errors: ['Não foi possível ler o arquivo JSON. Verifique a sintaxe.'] };
  }
}

export function filterDeckItems<TItem extends { tags?: string[]; rating?: 'leve' | '18+' }>(
  items: TItem[],
  options: { allow18Plus?: boolean; requiredTags?: string[] } = {}
): TItem[] {
  const { allow18Plus = true, requiredTags = [] } = options;
  return items.filter((item) => {
    if (!allow18Plus && item.rating === '18+') return false;
    if (requiredTags.length > 0) {
      const itemTags = item.tags || [];
      return requiredTags.some((t) => itemTags.includes(t));
    }
    return true;
  });
}

export interface ResolveActiveDeckOptions {
  deckMode?: 'all' | 'builtin' | 'custom';
  contentRating?: 'leve' | 'misto' | '18+';
  thematicTag?: string;
  minFallbackCount?: number;
}

export function resolveActiveDeckItems<
  TItem extends { tags?: string[]; rating?: 'leve' | '18+'; category?: string }
>(
  gameId: string,
  builtInPacks: CustomDeckPack<TItem>[],
  options: ResolveActiveDeckOptions = {}
): TItem[] {
  const {
    deckMode = 'all',
    contentRating = 'misto',
    thematicTag = 'todos',
    minFallbackCount = 1,
  } = options;

  const builtInItems = builtInPacks.flatMap((p) => p.items || []);
  const customItems = loadCustomDeckPacks<TItem>(gameId).flatMap((p) => p.items || []);

  let pool: TItem[] = [];
  if (deckMode === 'builtin') pool = [...builtInItems];
  else if (deckMode === 'custom') pool = customItems.length > 0 ? [...customItems] : [...builtInItems];
  else pool = [...builtInItems, ...customItems];

  const normalizedTag = (thematicTag || '').trim().toLowerCase();
  const useTagFilter = Boolean(
    normalizedTag && normalizedTag !== 'todos' && normalizedTag !== 'todas'
  );

  const applyTag = (list: TItem[]) => {
    if (!useTagFilter) return list;
    return list.filter((item) => {
      const tags = (item.tags || []).map((t) => String(t).toLowerCase());
      const cat = String(item.category || '').toLowerCase();
      return tags.includes(normalizedTag) || cat === normalizedTag;
    });
  };

  let filtered = applyTag(pool);

  if (contentRating === 'leve') {
    filtered = filtered.filter((item) => item.rating !== '18+');
  } else if (contentRating === '18+') {
    const heavy = filtered.filter((item) => item.rating === '18+');
    if (heavy.length >= minFallbackCount) {
      filtered = heavy;
    } else {
      const backfill = filtered.filter((item) => item.rating !== '18+');
      filtered = [...heavy, ...backfill];
    }
  }

  if (filtered.length < minFallbackCount) {
    // Fallback gracefully to built-in items matching rating, or all built-in items
    const ratingFallback =
      contentRating === 'leve'
        ? builtInItems.filter((item) => item.rating !== '18+')
        : builtInItems;
    filtered = ratingFallback.length >= minFallbackCount ? ratingFallback : builtInItems;
  }

  return filtered;
}
