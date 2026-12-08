import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Action, GameOptions } from '../../engine';
import { GameClient, type ConnectionStatus } from '../../net/client';
import type { ChallengeInfo, ClientGameState, HeadToHead, PublicUser, RoomInfo } from '../../net/protocol';
import type { GameEvent } from '../moveText';
import type { GameController } from './controller';
import { useSelection } from './useSelection';

export interface OnlineSession {
  status: ConnectionStatus;
  online: number;
  name: string;
  user: PublicUser | null;
  stats: HeadToHead[];
  authError: string | null;
  authBusy: boolean;
  /** Shown once right after sign-up or after generating a new key. */
  recoveryKey: string | null;
  dismissRecoveryKey: () => void;
  notice: string | null;
  /** False when the server has no database: accounts there will not survive a restart. */
  persistent: boolean;
  recover: (username: string, recoveryKey: string, newPassword: string) => void;
  /** Direct challenges between signed-in players. */
  incomingChallenges: ChallengeInfo[];
  outgoingChallenge: { id: string; opponent: string } | null;
  challengeNotice: string | null;
  challenge: (toUserId: string, options: GameOptions) => void;
  cancelChallenge: () => void;
  respondChallenge: (id: string, accept: boolean) => void;
  changePassword: (currentPassword: string, newPassword: string) => void;
  newRecoveryKey: () => void;
  room: RoomInfo | null;
  state: ClientGameState | null;
  searching: boolean;
  waiting: number;
  error: string | null;
  event: GameEvent | null;
  setName: (name: string) => void;
  register: (username: string, password: string) => void;
  login: (username: string, password: string) => void;
  logout: () => void;
  createRoom: (name: string, playerCount: number, teamCount: number, options: GameOptions) => void;
  joinRoom: (code: string) => void;
  leaveRoom: () => void;
  quickMatch: () => void;
  cancelQuickMatch: () => void;
  startGame: () => void;
  retryConnection: () => void;
  controller: GameController | null;
}

