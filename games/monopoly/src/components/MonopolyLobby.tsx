import React, { useRef, useState } from 'react';
import {
  Play,
  Copy,
  Check,
  Crown,
  Upload,
  Download,
  Palette,
  Zap,
  Shield,
  AlertTriangle,
} from 'lucide-react';
import type { BoardConfig, MonopolyRoomState } from '../types';
import {
  getPresetSettings,
  startMonopolyMatch,
  updateBoardConfig,
  updateMonopolySettings,
} from '../services/monopolyService';
import { exportBoardAsJson, validateBoardConfig } from '../utils/boardValidator';
import ThemeEditorModal from './ThemeEditorModal';

interface Props {
  state: MonopolyRoomState;
  uid: string;
  isHost: boolean;
}

export default function MonopolyLobby({ state, uid, isHost }: Props) {
  const [copied, setCopied] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const code = state.meta.code;
  const players = Object.values(state.players || {}).sort((a, b) => a.joinedAt - b.joinedAt);
  const { settings, boardConfig } = state;

  const handleCopy = async () => {
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleImportBoard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const check = validateBoardConfig(parsed);
      if (!check.valid) {
        setImportFeedback({ type: 'err', msg: `JSON inválido: ${check.errors.join(' | ')}` });
        return;
      }
      await updateBoardConfig(code, parsed as BoardConfig);
      setImportFeedback({ type: 'ok', msg: `Tabuleiro "${parsed.name}" carregado para toda a sala!` });
    } catch {
      setImportFeedback({ type: 'err', msg: 'Arquivo JSON malformado.' });
    }
  };

  const toggleSetting = (key: keyof typeof settings, val: unknown) => {
    if (!isHost) return;
    updateMonopolySettings(code, { ...settings, [key]: val });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
      {showEditor && (
        <ThemeEditorModal
          board={boardConfig}
          onSave={(next) => updateBoardConfig(code, next)}
          onClose={() => setShowEditor(false)}
        />
      )}

      {/* Header */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase px-2.5 py-1 rounded-full bg-[#E9D5FF] dark:bg-[#6D28D9]/30 text-[#6D28D9] dark:text-[#E9D5FF]">
            Lobby • Empório Magnata
          </span>
          <div className="flex items-center gap-3 mt-1">
            <h2 className="font-display font-bold text-3xl tracking-[0.18em]">{code}</h2>
            <span className="text-xs font-bold text-slate-500">{players.length}/8 jogadores</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleCopy} className="btn-lilac text-sm">
            {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Link Copiado!' : 'Copiar Link'}
          </button>
          {isHost && (
            <button
              type="button"
              disabled={players.length < 2}
              onClick={() => startMonopolyMatch(code)}
              className="btn-emerald text-sm px-6"
            >
              <Play className="w-4 h-4 fill-current" /> Iniciar Partida
            </button>
          )}
        </div>
      </div>

      {players.length < 2 && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          São necessários pelo menos 2 jogadores para começar (suporta até 8 jogadores).
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Mode, House Rules & Board Theme */}
        <div className="lg:col-span-7 space-y-5">
          <div className="surface-card p-5 space-y-4">
            <h3 className="font-display font-bold text-lg">Modo de Jogo</h3>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!isHost}
                onClick={() => updateMonopolySettings(code, getPresetSettings('CLASSIC'))}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  settings.preset === 'CLASSIC'
                    ? 'border-[#7C3AED] bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <Shield className="w-5 h-5 text-[#7C3AED] dark:text-[#C084FC] mb-1" />
                <p className="font-bold text-sm">Modo Clássico</p>
                <p className="text-[11px] text-slate-500">Regras fiéis, estoque 32 casas / 12 hotéis.</p>
              </button>
              <button
                type="button"
                disabled={!isHost}
                onClick={() => updateMonopolySettings(code, getPresetSettings('TURBO'))}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  settings.preset === 'TURBO'
                    ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/20'
                    : 'border-slate-200 dark:border-white/10'
                }`}
              >
                <Zap className="w-5 h-5 text-emerald-500 mb-1" />
                <p className="font-bold text-sm">Modo Rápido / Turbo</p>
                <p className="text-[11px] text-slate-500">Imóveis iniciais, tempo limite e ritmo ágil.</p>
              </button>
            </div>

            {/* Numeric Settings */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="text-[11px] font-extrabold uppercase text-slate-500">
                  Saldo Inicial ({boardConfig.currencySymbol})
                </label>
                <input
                  type="number"
                  disabled={!isHost}
                  min={500}
                  max={5000}
                  step={100}
                  value={settings.startingMoney}
                  onChange={(e) => toggleSetting('startingMoney', Number(e.target.value) || 1500)}
                  className="input-field text-sm font-bold mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-slate-500">
                  Timer por Turno
                </label>
                <select
                  disabled={!isHost}
                  value={settings.turnTimerSec}
                  onChange={(e) => toggleSetting('turnTimerSec', Number(e.target.value))}
                  className="input-field text-sm font-bold mt-1"
                >
                  <option value={0}>Desligado</option>
                  <option value={45}>45 segundos</option>
                  <option value={60}>60 segundos</option>
                  <option value={90}>90 segundos</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-extrabold uppercase text-slate-500">
                  Tempo da Partida
                </label>
                <select
                  disabled={!isHost}
                  value={settings.timeLimitMin}
                  onChange={(e) => toggleSetting('timeLimitMin', Number(e.target.value))}
                  className="input-field text-sm font-bold mt-1"
                >
                  <option value={0}>Sem limite</option>
                  <option value={30}>30 minutos</option>
                  <option value={45}>45 minutos</option>
                  <option value={60}>60 minutos</option>
                </select>
              </div>

              {settings.preset === 'TURBO' && (
                <>
                  <div>
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Imóveis Iniciais
                    </label>
                    <select
                      disabled={!isHost}
                      value={settings.turboInitialProperties}
                      onChange={(e) => toggleSetting('turboInitialProperties', Number(e.target.value))}
                      className="input-field text-sm font-bold mt-1"
                    >
                      <option value={0}>0 (padrão)</option>
                      <option value={2}>2 por jogador</option>
                      <option value={3}>3 por jogador</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-extrabold uppercase text-slate-500">
                      Limite de Rodadas
                    </label>
                    <select
                      disabled={!isHost}
                      value={settings.roundLimit}
                      onChange={(e) => toggleSetting('roundLimit', Number(e.target.value))}
                      className="input-field text-sm font-bold mt-1"
                    >
                      <option value={0}>Sem limite</option>
                      <option value={15}>15 rodadas</option>
                      <option value={25}>25 rodadas</option>
                      <option value={40}>40 rodadas</option>
                    </select>
                  </div>
                </>
              )}
            </div>

            {/* House Rules Toggles */}
            <div className="space-y-2 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <p className="text-xs font-extrabold uppercase text-slate-500">Regras da Casa</p>
              {[
                { key: 'freeParkingPot', label: 'Parada Livre acumula impostos e multas' },
                { key: 'doubleGoBonus', label: 'Bônus em dobro ao cair exatamente no Início' },
                { key: 'mandatoryAuction', label: 'Leilão obrigatório ao recusar compra' },
                { key: 'rentInJail', label: 'Permitir cobrar aluguel estando na Prisão' },
                { key: 'limitedBankStock', label: 'Estoque clássico do banco (32 casas / 12 hotéis)' },
                { key: 'fastBuild', label: 'Construção acelerada (sem exigir monopólio completo)' },
              ].map((item) => {
                const checked = Boolean(settings[item.key as keyof typeof settings]);
                return (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-white/5 text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      disabled={!isHost}
                      checked={checked}
                      onChange={(e) => toggleSetting(item.key as keyof typeof settings, e.target.checked)}
                      className="w-4 h-4 accent-[#7C3AED]"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Board Theme JSON */}
          <div className="surface-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-lg">Tema do Tabuleiro</h3>
                <p className="text-xs text-slate-500">
                  Ativo: <strong className="text-[#7C3AED] dark:text-[#C084FC]">{boardConfig.name}</strong> ({boardConfig.currencySymbol})
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportBoard}
                  className="hidden"
                />
                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="btn-ghost text-xs"
                    >
                      <Upload className="w-3.5 h-3.5" /> Importar JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowEditor(true)}
                      className="btn-lilac text-xs py-2"
                    >
                      <Palette className="w-3.5 h-3.5" /> Editar Tema
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => exportBoardAsJson(boardConfig)}
                  className="btn-ghost text-xs"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar
                </button>
              </div>
            </div>
            {importFeedback && (
              <p
                className={`text-xs font-bold ${
                  importFeedback.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'
                }`}
              >
                {importFeedback.msg}
              </p>
            )}
          </div>
        </div>

        {/* Right: Players */}
        <div className="lg:col-span-5 surface-card p-5 space-y-4">
          <h3 className="font-display font-bold text-lg">
            Jogadores ({players.length}/8)
          </h3>
          <div className="space-y-2.5">
            {players.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                    style={{
                      backgroundColor: `${p.avatarColor}33`,
                      border: `2px solid ${p.avatarColor}`,
                    }}
                  >
                    {p.avatarIcon}
                  </div>
                  <span className="font-bold text-sm truncate">
                    {p.name}
                    {p.id === uid && ' (você)'}
                  </span>
                  {p.id === state.meta.hostId && (
                    <Crown className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                </div>
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    p.online ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
              </div>
            ))}
          </div>
          {!isHost && (
            <p className="text-xs text-center font-semibold text-slate-500 pt-2">
              Aguardando o anfitrião iniciar o Empório Magnata...
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
