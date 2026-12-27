import React, { useEffect, useState } from 'react';
import { Check, UserRound, X } from 'lucide-react';
import {
  HUB_AVATAR_COLORS,
  HUB_AVATAR_ICONS,
  type PlayerProfile,
} from '@hub/game-sdk';

interface QuickProfileModalProps {
  profile: PlayerProfile;
  onSave: (next: PlayerProfile) => void | Promise<void>;
  onClose: () => void;
}

export default function QuickProfileModal({
  profile,
  onSave,
  onClose,
}: QuickProfileModalProps) {
  const [draft, setDraft] = useState<PlayerProfile>(profile);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.name.trim()) return;
    setSaving(true);
    try {
      await onSave({
        name: draft.name.trim(),
        avatarIcon: draft.avatarIcon,
        avatarColor: draft.avatarColor,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Editar Perfil Rápido"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserRound className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Perfil Rápido
            </h3>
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

        <div className="p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            <div
              className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shrink-0 transition-all"
              style={{
                backgroundColor: `${draft.avatarColor}33`,
                border: `2px solid ${draft.avatarColor}`,
              }}
            >
              {draft.avatarIcon}
            </div>
            <div className="flex-1">
              <label className="block text-xs font-extrabold uppercase text-slate-500 mb-1">
                Seu Apelido
              </label>
              <input
                type="text"
                maxLength={20}
                autoFocus
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                placeholder="Ex.: Pedro, Ana..."
                className="input-field font-bold"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase text-slate-500">Avatar</p>
            <div className="grid grid-cols-8 gap-1.5">
              {HUB_AVATAR_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setDraft({ ...draft, avatarIcon: icon })}
                  className={`h-9 rounded-xl text-lg flex items-center justify-center transition-all ${
                    draft.avatarIcon === icon
                      ? 'bg-[#7C3AED]/20 ring-2 ring-[#7C3AED] scale-105'
                      : 'bg-slate-100 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase text-slate-500">
              Cor de Destaque
            </p>
            <div className="flex flex-wrap gap-2">
              {HUB_AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setDraft({ ...draft, avatarColor: color })}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    draft.avatarColor === color
                      ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#14141C] ring-slate-900 dark:ring-white scale-110'
                      : ''
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Selecionar cor ${color}`}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost text-sm py-2 px-4">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !draft.name.trim()}
            className="btn-primary text-sm py-2 px-5"
          >
            <Check className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar Perfil'}
          </button>
        </div>
      </form>
    </div>
  );
}
