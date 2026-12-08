import { useState } from 'react';
import type { HeadToHead } from '../../net/protocol';
import { GameOptionsPanel } from './GameOptionsPanel';
import { toGameOptions, type OptionsValue } from '../gameOptions';
import type { OnlineSession } from '../hooks/useOnlineGame';

/** "Play again with X": list of past opponents with presence and a one-click challenge. */
export function ChallengePanel({ session }: { session: OnlineSession }) {
  const [target, setTarget] = useState<HeadToHead | null>(null);
  const [options, setOptions] = useState<OptionsValue>({ teamColors: ['green', 'red'], sequencesToWin: 2, turnSeconds: 20 });
  const out = session.outgoingChallenge;

  if (session.stats.length === 0) return null;

  return (
    <div className="challenge-panel">
      <span className="field-label">Your opponents</span>
      <div className="opponent-list">
        {session.stats.map((s) => (
          <div className="opponent-row" key={s.opponentId}>
            <span className={`presence ${s.online ? 'on' : ''}`} title={s.online ? 'Online' : 'Offline'} />
            <span className="opponent-name">
              {s.opponent}
              <small>
                {s.wins}–{s.losses} in {s.games} game{s.games === 1 ? '' : 's'}
              </small>
            </span>
            <button
              className="btn btn-sm btn-primary"
              disabled={!s.online || !!out || session.status !== 'open'}
              title={s.online ? `Challenge ${s.opponent}` : `${s.opponent} is offline`}
              onClick={() => setTarget(target?.opponentId === s.opponentId ? null : s)}
            >
              {s.online ? 'Challenge' : 'Offline'}
            </button>
          </div>
        ))}
      </div>

      {out && (
        <div className="outgoing">
          <span className="spinner" /> Waiting for <strong>{out.opponent}</strong> to accept…
          <button className="btn btn-sm" onClick={session.cancelChallenge}>
            Cancel
          </button>
        </div>
      )}
      {session.challengeNotice && <div className="notice-text">{session.challengeNotice}</div>}

      {target && !out && (
        <div className="challenge-form">
          <strong>Challenge {target.opponent}</strong>
          <p className="rules-summary" style={{ margin: '4px 0 10px' }}>
            Team 1 is you, Team 2 is {target.opponent}. They see these settings before accepting.
          </p>
          <GameOptionsPanel teamCount={2} value={options} onChange={setOptions} defaultSequences={2} />
          <div className="row" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
            <button
              className="btn btn-primary"
              onClick={() => {
                session.challenge(target.opponentId, toGameOptions(options, 2));
                setTarget(null);
              }}
            >
              Send challenge
            </button>
            <button className="btn btn-ghost" onClick={() => setTarget(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
