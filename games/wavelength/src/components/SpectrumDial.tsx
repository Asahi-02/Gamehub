import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';

interface SpectrumDialProps {
  leftLabel: string;
  rightLabel: string;
  needleAngle: number;
  targetAngle: number | null;
  showTarget: boolean;
  interactive: boolean;
  onChangeAngle?: (angle: number) => void;
  onCommitAngle?: (angle: number) => void;
}

const CX = 200;
const CY = 200;
const OUTER_R = 170;
const INNER_R = 54;

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  // 0 deg = left (PI), 90 deg = top (PI/2), 180 deg = right (0)
  const rad = ((180 - angleDeg) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy - r * Math.sin(rad),
  };
}

function wedgePath(startDeg: number, endDeg: number, outerR = OUTER_R, innerR = INNER_R) {
  const s = Math.max(0, Math.min(180, startDeg));
  const e = Math.max(0, Math.min(180, endDeg));
  if (e <= s) return '';
  const p1 = polar(CX, CY, outerR, s);
  const p2 = polar(CX, CY, outerR, e);
  const p3 = polar(CX, CY, innerR, e);
  const p4 = polar(CX, CY, innerR, s);
  return `M ${p1.x} ${p1.y} A ${outerR} ${outerR} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${innerR} ${innerR} 0 0 0 ${p4.x} ${p4.y} Z`;
}

