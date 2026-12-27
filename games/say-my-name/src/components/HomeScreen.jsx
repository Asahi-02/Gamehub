import React, { useState, useEffect } from 'react';
import {
  Plus,
  LogIn,
  Layers,
  Sparkles,
  AlertTriangle,
  Users,
  Zap,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import AvatarBadge from './AvatarBadge';
import { APP_NAME, AVATAR_COLORS, AVATAR_ICONS } from '../utils/constants';
import { isFirebaseConfigured } from '../firebase';

const PROFILE_KEY = 'guesswho_player_profile';

export default function HomeScreen({
  initialRoomCode = '',
  onCreateRoom,
  onJoinRoom,
  onOpenDeckManager,
  onStartLocalMode,
  loading,
  error,
}) {
  const [name, setName] = useState('');
  const [avatarIcon, setAvatarIcon] = useState(AVATAR_ICONS[0]);
  const [avatarColor, setAvatarColor] = useState(AVATAR_COLORS[0]);
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}');
      if (saved.name) setName(saved.name);
      if (saved.avatarIcon) setAvatarIcon(saved.avatarIcon);
      if (saved.avatarColor) setAvatarColor(saved.avatarColor);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode]);

  const saveProfile = () => {
    const profile = { name: name.trim(), avatarIcon, avatarColor };
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    return profile;
  };

  const handleCreate = (e) => {
    e.preventDefault();
    setLocalError('');
    if (!name.trim()) {
      setLocalError('Digite seu apelido antes de criar uma sala.');
      return;
    }
    onCreateRoom(saveProfile());
  };

  const handleJoin = (e) => {
    e.preventDefault();
    setLocalError('');
    if (!name.trim()) {
      setLocalError('Digite seu apelido antes de entrar na sala.');
      return;
    }
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4 || clean.length > 6) {
      setLocalError('O código da sala deve ter entre 4 e 6 letras.');
      return;
    }
    onJoinRoom(clean, saveProfile());
  };

  const displayError = localError || error;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 space-y-6">
      {/* Hero Banner */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E9D5FF]/70 dark:bg-[#6D28D9]/25 border border-[#C084FC]/40 text-[#6D28D9] dark:text-[#E9D5FF] text-xs font-extrabold uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5" />
          Party Game Multiplayer em Tempo Real
        </div>
        <h2 className="font-display font-bold text-4xl sm:text-5xl tracking-tight text-slate-900 dark:text-white">
          Bem-vindo ao{' '}
          <span className="bg-gradient-to-r from-[#6D28D9] via-[#A855F7] to-[#10B981] dark:from-[#C084FC] dark:via-[#E9D5FF] dark:to-[#10B981] bg-clip-text text-transparent">
            {APP_NAME}
          </span>
        </h2>
        <p className="text-slate-600 dark:text-slate-400 max-w-xl mx-auto text-sm sm:text-base">
          Descreva, resuma em uma palavra e faça mímica com seus amigos no Discord ou Google Meet. Seu celular é a carta na sua mão!
        </p>
      </div>

      {/* Firebase Config Alert */}
      {!isFirebaseConfigured && (
        <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-50 dark:bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-bold">Firebase ainda não configurado neste ambiente.</p>
            <p className="text-xs opacity-90">
              Copie <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">.env.example</code> para{' '}
              <code className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10">.env</code> com as chaves do seu projeto Firebase (Realtime Database + Anonymous Auth) para criar ou entrar em salas. Você já pode testar o <strong>Gerenciador de Baralhos</strong> normalmente!
            </p>
          </div>
        </div>
      )}

      {displayError && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
          {displayError}
        </div>
      )}

      {/* Main Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Profile Setup */}
        <div className="md:col-span-7 surface-card p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-4">
            <AvatarBadge icon={avatarIcon} color={avatarColor} size="xl" />
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                Seu Apelido
              </label>
              <input
                type="text"
                maxLength={20}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Pedro, Ana, Capitão..."
                className="input-field font-bold text-base"
              />
            </div>
          </div>

          {/* Avatar Icon Picker */}
          <div className="space-y-2">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Escolha seu Avatar
            </span>
            <div className="grid grid-cols-8 gap-1.5">
              {AVATAR_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setAvatarIcon(icon)}
                  className={`h-10 rounded-xl text-xl flex items-center justify-center transition-all ${
                    avatarIcon === icon
                      ? 'bg-[#7C3AED]/15 dark:bg-[#C084FC]/25 ring-2 ring-[#7C3AED] scale-105'
                      : 'bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/70 dark:hover:bg-white/10'
                  }`}
                >
                  {icon}
                </button>
              ))}
            </div>
          </div>

          {/* Avatar Color Picker */}
          <div className="space-y-2">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cor do Perfil
            </span>
            <div className="flex flex-wrap gap-2.5">
              {AVATAR_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAvatarColor(color)}
                  className={`w-8 h-8 rounded-full transition-transform ${
                    avatarColor === color
                      ? 'scale-110 ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#14141C] ring-slate-900 dark:ring-white'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: color }}
                  aria-label={`Cor ${color}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Actions: Create or Join */}
        <div className="md:col-span-5 flex flex-col gap-4">
          <div className="surface-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Nova Partida
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Crie uma sala privada para até 8 jogadores, escolha baralhos e envie o link para a galera.
            </p>
            <button
              type="button"
              onClick={handleCreate}
              disabled={loading || !isFirebaseConfigured}
              className="btn-primary w-full py-3.5 text-base"
            >
              <Plus className="w-5 h-5" />
              {loading ? 'Conectando...' : 'Criar Sala'}
            </button>
          </div>

          <form onSubmit={handleJoin} className="surface-card p-5 space-y-3">
            <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Entrar com Código
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                placeholder="EX: KPRTX"
                className="input-field uppercase tracking-[0.22em] font-extrabold text-center text-lg"
              />
              <button
                type="submit"
                disabled={loading || !isFirebaseConfigured}
                className="btn-emerald px-5 shrink-0"
              >
                <LogIn className="w-5 h-5" />
              </button>
            </div>
          </form>

          <button
            type="button"
            onClick={onStartLocalMode}
            className="btn-emerald w-full py-3.5 text-sm sm:text-base"
          >
            <Smartphone className="w-5 h-5" />
            Jogar Localmente (1 Aparelho / Offline)
          </button>

          <button
            type="button"
            onClick={onOpenDeckManager}
            className="btn-lilac w-full py-3.5"
          >
            <Layers className="w-5 h-5" />
            Gerenciador de Baralhos
          </button>
        </div>
      </div>

      {/* Feature Highlights */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div className="surface-card p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">Equipes ou FFA</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              3 rodadas clássicas + Rodada Relâmpago, ou Todos contra Todos com categorias rotativas.
            </p>
          </div>
        </div>

        <div className="surface-card p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-purple-500/15 text-[#7C3AED] dark:text-[#C084FC] flex items-center justify-center shrink-0">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">Tempo Sincronizado</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cronômetro sincronizado pelo relógio do servidor Firebase com efeitos sonoros finais.
            </p>
          </div>
        </div>

        <div className="surface-card p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-500/15 text-[#6D28D9] dark:text-[#E9D5FF] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">Zero Spoilers</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cartas privadas isoladas no banco: apenas quem está na vez consegue visualizar a carta.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
