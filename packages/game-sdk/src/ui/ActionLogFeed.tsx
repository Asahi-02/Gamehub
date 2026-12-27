import React from 'react';
import { ScrollText } from 'lucide-react';

export interface ActionLogItem {
  id: string;
  text: string;
  timestamp: number;
  tone?: 'info' | 'success' | 'warning' | 'danger';
}

export interface ActionLogFeedProps {
  entries: ActionLogItem[];
  maxItems?: number;
  title?: string;
}

const TONE_CLASS: Record<NonNullable<ActionLogItem['tone']>, string> = {
  info: 'text-slate-700 dark:text-slate-200',
  success: 'text-emerald-700 dark:text-emerald-300',
  warning: 'text-amber-700 dark:text-amber-300',
  danger: 'text-rose-600 dark:text-rose-300',
};

export const ActionLogFeed: React.FC<ActionLogFeedProps> = ({
  entries,
  maxItems = 15,
  title = 'Histórico de Ações',
}) => {
  const list = (entries || []).slice(0, maxItems);

  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <ScrollText className="w-3.5 h-3.5" />
        <span>{title}</span>
      </div>
      <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1 text-xs">
        {list.length === 0 ? (
          <p className="text-slate-400 italic py-2 text-center">Nenhuma ação ainda.</p>
        ) : (
          list.map((item) => (
            <div
              key={item.id}
              className={`leading-snug py-1 border-b border-slate-200/50 dark:border-white/5 last:border-0 ${
                TONE_CLASS[item.tone || 'info']
              }`}
            >
              {item.text}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
