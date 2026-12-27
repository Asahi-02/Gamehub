import React, { useState } from 'react';
import { X, Download, Check, Palette } from 'lucide-react';
import type { BoardConfig } from '../types';
import { exportBoardAsJson } from '../utils/boardValidator';

interface Props {
  board: BoardConfig;
  onSave: (nextBoard: BoardConfig) => void;
  onClose: () => void;
}

export default function ThemeEditorModal({ board, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<BoardConfig>(() => JSON.parse(JSON.stringify(board)));
  const [tab, setTab] = useState<'meta' | 'spaces' | 'cards'>('meta');

  const updateSpaceName = (index: number, name: string) => {
    setDraft((prev) => ({
      ...prev,
      spaces: prev.spaces.map((s) => (s.index === index ? { ...s, name } : s)),
    }));
  };

  const updateCardText = (deck: 'chanceCards' | 'chestCards', id: string, text: string) => {
    setDraft((prev) => ({
      ...prev,
      [deck]: prev[deck].map((c) => (c.id === id ? { ...c, text } : c)),
    }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <h3 className="font-display font-bold text-xl">Editor de Tema & Tabuleiro</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportBoardAsJson(draft)}
              className="btn-lilac text-xs py-2 px-3"
            >
              <Download className="w-3.5 h-3.5" /> Exportar JSON
            </button>
            <button type="button" onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex gap-2 border-b border-slate-200 dark:border-white/10 pb-3">
          {[
            { id: 'meta', label: 'Geral & Moeda' },
            { id: 'spaces', label: '40 Casas / Propriedades' },
            { id: 'cards', label: 'Cartas Sorte & Cofre' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as 'meta' | 'spaces' | 'cards')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                tab === t.id
                  ? 'bg-[#7C3AED] text-white'
                  : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === 'meta' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs font-bold uppercase text-slate-500">Nome do Tema</label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-slate-500">Símbolo da Moeda</label>
                <input
                  type="text"
                  maxLength={5}
                  value={draft.currencySymbol}
                  onChange={(e) => setDraft({ ...draft, currencySymbol: e.target.value })}
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-slate-500">Salário ao Passar no Início</label>
                <input
                  type="number"
                  value={draft.passGoAmount}
                  onChange={(e) => setDraft({ ...draft, passGoAmount: Number(e.target.value) || 0 })}
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-slate-500">Fiança da Prisão</label>
                <input
                  type="number"
                  value={draft.jailBailAmount}
                  onChange={(e) => setDraft({ ...draft, jailBailAmount: Number(e.target.value) || 0 })}
                  className="input-field mt-1"
                />
              </div>
            </div>
          )}

          {tab === 'spaces' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {draft.spaces.map((sp) => (
                <div
                  key={sp.index}
                  className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
                >
                  <span
                    className="w-6 h-6 rounded-lg text-[10px] font-extrabold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: sp.colorHex || '#64748B' }}
                  >
                    {sp.index}
                  </span>
                  <input
                    type="text"
                    value={sp.name}
                    onChange={(e) => updateSpaceName(sp.index, e.target.value)}
                    className="bg-transparent text-xs font-bold w-full focus:outline-none"
                  />
                </div>
              ))}
            </div>
          )}

          {tab === 'cards' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-amber-600 dark:text-amber-400">
                  Cartas de Sorte ({draft.chanceCards.length})
                </h4>
                {draft.chanceCards.map((c) => (
                  <input
                    key={c.id}
                    type="text"
                    value={c.text}
                    onChange={(e) => updateCardText('chanceCards', c.id, e.target.value)}
                    className="input-field text-xs py-2"
                  />
                ))}
              </div>
              <div className="space-y-2">
                <h4 className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                  Cartas de Cofre ({draft.chestCards.length})
                </h4>
                {draft.chestCards.map((c) => (
                  <input
                    key={c.id}
                    type="text"
                    value={c.text}
                    onChange={(e) => updateCardText('chestCards', c.id, e.target.value)}
                    className="input-field text-xs py-2"
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost text-sm">
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="btn-emerald text-sm"
          >
            <Check className="w-4 h-4" /> Aplicar Tema na Sala
          </button>
        </div>
      </div>
    </div>
  );
}
