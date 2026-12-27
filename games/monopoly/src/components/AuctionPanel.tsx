import React, { useEffect, useState } from 'react';
import { Gavel, Clock, XCircle } from 'lucide-react';
import type { MonopolyRoomState } from '../types';
import {
  foldAuctionAction,
  placeAuctionBidAction,
  resolveAuctionIfExpiredAction,
} from '../services/monopolyService';
import { monopolySound } from '../utils/sound';

interface Props {
  state: MonopolyRoomState;
  uid: string;
}

export default function AuctionPanel({ state, uid }: Props) {
  const auction = state.auction;
  const [secLeft, setSecLeft] = useState(10);

  useEffect(() => {
    if (!auction?.active) return undefined;
    const tick = () => {
      const diff = Math.max(0, auction.endsAt - Date.now());
      setSecLeft(Math.ceil(diff / 1000));
      if (diff <= 0) {
        resolveAuctionIfExpiredAction(state.meta.code).catch(() => {});
      }
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [auction?.endsAt, auction?.active, state.meta.code]);

  if (!auction?.active) return null;

  const space = state.boardConfig.spaces[auction.spaceIndex];
  const sym = state.boardConfig.currencySymbol;
  const me = state.players[uid];
  const folded = Boolean(auction.foldedIds?.[uid]);
  const isHighest = auction.highestBidderId === uid;
  const highestBidder = auction.highestBidderId
    ? state.players[auction.highestBidderId]
    : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-md overflow-hidden border-2 border-[#7C3AED]">
        <div className="p-4 bg-gradient-to-r from-[#6D28D9] to-[#10B981] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gavel className="w-5 h-5" />
            <h3 className="font-display font-bold text-xl">Leilão ao Vivo!</h3>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/25 font-extrabold text-sm tabular-nums">
            <Clock className="w-4 h-4" /> {secLeft}s
          </span>
        </div>

        <div className="p-5 space-y-4 text-center">
          <div>
            <p className="text-xs font-bold uppercase text-slate-400">Propriedade em disputa</p>
            <h4 className="font-display font-bold text-2xl">{space?.name}</h4>
            <p className="text-xs text-slate-500">Valor de tabela: {sym} {space?.price}</p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-white/5 p-4 space-y-1">
            <p className="text-xs font-extrabold uppercase text-slate-400">Maior Lance Atual</p>
            <p className="font-display font-bold text-3xl text-emerald-500 tabular-nums">
              {sym} {auction.highestBid}
            </p>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {highestBidder ? `${highestBidder.avatarIcon} ${highestBidder.name}` : 'Nenhum lance ainda'}
            </p>
          </div>

          {me && !me.bankrupt && !folded ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {[10, 50, 100].map((inc) => {
                  const target = auction.highestBid + inc;
                  return (
                    <button
                      key={inc}
                      type="button"
                      disabled={me.money < target || isHighest}
                      onClick={() => {
                        monopolySound.bid();
                        placeAuctionBidAction(state.meta.code, uid, inc);
                      }}
                      className="btn-emerald text-sm py-3"
                    >
                      +{sym} {inc}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={isHighest}
                onClick={() => foldAuctionAction(state.meta.code, uid)}
                className="btn-ghost w-full text-xs text-rose-500"
              >
                <XCircle className="w-4 h-4" />
                {isHighest ? 'Você tem o maior lance!' : 'Desistir deste leilão'}
              </button>
            </div>
          ) : (
            <p className="text-xs font-bold text-slate-500">
              Você desistiu (ou está falido). Aguardando encerramento do leilão...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
