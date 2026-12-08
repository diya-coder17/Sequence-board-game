import { isCorner } from './board';
import type { MoveRecord } from './rules';
import { emptyGrid, findNewSequences, type ChipGrid, type Sequence } from './sequences';

export interface ReplayFrame {
  grid: ChipGrid;
  wildCells: { r: number; c: number }[];
  sequences: Sequence[];
  move: MoveRecord | null;
}

/** Rebuild the board as it looked after the first `upto` moves (0 = empty board). */
export function replayFrame(moves: MoveRecord[], upto: number): ReplayFrame {
  const grid = emptyGrid();
  const wild = new Set<string>();
  let sequences: Sequence[] = [];
  const n = Math.max(0, Math.min(upto, moves.length));
  for (let i = 0; i < n; i++) {
    const m = moves[i];
    if (m.kind === 'place') {
      grid[m.pos.r][m.pos.c] = m.team;
      if (m.wild) wild.add(`${m.pos.r},${m.pos.c}`);
      sequences = sequences.concat(findNewSequences(grid, m.team, m.pos, sequences));
    } else {
      grid[m.pos.r][m.pos.c] = null;
      wild.delete(`${m.pos.r},${m.pos.c}`);
    }
  }
  return {
    grid,
    wildCells: [...wild].map((k) => {
      const [r, c] = k.split(',').map(Number);
      return { r, c };
    }),
    sequences,
    move: n > 0 ? moves[n - 1] : null,
  };
}

/** Chips on the board at the end of the game, free corners excluded. */
export function chipCount(grid: ChipGrid): number {
  let n = 0;
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) if (grid[r][c] !== null && !isCorner(r, c)) n++;
  return n;
}
