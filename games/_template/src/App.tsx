import React, { useEffect, useState } from 'react';
import {
  applyTheme,
  ensureAnonymousAuth,
  getSavedTheme,
  getUrlRoomParams,
  reportGameResult,
  returnToHubLobby,
  subscribeHubRoom,
  type HubRoom,
} from '@hub/game-sdk';

export default function App() {
  const { roomCode } = getUrlRoomParams();
  const [uid, setUid] = useState<string | null>(null);
  const [hubRoom, setHubRoom] = useState<HubRoom | null>(null);

  useEffect(() => {
    applyTheme(getSavedTheme());
    ensureAnonymousAuth()
      .then((u) => setUid(u.uid))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!roomCode || !uid) return undefined;
    return subscribeHubRoom(roomCode, setHubRoom);
  }, [roomCode, uid]);

  const isHost = Boolean(uid && hubRoom?.meta?.hostId === uid);

  const handleFinishDemo = async () => {
    if (!hubRoom || !isHost) return;
    const players = Object.values(hubRoom.players || {});
    await reportGameResult({
      matchId: `template_${roomCode}_${Date.now()}`,
      roomCode,
      gameId: '_template',
      gameName: 'Jogo Template',
      winnerLabel: players[0]?.name || 'Vencedor',
      players: players.map((p, idx) => ({
        uid: p.id,
        name: p.name,
        avatarIcon: p.avatarIcon,
        avatarColor: p.avatarColor,
        score: idx === 0 ? 10 : 5,
        won: idx === 0,
      })),
    });
    await returnToHubLobby(roomCode, true);
  };

  return (
    <div style={{ maxWidth: 640, margin: '40px auto', padding: 24, fontFamily: 'sans-serif' }}>
      <h1>Template de Jogo — Heid Gameboard</h1>
      <p>Sala do Hub: <strong>{roomCode || 'Nenhuma (aberto direto)'}</strong></p>
      <p>Jogadores no Lobby: {Object.keys(hubRoom?.players || {}).length}</p>
      <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
        {isHost && (
          <button type="button" onClick={handleFinishDemo}>
            Reportar Resultado & Voltar ao Hub
          </button>
        )}
        <button type="button" onClick={() => returnToHubLobby(roomCode, isHost)}>
          Voltar ao Lobby do Hub
        </button>
      </div>
    </div>
  );
}
