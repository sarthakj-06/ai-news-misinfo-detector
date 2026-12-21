/**
 * Renders a downloadable PNG Verdict Card using HTML Canvas (supports English & Hindi Devanagari).
 */
export async function downloadVerdictCard(opts: {
  claimText: string;
  label: string;
  strength: string;
  date: string;
  reportUrl: string;
}) {
  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
  } catch {
    // ignore font loading errors
  }

  const width = 1080;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fontStack = `'Inter', 'Noto Sans Devanagari', system-ui, -apple-system, sans-serif`;

  const badgeColors: Record<string, string> = {
    SUPPORTED: '#059669',
    CONTRADICTED: '#dc2626',
    PARTIALLY_SUPPORTED: '#d97706',
    DISPUTED: '#7c3aed',
    INSUFFICIENT_EVIDENCE: '#475569',
    NOT_VERIFIABLE: '#52525b',
  };

  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // Background
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, width, height);

  // Inner rounded card
  ctx.fillStyle = '#111827';
  roundRect(36, 36, width - 72, height - 72, 24);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Accent bar
  const accent = badgeColors[opts.label] ?? '#4f46e5';
  ctx.fillStyle = accent;
  roundRect(36, 36, 14, height - 72, 7);
  ctx.fill();

  // Header
  ctx.fillStyle = '#94a3b8';
  ctx.font = `600 21px ${fontStack}`;
  ctx.fillText('VERITY AI  •  FACT-CHECK VERDICT CARD', 84, 98);

  // Verdict pill
  const labelText = opts.label.replace(/_/g, ' ');
  ctx.font = `700 22px ${fontStack}`;
  const pillW = Math.max(200, ctx.measureText(labelText).width + 48);
  ctx.fillStyle = accent;
  roundRect(84, 124, pillW, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(labelText, 108, 156);

  // Evidence strength
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 20px ${fontStack}`;
  ctx.fillText(`Evidence Strength: ${opts.strength}`, 84 + pillW + 24, 155);

  // Claim text wrapping
  ctx.fillStyle = '#f8fafc';
  ctx.font = `600 32px ${fontStack}`;
  const words = `"${opts.claimText.slice(0, 220)}"`.split(/\s+/);
  let line = '';
  let y = 248;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width - 170) {
      ctx.fillText(line, 84, y);
      line = word;
      y += 46;
      if (y > 432) {
        line += '…';
        break;
      }
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 84, y);

  // Footer divider
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(84, 468);
  ctx.lineTo(width - 84, 468);
  ctx.stroke();

  // Footer metadata
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `500 18px ${fontStack}`;
  ctx.fillText(`Checked: ${opts.date}`, 84, 502);
  ctx.fillStyle = '#818cf8';
  ctx.font = `400 17px ${fontStack}`;
  ctx.fillText(opts.reportUrl.slice(0, 74), 84, 528);

  ctx.fillStyle = '#64748b';
  ctx.font = `400 15px ${fontStack}`;
  ctx.fillText('Verity AI examines retrieved evidence. It is not an infallible truth detector.', 84, 554);

  const link = document.createElement('a');
  link.download = `verity-verdict-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
