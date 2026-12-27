import React, { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import type { FakeArtistStroke } from '../fakeArtistEngine';

export interface DrawingCanvasProps {
  strokes: FakeArtistStroke[];
  canDraw: boolean;
  myColor: string;
  statusLabel: string;
  statusColor?: string;
  onCompleteStroke: (points: [number, number][]) => void;
}

const LOGICAL_W = 800;
const LOGICAL_H = 560;

export const DrawingCanvas: React.FC<DrawingCanvasProps> = ({
  strokes,
  canDraw,
  myColor,
  statusLabel,
  statusColor,
  onCompleteStroke,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activePointsRef = useRef<[number, number][]>([]);
  const drawingRef = useRef(false);
  const [renderTick, setRenderTick] = useState(0);

  // Redraw whenever committed strokes or active pointer stroke changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle paper dot grid background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    for (let x = 28; x < LOGICAL_W; x += 36) {
      for (let y = 28; y < LOGICAL_H; y += 36) {
        ctx.beginPath();
        ctx.arc(x, y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const drawStroke = (pts: [number, number][], color: string, width = 7) => {
      if (!pts || pts.length === 0) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * LOGICAL_W, pts[0][1] * LOGICAL_H);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0] * LOGICAL_W, pts[i][1] * LOGICAL_H);
      }
      if (pts.length === 1) {
        ctx.lineTo(pts[0][0] * LOGICAL_W + 0.5, pts[0][1] * LOGICAL_H + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    };

    (strokes || []).forEach((s) => drawStroke(s.points, s.color, 7));

    if (activePointsRef.current.length > 0) {
      drawStroke(activePointsRef.current, myColor, 8);
    }
  }, [strokes, myColor, renderTick]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return [Number(x.toFixed(3)), Number(y.toFixed(3))];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    activePointsRef.current = [pt];
    setRenderTick((t) => t + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canDraw) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const prev = activePointsRef.current[activePointsRef.current.length - 1];
    if (prev) {
      const dist = Math.hypot(pt[0] - prev[0], pt[1] - prev[1]);
      if (dist < 0.008) return;
    }
    activePointsRef.current.push(pt);
    setRenderTick((t) => t + 1);
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const pts = [...activePointsRef.current];
    activePointsRef.current = [];
    setRenderTick((t) => t + 1);
    if (pts.length >= 2) {
      onCompleteStroke(pts);
    }
  };

  return (
    <div className="relative w-full max-w-[680px] mx-auto rounded-3xl overflow-hidden border-2 border-slate-200 dark:border-white/15 bg-white shadow-inner">
      <canvas
        ref={canvasRef}
        width={LOGICAL_W}
        height={LOGICAL_H}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className={`block w-full aspect-[10/7] max-h-[46dvh] select-none ${
          canDraw ? 'cursor-crosshair' : 'cursor-default'
        }`}
        style={{ touchAction: canDraw ? 'none' : 'auto' }}
        aria-label="Tela de desenho compartilhada"
      />

      <div
        className="pointer-events-none absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold shadow-md border backdrop-blur-sm"
        style={{
          backgroundColor: 'rgba(255,255,255,0.92)',
          borderColor: statusColor || myColor,
          color: '#0F172A',
        }}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: statusColor || myColor }}
        />
        {canDraw && <Pencil className="w-3 h-3" />}
        <span>{statusLabel}</span>
      </div>
    </div>
  );
};
