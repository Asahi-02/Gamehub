import React, { useState, useRef } from 'react';
import {
  ArrowLeft,
  Plus,
  Upload,
  Download,
  Trash2,
  Edit3,
  Check,
  X,
  AlertCircle,
  Layers,
  Eye,
  Search,
} from 'lucide-react';
import {
  deleteCustomDeck,
  exportDeckAsJson,
  upsertCustomDeck,
  validateDeckSchema,
} from '../utils/deckStorage';
import CardDisplay from './CardDisplay';

const EMPTY_CARD = {
  id: '',
  personalidade: '',
  subtipo_personalidade: '',
  filmes_tv_musica: '',
  subtipo_filmes_tv_musica: '',
  vale_tudo: '',
  subtipo_vale_tudo: '',
  palavra_chave: '',
};

export default function DeckManager({ decks, onDecksChanged, onClose }) {
  const [editingDeck, setEditingDeck] = useState(null);
  const [previewDeck, setPreviewDeck] = useState(null);
  const [previewSearch, setPreviewSearch] = useState('');
  const [cardDraft, setCardDraft] = useState(EMPTY_CARD);
  const [editingCardIdx, setEditingCardIdx] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const fileInputRef = useRef(null);

  const startCreateDeck = () => {
    setFeedback(null);
    setEditingDeck({
      id: null,
      meta: { nome: '', descricao: '' },
      cartas: [],
    });
    setCardDraft({ ...EMPTY_CARD, id: 'custom_001' });
    setEditingCardIdx(null);
  };

  const startEditDeck = (deck) => {
    setFeedback(null);
    setEditingDeck({
      id: deck.id,
      meta: { nome: deck.meta.nome, descricao: deck.meta.descricao || '' },
      cartas: deck.cartas.map((c) => ({ ...c })),
    });
    setCardDraft({
      ...EMPTY_CARD,
      id: `card_${String(deck.cartas.length + 1).padStart(3, '0')}`,
    });
    setEditingCardIdx(null);
  };

  const handleSaveCardToDeck = (e) => {
    e.preventDefault();
    const required = [
      'personalidade',
      'subtipo_personalidade',
      'filmes_tv_musica',
      'subtipo_filmes_tv_musica',
      'vale_tudo',
      'subtipo_vale_tudo',
      'palavra_chave',
    ];
    const missing = required.filter((k) => !cardDraft[k]?.trim());
    if (missing.length > 0) {
      setFeedback({ type: 'error', messages: ['Preencha todos os campos da carta antes de adicionar.'] });
      return;
    }

    const id = cardDraft.id?.trim() || `card_${String(editingDeck.cartas.length + 1).padStart(3, '0')}`;
    const newCard = { ...cardDraft, id };

    setEditingDeck((prev) => {
      const nextCards = [...prev.cartas];
      if (editingCardIdx !== null) {
        nextCards[editingCardIdx] = newCard;
      } else {
        nextCards.push(newCard);
      }
      return { ...prev, cartas: nextCards };
    });

    setEditingCardIdx(null);
    setCardDraft({
      ...EMPTY_CARD,
      id: `card_${String(editingDeck.cartas.length + 2).padStart(3, '0')}`,
    });
    setFeedback(null);
  };

  const handleEditExistingCard = (idx) => {
    setCardDraft({ ...editingDeck.cartas[idx] });
    setEditingCardIdx(idx);
  };

  const handleRemoveCard = (idx) => {
    setEditingDeck((prev) => ({
      ...prev,
      cartas: prev.cartas.filter((_, i) => i !== idx),
    }));
    if (editingCardIdx === idx) {
      setEditingCardIdx(null);
      setCardDraft({ ...EMPTY_CARD });
    }
  };

  const handleSaveDeck = () => {
    if (!editingDeck.meta.nome.trim()) {
      setFeedback({ type: 'error', messages: ['Dê um nome ao baralho antes de salvar.'] });
      return;
    }
    if (editingDeck.cartas.length === 0) {
      setFeedback({ type: 'error', messages: ['Adicione pelo menos 1 carta ao baralho.'] });
      return;
    }

    const check = validateDeckSchema(editingDeck);
    if (!check.valid) {
      setFeedback({ type: 'error', messages: check.errors });
      return;
    }

    upsertCustomDeck(editingDeck);
    onDecksChanged();
    setEditingDeck(null);
    setFeedback({ type: 'success', messages: ['Baralho salvo com sucesso no navegador!'] });
  };

  const handleDeleteDeck = (deckId) => {
    deleteCustomDeck(deckId);
    onDecksChanged();
    setFeedback({ type: 'success', messages: ['Baralho removido.'] });
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateDeckSchema(parsed);
      if (!check.valid) {
        setFeedback({
          type: 'error',
          messages: [
            `Arquivo inválido (${check.totalErrors} erro${check.totalErrors > 1 ? 's' : ''} encontrado${check.totalErrors > 1 ? 's' : ''}):`,
            ...check.errors,
          ],
        });
        return;
      }

      upsertCustomDeck(parsed);
      onDecksChanged();
      setFeedback({
        type: 'success',
        messages: [`Baralho "${parsed.meta.nome}" importado com ${parsed.cartas.length} cartas!`],
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        messages: ['Não foi possível ler o JSON. Verifique se o arquivo tem sintaxe JSON válida.'],
      });
    }
  };

  // Preview Modal
  if (previewDeck) {
    const filtered = previewDeck.cartas.filter((c) => {
      const q = previewSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        c.personalidade.toLowerCase().includes(q) ||
        c.filmes_tv_musica.toLowerCase().includes(q) ||
        c.vale_tudo.toLowerCase().includes(q) ||
        c.palavra_chave.toLowerCase().includes(q)
      );
    });

    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setPreviewDeck(null);
              setPreviewSearch('');
            }}
            className="btn-ghost"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar aos Baralhos
          </button>
          <button
            type="button"
            onClick={() => exportDeckAsJson(previewDeck)}
            className="btn-lilac text-sm py-2"
          >
            <Download className="w-4 h-4" />
            Exportar JSON
          </button>
        </div>

        <div className="surface-card p-5 space-y-4">
          <div>
            <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              {previewDeck.meta.nome}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {previewDeck.meta.descricao || 'Sem descrição.'} • {previewDeck.cartas.length} cartas
            </p>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={previewSearch}
              onChange={(e) => setPreviewSearch(e.target.value)}
              placeholder="Buscar carta por personalidade, filme, palavra-chave..."
              className="input-field pl-10 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[65vh] overflow-y-auto pr-1">
            {filtered.slice(0, 60).map((card) => (
              <CardDisplay key={card.id} card={card} compact />
            ))}
          </div>
          {filtered.length > 60 && (
            <p className="text-xs text-center text-slate-500">
              Exibindo as primeiras 60 de {filtered.length} cartas encontradas. Use a busca para filtrar.
            </p>
          )}
        </div>
      </div>
    );
  }

  // Create / Edit Deck Editor
  if (editingDeck) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setEditingDeck(null);
              setFeedback(null);
            }}
            className="btn-ghost"
          >
            <ArrowLeft className="w-4 h-4" />
            Cancelar
          </button>
          <button type="button" onClick={handleSaveDeck} className="btn-emerald">
            <Check className="w-4 h-4" />
            Salvar Baralho ({editingDeck.cartas.length} cartas)
          </button>
        </div>

        {feedback && (
          <div
            className={`rounded-2xl p-4 text-sm font-medium space-y-1 border ${
              feedback.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {feedback.messages.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </div>
        )}

        {/* Deck Info */}
        <div className="surface-card p-5 space-y-4">
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {editingDeck.id ? 'Editar Baralho' : 'Criar Novo Baralho'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Nome do Baralho *
              </label>
              <input
                type="text"
                value={editingDeck.meta.nome}
                onChange={(e) =>
                  setEditingDeck((p) => ({ ...p, meta: { ...p.meta, nome: e.target.value } }))
                }
                placeholder="Ex.: Baralho da Turma"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                Descrição
              </label>
              <input
                type="text"
                value={editingDeck.meta.descricao}
                onChange={(e) =>
                  setEditingDeck((p) => ({ ...p, meta: { ...p.meta, descricao: e.target.value } }))
                }
                placeholder="Piadas internas, cultura BR, animes..."
                className="input-field"
              />
            </div>
          </div>
        </div>

        {/* Add / Edit Card Form */}
        <form onSubmit={handleSaveCardToDeck} className="surface-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              {editingCardIdx !== null ? `Editando Carta #${editingCardIdx + 1}` : 'Adicionar Carta'}
            </h3>
            {editingCardIdx !== null && (
              <button
                type="button"
                onClick={() => {
                  setEditingCardIdx(null);
                  setCardDraft({
                    ...EMPTY_CARD,
                    id: `card_${String(editingDeck.cartas.length + 1).padStart(3, '0')}`,
                  });
                }}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">
                Personalidade *
              </label>
              <input
                type="text"
                value={cardDraft.personalidade}
                onChange={(e) => setCardDraft((c) => ({ ...c, personalidade: e.target.value }))}
                placeholder="Ex.: Lionel Messi"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400 mb-1">
                Subtipo (Personalidade) *
              </label>
              <input
                type="text"
                value={cardDraft.subtipo_personalidade}
                onChange={(e) =>
                  setCardDraft((c) => ({ ...c, subtipo_personalidade: e.target.value }))
                }
                placeholder="Ex.: Atleta, Personagem, Cantor"
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-purple-600 dark:text-[#C084FC] mb-1">
                Filmes, TV e Música *
              </label>
              <input
                type="text"
                value={cardDraft.filmes_tv_musica}
                onChange={(e) => setCardDraft((c) => ({ ...c, filmes_tv_musica: e.target.value }))}
                placeholder="Ex.: Jurassic Park"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-purple-600 dark:text-[#C084FC] mb-1">
                Subtipo (Filmes/TV/Música) *
              </label>
              <input
                type="text"
                value={cardDraft.subtipo_filmes_tv_musica}
                onChange={(e) =>
                  setCardDraft((c) => ({ ...c, subtipo_filmes_tv_musica: e.target.value }))
                }
                placeholder="Ex.: Filme, Série, Anime, Música"
                className="input-field text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-violet-700 dark:text-violet-300 mb-1">
                Vale Tudo *
              </label>
              <input
                type="text"
                value={cardDraft.vale_tudo}
                onChange={(e) => setCardDraft((c) => ({ ...c, vale_tudo: e.target.value }))}
                placeholder="Ex.: Copa do Mundo"
                className="input-field text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold uppercase text-violet-700 dark:text-violet-300 mb-1">
                Subtipo (Vale Tudo) *
              </label>
              <input
                type="text"
                value={cardDraft.subtipo_vale_tudo}
                onChange={(e) => setCardDraft((c) => ({ ...c, subtipo_vale_tudo: e.target.value }))}
                placeholder="Ex.: Evento, Lugar, Objeto"
                className="input-field text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold uppercase text-rose-600 dark:text-rose-400 mb-1">
                Palavra-Chave (Proibida / Relâmpago) *
              </label>
              <input
                type="text"
                value={cardDraft.palavra_chave}
                onChange={(e) => setCardDraft((c) => ({ ...c, palavra_chave: e.target.value }))}
                placeholder="Ex.: Futebol"
                className="input-field text-sm font-bold"
              />
            </div>
          </div>

          <button type="submit" className="btn-primary w-full sm:w-auto">
            <Plus className="w-4 h-4" />
            {editingCardIdx !== null ? 'Atualizar Carta' : 'Adicionar Carta ao Baralho'}
          </button>
        </form>

        {/* Cards List */}
        <div className="surface-card p-5 space-y-3">
          <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
            Cartas no Baralho ({editingDeck.cartas.length})
          </h3>
          {editingDeck.cartas.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4 text-center">
              Nenhuma carta adicionada ainda.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {editingDeck.cartas.map((c, idx) => (
                <div
                  key={`${c.id}-${idx}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                >
                  <div className="min-w-0 text-xs sm:text-sm">
                    <p className="font-bold text-slate-900 dark:text-white truncate">
                      {c.personalidade} • {c.filmes_tv_musica} • {c.vale_tudo}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Chave: <strong className="text-[#7C3AED] dark:text-[#C084FC]">{c.palavra_chave}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditExistingCard(idx)}
                      className="p-2 rounded-xl bg-white dark:bg-white/10 hover:bg-violet-50 dark:hover:bg-violet-500/20 text-slate-700 dark:text-slate-200"
                      title="Editar"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveCard(idx)}
                      className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 text-rose-600 dark:text-rose-400"
                      title="Remover"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // Main Deck List
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onClose} className="btn-ghost">
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
          <div>
            <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-6 h-6 text-[#7C3AED] dark:text-[#C084FC]" />
              Gerenciador de Baralhos
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-lilac text-sm py-2.5"
          >
            <Upload className="w-4 h-4" />
            Importar JSON
          </button>
          <button type="button" onClick={startCreateDeck} className="btn-primary text-sm py-2.5">
            <Plus className="w-4 h-4" />
            Criar Baralho
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl p-4 text-sm font-medium border flex items-start gap-3 ${
            feedback.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1 space-y-1">
            {feedback.messages.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {decks.map((deck) => (
          <div key={deck.id} className="surface-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-snug">
                  {deck.meta.nome}
                </h3>
                <span
                  className={`shrink-0 text-xs font-extrabold px-2.5 py-1 rounded-full ${
                    deck.isDefault
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
                  }`}
                >
                  {deck.isDefault ? 'Padrão' : 'Personalizado'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                {deck.meta.descricao || 'Baralho personalizado salvo neste dispositivo.'}
              </p>
              <p className="text-xs font-bold text-[#7C3AED] dark:text-[#C084FC]">
                {deck.cartas.length} cartas disponíveis
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setPreviewDeck(deck)}
                className="btn-ghost text-xs py-2 px-3"
              >
                <Eye className="w-3.5 h-3.5" />
                Ver Cartas
              </button>
              <button
                type="button"
                onClick={() => exportDeckAsJson(deck)}
                className="btn-ghost text-xs py-2 px-3"
              >
                <Download className="w-3.5 h-3.5" />
                Exportar
              </button>
              {!deck.isDefault && (
                <>
                  <button
                    type="button"
                    onClick={() => startEditDeck(deck)}
                    className="btn-ghost text-xs py-2 px-3"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteDeck(deck.id)}
                    className="p-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-100 ml-auto"
                    title="Excluir baralho"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
