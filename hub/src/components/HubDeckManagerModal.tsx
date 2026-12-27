import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  FolderOpen,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  deleteCustomDeckPack,
  exportDeckPackAsJson,
  loadCustomDeckPacks,
  parseImportedDeckFile,
  saveCustomDeckPack,
  type CustomDeckPack,
  type HubGamePlugin,
  type PluginDeckFieldSpec,
} from '@hub/game-sdk';
import { loadAllEmbeddedPlugins } from '../registry/pluginRegistry';

interface HubDeckManagerModalProps {
  initialGameId?: string;
  onClose: () => void;
  onDecksChanged?: () => void;
}

function createEmptyItem(fields: PluginDeckFieldSpec[]): Record<string, unknown> {
  const item: Record<string, unknown> = {
    id: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
  };
  fields.forEach((f) => {
    if (f.type === 'string-list') {
      item[f.key] = Array.from({ length: f.listLength || 20 }, () => '');
    } else if (f.type === 'select') {
      const def = f.options?.[0]?.value ?? '';
      item[f.key] = f.key === 'tags' ? [String(def)] : def;
    } else if (f.type === 'number') {
      item[f.key] = 1;
    } else {
      item[f.key] = '';
    }
  });
  return item;
}

export default function HubDeckManagerModal({
  initialGameId,
  onClose,
  onDecksChanged,
}: HubDeckManagerModalProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [plugins, setPlugins] = useState<HubGamePlugin<any, any, any>[]>([]);
  const [activeGameId, setActiveGameId] = useState(initialGameId || 'wavelength');
  const [customPacks, setCustomPacks] = useState<CustomDeckPack<Record<string, unknown>>[]>([]);
  const [editingPack, setEditingPack] = useState<CustomDeckPack<Record<string, unknown>> | null>(
    null
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; lines: string[] } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loadAllEmbeddedPlugins().then((loaded) => {
      const withDecks = loaded.filter((p) => Boolean(p.deckConfig));
      setPlugins(withDecks);
      if (initialGameId && withDecks.some((p) => p.id === initialGameId)) {
        setActiveGameId(initialGameId);
      } else if (withDecks.length > 0 && !withDecks.some((p) => p.id === activeGameId)) {
        setActiveGameId(withDecks[0].id);
      }
    });
  }, [initialGameId]);

  useEffect(() => {
    setCustomPacks(loadCustomDeckPacks<Record<string, unknown>>(activeGameId));
    setEditingPack(null);
    setFeedback(null);
  }, [activeGameId]);

  const activePlugin = plugins.find((p) => p.id === activeGameId);
  const cfg = activePlugin?.deckConfig;

  const refreshPacks = () => {
    setCustomPacks(loadCustomDeckPacks<Record<string, unknown>>(activeGameId));
    onDecksChanged?.();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !cfg) return;

    const res = await parseImportedDeckFile<Record<string, unknown>>(file, cfg.requiredFields, {
      normalizeRaw: cfg.normalizeImportedRaw,
      validateItem: cfg.validateItem,
    });

    if (!res.valid || !res.pack) {
      setFeedback({ type: 'err', lines: res.errors });
      return;
    }

    saveCustomDeckPack(activeGameId, res.pack);
    refreshPacks();
    setFeedback({
      type: 'ok',
      lines: [`Baralho "${res.pack.meta.name}" importado com ${res.pack.items.length} itens!`],
    });
  };

  const handleDelete = (packId: string) => {
    deleteCustomDeckPack(activeGameId, packId);
    refreshPacks();
    setFeedback({ type: 'ok', lines: ['Baralho removido.'] });
  };

  const handleStartNew = () => {
    if (!cfg) return;
    setEditingPack({
      meta: {
        id: `pack_${Date.now()}`,
        name: `Meu Baralho — ${cfg.gameName}`,
        description: '',
        language: 'pt-BR',
        version: '1.0.0',
        rating: 'leve',
        tags: [],
      },
      items: [createEmptyItem(cfg.fields)],
      isDefault: false,
    });
    setFeedback(null);
  };

  const handleSaveEditor = () => {
    if (!editingPack || !cfg) return;
    if (!editingPack.meta.name.trim()) {
      setFeedback({ type: 'err', lines: ['Dê um nome ao baralho antes de salvar.'] });
      return;
    }
    const cleanItems = editingPack.items.filter((item) =>
      cfg.requiredFields.every((f) => {
        const val = item[f];
        if (Array.isArray(val)) return val.length > 0 && val.every((x) => String(x || '').trim());
        return val !== undefined && val !== null && String(val).trim() !== '';
      })
    );
    if (cleanItems.length === 0) {
      setFeedback({
        type: 'err',
        lines: ['Preencha pelo menos 1 item completo antes de salvar o baralho.'],
      });
      return;
    }
    saveCustomDeckPack(activeGameId, {
      ...editingPack,
      items: cleanItems,
    });
    refreshPacks();
    setEditingPack(null);
    setFeedback({
      type: 'ok',
      lines: [`Baralho "${editingPack.meta.name}" salvo com ${cleanItems.length} item(ns)!`],
    });
  };

  const updateEditorItem = (idx: number, key: string, value: unknown) => {
    if (!editingPack) return;
    const next = [...editingPack.items];
    next[idx] = { ...next[idx], [key]: value };
    setEditingPack({ ...editingPack, items: next });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90dvh] flex flex-col rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FolderOpen className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <div>
              <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-none">
                Gerenciador de Baralhos JSON
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Importe, exporte ou crie pacotes customizados salvos neste navegador
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Game Tabs */}
        <div className="px-5 pt-3 pb-2 flex flex-wrap gap-2 border-b border-slate-200/70 dark:border-white/10">
          {plugins.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActiveGameId(p.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                activeGameId === p.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              {p.manifest.name}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {feedback && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm space-y-1 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-200'
              }`}
            >
              {feedback.lines.map((line, i) => (
                <p key={i} className="flex items-start gap-2 font-semibold">
                  {feedback.type === 'ok' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{line}</span>
                </p>
              ))}
            </div>
          )}

          {cfg && !editingPack && (
            <>
              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2.5">
                <button type="button" onClick={handleStartNew} className="btn-primary text-xs py-2.5 px-4">
                  <Plus className="w-4 h-4" /> Criar Baralho
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-emerald text-xs py-2.5 px-4"
                >
                  <Upload className="w-4 h-4" /> Importar .json
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => exportDeckPackAsJson(cfg.sampleTemplate)}
                  className="btn-lilac text-xs py-2.5 px-4"
                >
                  <Download className="w-4 h-4" /> Baixar JSON Modelo
                </button>
              </div>

              {/* Built-in Packs */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Pacote Padrão Integrado (PT-BR)
                </h4>
                {cfg.builtInPacks.map((pack) => (
                  <div
                    key={pack.meta.id}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        {pack.meta.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {pack.items.length} itens · {pack.meta.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => exportDeckPackAsJson(pack)}
                      className="btn-ghost text-xs py-2 px-3 shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" /> Exportar JSON
                    </button>
                  </div>
                ))}
              </div>

              {/* Custom Packs */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Seus Baralhos Customizados ({customPacks.length})
                </h4>
                {customPacks.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center rounded-2xl border border-dashed border-slate-300 dark:border-white/15">
                    Nenhum baralho customizado salvo para {cfg.gameName} ainda.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {customPacks.map((pack) => (
                      <div
                        key={pack.meta.id}
                        className="rounded-2xl border border-[#7C3AED]/30 bg-white dark:bg-[#09090B]/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-sm text-slate-900 dark:text-white">
                            {pack.meta.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {pack.items.length} itens · {pack.meta.rating || 'leve'}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingPack(pack)}
                            className="btn-lilac text-xs py-1.5 px-3"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => exportDeckPackAsJson(pack)}
                            className="btn-ghost text-xs py-1.5 px-3"
                          >
                            <Download className="w-3.5 h-3.5" /> JSON
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(pack.meta.id)}
                            className="p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                            aria-label="Excluir baralho"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Visual Editor */}
          {cfg && editingPack && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display font-bold text-lg">Editor de Baralho</h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPack(null)}
                    className="btn-ghost text-xs py-2 px-3"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEditor}
                    className="btn-emerald text-xs py-2 px-4"
                  >
                    <Save className="w-4 h-4" /> Salvar Baralho
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editingPack.meta.name}
                  onChange={(e) =>
                    setEditingPack({
                      ...editingPack,
                      meta: { ...editingPack.meta, name: e.target.value },
                    })
                  }
                  placeholder="Nome do baralho"
                  className="input-field text-sm font-bold"
                />
                <input
                  type="text"
                  value={editingPack.meta.description || ''}
                  onChange={(e) =>
                    setEditingPack({
                      ...editingPack,
                      meta: { ...editingPack.meta, description: e.target.value },
                    })
                  }
                  placeholder="Descrição opcional..."
                  className="input-field text-sm"
                />
              </div>

              <div className="space-y-3">
                {editingPack.items.map((item, idx) => (
                  <div
                    key={String(item.id || idx)}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-[#7C3AED] dark:text-[#C084FC]">
                        {cfg.itemLabel} #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingPack({
                            ...editingPack,
                            items: editingPack.items.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-rose-500 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remover
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {cfg.fields.map((field) => {
                        if (field.type === 'string-list') {
                          const arr = Array.isArray(item[field.key])
                            ? (item[field.key] as string[])
                            : Array.from({ length: field.listLength || 20 }, () => '');
                          return (
                            <div key={field.key} className="sm:col-span-2 space-y-1.5">
                              <label className="text-[11px] font-bold text-slate-500">
                                {field.label}
                              </label>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                                {arr.map((clueVal, ci) => (
                                  <input
                                    key={ci}
                                    type="text"
                                    value={clueVal || ''}
                                    onChange={(e) => {
                                      const nextArr = [...arr];
                                      nextArr[ci] = e.target.value;
                                      updateEditorItem(idx, field.key, nextArr);
                                    }}
                                    placeholder={`Dica #${ci + 1}`}
                                    className="rounded-xl bg-white dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs"
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        }

                        if (field.type === 'select') {
                          const rawVal = Array.isArray(item[field.key])
                            ? (item[field.key] as string[])[0] || ''
                            : item[field.key] ?? '';
                          return (
                            <div key={field.key} className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-500">
                                {field.label}
                              </label>
                              <select
                                value={String(rawVal)}
                                onChange={(e) => {
                                  const matched = field.options?.find(
                                    (o) => String(o.value) === e.target.value
                                  );
                                  const val = matched ? matched.value : e.target.value;
                                  updateEditorItem(
                                    idx,
                                    field.key,
                                    field.key === 'tags' ? [String(val)] : val
                                  );
                                }}
                                className="input-field py-2 text-xs font-bold"
                              >
                                {(field.options || []).map((opt) => (
                                  <option key={String(opt.value)} value={String(opt.value)}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          );
                        }

                        if (field.type === 'textarea') {
                          return (
                            <div key={field.key} className="sm:col-span-2 space-y-1">
                              <label className="text-[11px] font-bold text-slate-500">
                                {field.label}
                              </label>
                              <textarea
                                rows={2}
                                value={String(item[field.key] || '')}
                                onChange={(e) => updateEditorItem(idx, field.key, e.target.value)}
                                placeholder={field.placeholder}
                                className="input-field py-2 text-xs"
                              />
                            </div>
                          );
                        }

                        return (
                          <div key={field.key} className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-500">
                              {field.label}
                            </label>
                            <input
                              type={field.type === 'number' ? 'number' : 'text'}
                              value={String(item[field.key] ?? '')}
                              onChange={(e) =>
                                updateEditorItem(
                                  idx,
                                  field.key,
                                  field.type === 'number' ? Number(e.target.value) : e.target.value
                                )
                              }
                              placeholder={field.placeholder}
                              className="input-field py-2 text-xs font-semibold"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setEditingPack({
                      ...editingPack,
                      items: [...editingPack.items, createEmptyItem(cfg.fields)],
                    })
                  }
                  className="btn-lilac w-full text-xs py-2.5"
                >
                  <Plus className="w-4 h-4" /> Adicionar {cfg.itemLabel}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
