import React from 'react';
import {
  Home,
  Building2,
  Landmark,
  ArrowDownCircle,
  ArrowLeftRight,
  Sparkles,
  TrainFront,
  Zap,
} from 'lucide-react';
import type { MonopolyRoomState } from '../types';
import {
  canBuildOnSpace,
  canSellBuildingOnSpace,
  groupHasAnyBuildings,
  hasMonopoly,
} from '../utils/boardValidator';

interface TitleDeedCardProps {
  state: MonopolyRoomState;
  spaceIndex: number;
  size?: 'sm' | 'md' | 'lg';
  interactiveUid?: string | null;
  onBuild?: (spaceIndex: number) => void;
  onSell?: (spaceIndex: number) => void;
  onToggleMortgage?: (spaceIndex: number) => void;
  onRequestTrade?: (spaceIndex: number, ownerId: string) => void;
}

export default function TitleDeedCard({
  state,
  spaceIndex,
  size = 'md',
  interactiveUid = null,
  onBuild,
  onSell,
  onToggleMortgage,
  onRequestTrade,
}: TitleDeedCardProps) {
  const space = state.boardConfig.spaces[spaceIndex];
  if (!space) return null;

  const own = state.ownership?.[spaceIndex];
  const owner = own ? state.players?.[own.ownerId] : null;
  const sym = state.boardConfig.currencySymbol;
  const isOwner = Boolean(interactiveUid && own?.ownerId === interactiveUid);
  const isRivalOwned = Boolean(interactiveUid && own && own.ownerId !== interactiveUid && !state.players[own.ownerId]?.bankrupt);

  const isMonopoly = Boolean(
    space.type === 'PROPERTY' && own && hasMonopoly(state, own.ownerId, space.group)
  );
  const ownedStations =
    space.type === 'STATION' && own
      ? state.boardConfig.spaces.filter(
          (s) => s.type === 'STATION' && state.ownership?.[s.index]?.ownerId === own.ownerId
        ).length
      : 0;
  const ownedUtilities =
    space.type === 'UTILITY' && own
      ? state.boardConfig.spaces.filter(
          (s) => s.type === 'UTILITY' && state.ownership?.[s.index]?.ownerId === own.ownerId
        ).length
      : 0;

  const mv = space.mortgageValue || Math.floor((space.price || 100) / 2);
  const unmortgageCost = Math.ceil(mv * 1.1);

  const buildCheck = isOwner && interactiveUid ? canBuildOnSpace(state, interactiveUid, spaceIndex) : null;
  const sellCheck = isOwner && interactiveUid ? canSellBuildingOnSpace(state, interactiveUid, spaceIndex) : null;
  const canMortgage = Boolean(
    isOwner && own && !own.mortgaged && !groupHasAnyBuildings(state, space.group)
  );

  const headerBg =
    space.type === 'PROPERTY'
      ? space.colorHex || '#6D28D9'
      : space.type === 'STATION'
      ? '#334155'
      : space.type === 'UTILITY'
      ? '#059669'
      : '#6D28D9';

  const padCls = size === 'sm' ? 'p-2.5' : size === 'lg' ? 'p-4' : 'p-3.5';
  const titleCls = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border-2 bg-white dark:bg-[#14141C] shadow-md transition-all ${
        isMonopoly
          ? 'border-amber-400 dark:border-amber-400/80'
          : 'border-slate-300/80 dark:border-white/15'
      }`}
    >
      {/* Diagonal Mortgaged Ribbon */}
      {own?.mortgaged && (
        <div className="pointer-events-none absolute top-3 -right-9 rotate-45 bg-amber-500 text-white text-[9px] font-black tracking-widest px-9 py-1 shadow z-10 uppercase">
          HIPOTECADA
        </div>
      )}

      {/* Header Band */}
      <div
        className={`${padCls} text-white flex flex-col gap-1`}
        style={{ backgroundColor: headerBg }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-90 flex items-center gap-1">
            {space.type === 'STATION' && <TrainFront className="w-3 h-3" />}
            {space.type === 'UTILITY' && <Zap className="w-3 h-3" />}
            {space.group
              ? state.boardConfig.groupNames?.[space.group] || space.group
              : space.type === 'STATION'
              ? 'Estação / Ferrovia'
              : space.type === 'UTILITY'
              ? 'Companhia'
              : space.type}
          </span>
          {space.price && (
            <span className="px-2 py-0.5 rounded-full bg-black/25 text-[11px] font-extrabold tabular-nums">
              {sym} {space.price}
            </span>
          )}
        </div>

        <h4 className={`font-display font-bold leading-tight ${titleCls}`}>{space.name}</h4>

        {(isMonopoly || (own && own.houses > 0)) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {isMonopoly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                <Sparkles className="w-2.5 h-2.5" /> Monopólio
              </span>
            )}
            {own && own.houses > 0 && own.houses < 5 && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-black/25 text-[10px] font-bold">
                {'🏠'.repeat(own.houses)}
              </span>
            )}
            {own && own.houses === 5 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/30 text-amber-200 text-[10px] font-extrabold">
                🏨 HOTEL
              </span>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      <div className={`${padCls} space-y-2.5 text-xs ${own?.mortgaged ? 'opacity-70' : ''}`}>
        {/* Owner Row */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/10">
          <span className="text-slate-500 font-semibold">Escritura</span>
          {owner ? (
            <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
              <span
                className="w-5 h-5 rounded-full text-[11px] flex items-center justify-center border border-white/60"
                style={{ backgroundColor: owner.avatarColor }}
              >
                {owner.avatarIcon}
              </span>
              {owner.name}
            </span>
          ) : (
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              Banco (Disponível)
            </span>
          )}
        </div>

        {/* Rent Table */}
        {space.type === 'PROPERTY' && space.rents && size !== 'sm' && (
          <div className="space-y-1 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-2.5">
            {[
              { label: 'Aluguel base', value: space.rents[0], active: own && own.houses === 0 && !isMonopoly && !own.mortgaged },
              { label: 'Monopólio (2×)', value: space.rents[0] * 2, active: own && own.houses === 0 && isMonopoly && !own.mortgaged },
              { label: 'Com 1 casa', value: space.rents[1], active: own?.houses === 1 && !own.mortgaged },
              { label: 'Com 2 casas', value: space.rents[2], active: own?.houses === 2 && !own.mortgaged },
              { label: 'Com 3 casas', value: space.rents[3], active: own?.houses === 3 && !own.mortgaged },
              { label: 'Com 4 casas', value: space.rents[4], active: own?.houses === 4 && !own.mortgaged },
              { label: 'Com Hotel', value: space.rents[5], active: own?.houses === 5 && !own.mortgaged },
            ].map((row) => (
              <div
                key={row.label}
                className={`flex items-center justify-between px-2 py-0.5 rounded-lg tabular-nums ${
                  row.active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold ring-1 ring-emerald-500/30'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>{row.label}</span>
                <span className="font-bold">
                  {sym} {row.value}
                </span>
              </div>
            ))}
            <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500">
              <span>Casa / Hotel</span>
              <strong className="tabular-nums">{sym} {space.houseCost}</strong>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Hipoteca</span>
              <strong className="tabular-nums">{sym} {mv}</strong>
            </div>
          </div>
        )}

        {space.type === 'PROPERTY' && space.rents && size === 'sm' && (
          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
            <span>Aluguel base: <strong>{sym} {space.rents[0]}</strong></span>
            <span>Hotel: <strong>{sym} {space.rents[5]}</strong></span>
          </div>
        )}

        {space.type === 'STATION' && space.rents && (
          <div className="space-y-1 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-2.5">
            {space.rents.map((r, i) => {
              const active = Boolean(own && !own.mortgaged && ownedStations === i + 1);
              return (
                <div
                  key={i}
                  className={`flex justify-between px-2 py-0.5 rounded-lg tabular-nums ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold ring-1 ring-emerald-500/30'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <span>{i + 1} Estação{i > 0 ? 'ões' : ''}</span>
                  <strong>{sym} {r}</strong>
                </div>
              );
            })}
            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500">
              <span>Hipoteca</span>
              <strong>{sym} {mv}</strong>
            </div>
          </div>
        )}

        {space.type === 'UTILITY' && (
          <div className="space-y-1 rounded-xl bg-slate-50 dark:bg-white/[0.04] p-2.5">
            <div
              className={`flex justify-between px-2 py-0.5 rounded-lg ${
                own && !own.mortgaged && ownedUtilities === 1
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold ring-1 ring-emerald-500/30'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>1 Companhia</span>
              <strong>4× dados</strong>
            </div>
            <div
              className={`flex justify-between px-2 py-0.5 rounded-lg ${
                own && !own.mortgaged && ownedUtilities >= 2
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold ring-1 ring-emerald-500/30'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>2 Companhias</span>
              <strong>10× dados</strong>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-white/10 text-[11px] text-slate-500">
              <span>Hipoteca</span>
              <strong>{sym} {mv}</strong>
            </div>
          </div>
        )}

        {space.type === 'TAX' && (
          <p className="text-center font-bold text-rose-500 bg-rose-500/10 rounded-xl p-2.5">
            Pague {sym} {space.taxAmount || 100} ao banco.
          </p>
        )}

        {/* Owner Management Actions */}
        {isOwner && state.phase === 'PLAYING' && (onBuild || onSell || onToggleMortgage) && (
          <div className="space-y-1.5 pt-1">
            {space.type === 'PROPERTY' && (onBuild || onSell) && (
              <div className="grid grid-cols-2 gap-1.5">
                {onBuild && (
                  <button
                    type="button"
                    disabled={!buildCheck?.ok}
                    onClick={() => onBuild(spaceIndex)}
                    title={buildCheck?.reason}
                    className="btn-emerald text-[11px] py-2 px-2"
                  >
                    {own?.houses === 4 ? (
                      <Building2 className="w-3.5 h-3.5" />
                    ) : (
                      <Home className="w-3.5 h-3.5" />
                    )}
                    {own?.houses === 4 ? 'Hotel' : '+ Casa'}
                  </button>
                )}
                {onSell && (
                  <button
                    type="button"
                    disabled={!sellCheck?.ok}
                    onClick={() => onSell(spaceIndex)}
                    title={sellCheck?.reason}
                    className="btn-lilac text-[11px] py-2 px-2"
                  >
                    <ArrowDownCircle className="w-3.5 h-3.5" /> Vender
                  </button>
                )}
              </div>
            )}
            {space.type === 'PROPERTY' && buildCheck && !buildCheck.ok && own && own.houses < 5 && (
              <p className="text-[10px] text-slate-500 text-center leading-tight">
                {buildCheck.reason}
              </p>
            )}
            {onToggleMortgage && (
              <button
                type="button"
                disabled={
                  !own?.mortgaged
                    ? !canMortgage
                    : (state.players[interactiveUid!]?.money || 0) < unmortgageCost
                }
                onClick={() => onToggleMortgage(spaceIndex)}
                className="btn-ghost w-full text-[11px] py-2"
              >
                <Landmark className="w-3.5 h-3.5" />
                {own?.mortgaged
                  ? `Quitar (${sym} ${unmortgageCost})`
                  : `Hipotecar (+${sym} ${mv})`}
              </button>
            )}
          </div>
        )}

        {/* Rival Trade Shortcut */}
        {isRivalOwned && state.phase === 'PLAYING' && onRequestTrade && own && (
          <button
            type="button"
            onClick={() => onRequestTrade(spaceIndex, own.ownerId)}
            className="btn-lilac w-full text-xs py-2"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" /> Negociar esta Carta
          </button>
        )}
      </div>
    </div>
  );
}
