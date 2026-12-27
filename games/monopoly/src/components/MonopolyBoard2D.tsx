import React, { useEffect, useRef, useState } from 'react';
import { Home, Building2, Sparkles, Coins } from 'lucide-react';
import type { BoardSpace, MonopolyRoomState } from '../types';

interface Props {
  state: MonopolyRoomState;
  onSelectSpace: (spaceIndex: number) => void;
}

const PIP_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({ value, animKey }: { value: number; animKey: string }) {
  const pips = PIP_LAYOUTS[value] || [4];
  return (
    <div
      key={animKey}
      className="animate-dice-tumble w-8 h-8 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-white dark:bg-[#1E1E2B] border-2 border-[#7C3AED]/60 shadow-lg grid grid-cols-3 grid-rows-3 p-1 sm:p-2 gap-0.5"
      aria-label={`Dado ${value}`}
    >
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full self-center justify-self-center transition-opacity ${
            pips.includes(idx)
              ? 'bg-gradient-to-br from-[#6D28D9] to-[#10B981] dark:from-[#C084FC] dark:to-[#10B981] opacity-100'
              : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
}

function getGridPosition(index: number): { col: number; row: number } {
  if (index <= 10) return { col: 11 - index, row: 11 }; // 0 (bottom-right) -> 10 (bottom-left)
  if (index <= 20) return { col: 1, row: 11 - (index - 10) }; // 11 -> 20 (top-left)
  if (index <= 30) return { col: 1 + (index - 20), row: 1 }; // 21 -> 30 (top-right)
  return { col: 11, row: 1 + (index - 30) }; // 31 -> 39 (right col)
}

function getSpaceEmoji(space: BoardSpace): string {
  switch (space.type) {
    case 'GO':
      return '🏁';
    case 'JAIL':
      return '🔒';
    case 'FREE_PARKING':
      return '🅿️';
    case 'GO_TO_JAIL':
      return '🚔';
    case 'CHANCE':
      return '❓';
    case 'CHEST':
      return '💰';
    case 'TAX':
      return '🧾';
    case 'STATION':
      return '🚆';
    case 'UTILITY':
      return '⚡';
    default:
      return '';
  }
}

export default function MonopolyBoard2D({ state, onSelectSpace }: Props) {
  const {
    boardConfig,
    ownership,
    players,
    lastDice,
    freeParkingPot,
    bankHouses,
    bankHotels,
    lastCardDrawn,
    lastMove,
    logs,
  } = state;
  const sym = boardConfig.currencySymbol;
  const activePlayers = Object.values(players || {}).filter((p) => !p.bankrupt);

  // Step-by-step pawn walking animation
  const [visualPositions, setVisualPositions] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    Object.values(players || {}).forEach((p) => {
      map[p.id] = p.position;
    });
    return map;
  });
  const [hoppingUid, setHoppingUid] = useState<string | null>(null);
  const [stepHighlightIdx, setStepHighlightIdx] = useState<number | null>(null);
  const lastMoveIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!lastMove?.id || lastMove.id === lastMoveIdRef.current) {
      // Keep non-animating players in sync with authoritative state
      setVisualPositions((prev) => {
        const next = { ...prev };
        let changed = false;
        Object.values(players || {}).forEach((p) => {
          if (next[p.id] === undefined) {
            next[p.id] = p.position;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
      return undefined;
    }

    lastMoveIdRef.current = lastMove.id;

    // If teleport (jail or zero steps), jump straight there with hop
    if (!lastMove.steps || lastMove.steps <= 0 || Date.now() - lastMove.timestamp > 8000) {
      setVisualPositions((prev) => ({ ...prev, [lastMove.uid]: lastMove.to }));
      setHoppingUid(lastMove.uid);
      const t = setTimeout(() => setHoppingUid(null), 320);
      return () => clearTimeout(t);
    }

    let step = 0;
    const totalSteps = lastMove.steps;
    const movingUid = lastMove.uid;
    const startPos = lastMove.from;

    setHoppingUid(movingUid);
    const interval = setInterval(() => {
      step += 1;
      const curPos = (startPos + step) % 40;
      setVisualPositions((prev) => ({ ...prev, [movingUid]: curPos }));
      setStepHighlightIdx(curPos);

      if (step >= totalSteps) {
        clearInterval(interval);
        // Ensure final position matches authoritative state (e.g. if Chance card moved them again!)
        const finalPos = state.players?.[movingUid]?.position ?? lastMove.to;
        setTimeout(() => {
          setVisualPositions((prev) => ({ ...prev, [movingUid]: finalPos }));
          setHoppingUid(null);
          setStepHighlightIdx(null);
        }, 160);
      }
    }, 85);

    return () => clearInterval(interval);
  }, [lastMove?.id]);

  // Sync remaining players when positions change without lastMove (e.g., reset to lobby)
  useEffect(() => {
    if (hoppingUid) return;
    setVisualPositions((prev) => {
      const next: Record<string, number> = {};
      let changed = false;
      Object.values(players || {}).forEach((p) => {
        next[p.id] = p.position;
        if (prev[p.id] !== p.position) changed = true;
      });
      return changed ? next : prev;
    });
  }, [players, hoppingUid]);

  const isDouble = Boolean(lastDice && lastDice[0] === lastDice[1]);

  return (
    <div className="w-full">
      <div
        className="mx-auto w-full grid grid-cols-11 grid-rows-11 gap-[2px] sm:gap-1 bg-slate-300/80 dark:bg-white/10 p-1 sm:p-1.5 rounded-2xl sm:rounded-3xl border-2 border-slate-300 dark:border-white/15 shadow-xl select-none"
        style={{ aspectRatio: '1 / 1', maxWidth: 'min(100%, calc(100dvh - 5.2rem))' }}
      >
        {boardConfig.spaces.map((space) => {
          const { col, row } = getGridPosition(space.index);
          const own = ownership?.[space.index];
          const owner = own ? players?.[own.ownerId] : null;
          const pawnsHere = activePlayers.filter(
            (p) => (visualPositions[p.id] ?? p.position) === space.index
          );
          const isCorner = space.index % 10 === 0;
          const isPending = state.pendingSpaceIndex === space.index;
          const isStepping = stepHighlightIdx === space.index;

          return (
            <button
              key={space.index}
              type="button"
              onClick={() => onSelectSpace(space.index)}
              style={{
                gridColumn: col,
                gridRow: row,
                boxShadow: owner ? `inset 0 0 0 2px ${owner.avatarColor}` : undefined,
              }}
              className={`relative flex flex-col justify-between overflow-hidden rounded-lg sm:rounded-xl text-left transition-all duration-150 hover:scale-[1.06] hover:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] bg-white dark:bg-[#14141C] ${
                isCorner ? 'p-1 sm:p-1.5' : 'p-0.5 sm:p-1'
              } ${own?.mortgaged ? 'opacity-60' : ''} ${
                isPending
                  ? 'ring-2 ring-emerald-500 z-10'
                  : isStepping
                  ? 'ring-2 ring-[#C084FC] scale-[1.05] z-20'
                  : ''
              }`}
              title={`${space.name}${space.price ? ` (${sym} ${space.price})` : ''}`}
            >
              {/* Color strip for properties */}
              {space.colorHex && (
                <div
                  className="w-full h-1.5 sm:h-2.5 rounded-[2px] sm:rounded-sm shrink-0 flex items-center justify-center gap-0.5 px-0.5"
                  style={{ backgroundColor: space.colorHex }}
                >
                  {own && own.houses > 0 && own.houses < 5 && (
                    <span className="hidden sm:inline text-[8px] font-black text-white drop-shadow">
                      {'🏠'.repeat(own.houses)}
                    </span>
                  )}
                  {own && own.houses === 5 && (
                    <span className="hidden sm:inline text-[8px] font-black text-amber-200 drop-shadow">🏨</span>
                  )}
                </div>
              )}

              {/* Name & Icon */}
              <div className="flex-1 flex flex-col items-center justify-center text-center px-0.5 leading-none sm:leading-tight">
                {getSpaceEmoji(space) && (
                  <span className={isCorner ? 'text-xs sm:text-xl' : 'text-[10px] sm:text-sm'}>
                    {getSpaceEmoji(space)}
                  </span>
                )}
                <span className="hidden sm:block text-[8px] md:text-[9px] font-extrabold text-slate-800 dark:text-slate-100 line-clamp-2">
                  {space.name}
                </span>
                {space.price && (
                  <span className="hidden sm:block text-[7px] md:text-[8px] font-bold text-slate-500 dark:text-slate-400">
                    {sym}
                    {space.price}
                  </span>
                )}
                {own?.mortgaged && (
                  <span className="text-[6px] sm:text-[7px] font-black text-amber-600 dark:text-amber-400">
                    H
                  </span>
                )}
              </div>

              {/* Player Pawns (supports up to 8 neatly) */}
              {pawnsHere.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-[1px] sm:gap-0.5 w-full">
                  {pawnsHere.map((p) => (
                    <span
                      key={p.id}
                      className={`w-3 h-3 sm:w-5 sm:h-5 rounded-full text-[7px] sm:text-xs flex items-center justify-center shadow-md border border-white dark:border-black transition-transform ${
                        hoppingUid === p.id ? 'animate-pawn-hop' : ''
                      }`}
                      style={{ backgroundColor: p.avatarColor }}
                      title={p.name}
                    >
                      {p.avatarIcon}
                    </span>
                  ))}
                </div>
              )}
            </button>
          );
        })}

        {/* Center 9x9 Board Interior */}
        <div
          style={{ gridColumn: '2 / span 9', gridRow: '2 / span 9' }}
          className="rounded-xl sm:rounded-2xl bg-gradient-to-br from-slate-50 via-white to-purple-50/60 dark:from-[#0E0E14] dark:via-[#14141C] dark:to-[#1A1326] p-2 sm:p-4 flex flex-col justify-between gap-1.5 sm:gap-3 border border-slate-200/80 dark:border-white/10 overflow-hidden"
        >
          {/* Top Brand + Stock */}
          <div className="flex flex-wrap items-center justify-between gap-1">
            <div>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-extrabold uppercase text-[#7C3AED] dark:text-[#C084FC]">
                <Sparkles className="w-3 h-3" /> {boardConfig.name}
              </span>
              <h2 className="font-display font-bold text-sm sm:text-2xl bg-gradient-to-r from-[#6D28D9] to-[#10B981] bg-clip-text text-transparent">
                Empório Magnata
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 text-[9px] sm:text-[10px] font-bold">
              {state.settings.freeParkingPot && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Coins className="w-3 h-3" /> {sym} {freeParkingPot || 0}
                </span>
              )}
              {state.settings.limitedBankStock && (
                <>
                  <span
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    title="Casas disponíveis no banco"
                  >
                    <Home className="w-3 h-3" /> {bankHouses}
                  </span>
                  <span
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/15 text-[#7C3AED] dark:text-[#C084FC]"
                    title="Hotéis disponíveis no banco"
                  >
                    <Building2 className="w-3 h-3" /> {bankHotels}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Center Dice & Last Card */}
          <div className="flex flex-col items-center justify-center gap-1.5 sm:gap-2.5 my-auto">
            {lastDice ? (
              <div className="flex flex-col items-center gap-1 sm:gap-2">
                <div className="flex items-center gap-2 sm:gap-3">
                  <DiceFace value={lastDice[0]} animKey={`d1_${lastMove?.id || lastDice.join('-')}`} />
                  <DiceFace value={lastDice[1]} animKey={`d2_${lastMove?.id || lastDice.join('-')}`} />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] sm:text-xs font-extrabold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 tabular-nums">
                    Soma: {lastDice[0] + lastDice[1]}
                  </span>
                  {isDouble && (
                    <span className="text-[10px] sm:text-xs font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 animate-card-fly">
                      🔥 DUPLO!
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-[10px] sm:text-xs font-bold text-slate-400 text-center max-w-xs">
                Toque em qualquer casa para ver sua Carta de Escritura!
              </p>
            )}

            {lastCardDrawn && (
              <div
                key={`${lastCardDrawn.deck}_${lastCardDrawn.text}_${lastMove?.id || ''}`}
                className={`animate-card-deal max-w-sm rounded-xl sm:rounded-2xl border-2 px-2.5 py-1.5 sm:px-4 sm:py-2.5 text-center shadow-lg ${
                  lastCardDrawn.deck === 'CHANCE'
                    ? 'border-[#C084FC] bg-gradient-to-br from-[#E9D5FF]/70 to-white dark:from-[#6D28D9]/35 dark:to-[#14141C]'
                    : 'border-emerald-400 bg-gradient-to-br from-emerald-100/80 to-white dark:from-emerald-500/25 dark:to-[#14141C]'
                }`}
              >
                <p className="text-[9px] sm:text-[10px] font-extrabold uppercase text-[#6D28D9] dark:text-[#E9D5FF]">
                  {lastCardDrawn.deck === 'CHANCE' ? '❓ Sorte' : '💰 Cofre'} •{' '}
                  {lastCardDrawn.playerName}
                </p>
                <p className="text-[10px] sm:text-xs font-bold text-slate-800 dark:text-slate-100 mt-0.5 line-clamp-2">
                  {lastCardDrawn.text}
                </p>
              </div>
            )}
          </div>

          {/* Mini Event Feed inside board (compact on desktop, hidden on tiny mobile center) */}
          <div className="hidden sm:block rounded-2xl bg-slate-100/80 dark:bg-black/30 p-2 max-h-24 overflow-y-auto space-y-1 text-[10px] sm:text-[11px]">
            {(logs || []).slice(0, 6).map((entry) => (
              <p
                key={entry.id}
                className="text-slate-700 dark:text-slate-300 font-medium leading-snug"
              >
                {entry.text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
