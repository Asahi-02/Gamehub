import React from 'react';
import { Sparkles } from 'lucide-react';

export interface CoachBannerProps {
  stepLabel?: string;
  title: string;
  description?: string;
  tone?: 'purple' | 'emerald' | 'lilac' | 'amber';
  icon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

const TONE_STYLES: Record<NonNullable<CoachBannerProps['tone']>, string> = {
  purple:
    'border-[#7C3AED]/30 bg-gradient-to-r from-[#6D28D9]/10 via-[#7C3AED]/5 to-transparent dark:from-[#6D28D9]/25 dark:via-[#7C3AED]/10 dark:to-transparent',
  emerald:
    'border-emerald-500/35 bg-gradient-to-r from-emerald-500/12 via-emerald-500/5 to-transparent dark:from-emerald-500/20 dark:via-emerald-500/10 dark:to-transparent',
  lilac:
    'border-[#C084FC]/45 bg-gradient-to-r from-[#E9D5FF]/70 via-[#F3E8FF]/40 to-transparent dark:from-[#C084FC]/20 dark:via-[#C084FC]/5 dark:to-transparent',
  amber:
    'border-amber-500/35 bg-gradient-to-r from-amber-500/12 via-amber-500/5 to-transparent dark:from-amber-500/20 dark:via-amber-500/10 dark:to-transparent',
};

const BADGE_STYLES: Record<NonNullable<CoachBannerProps['tone']>, string> = {
  purple: 'bg-[#7C3AED] text-white',
  emerald: 'bg-emerald-500 text-white',
  lilac: 'bg-[#6D28D9] text-white dark:bg-[#C084FC] dark:text-[#14141C]',
  amber: 'bg-amber-500 text-white',
};

export const CoachBanner: React.FC<CoachBannerProps> = ({
  stepLabel,
  title,
  description,
  tone = 'purple',
  icon,
  rightSlot,
}) => {
  return (
    <div
      className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${TONE_STYLES[tone]}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${BADGE_STYLES[tone]}`}
        >
          {icon || <Sparkles className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          {stepLabel && (
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {stepLabel}
            </p>
          )}
          <h3 className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white leading-snug">
            {title}
          </h3>
          {description && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-0.5">
              {description}
            </p>
          )}
        </div>
      </div>
      {rightSlot && <div className="shrink-0">{rightSlot}</div>}
    </div>
  );
};
