import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import HomeScreen from './components/HomeScreen';
import DeckManager from './components/DeckManager';
import LobbyScreen from './components/LobbyScreen';
import DraftScreen from './components/DraftScreen';
import GameScreen from './components/GameScreen';
import LightningScreen from './components/LightningScreen';
import ScoreboardScreen from './components/ScoreboardScreen';
import LocalGameMode from './components/LocalGameMode';
import { useTheme } from './hooks/useTheme';
import { useServerTimeOffset } from './hooks/useServerTime';
import { useRoom } from './hooks/useRoom';
import {
  applyPreferences,
  ConnectionStatusBanner,
  getSavedPreferences,
  getSavedProfile,
  getUrlRoomParams,
} from '@hub/game-sdk';
import { getAllAvailableDecks } from './utils/deckStorage';
import { createRoom, joinRoom, leaveRoom } from './services/roomService';
import { PHASES } from './utils/constants';
import { Loader2 } from 'lucide-react';

function getInitialRoomParam() {
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase();
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const serverOffset = useServerTimeOffset();

  const [inviteCode] = useState(getInitialRoomParam);
  const [activeRoomCode, setActiveRoomCode] = useState('');
  const [localMode, setLocalMode] = useState(false);
  const [showDeckManager, setShowDeckManager] = useState(false);
  const [decks, setDecks] = useState([]);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState('');

  const {
    user,
    authReady,
    authError,
    roomLoaded,
    roomExists,
    isHost,
    isActivePlayer,
    room,
    privateData,
    secretState,
  } = useRoom(activeRoomCode);

  const refreshDecks = useCallback(async () => {
    try {
      const list = await getAllAvailableDecks();
      setDecks(list);
    } catch (err) {
      console.error('Erro ao carregar baralhos:', err);
    }
  }, []);

  useEffect(() => {
    refreshDecks();
  }, [refreshDecks]);

  useEffect(() => {
    applyPreferences(getSavedPreferences());
  }, []);

  // Auto-enter room when launched from Heid Gameboard Hub (?room=CODE&fromHub=1)
  useEffect(() => {
    const { roomCode: hubCode, fromHub } = getUrlRoomParams();
    if (!fromHub || !hubCode || !user || activeRoomCode || decks.length === 0) return;
    const saved = getSavedProfile();
    if (!saved.name.trim()) return;

    const defaultDeck = decks.find((d) => d.isDefault) || decks[0];
    joinRoom(hubCode, user, saved)
      .then((c) => setActiveRoomCode(c))
      .catch(() =>
        createRoom(user, saved, defaultDeck?.meta, hubCode)
          .then((c) => setActiveRoomCode(c))
          .catch(() => {})
      );
  }, [user, decks, activeRoomCode]);

  // Keep ?room= in sync
  const updateUrlRoom = (code) => {
    const url = new URL(window.location.href);
    if (code) {
      url.searchParams.set('room', code);
    } else {
      url.searchParams.delete('room');
    }
    window.history.replaceState({}, '', url.toString());
  };

  const handleCreateRoom = async (profile) => {
    if (!user) return;
    setActionError('');
    setActionLoading(true);
    try {
      const defaultDeck = decks.find((d) => d.isDefault) || decks[0];
      const code = await createRoom(user, profile, defaultDeck?.meta);
      setActiveRoomCode(code);
      updateUrlRoom(code);
    } catch (err) {
      setActionError(err.message || 'Não foi possível criar a sala.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleJoinRoom = async (code, profile) => {
    if (!user) return;
    setActionError('');
    setActionLoading(true);
    try {
      const joinedCode = await joinRoom(code, user, profile);
      setActiveRoomCode(joinedCode);
      updateUrlRoom(joinedCode);
    } catch (err) {
      setActionError(err.message || 'Não foi possível entrar na sala.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (activeRoomCode && user && room) {
      try {
        await leaveRoom(activeRoomCode, user.uid, isHost, room.players);
      } catch {
        // ignore
      }
    }
    setActiveRoomCode('');
    setShowDeckManager(false);
    updateUrlRoom('');
  };

  // If room was deleted or not found after load
  useEffect(() => {
    if (activeRoomCode && roomLoaded && !roomExists) {
      setActionError(`A sala "${activeRoomCode}" não existe mais.`);
      setActiveRoomCode('');
      updateUrlRoom('');
    }
  }, [activeRoomCode, roomLoaded, roomExists]);

  const phase = room?.game?.phase || PHASES.LOBBY;
  const canOpenDecks = !activeRoomCode || phase === PHASES.LOBBY;

  const renderMainContent = () => {
    if (showDeckManager) {
      return (
        <DeckManager
          decks={decks}
          onDecksChanged={refreshDecks}
          onClose={() => setShowDeckManager(false)}
        />
      );
    }

    if (localMode) {
      return (
        <LocalGameMode
          decks={decks}
          onOpenDeckManager={() => setShowDeckManager(true)}
          onExit={() => setLocalMode(false)}
        />
      );
    }

    if (!activeRoomCode) {
      return (
        <HomeScreen
          initialRoomCode={inviteCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenDeckManager={() => setShowDeckManager(true)}
          onStartLocalMode={() => setLocalMode(true)}
          loading={actionLoading || !authReady}
          error={actionError || authError}
        />
      );
    }

    if (!roomLoaded || !room) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="w-8 h-8 animate-spin text-[#7C3AED]" />
          <p className="text-sm font-bold">Conectando à sala {activeRoomCode}...</p>
        </div>
      );
    }

    switch (phase) {
      case PHASES.LOBBY:
        return (
          <LobbyScreen
            room={room}
            user={user}
            isHost={isHost}
            decks={decks}
            onOpenDeckManager={() => setShowDeckManager(true)}
          />
        );

      case PHASES.DRAFT:
      case PHASES.DRAFT_FFA:
        return (
          <DraftScreen
            room={room}
            user={user}
            isHost={isHost}
            privateData={privateData}
          />
        );

      case PHASES.RODADA_1:
      case PHASES.RODADA_2:
      case PHASES.RODADA_3:
      case PHASES.FFA_RODADA_1:
      case PHASES.FFA_RODADA_2:
      case PHASES.FFA_RODADA_3:
        return (
          <GameScreen
            room={room}
            user={user}
            isHost={isHost}
            isActivePlayer={isActivePlayer}
            secretState={secretState}
            serverOffset={serverOffset}
          />
        );

      case PHASES.PRE_RELAMPAGO:
      case PHASES.RODADA_RELAMPAGO:
      case PHASES.DESEMPATE_RELAMPAGO:
        return (
          <LightningScreen
            room={room}
            user={user}
            isHost={isHost}
            isActivePlayer={isActivePlayer}
            secretState={secretState}
            serverOffset={serverOffset}
          />
        );

      case PHASES.PLACAR_1:
      case PHASES.PLACAR_2:
      case PHASES.PLACAR_RELAMPAGO:
      case PHASES.FFA_PLACAR_1:
      case PHASES.FFA_PLACAR_2:
      case PHASES.PLACAR_FINAL:
        return <ScoreboardScreen room={room} isHost={isHost} />;

      default:
        return (
          <LobbyScreen
            room={room}
            user={user}
            isHost={isHost}
            decks={decks}
            onOpenDeckManager={() => setShowDeckManager(true)}
          />
        );
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <ConnectionStatusBanner disabled={localMode} />
      <Navbar
        isDark={isDark}
        toggleTheme={toggleTheme}
        roomCode={activeRoomCode}
        isHost={isHost}
        onOpenDeckManager={canOpenDecks ? () => setShowDeckManager((v) => !v) : null}
        onLeaveRoom={activeRoomCode ? handleLeaveRoom : null}
        showDeckButton={canOpenDecks}
      />

      <main className="flex-1 pb-10">{renderMainContent()}</main>
    </div>
  );
}
