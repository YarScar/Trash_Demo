/**
 * Core geospatial and socioeconomic domain types for the
 * Kensington vs. Fishtown 3D visualization.
 */

/** [longitude, latitude] in WGS84 (EPSG:4326) */
export type LngLat = [number, number];

/** Litter severity category used in the Block Inspector badge */
export type LitterSeverity = 'Clean' | 'Moderate' | 'Heavy' | 'Severe';

/** Neighborhood classification relative to the Frankford/Lehigh boundary */
export type NeighborhoodZone = 'Fishtown' | 'Kensington';

/** Normalized street block feature from the City of Philadelphia Litter Index */
export interface LitterBlock {
  /** Unique ArcGIS OBJECTID used for Cesium entity picking and selection */
  id: number;
  /** Street or hundred-block name (e.g., "KENSINGTON AVE") */
  streetName: string;
  /** Litter Index score from 1.00 (clean) to 4.00 (severe) */
  score: number;
  /** Survey year reported by the dataset */
  year: number | null;
  /** Optional neighborhood string from the raw dataset, if present */
  rawNeighborhood: string | null;
  /** Ordered polyline vertices in [longitude, latitude] */
  coordinates: LngLat[];
  /** Geographic midpoint [longitude, latitude] along the polyline */
  midpoint: LngLat;
  /** Derived neighborhood zone based on boundary geometry / tract context */
  neighborhoodZone: NeighborhoodZone;
}

/** ACS 5-Year socioeconomic attributes keyed by 6-digit Census tract FIPS */
export interface TractDemographics {
  tractFips: string;
  censusName: string;
  /** Median household income in inflation-adjusted USD (null if Census suppressed) */
  medianIncome: number | null;
  /** Count of population below poverty level (B17001_002E) */
  povertyCount: number | null;
  /** Total population for whom poverty status is determined (B17001_001E) */
  povertyUniverse: number | null;
  /** Derived poverty percentage (0-100), or null if unavailable */
  povertyRate: number | null;
}

/** Enriched Census Tract combining TIGERweb geometry with ACS 5-Year attributes */
export interface EnrichedCensusTract {
  /** 11-digit full Census GEOID (state + county + tract) */
  geoid: string;
  /** 6-digit tract FIPS code (e.g., "016100") */
  tractFips: string;
  /** Human-readable Census Tract label (e.g., "Census Tract 161") */
  name: string;
  /** Polygon rings in WGS84: rings[0] is outer boundary, subsequent rings are holes */
  rings: LngLat[][];
  /** Tract centroid coordinates */
  centroid: LngLat;
  /** Joined ACS 5-Year socioeconomic metrics */
  demographics: TractDemographics | null;
}

/** Study-area summary averages for visual comparison in the Inspector */
export interface StudyAreaStats {
  averageLitterScore: number;
  averagePovertyRate: number;
  averageMedianIncome: number;
  blockCount: number;
  tractCount: number;
}

/** Combined dataset returned by useNeighborhoodData */
export interface NeighborhoodDataset {
  blocks: LitterBlock[];
  tracts: EnrichedCensusTract[];
  stats: StudyAreaStats;
}

/** Currently selected street block paired with its containing Census Tract */
export interface BlockSelection {
  block: LitterBlock;
  tract: EnrichedCensusTract | null;
}

/** Guided 4-stop camera tour definition */
export interface TourStop {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  narrative: string;
  /** Camera destination in [longitude, latitude] */
  cameraPosition: LngLat;
  /** Camera altitude in meters above ellipsoid/terrain */
  altitudeMeters: number;
  /** Camera orientation in degrees */
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  /** Helper criteria to pick a representative street block for this tour stop */
  featuredBlockQuery: {
    targetCoord: LngLat;
    streetHint?: string;
    preferHighScore?: boolean;
    preferLowScore?: boolean;
  };
  /** Fallback trash can scale if no matching block is available yet */
  fallbackScale: number;
}

/** Visibility toggles for the 3D scene layers */
export interface LayerVisibility {
  buildings: boolean;
  litterLines: boolean;
  censusTracts: boolean;
}
