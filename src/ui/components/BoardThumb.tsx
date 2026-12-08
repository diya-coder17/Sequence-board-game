import { isCorner, type ChipGrid, type TeamColor } from '../../engine';

const FILL: Record<TeamColor, string> = { blue: '#2d6cdf', green: '#2fa860', red: '#e04848' };

/** Small SVG snapshot of a board, used on the result screen. */
export function BoardThumb({ grid, teamColors, size = 180 }: { grid: ChipGrid; teamColors: TeamColor[]; size?: number }) {
  const cell = size / 10;
  const cells = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const owner = grid[r][c];
      const corner = isCorner(r, c);
      cells.push(
        <g key={`${r}-${c}`}>
          <rect x={c * cell + 0.6} y={r * cell + 0.6} width={cell - 1.2} height={cell - 1.2} rx={1.5} fill={corner ? '#1f3b2e' : '#f6f1e4'} />
          {(owner !== null || corner) && (
            <circle cx={c * cell + cell / 2} cy={r * cell + cell / 2} r={cell * 0.34} fill={corner ? '#e5d8b8' : FILL[teamColors[owner!]]} stroke="rgba(0,0,0,0.35)" strokeWidth={0.6} />
          )}
        </g>,
      );
    }
  }
  return (
    <svg className="board-thumb" viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Final board">
      <rect width={size} height={size} fill="#163427" rx={6} />
      {cells}
    </svg>
  );
}
