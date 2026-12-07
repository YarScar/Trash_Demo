import type { LitterBlock } from '../types/spatial';

export type LitterTier = 'clean' | 'low' | 'moderate' | 'severe';

export function getLitterTier(score: number): LitterTier {
  if (score <= 1.6) return 'clean';
  if (score <= 2.3) return 'low';
  if (score <= 3.0) return 'moderate';
  return 'severe';
}

const litterIconCache = new Map<LitterTier, string>();

/**
 * Generates 4 high-contrast, exaggerated canvas icons (cached as data URLs)
 * representing street litter severity so clean vs. severe corridors are
 * unmistakable even from high-altitude overview shots.
 */
export function getLitterTierIconDataUrl(tier: LitterTier): string {
  const cached = litterIconCache.get(tier);
  if (cached) return cached;

  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  if (tier === 'clean') {
    // Clean: Compact emerald-green circle with crisp checkmark / sparkle
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fillStyle = '#064e3b';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#10b981';
    ctx.stroke();

    // Checkmark
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 1);
    ctx.lineTo(cx - 3, cy + 8);
    ctx.lineTo(cx + 11, cy - 8);
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#34d399';
    ctx.stroke();
  } else if (tier === 'low') {
    // Low Litter: Lime-tinted tidy trash bin icon
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#1a2e05';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#84cc16';
    ctx.stroke();

    // Simple bin silhouette
    ctx.fillStyle = '#bef264';
    ctx.fillRect(cx - 10, cy - 6, 20, 20);
    ctx.fillRect(cx - 13, cy - 11, 26, 4);
    ctx.fillRect(cx - 4, cy - 15, 8, 4);
  } else if (tier === 'moderate') {
    // Moderate / Heavy: Amber overflowing bin with debris dots
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fillStyle = '#451a03';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    // Overflowing trash mound
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 12, 6, 0, Math.PI * 2);
    ctx.arc(cx + 5, cy - 13, 5.5, 0, Math.PI * 2);
    ctx.arc(cx, cy - 16, 5, 0, Math.PI * 2);
    ctx.fill();

    // Bin body
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8);
    ctx.lineTo(cx + 13, cy - 8);
    ctx.lineTo(cx + 10, cy + 16);
    ctx.lineTo(cx - 10, cy + 16);
    ctx.closePath();
    ctx.fill();

    // Tilted lid
    ctx.save();
    ctx.translate(cx - 11, cy - 10);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, -3, 24, 4);
    ctx.restore();
  } else {
    // Severe: Huge crimson-red overflowing trash + hazard aura
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 46);
    grad.addColorStop(0, 'rgba(239, 68, 68, 0.95)');
    grad.addColorStop(0.75, 'rgba(239, 68, 68, 0.45)');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, 35, 0, Math.PI * 2);
    ctx.fillStyle = '#450a0a';
    ctx.fill();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#ef4444';
    ctx.stroke();

    // Overflowing trash bags & litter pile
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.arc(cx - 9, cy - 11, 7, 0, Math.PI * 2);
    ctx.arc(cx + 9, cy - 10, 6.5, 0, Math.PI * 2);
    ctx.arc(cx, cy - 17, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Bin body
    ctx.fillStyle = '#f87171';
    ctx.beginPath();
    ctx.moveTo(cx - 15, cy - 7);
    ctx.lineTo(cx + 15, cy - 7);
    ctx.lineTo(cx + 11, cy + 18);
    ctx.lineTo(cx - 11, cy + 18);
    ctx.closePath();
    ctx.fill();

    // Exclamation mark inside bin
    ctx.fillStyle = '#450a0a';
    ctx.fillRect(cx - 2.5, cy - 2, 5, 10);
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  const url = canvas.toDataURL();
  litterIconCache.set(tier, url);
  return url;
}

/**
 * Generates a crisp Census Tract socioeconomic badge showing Tract #,
 * Median Household Income, and Poverty Rate, colored from cool blue (low poverty)
 * to crimson rose (high poverty) and scaled up for high-poverty tracts.
 */
export function createTractBadgeDataUrl(
  tractName: string,
  medianIncome: number | null,
  povertyRate: number | null
): string {
  const width = 220;
  const height = 84;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isHighPoverty = povertyRate !== null && povertyRate >= 30;
  const isLowPoverty = povertyRate !== null && povertyRate < 15;

  const borderColor = isHighPoverty
    ? '#fb7185'
    : isLowPoverty
      ? '#38bdf8'
      : '#fbbf24';
  const bgColor = isHighPoverty
    ? 'rgba(76, 5, 25, 0.90)'
    : isLowPoverty
      ? 'rgba(8, 47, 73, 0.90)'
      : 'rgba(30, 41, 59, 0.90)';

  // Rounded pill card
  const r = 14;
  ctx.beginPath();
  ctx.moveTo(r, 2);
  ctx.lineTo(width - r, 2);
  ctx.quadraticCurveTo(width - 2, 2, width - 2, r);
  ctx.lineTo(width - 2, height - r);
  ctx.quadraticCurveTo(width - 2, height - 2, width - r, height - 2);
  ctx.lineTo(r, height - 2);
  ctx.quadraticCurveTo(2, height - 2, 2, height - r);
  ctx.lineTo(2, r);
  ctx.quadraticCurveTo(2, 2, r, 2);
  ctx.closePath();

  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Icon circle on the left ($ for income / ! for high poverty)
  ctx.beginPath();
  ctx.arc(34, height / 2, 20, 0, Math.PI * 2);
  ctx.fillStyle = borderColor;
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isHighPoverty ? '!' : '$', 34, height / 2 + 1);

  // Text lines on the right
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px Inter, system-ui, sans-serif';
  const shortTract = tractName.replace('Census Tract ', 'Tract ');
  ctx.fillText(shortTract, 64, 22);

  const incomeLabel =
    medianIncome !== null
      ? `$${Math.round(medianIncome / 1000)}k med`
      : 'N/A inc';
  const povLabel =
    povertyRate !== null ? `${povertyRate.toFixed(0)}% pov` : 'N/A pov';

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Inter, system-ui, sans-serif';
  ctx.fillText(incomeLabel, 64, 44);

  ctx.fillStyle = borderColor;
  ctx.font = 'bold 14px Inter, system-ui, sans-serif';
  ctx.fillText(povLabel, 64, 65);

  return canvas.toDataURL();
}

/**
 * Computes exaggerated billboard scale for a street block's litter icon:
 *   Clean (1.0): 0.34  -> Severe (4.0): 0.92 (nearly 3x larger visually)
 */
export function getLitterIconScale(block: LitterBlock): number {
  const tier = getLitterTier(block.score);
  switch (tier) {
    case 'clean':
      return 0.32;
    case 'low':
      return 0.48;
    case 'moderate':
      return 0.7;
    case 'severe':
      return 0.95;
  }
}
