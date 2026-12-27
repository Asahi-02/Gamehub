import React, { useState } from 'react';
import { X, ArrowLeftRight, Check, RefreshCw } from 'lucide-react';
import type { MonopolyRoomState, TradeOffer } from '../types';
import { groupHasAnyBuildings } from '../utils/boardValidator';
import { proposeTradeAction, respondTradeAction } from '../services/monopolyService';

interface Props {
  state: MonopolyRoomState;
  uid: string;
  onClose: () => void;
  initialTargetUid?: string;
  initialRequestSpaceIndex?: number | null;
  onProposeTrade?: (offer: Omit<TradeOffer, 'id' | 'status' | 'createdAt'>) => Promise<void> | void;
  onRespondTrade?: (actorUid: string, accept: boolean) => Promise<void> | void;
}

export default function TradeModal({
  state,
  uid,
  onClose,
  initialTargetUid,
  initialRequestSpaceIndex = null,
  onProposeTrade,
  onRespondTrade,
}: Props) {
  const activeTrade = state.activeTrade;
  const otherPlayers = Object.values(state.players || {}).filter(
    (p) => p.id !== uid && !p.bankrupt
  );
  const sym = state.boardConfig.currencySymbol;
  const code = state.meta.code;

  const [targetUid, setTargetUid] = useState(
    initialTargetUid && otherPlayers.some((p) => p.id === initialTargetUid)
      ? initialTargetUid
      : otherPlayers[0]?.id || ''
  );
  const [offerMoney, setOfferMoney] = useState(0);
  const [requestMoney, setRequestMoney] = useState(0);
  const [offerSpaces, setOfferSpaces] = useState<number[]>([]);
  const [requestSpaces, setRequestSpaces] = useState<number[]>(
    initialRequestSpaceIndex !== null && initialRequestSpaceIndex !== undefined
      ? [initialRequestSpaceIndex]
      : []
  );
  const [offerJailCards, setOfferJailCards] = useState(0);
  const [requestJailCards, setRequestJailCards] = useState(0);
  const [counterMode, setCounterMode] = useState(false);

  const me = state.players[uid];
  const target = state.players[targetUid];

  const mySpaces = Object.entries(state.ownership || {})
    .filter(([, own]) => own.ownerId === uid)
    .map(([idx]) => state.boardConfig.spaces[Number(idx)])
    .filter(Boolean);

  const targetSpaces = Object.entries(state.ownership || {})
    .filter(([, own]) => own.ownerId === targetUid)
    .map(([idx]) => state.boardConfig.spaces[Number(idx)])
    .filter(Boolean);

  const toggleIdx = (list: number[], setList: (v: number[]) => void, idx: number) => {
    setList(list.includes(idx) ? list.filter((x) => x !== idx) : [...list, idx]);
  };

  // Incoming or outgoing active trade view (unless user clicked Counteroffer)
  if (activeTrade && activeTrade.status === 'PENDING' && !counterMode) {
    const fromP = state.players[activeTrade.fromUid];
    const toP = state.players[activeTrade.toUid];
    const isRecipient = activeTrade.toUid === uid;
    const isSender = activeTrade.fromUid === uid;

    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="surface-card w-full max-w-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-xl flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-[#7C3AED]" /> Proposta de Negociação
            </h3>
            <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 space-y-1.5">
              <p className="font-extrabold text-emerald-700 dark:text-emerald-300">
                {fromP?.avatarIcon} {fromP?.name} oferece:
              </p>
              {activeTrade.offerMoney > 0 && <p>• {sym} {activeTrade.offerMoney}</p>}
              {activeTrade.offerJailCards > 0 && <p>• {activeTrade.offerJailCards}x Saia da Prisão</p>}
              {(activeTrade.offerSpaces || []).map((idx) => (
                <p key={idx}>• {state.boardConfig.spaces[idx]?.name}</p>
              ))}
            </div>
            <div className="rounded-2xl bg-violet-500/10 border border-violet-500/30 p-3.5 space-y-1.5">
              <p className="font-extrabold text-[#7C3AED] dark:text-[#C084FC]">
                {toP?.avatarIcon} {toP?.name} entrega:
              </p>
              {activeTrade.requestMoney > 0 && <p>• {sym} {activeTrade.requestMoney}</p>}
              {activeTrade.requestJailCards > 0 && <p>• {activeTrade.requestJailCards}x Saia da Prisão</p>}
              {(activeTrade.requestSpaces || []).map((idx) => (
                <p key={idx}>• {state.boardConfig.spaces[idx]?.name}</p>
              ))}
            </div>
          </div>

          {isRecipient ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (onRespondTrade) await onRespondTrade(uid, true);
                  else await respondTradeAction(code, uid, true);
                  onClose();
                }}
                className="btn-emerald flex-1 text-sm"
              >
                <Check className="w-4 h-4" /> Aceitar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTargetUid(activeTrade.fromUid);
                  setOfferMoney(activeTrade.requestMoney);
                  setRequestMoney(activeTrade.offerMoney);
                  setOfferSpaces(activeTrade.requestSpaces || []);
                  setRequestSpaces(activeTrade.offerSpaces || []);
                  setOfferJailCards(activeTrade.requestJailCards || 0);
                  setRequestJailCards(activeTrade.offerJailCards || 0);
                  setCounterMode(true);
                }}
                className="btn-lilac text-sm"
              >
                <RefreshCw className="w-4 h-4" /> Contraproposta
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (onRespondTrade) await onRespondTrade(uid, false);
                  else await respondTradeAction(code, uid, false);
                  onClose();
                }}
                className="btn-ghost text-rose-500 text-sm"
              >
                Recusar
              </button>
            </div>
          ) : isSender ? (
            <button
              type="button"
              onClick={async () => {
                if (onRespondTrade) await onRespondTrade(uid, false);
                else await respondTradeAction(code, uid, false);
                onClose();
              }}
              className="btn-ghost w-full text-rose-500 text-sm"
            >
              Cancelar Minha Proposta
            </button>
          ) : (
            <p className="text-xs text-center text-slate-500">
              Aguardando resposta de {toP?.name}...
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="surface-card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <h3 className="font-display font-bold text-xl flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-[#7C3AED]" />
            {counterMode ? 'Enviar Contraproposta' : 'Nova Negociação'}
          </h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label className="text-xs font-extrabold uppercase text-slate-500">Negociar com:</label>
            <select
              value={targetUid}
              onChange={(e) => {
                setTargetUid(e.target.value);
                setRequestSpaces([]);
              }}
              className="input-field mt-1 text-sm font-bold"
            >
              {otherPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.avatarIcon} {p.name} ({sym} {p.money})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* My Offer */}
            <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/30 p-4 space-y-3">
              <p className="font-bold text-sm text-emerald-700 dark:text-emerald-300">
                Você oferece ({sym} {me?.money} disp.)
              </p>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Dinheiro ({sym})</label>
                <input
                  type="number"
                  min={0}
                  max={me?.money || 0}
                  value={offerMoney}
                  onChange={(e) => setOfferMoney(Math.max(0, Math.min(me?.money || 0, Number(e.target.value) || 0)))}
                  className="input-field text-sm py-1.5 mt-1"
                />
              </div>
              {(me?.jailCards || 0) > 0 && (
                <label className="flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={offerJailCards > 0}
                    onChange={(e) => setOfferJailCards(e.target.checked ? 1 : 0)}
                  />
                  Incluir carta Saia da Prisão
                </label>
              )}
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {mySpaces.map((sp) => {
                  const blocked = Boolean(sp.group && groupHasAnyBuildings(state, sp.group));
                  const checked = offerSpaces.includes(sp.index);
                  return (
                    <label
                      key={sp.index}
                      className={`flex items-center justify-between gap-2 text-xs p-1.5 rounded-lg ${
                        blocked ? 'opacity-40' : 'cursor-pointer hover:bg-white/40 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate font-semibold">{sp.name} {blocked && '(tem casas)'}</span>
                      <input
                        type="checkbox"
                        disabled={blocked}
                        checked={checked}
                        onChange={() => toggleIdx(offerSpaces, setOfferSpaces, sp.index)}
                      />
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Request from Target */}
            <div className="rounded-2xl bg-violet-500/5 border border-violet-500/30 p-4 space-y-3">
              <p className="font-bold text-sm text-[#7C3AED] dark:text-[#C084FC]">
                Você pede de {target?.name} ({sym} {target?.money || 0})
              </p>
              <div>
                <label className="text-[11px] font-bold text-slate-500">Dinheiro ({sym})</label>
                <input
                  type="number"
                  min={0}
                  max={target?.money || 0}
                  value={requestMoney}
                  onChange={(e) =>
                    setRequestMoney(Math.max(0, Math.min(target?.money || 0, Number(e.target.value) || 0)))
                  }
                  className="input-field text-sm py-1.5 mt-1"
                />
              </div>
              {(target?.jailCards || 0) > 0 && (
                <label className="flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={requestJailCards > 0}
                    onChange={(e) => setRequestJailCards(e.target.checked ? 1 : 0)}
                  />
                  Pedir carta Saia da Prisão
                </label>
              )}
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {targetSpaces.map((sp) => {
                  const blocked = Boolean(sp.group && groupHasAnyBuildings(state, sp.group));
                  const checked = requestSpaces.includes(sp.index);
                  return (
                    <label
                      key={sp.index}
                      className={`flex items-center justify-between gap-2 text-xs p-1.5 rounded-lg ${
                        blocked ? 'opacity-40' : 'cursor-pointer hover:bg-white/40 dark:hover:bg-white/5'
                      }`}
                    >
                      <span className="truncate font-semibold">{sp.name} {blocked && '(tem casas)'}</span>
                      <input
                        type="checkbox"
                        disabled={blocked}
                        checked={checked}
                        onChange={() => toggleIdx(requestSpaces, setRequestSpaces, sp.index)}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost text-sm">
            Cancelar
          </button>
          <button
            type="button"
            disabled={!targetUid}
            onClick={async () => {
              const payload = {
                fromUid: uid,
                toUid: targetUid,
                offerMoney,
                requestMoney,
                offerSpaces,
                requestSpaces,
                offerJailCards,
                requestJailCards,
              };
              if (onProposeTrade) await onProposeTrade(payload);
              else await proposeTradeAction(code, payload);
              onClose();
            }}
            className="btn-primary text-sm"
          >
            Enviar Proposta
          </button>
        </div>
      </div>
    </div>
  );
}
