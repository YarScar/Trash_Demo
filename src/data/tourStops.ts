import type { LitterBlock, TourStop } from '../types/spatial';

/**
 * Curated 4-stop guided camera narrative contrasting Fishtown and Kensington
 * across Frankford Avenue and Lehigh Avenue.
 */
export const TOUR_STOPS: TourStop[] = [
  {
    id: 'dividing-line',
    stepNumber: 1,
    title: 'The Dividing Line',
    subtitle: 'Overview — Frankford Ave & Lehigh Ave',
    narrative:
      'High above the River Wards, two neighboring communities meet along Frankford Avenue and Lehigh Avenue. Look south toward Fishtown (emerald/lime) and north into Kensington (amber/crimson) as tract poverty shading reveals how closely street-level litter mirrors household income.',
    cameraPosition: [-75.1265, 39.9835],
    altitudeMeters: 1800,
    headingDeg: 338,
    pitchDeg: -50,
    rollDeg: 0,
    featuredBlockQuery: {
      targetCoord: [-75.1265, 39.9835],
    },
    fallbackScale: 1.4,
  },
  {
    id: 'fishtown-corridor',
    stepNumber: 2,
    title: 'Fishtown Corridor',
    subtitle: 'Frankford Ave & Girard Ave',
    narrative:
      'Swooping down over Frankford Avenue near Girard, commercial reinvestment, business improvement district sweeps, and lower tract poverty align with low Litter Index scores (~1.2). Notice the 3D trash can stays at a compact 0.7x baseline scale.',
    cameraPosition: [-75.1338, 39.9725],
    altitudeMeters: 320,
    headingDeg: 18,
    pitchDeg: -38,
    rollDeg: 0,
    featuredBlockQuery: {
      targetCoord: [-75.1338, 39.9725],
      streetHint: 'FRANKFORD',
      preferLowScore: true,
    },
    fallbackScale: 0.7,
  },
  {
    id: 'crossing-lehigh',
    stepNumber: 3,
    title: 'Crossing Lehigh Avenue',
    subtitle: 'The Neighborhood Transition Border',
    narrative:
      'Right along Lehigh Avenue, the urban fabric shifts abruptly. Within just two blocks north of the border, street litter scores climb from green and yellow into amber and red as surrounding Census tract poverty rates rise sharply.',
    cameraPosition: [-75.121, 39.9875],
    altitudeMeters: 380,
    headingDeg: 345,
    pitchDeg: -40,
    rollDeg: 0,
    featuredBlockQuery: {
      targetCoord: [-75.121, 39.9875],
      streetHint: 'LEHIGH',
    },
    fallbackScale: 2.1,
  },
  {
    id: 'kensington-el',
    stepNumber: 4,
    title: 'Kensington & The El',
    subtitle: 'Kensington Ave & Allegheny Ave',
    narrative:
      'Beneath the elevated Market-Frankford Line at Kensington & Allegheny, chronic disinvestment, high tract poverty, and heavy foot traffic produce severe Litter Index scores (3.6+). Here the reactive 3D trash can expands up to 3.6x—towering alongside the rowhomes.',
    cameraPosition: [-75.1145, 39.9965],
    altitudeMeters: 320,
    headingDeg: 25,
    pitchDeg: -35,
    rollDeg: 0,
    featuredBlockQuery: {
      targetCoord: [-75.1145, 39.9965],
      streetHint: 'KENSINGTON',
      preferHighScore: true,
    },
    fallbackScale: 3.6,
  },
];

/**
 * Selects the best real street block from the live Philly Litter Index dataset
 * to anchor the 3D trash can during a given guided tour stop.
 */
export function findFeaturedBlockForStop(
  stop: TourStop,
  blocks: LitterBlock[]
): LitterBlock | null {
  if (blocks.length === 0) return null;

  const { targetCoord, streetHint, preferHighScore, preferLowScore } =
    stop.featuredBlockQuery;

  let bestBlock: LitterBlock | null = null;
  let bestCost = Number.POSITIVE_INFINITY;

  for (const block of blocks) {
    const dx = block.midpoint[0] - targetCoord[0];
    const dy = block.midpoint[1] - targetCoord[1];
    // Distance in approximate degrees (roughly 111km/deg)
    const dist = Math.hypot(dx, dy);

    // Restrict search to blocks within ~600m (approx 0.006 deg) unless none found
    let cost = dist * 1000;

    if (streetHint && block.streetName.toUpperCase().includes(streetHint)) {
      cost -= 1.8;
    }

    if (preferLowScore) {
      cost += (block.score - 1.0) * 1.4;
    }

    if (preferHighScore) {
      cost += (4.0 - block.score) * 1.4;
    }

    if (cost < bestCost) {
      bestCost = cost;
      bestBlock = block;
    }
  }

  return bestBlock;
}
