import type {
  EnrichedCensusTract,
  LitterBlock,
  LitterSeverity,
  LngLat,
  StudyAreaStats,
  TractDemographics,
} from '../types/spatial';
import type { RawTractBoundary } from './censusApi';

/**
 * Joins TIGERweb polygon geometries with ACS 5-Year socioeconomic records
 * using the 6-digit Census tract FIPS key.
 */
export function joinTractsWithDemographics(
  boundaries: RawTractBoundary[],
  demographicsMap: Map<string, TractDemographics>
): EnrichedCensusTract[] {
  return boundaries.map((tract) => ({
    geoid: tract.geoid,
    tractFips: tract.tractFips,
    name: tract.name,
    rings: tract.rings,
    centroid: tract.centroid,
    demographics: demographicsMap.get(tract.tractFips) ?? null,
  }));
}

/**
 * Standard ray-casting algorithm checking whether a 2D [lon, lat] point lies
 * inside a single polygon ring.
 */
function pointInRing(point: LngLat, ring: LngLat[]): boolean {
  const [px, py] = point;
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];

    const intersects =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + Number.EPSILON) + xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

/**
 * Checks whether a coordinate lies inside an enriched Census Tract polygon,
 * respecting outer ring (rings[0]) and any interior exclusion holes (rings[1..]).
 */
function pointInTract(point: LngLat, tract: EnrichedCensusTract): boolean {
  if (tract.rings.length === 0) return false;
  if (!pointInRing(point, tract.rings[0])) return false;

  for (let i = 1; i < tract.rings.length; i++) {
    if (pointInRing(point, tract.rings[i])) {
      return false;
    }
  }
  return true;
}

/**
 * Finds the Census Tract containing a given street midpoint coordinate.
 * Across ~20 tracts this runs in < 0.1ms in memory.
 */
export function findTractForCoordinate(
  coord: LngLat,
  tracts: EnrichedCensusTract[]
): EnrichedCensusTract | null {
  for (const tract of tracts) {
    if (pointInTract(coord, tract)) {
      return tract;
    }
  }
  return null;
}

/**
 * Computes study-area baseline averages across all loaded blocks and tracts
 * for relative comparison bars in the Block Inspector.
 */
export function computeStudyAreaStats(
  blocks: LitterBlock[],
  tracts: EnrichedCensusTract[]
): StudyAreaStats {
  const scoreSum = blocks.reduce((acc, b) => acc + b.score, 0);
  const averageLitterScore =
    blocks.length > 0 ? scoreSum / blocks.length : 2.0;

  const povertyRates = tracts
    .map((t) => t.demographics?.povertyRate)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const averagePovertyRate =
    povertyRates.length > 0
      ? povertyRates.reduce((a, b) => a + b, 0) / povertyRates.length
      : 22.0;

  const incomes = tracts
    .map((t) => t.demographics?.medianIncome)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const averageMedianIncome =
    incomes.length > 0
      ? incomes.reduce((a, b) => a + b, 0) / incomes.length
      : 55000;

  return {
    averageLitterScore,
    averagePovertyRate,
    averageMedianIncome,
    blockCount: blocks.length,
    tractCount: tracts.length,
  };
}

/**
 * Maps a Philadelphia Litter Index score (1.0 - 4.0) to its polyline hex color:
 *   1.00 - 1.60: #10b981 (Emerald Green — Clean)
 *   1.61 - 2.30: #84cc16 (Lime — Low Litter)
 *   2.31 - 3.00: #f59e0b (Amber — Moderate/Heavy Litter)
 *   3.01 - 4.00: #ef4444 (Crimson Red — Severe Litter)
 */
export function getLitterHexColor(score: number): string {
  if (score <= 1.6) return '#10b981';
  if (score <= 2.3) return '#84cc16';
  if (score <= 3.0) return '#f59e0b';
  return '#ef4444';
}

/**
 * Maps a Litter Index score to the Inspector's severity classification badge:
 *   1.0 - 1.5: Clean
 *   1.5 - 2.5: Moderate
 *   2.5 - 3.2: Heavy
 *   3.2 - 4.0: Severe
 */
export function getLitterSeverity(score: number): {
  label: LitterSeverity;
  color: string;
} {
  if (score < 1.5) return { label: 'Clean', color: '#10b981' };
  if (score < 2.5) return { label: 'Moderate', color: '#84cc16' };
  if (score < 3.2) return { label: 'Heavy', color: '#f59e0b' };
  return { label: 'Severe', color: '#ef4444' };
}

/**
 * Maps a Census Tract's poverty rate (%) to a cool slate-blue (<15%) through
 * warm dusty rose (>35%) hex color for translucent ground-clamped shading.
 */
export function getTractPovertyHexColor(povertyRate: number | null): string {
  if (povertyRate === null) return '#64748b';

  // Clamp poverty rate between 8% and 45% for balanced visual contrast
  const t = Math.min(1, Math.max(0, (povertyRate - 10) / 30));

  // Interpolate from cool slate-blue (#3b82f6 -> [59, 130, 246])
  // through neutral slate (#94a3b8) to warm dusty rose (#e11d48 -> [225, 29, 72])
  const r = Math.round(59 + t * (225 - 59));
  const g = Math.round(130 + t * (45 - 130));
  const b = Math.round(230 + t * (90 - 230));

  return `#${r.toString(16).padStart(2, '0')}${g
    .toString(16)
    .padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}
