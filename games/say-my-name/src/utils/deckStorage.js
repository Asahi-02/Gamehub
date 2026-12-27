const CUSTOM_DECKS_KEY = 'guesswho_custom_decks_v1';
export const DEFAULT_DECK_ID = 'default_baralho_inicial_v2';

const REQUIRED_CARD_FIELDS = [
  'id',
  'personalidade',
  'subtipo_personalidade',
  'filmes_tv_musica',
  'subtipo_filmes_tv_musica',
  'vale_tudo',
  'subtipo_vale_tudo',
  'palavra_chave',
];

let cachedDefaultDeck = null;

export function validateDeckSchema(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['O arquivo JSON deve ser um objeto com as propriedades "meta" e "cartas".'] };
  }

  if (!data.meta || typeof data.meta !== 'object') {
    errors.push('Campo "meta" ausente ou inválido.');
  } else {
    if (!data.meta.nome || typeof data.meta.nome !== 'string' || !data.meta.nome.trim()) {
      errors.push('Campo "meta.nome" é obrigatório.');
    }
  }

  if (!Array.isArray(data.cartas)) {
    errors.push('Campo "cartas" deve ser uma lista (array) de cartas.');
  } else if (data.cartas.length === 0) {
    errors.push('O baralho precisa conter pelo menos 1 carta.');
  } else {
    const seenIds = new Set();
    data.cartas.forEach((carta, index) => {
      if (!carta || typeof carta !== 'object') {
        errors.push(`Carta #${index + 1}: formato inválido (esperado objeto).`);
        return;
      }
      const missing = REQUIRED_CARD_FIELDS.filter(
        (field) => typeof carta[field] !== 'string' || !carta[field].trim()
      );
      if (missing.length > 0) {
        errors.push(`Carta #${index + 1} (${carta.id || 'sem id'}): campos ausentes ou vazios: ${missing.join(', ')}.`);
      }
      if (carta.id) {
        if (seenIds.has(carta.id)) {
          errors.push(`Carta #${index + 1}: ID duplicado "${carta.id}".`);
        }
        seenIds.add(carta.id);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors: errors.slice(0, 12),
    totalErrors: errors.length,
  };
}

export async function loadDefaultDeck() {
  if (cachedDefaultDeck) return cachedDefaultDeck;

  const base = import.meta.env.BASE_URL || '/';
  const res = await fetch(`${base}decks/baralho_inicial_260_cartas-v2.json`);
  if (!res.ok) {
    throw new Error('Não foi possível carregar o baralho padrão (baralho_inicial_260_cartas-v2.json).');
  }
  const raw = await res.json();
  cachedDefaultDeck = {
    id: DEFAULT_DECK_ID,
    isDefault: true,
    meta: {
      ...raw.meta,
      total_cartas: raw.cartas.length,
    },
    cartas: raw.cartas,
  };
  return cachedDefaultDeck;
}

export function getCustomDecks() {
  try {
    const raw = localStorage.getItem(CUSTOM_DECKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomDecks(decks) {
  localStorage.setItem(CUSTOM_DECKS_KEY, JSON.stringify(decks));
}

export function upsertCustomDeck(deck) {
  const existing = getCustomDecks();
  const normalized = {
    id: deck.id || `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    isDefault: false,
    meta: {
      nome: deck.meta.nome.trim(),
      descricao: (deck.meta.descricao || '').trim(),
      idioma: deck.meta.idioma || 'pt-BR',
      versao: deck.meta.versao || '1.0.0',
      categorias: ['Personalidades', 'Filmes, Televisão e Música', 'Vale Tudo'],
      total_cartas: deck.cartas.length,
    },
    cartas: deck.cartas.map((c, idx) => ({
      id: (c.id || `card_${String(idx + 1).padStart(3, '0')}`).trim(),
      personalidade: c.personalidade.trim(),
      subtipo_personalidade: c.subtipo_personalidade.trim(),
      filmes_tv_musica: c.filmes_tv_musica.trim(),
      subtipo_filmes_tv_musica: c.subtipo_filmes_tv_musica.trim(),
      vale_tudo: c.vale_tudo.trim(),
      subtipo_vale_tudo: c.subtipo_vale_tudo.trim(),
      palavra_chave: c.palavra_chave.trim(),
    })),
  };

  const idx = existing.findIndex((d) => d.id === normalized.id);
  if (idx >= 0) {
    existing[idx] = normalized;
  } else {
    existing.unshift(normalized);
  }
  saveCustomDecks(existing);
  return normalized;
}

export function deleteCustomDeck(deckId) {
  const existing = getCustomDecks().filter((d) => d.id !== deckId);
  saveCustomDecks(existing);
  return existing;
}

export async function getAllAvailableDecks() {
  const defaultDeck = await loadDefaultDeck();
  const customDecks = getCustomDecks();
  return [defaultDeck, ...customDecks];
}

export function combineDecks(decks, selectedIds) {
  const map = new Map();
  decks
    .filter((d) => selectedIds.includes(d.id))
    .forEach((deck) => {
      deck.cartas.forEach((card) => {
        const uniqueKey = `${deck.id}::${card.id}`;
        map.set(uniqueKey, { ...card, _uid: uniqueKey });
      });
    });
  return Array.from(map.values());
}

export function exportDeckAsJson(deck) {
  const payload = {
    meta: {
      nome: deck.meta.nome,
      descricao: deck.meta.descricao || '',
      idioma: deck.meta.idioma || 'pt-BR',
      versao: deck.meta.versao || '1.0.0',
      categorias: ['Personalidades', 'Filmes, Televisão e Música', 'Vale Tudo'],
      total_cartas: deck.cartas.length,
    },
    cartas: deck.cartas.map(({ _uid, ...rest }) => rest),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (deck.meta.nome || 'baralho')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  a.href = url;
  a.download = `${safeName || 'baralho'}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
