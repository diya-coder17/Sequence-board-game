import { useEffect, useMemo, useState } from 'react';
import { cardLabel, replayFrame, type MoveRecord } from '../../engine';
import type { ClientGameState } from '../../net/protocol';
import { Board } from './Board';

interface Props {
  state: ClientGameState;
  onClose: () => void;
}

function describe(m: MoveRecord, names: string[]): string {
  const who = names[m.playerId] ?? 'Player';
  if (m.kind === 'remove') return `${who} removed a chip with one-eyed Jack ${cardLabel(m.card)}`;
  const seq = m.sequencesMade ? ` — SEQUENCE${m.sequencesMade > 1 ? ' ×2' : ''}!` : '';
  return `${who} played ${cardLabel(m.card)}${m.wild ? ' (wild Jack)' : ''}${seq}`;
}

/** Step through every move of the finished game on a full-size board. */
export function ReplayViewer({ state, onClose }: Props) {
  const moves = useMemo(() => state.moves ?? [], [state.moves]);
  const [step, setStep] = useState(0);
  const [wantPlay, setPlaying] = useState(true);
  const playing = wantPlay && step < moves.length; // auto-stops at the end without extra state
  const names = state.players.map((p) => p.name);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setStep((s) => s + 1), 650);
    return () => clearTimeout(t);
  }, [playing, step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setStep((s) => Math.min(moves.length, s + 1));
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(0, s - 1));
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moves.length, onClose]);

  const frame = useMemo(() => replayFrame(moves, step), [moves, step]);
  const view: ClientGameState = useMemo(
    () => ({
      ...state,
      grid: frame.grid,
      wildCells: frame.wildCells,
      sequences: frame.sequences,
      turn: step,
      lastMove: frame.move
        ? { playerId: frame.move.playerId, card: frame.move.card, pos: frame.move.pos, kind: frame.move.kind, wild: frame.move.wild, sequencesMade: frame.move.sequencesMade, removedTeam: frame.move.removedTeam }
        : null,
    }),
    [state, frame, step],
  );

  return (
    <div className="replay">
      <header className="replay-head">
        <div>
          <h2>Replay</h2>
          <div className="replay-sub">
            Move {step} of {moves.length}
            {frame.move ? ` · ${describe(frame.move, names)}` : ' · Empty board'}
          </div>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>
          ✕ Close
        </button>
      </header>
      <div className="replay-board">
        <Board state={view} legal={[]} hints={[]} hoverPos={null} onHover={() => {}} onCellClick={() => {}} previewTeam={0} />
      </div>
      <footer className="replay-controls">
        <button className="btn btn-sm" onClick={() => { setPlaying(false); setStep(0); }} aria-label="Start">
          ⏮
        </button>
        <button className="btn btn-sm" onClick={() => { setPlaying(false); setStep((s) => Math.max(0, s - 1)); }} aria-label="Previous move">
          ◀
        </button>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (step >= moves.length) setStep(0);
            setPlaying((p) => !p);
          }}
        >
          {playing ? '⏸ Pause' : '▶ Play'}
        </button>
        <button className="btn btn-sm" onClick={() => { setPlaying(false); setStep((s) => Math.min(moves.length, s + 1)); }} aria-label="Next move">
          ▶
        </button>
        <button className="btn btn-sm" onClick={() => { setPlaying(false); setStep(moves.length); }} aria-label="End">
          ⏭
        </button>
        <input className="replay-slider" type="range" min={0} max={moves.length} value={step} onChange={(e) => { setPlaying(false); setStep(Number(e.target.value)); }} aria-label="Move" />
      </footer>
    </div>
  );
}
