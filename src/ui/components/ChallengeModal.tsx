import { useEffect, useState } from 'react';
import type { ChallengeInfo } from '../../net/protocol';
import { COLOR_LABEL } from '../gameOptions';

interface Props {
  challenge: ChallengeInfo;
  onRespond: (accept: boolean) => void;
}

/** Incoming challenge from a known opponent. Accepting starts the game immediately. */
export function ChallengeModal({ challenge, onRespond }: Props) {
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 1000)));
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 1000))), 500);
    return () => clearInterval(id);
  }, [challenge.expiresAt]);
  const o = challenge.options;
  return (
    <div className="overlay">
      <div className="modal">
        <div className="big-chip">
          <span className={`chip ${o.teamColors[1]}`} />
        </div>
        <h2>{challenge.from.username} challenges you!</h2>
        <p>
          You play <strong>{COLOR_LABEL[o.teamColors[1]]}</strong>, they play <strong>{COLOR_LABEL[o.teamColors[0]]}</strong>. First to{' '}
          <strong>{o.sequencesToWin}</strong> sequence{o.sequencesToWin > 1 ? 's' : ''}, {o.turnSeconds ? <strong>{o.turnSeconds}s per turn</strong> : <strong>no turn timer</strong>}.
        </p>
        <p className="rules-summary" style={{ marginTop: 6 }}>
          Expires in {left}s
        </p>
        <div className="row">
          <button className="btn btn-primary" onClick={() => onRespond(true)} autoFocus>
            Accept & play
          </button>
          <button className="btn" onClick={() => onRespond(false)}>
            Decline
          </button>
        </div>
      </div>
    </div>
  );
}
