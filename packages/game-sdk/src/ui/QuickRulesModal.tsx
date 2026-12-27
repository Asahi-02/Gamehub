import React, { useEffect } from 'react';
import { BookOpen, X } from 'lucide-react';

export interface QuickRulesModalProps {
  title: string;
  rules: string[];
  onClose: () => void;
}

export const QuickRulesModal: React.FC<QuickRulesModalProps> = ({
  title,
  rules,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#14141C] border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC]" />
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Regras Rápidas — {title}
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

        <ul className="p-5 space-y-2.5 text-sm text-slate-700 dark:text-slate-200 max-h-[65vh] overflow-y-auto">
          {rules.length === 0 ? (
            <li className="text-slate-500 text-center py-4">Sem regras cadastradas.</li>
          ) : (
            rules.map((r, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/60 dark:border-white/10"
              >
                <span className="w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                  {i + 1}
                </span>
                <span className="leading-relaxed">{r}</span>
              </li>
            ))
          )}
        </ul>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] text-white font-bold text-sm"
          >
            Entendi!
          </button>
        </div>
      </div>
    </div>
  );
};
