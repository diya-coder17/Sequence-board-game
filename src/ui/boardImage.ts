import { BOARD_LAYOUT, FREE, SUIT_SYMBOL, isRed, rankOf, suitOf, type ChipGrid, type Pos, type TeamColor } from '../engine';

const CHIP_RGB: Record<TeamColor, [string, string]> = {
  blue: ['#8fb4ff', '#2d6cdf'],
  green: ['#8ee6a9', '#2fa860'],
  red: ['#ffa3a3', '#e04848'],
};

export interface BoardPicture {
  grid: ChipGrid;
  teamColors: TeamColor[];
  wildCells: Pos[];
  sequences: Pos[][];
  title: string;
  subtitle: string;
}

/** Draw the board to a PNG data URL (used for "save a picture of the game"). */
export function renderBoardPng(p: BoardPicture, cell = 64): string {
  const pad = 24;
  const header = 72;
  const size = cell * 10;
  const canvas = document.createElement('canvas');
  canvas.width = size + pad * 2;
  canvas.height = size + pad * 2 + header;
  const ctx = canvas.getContext('2d')!;
  // Background + frame
  ctx.fillStyle = '#10261d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e9cf8f';
  ctx.font = `bold ${Math.round(cell * 0.42)}px Georgia, serif`;
  ctx.fillText(p.title, pad, pad + cell * 0.45);
  ctx.fillStyle = 'rgba(241,239,232,0.7)';
  ctx.font = `${Math.round(cell * 0.24)}px -apple-system, Helvetica, Arial, sans-serif`;
  ctx.fillText(p.subtitle, pad, pad + cell * 0.45 + cell * 0.38);
  const ox = pad;
  const oy = pad + header;
  ctx.fillStyle = '#6b4323';
  roundRect(ctx, ox - 10, oy - 10, size + 20, size + 20, 14);
  ctx.fill();
  ctx.fillStyle = '#163427';
  roundRect(ctx, ox - 3, oy - 3, size + 6, size + 6, 8);
  ctx.fill();
  const seqSet = new Set(p.sequences.flat().map((q) => `${q.r},${q.c}`));
  const wildSet = new Set(p.wildCells.map((q) => `${q.r},${q.c}`));
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const x = ox + c * cell + 2;
      const y = oy + r * cell + 2;
      const w = cell - 4;
      const card = BOARD_LAYOUT[r][c];
      ctx.fillStyle = card === FREE ? '#1f3b2e' : '#f6f1e4';
      roundRect(ctx, x, y, w, w, 5);
      ctx.fill();
      if (card !== FREE) {
        ctx.fillStyle = isRed(card) ? '#c0392b' : '#1f2430';
        ctx.font = `bold ${Math.round(cell * 0.22)}px -apple-system, Helvetica, Arial, sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(rankOf(card), x + 4, y + cell * 0.24);
        ctx.font = `${Math.round(cell * 0.3)}px -apple-system, Helvetica, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(SUIT_SYMBOL[suitOf(card)], x + w / 2, y + w * 0.72);
        ctx.textAlign = 'left';
      }
      const owner = p.grid[r][c];
      const isFree = card === FREE;
      if (owner !== null || isFree) {
        const cx = x + w / 2;
        const cy = y + w / 2;
        const rad = w * 0.36;
        const [light, dark] = isFree ? ['#fffdf4', '#cbb98f'] : CHIP_RGB[p.teamColors[owner!]];
        const g = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.35, rad * 0.1, cx, cy, rad);
        g.addColorStop(0, light);
        g.addColorStop(1, dark);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(cx + 1.5, cy + 2.5, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isFree ? '#6b4323' : 'rgba(255,255,255,0.95)';
        ctx.font = `${Math.round(rad * 1.1)}px "Apple Symbols", "Segoe UI Symbol", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('❖', cx, cy + 1);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        if (wildSet.has(`${r},${c}`)) {
          ctx.fillStyle = '#e9cf8f';
          ctx.beginPath();
          ctx.arc(cx + rad * 0.7, cy + rad * 0.7, rad * 0.38, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#2b1d0a';
          ctx.font = `bold ${Math.round(rad * 0.55)}px Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('J', cx + rad * 0.7, cy + rad * 0.72);
          ctx.textBaseline = 'alphabetic';
          ctx.textAlign = 'left';
        }
      }
      if (seqSet.has(`${r},${c}`)) {
        ctx.strokeStyle = '#e9cf8f';
        ctx.lineWidth = 3;
        roundRect(ctx, x - 1, y - 1, w + 2, w + 2, 6);
        ctx.stroke();
      }
    }
  }
  return canvas.toDataURL('image/png');
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