/** Owns the socket and mirrors server state; builds a GameController once a game is running. */
export function useOnlineGame(): OnlineSession {
  const [client] = useState(() => new GameClient());

  const [status, setStatus] = useState<ConnectionStatus>('closed');
  const [online, setOnline] = useState(0);
  const [name, setNameState] = useState(client.name);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [stats, setStats] = useState<HeadToHead[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [persistent, setPersistent] = useState(true);
  const [incomingChallenges, setIncoming] = useState<ChallengeInfo[]>([]);
  const [outgoingChallenge, setOutgoing] = useState<{ id: string; opponent: string } | null>(null);
  const [challengeNotice, setChallengeNotice] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [state, setState] = useState<ClientGameState | null>(null);
  const [mySeat, setMySeat] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [waiting, setWaiting] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [event, setEvent] = useState<GameEvent | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [turnStartedLocal, setTurnStartedLocal] = useState(() => Date.now());
  const prevSeq = useRef(0);
  const eventId = useRef(0);

  useEffect(() => {
    const offStatus = client.onStatus(setStatus);
    const offMsg = client.onMessage((m) => {
      switch (m.type) {
        case 'welcome':
          setOnline(m.online);
          setNameState(m.name);
          setUser(m.user);
          setPersistent(m.persistent);
          break;
        case 'auth':
          setAuthBusy(false);
          setUser(m.user);
          if (m.user) setNameState(m.user.username);
          if (!m.user) setStats([]);
          if (m.message) setAuthError(m.message);
          if (m.recoveryKey) setRecoveryKey(m.recoveryKey);
          break;
        case 'recovery_key':
          setRecoveryKey(m.recoveryKey);
          break;
        case 'notice':
          setNotice(m.message);
          break;
        case 'presence':
          setStats((prev) => prev.map((s) => (s.opponentId === m.userId ? { ...s, online: m.online } : s)));
          break;
        case 'challenge_incoming':
          setIncoming((prev) => (prev.some((c) => c.id === m.challenge.id) ? prev : [...prev, m.challenge]));
          break;
        case 'challenge_status': {
          setIncoming((prev) => prev.filter((c) => c.id !== m.id));
          if (m.status === 'sent') setOutgoing({ id: m.id, opponent: m.opponent });
          else setOutgoing((prev) => (prev?.id === m.id ? null : prev));
          const text: Record<string, string> = {
            accepted: `${m.opponent} accepted — starting the game!`,
            declined: `${m.opponent} declined the challenge.`,
            cancelled: 'Challenge cancelled.',
            expired: `${m.opponent} did not answer in time.`,
            unavailable: m.message ?? `${m.opponent} is no longer available.`,
          };
          if (m.status !== 'sent') setChallengeNotice(text[m.status] ?? null);
          break;
        }
        case 'stats':
          setStats(m.entries);
          break;
        case 'room':
          setRoom(m.room);
          setMySeat(m.room.mySeat);
          if (m.room.status === 'waiting') setState(null);
          break;
        case 'state':
          // Align the local countdown with the server's view of elapsed time (survives refresh, reconnect, pause).
          setTurnStartedLocal(Date.now() - m.state.turnElapsedMs);
          setState(m.state);
          setMySeat(m.mySeat);
          break;
        case 'left':
          setRoom(null);
          setState(null);
          setMySeat(-1);
          prevSeq.current = 0;
          break;
        case 'queue':
          setSearching(m.searching);
          setWaiting(m.waiting);
          break;
        case 'event':
          setEvent({ id: ++eventId.current, kind: m.kind, message: m.message });
          break;
        case 'error':
          setAuthBusy(false);
          if (/username|password|taken|sign in|recovery key|account/i.test(m.message)) setAuthError(m.message);
          else setError(m.message);
          // The server lost track of us (restart / stale tab): ask for the current picture.
          if (/No game in progress|not in a room/i.test(m.message)) client.send({ type: 'resync' });
          break;
      }
    });
    // Deferred so React StrictMode's throw-away first mount never opens a socket.
    const t = setTimeout(() => client.connect(), 0);
    return () => {
      clearTimeout(t);
      offStatus();
      offMsg();
      client.close();
    };
  }, [client]);

  useEffect(() => {
    if (!event) return;
    const t = setTimeout(() => setEvent(null), event.kind === 'info' ? 3500 : 6000);
    return () => clearTimeout(t);
  }, [event]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 2600);
    return () => clearTimeout(t);
  }, [error]);

  useEffect(() => {
    if (!challengeNotice) return;
    const t = setTimeout(() => setChallengeNotice(null), 5000);
    return () => clearTimeout(t);
  }, [challengeNotice]);

  // Drop incoming challenges once they expire, even if no status message arrives.
  useEffect(() => {
    if (incomingChallenges.length === 0) return;
    const id = setInterval(() => setIncoming((prev) => prev.filter((c) => c.expiresAt > Date.now())), 1000);
    return () => clearInterval(id);
  }, [incomingChallenges.length]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!state) return;
    if (state.sequences.length > prevSeq.current) {
      setBanner(state.winner !== null ? (state.winner === state.players[mySeat]?.team ? 'VICTORY' : 'DEFEAT') : 'SEQUENCE!');
      const t = setTimeout(() => setBanner(null), 1600);
      prevSeq.current = state.sequences.length;
      return () => clearTimeout(t);
    }
    prevSeq.current = state.sequences.length;
  }, [state, mySeat]);

  const dispatch = useCallback(
    (action: Action) => {
      if (!client.send({ type: 'action', action })) setError('Not connected — reconnecting…');
    },
    [client],
  );
  const fallback = useMemo(() => emptyState(), []);
  const live = state ?? fallback;
  const paused = room?.paused ?? null;
  const canAct = !!state && state.winner === null && state.currentPlayer === mySeat && status === 'open' && !paused;
  const sel = useSelection(live, Math.max(mySeat, 0), canAct, dispatch);

  const setName = useCallback(
    (n: string) => {
      const clean = n.trim().slice(0, 16);
      if (!clean || user) return;
      client.setName(clean);
      setNameState(clean);
    },
    [client, user],
  );

  const controller: GameController | null = useMemo(() => {
    if (!state || !room) return null;
    const current = state.players[state.currentPlayer];
    const me = state.players[mySeat];
    const iWant = !!me && room.rematchWanted.includes(me.name);
    return {
      state,
      viewerId: mySeat,
      canAct,
      waitingText:
        state.winner === null && !canAct
          ? paused
            ? 'Game paused.'
            : status === 'open'
              ? `Waiting for ${current.name}…`
              : 'Reconnecting…'
          : null,
      needsHandoff: false,
      banner,
      event,
      error,
      rematchLabel: iWant ? `Waiting for others (${room.rematchWanted.length}/${room.seats.length})` : room.rematchWanted.length ? 'Accept rematch' : 'Rematch',
      rematchWanted: room.rematchWanted,
      rematchVoted: iWant,
      roomCode: room.isPrivate ? room.code : undefined,
      roomName: room.name,
      seats: room.seats,
      turnStartedLocal,
      paused,
      canPause: state.winner === null && status === 'open' && room.status === 'playing',
      pause: () => client.send({ type: 'pause' }),
      resume: () => client.send({ type: 'resume' }),
      connection: status === 'open' ? undefined : status,
      headToHead: me?.id !== undefined ? headToHeadFor(stats, room, mySeat) : null,
      ...sel,
      pass: () => client.send({ type: 'pass' }),
      acknowledgeHandoff: () => {},
      rematch: () => client.send({ type: 'rematch' }),
    };
  }, [state, room, mySeat, canAct, banner, event, error, status, sel, client, turnStartedLocal, stats, paused]);

  return {
    status,
    online,
    name,
    user,
    stats,
    authError,
    authBusy,
    recoveryKey,
    dismissRecoveryKey: () => setRecoveryKey(null),
    notice,
    persistent,
    recover: (username, key, newPassword) => {
      setAuthError(null);
      setAuthBusy(true);
      if (!client.send({ type: 'recover', username, recoveryKey: key, newPassword })) setAuthBusy(false);
    },
    changePassword: (currentPassword, newPassword) => {
      setAuthError(null);
      client.send({ type: 'change_password', currentPassword, newPassword });
    },
    newRecoveryKey: () => client.send({ type: 'new_recovery_key' }),
    incomingChallenges,
    outgoingChallenge,
    challengeNotice,
    challenge: (toUserId, options) => client.send({ type: 'challenge', toUserId, options }),
    cancelChallenge: () => client.send({ type: 'challenge_cancel' }),
    respondChallenge: (id, accept) => {
      setIncoming((prev) => prev.filter((c) => c.id !== id));
      client.send({ type: 'challenge_respond', id, accept });
    },
    room,
    state,
    searching,
    waiting,
    error,
    event,
    setName,
    register: (username, password) => {
      setAuthError(null);
      setAuthBusy(true);
      if (!client.send({ type: 'register', username, password })) setAuthBusy(false);
    },
    login: (username, password) => {
      setAuthError(null);
      setAuthBusy(true);
      if (!client.send({ type: 'login', username, password })) setAuthBusy(false);
    },
    logout: () => {
      client.clearSession();
      client.send({ type: 'logout' });
    },
    createRoom: (roomName, playerCount, teamCount, options) => client.send({ type: 'create_room', name: roomName, playerCount, teamCount, options }),
    joinRoom: (code) => client.send({ type: 'join_room', code: code.trim().toUpperCase() }),
    leaveRoom: () => client.send({ type: 'leave_room' }),
    quickMatch: () => client.send({ type: 'quick_match' }),
    cancelQuickMatch: () => client.send({ type: 'cancel_quick_match' }),
    startGame: () => client.send({ type: 'start_game' }),
    retryConnection: () => client.retryNow(),
    controller,
  };
}

/** Record against the opponents in this room, if both sides are logged in. */
function headToHeadFor(stats: HeadToHead[], room: RoomInfo, mySeat: number): HeadToHead[] | null {
  const me = room.seats[mySeat];
  if (!me?.userId) return null;
  const others = room.seats.filter((s, i) => i !== mySeat && s.userId);
  const rows = others.map((s) => stats.find((h) => h.opponentId === s.userId)).filter((h): h is HeadToHead => !!h);
  return rows.length ? rows : null;
}

function emptyState(): ClientGameState {
  return {
    seed: 0,
    players: [],
    teamCount: 2,
    teamColors: ['blue', 'green'],
    targetSequences: 2,
    turnSeconds: 0,
    turnStartedAt: 0,
    grid: Array.from({ length: 10 }, () => Array(10).fill(null)),
    sequences: [],
    wildCells: [],
    drawPile: [],
    discardPile: [],
    currentPlayer: -1,
    deadCardUsed: false,
    winner: null,
    turn: 0,
    lastMove: null,
    moves: [],
    log: [],
    handCounts: [],
    drawCount: 0,
    discardCount: 0,
    turnElapsedMs: 0,
  };
}
