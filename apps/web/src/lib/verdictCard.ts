/**
 * Renders a downloadable PNG Verdict Card using HTML Canvas (no external deps).
 */
export function downloadVerdictCard(opts: {
  claimText: string;
  label: string;
  strength: string;
  date: string;
  reportUrl: string;
}) {
  const width = 1080;
  const height = 600;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const badgeColors: Record<string, string> = {
    SUPPORTED: '#059669',
    CONTRADICTED: '#dc2626',
    PARTIALLY_SUPPORTED: '#d97706',
    DISPUTED: '#7c3aed',
    INSUFFICIENT_EVIDENCE: '#475569',
    NOT_VERIFIABLE: '#52525b',
  };

  // Background
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  // Inner card
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(36, 36, width - 72, height - 72);

  // Accent bar
  const accent = badgeColors[opts.label] ?? '#2563eb';
  ctx.fillStyle = accent;
  ctx.fillRect(36, 36, 12, height - 72);

  // Header
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('VERITY AI  •  FACT-CHECK VERDICT CARD', 80, 96);

  // Verdict pill
  const labelText = opts.label.replace(/_/g, ' ');
  ctx.fillStyle = accent;
  ctx.fillRect(80, 124, Math.max(220, labelText.length * 16 + 40), 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(labelText, 100, 155);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Evidence Strength: ${opts.strength}`, 80, 212);

  // Claim text wrapping
  ctx.fillStyle = '#f8fafc';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  const words = `"${opts.claimText.slice(0, 220)}"`.split(/\s+/);
  let line = '';
  let y = 278;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width - 170) {
      ctx.fillText(line, 80, y);
      line = word;
      y += 42;
      if (y > 440) {
        line += '...';
        break;
      }
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 80, y);

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Checked: ${opts.date}`, 80, 496);
  ctx.fillText(opts.reportUrl.slice(0, 72), 80, 526);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('Verity AI examines retrieved evidence. It is not an infallible truth detector.', 80, 554);

  const link = document.createElement('a');
  link.download = `verity-verdict-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