export const SpectrumDial: React.FC<SpectrumDialProps> = ({
  leftLabel,
  rightLabel,
  needleAngle,
  targetAngle,
  showTarget,
  interactive,
  onChangeAngle,
  onCommitAngle,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const calcAngleFromEvent = (clientX: number, clientY: number): number => {
    const svg = svgRef.current;
    if (!svg) return needleAngle;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 400;
    const y = ((clientY - rect.top) / rect.height) * 230;
    const dx = x - CX;
    const dy = CY - y;
    const deg = (Math.atan2(Math.max(0, dy), dx) * 180) / Math.PI;
    // deg = 180 (left) .. 0 (right) -> invert to 0 (left) .. 180 (right)
    return Math.max(0, Math.min(180, Math.round(180 - deg)));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const next = calcAngleFromEvent(e.clientX, e.clientY);
    onChangeAngle?.(next);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || !dragging) return;
    const next = calcAngleFromEvent(e.clientX, e.clientY);
    onChangeAngle?.(next);
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive || !dragging) return;
    setDragging(false);
    const next = calcAngleFromEvent(e.clientX, e.clientY);
    onChangeAngle?.(next);
    onCommitAngle?.(next);
  };

  const tip = polar(CX, CY, OUTER_R - 6, needleAngle);

  const nudge = (delta: number) => {
    if (!interactive) return;
    const next = Math.max(0, Math.min(180, needleAngle + delta));
    onChangeAngle?.(next);
    onCommitAngle?.(next);
  };

  return (
    <div className="w-full max-w-xl mx-auto space-y-2">
      <div className="relative rounded-3xl bg-slate-900/[0.04] dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 px-2 pt-2.5 pb-1.5 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox="0 0 400 228"
          className={`w-full max-h-[195px] sm:max-h-[225px] lg:max-h-[240px] h-auto mx-auto block select-none touch-none ${
            interactive ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => setDragging(false)}
          role="img"
          aria-label={`Escala de ${leftLabel} até ${rightLabel}, ponteiro em ${needleAngle} graus`}
        >
          {/* Base semicircle background */}
          <path
            d={wedgePath(0, 180)}
            className={
              showTarget
                ? 'fill-slate-100 dark:fill-[#1D1D28]'
                : 'fill-gradient-to-r fill-slate-200 dark:fill-[#222230]'
            }
          />

          {/* Subtle tick marks */}
          {[15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165].map((deg) => {
            const p1 = polar(CX, CY, OUTER_R - 10, deg);
            const p2 = polar(CX, CY, OUTER_R, deg);
            return (
              <line
                key={deg}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke="currentColor"
                className="text-slate-400/50 dark:text-white/15"
                strokeWidth={deg === 90 ? 3 : 1.5}
              />
            );
          })}

          {/* Shutter stripes when target is hidden */}
          {!showTarget && (
            <g className="transition-opacity duration-300">
              <path d={wedgePath(0, 180)} fill="url(#shutterGrad)" />
              <defs>
                <linearGradient id="shutterGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.28" />
                  <stop offset="50%" stopColor="#7C3AED" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.28" />
                </linearGradient>
              </defs>
              <text
                x={CX}
                y={120}
                textAnchor="middle"
                className="fill-slate-600/80 dark:fill-slate-300/70 font-extrabold text-[12px] tracking-[0.22em] uppercase"
              >
                ALVO OCULTO
              </text>
            </g>
          )}

          {/* Scoring Target Zone (2-3-4-3-2) */}
          {showTarget && typeof targetAngle === 'number' && (
            <g className="animate-shutter-open origin-[200px_200px]">
              {/* 2 pts Left & Right */}
              <path d={wedgePath(targetAngle - 25, targetAngle - 15)} fill="#C084FC" />
              <path d={wedgePath(targetAngle + 15, targetAngle + 25)} fill="#C084FC" />
              {/* 3 pts Left & Right */}
              <path d={wedgePath(targetAngle - 15, targetAngle - 5)} fill="#7C3AED" />
              <path d={wedgePath(targetAngle + 5, targetAngle + 15)} fill="#7C3AED" />
              {/* 4 pts Center Bullseye */}
              <path d={wedgePath(targetAngle - 5, targetAngle + 5)} fill="#10B981" />

              {/* Score labels along arc */}
              {[
                { deg: targetAngle - 20, txt: '2' },
                { deg: targetAngle - 10, txt: '3' },
                { deg: targetAngle, txt: '4' },
                { deg: targetAngle + 10, txt: '3' },
                { deg: targetAngle + 20, txt: '2' },
              ].map((lbl) => {
                const pt = polar(CX, CY, OUTER_R - 30, lbl.deg);
                return (
                  <text
                    key={lbl.deg}
                    x={pt.x}
                    y={pt.y + 4}
                    textAnchor="middle"
                    className="fill-white font-extrabold text-[14px] drop-shadow"
                  >
                    {lbl.txt}
                  </text>
                );
              })}
            </g>
          )}

          {/* Semicircle outer border */}
          <path
            d={wedgePath(0, 180)}
            fill="none"
            stroke="currentColor"
            className="text-slate-300 dark:text-white/15"
            strokeWidth={2.5}
          />

          {/* Needle */}
          <g className={dragging ? '' : 'transition-all duration-150'}>
            <line
              x1={CX}
              y1={CY}
              x2={tip.x}
              y2={tip.y}
              stroke="#EF4444"
              strokeWidth={5}
              strokeLinecap="round"
            />
            <circle cx={tip.x} cy={tip.y} r={9} fill="#EF4444" stroke="#FFFFFF" strokeWidth={3} />
          </g>

          {/* Center hub knob */}
          <circle cx={CX} cy={CY} r={34} fill="#14141C" stroke="#E9D5FF" strokeWidth={3} />
          <text
            x={CX}
            y={CY + 5}
            textAnchor="middle"
            className="fill-white font-extrabold text-[13px] tabular-nums"
          >
            {needleAngle}°
          </text>
        </svg>

        {!showTarget && (
          <div className="pointer-events-none absolute top-4 right-4 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/85 dark:bg-[#14141C]/85 border border-slate-200 dark:border-white/10 text-[10px] font-extrabold text-slate-500">
            <Lock className="w-3 h-3" /> Fechado
          </div>
        )}
      </div>

      {/* Left ↔ Right Opposition Labels */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-gradient-to-br from-[#6D28D9]/12 to-[#C084FC]/18 dark:from-[#6D28D9]/35 dark:to-[#C084FC]/20 border border-[#C084FC]/40 px-3 py-2 text-left">
          <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#6D28D9] dark:text-[#E9D5FF]">
            ← Esquerda (0°)
          </p>
          <p className="font-display font-bold text-sm sm:text-lg text-slate-900 dark:text-white leading-tight mt-0.5">
            {leftLabel}
          </p>
        </div>
        <div className="rounded-2xl bg-gradient-to-bl from-emerald-500/15 to-teal-400/10 dark:from-emerald-500/30 dark:to-teal-500/15 border border-emerald-500/35 px-3 py-2 text-right">
          <p className="text-[9px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Direita (180°) →
          </p>
          <p className="font-display font-bold text-sm sm:text-lg text-slate-900 dark:text-white leading-tight mt-0.5">
            {rightLabel}
          </p>
        </div>
      </div>

      {/* Precision Controls */}
      {interactive && (
        <div className="flex items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => nudge(-5)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-extrabold hover:bg-slate-200 dark:hover:bg-white/15 active:scale-95"
          >
            -5°
          </button>
          <button
            type="button"
            onClick={() => nudge(-1)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 active:scale-95"
            aria-label="Mover 1 grau para esquerda"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-bold text-slate-500 px-1.5 hidden sm:inline">
            Arraste o arco ou ajuste
          </span>
          <button
            type="button"
            onClick={() => nudge(1)}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 active:scale-95"
            aria-label="Mover 1 grau para direita"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => nudge(5)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-extrabold hover:bg-slate-200 dark:hover:bg-white/15 active:scale-95"
          >
            +5°
          </button>
        </div>
      )}
    </div>
  );
};
