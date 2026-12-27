import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { HouseRuleField } from '../plugin/types';

export interface HouseRulesFormProps {
  schema: HouseRuleField[];
  values: Record<string, unknown>;
  disabled?: boolean;
  onChange: (nextValues: Record<string, unknown>) => void;
}

export const HouseRulesForm: React.FC<HouseRulesFormProps> = ({
  schema,
  values,
  disabled = false,
  onChange,
}) => {
  if (!schema || schema.length === 0) return null;

  const setField = (key: string, val: unknown) => {
    onChange({ ...values, [key]: val });
  };

  return (
    <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-[#7C3AED] dark:text-[#C084FC]" />
        <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Regras da Casa (House Rules)
        </h4>
      </div>

      <div className="space-y-2.5">
        {schema.map((field) => {
          const val = values[field.key] ?? field.defaultValue;

          if (field.type === 'boolean') {
            return (
              <label
                key={field.key}
                className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-[#14141C] border border-slate-200/70 dark:border-white/10 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {field.label}
                  </p>
                  {field.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {field.description}
                    </p>
                  )}
                </div>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={Boolean(val)}
                  onChange={(e) => setField(field.key, e.target.checked)}
                  className="w-4 h-4 accent-[#7C3AED] shrink-0"
                />
              </label>
            );
          }

          if (field.type === 'select') {
            return (
              <div
                key={field.key}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#14141C] border border-slate-200/70 dark:border-white/10"
              >
                <div>
                  <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                    {field.label}
                  </p>
                  {field.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {field.description}
                    </p>
                  )}
                </div>
                <select
                  disabled={disabled}
                  value={String(val)}
                  onChange={(e) => {
                    const matched = field.options?.find((o) => String(o.value) === e.target.value);
                    setField(field.key, matched ? matched.value : e.target.value);
                  }}
                  className="rounded-xl bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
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

          return (
            <div
              key={field.key}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#14141C] border border-slate-200/70 dark:border-white/10"
            >
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                  {field.label}
                </p>
                {field.description && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {field.description}
                  </p>
                )}
              </div>
              <input
                type="number"
                disabled={disabled}
                min={field.min}
                max={field.max}
                step={field.step || 1}
                value={Number(val)}
                onChange={(e) => setField(field.key, Number(e.target.value))}
                className="w-24 rounded-xl bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-extrabold text-center text-slate-900 dark:text-white tabular-nums"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
