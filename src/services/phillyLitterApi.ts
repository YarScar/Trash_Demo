import type { LitterBlock, LngLat, NeighborhoodZone } from '../types/spatial';

/**
 * Tight study bounding box covering Fishtown and Kensington in WGS84 (EPSG:4326).
 * Format: xmin,ymin,xmax,ymax
 */
export const STUDY_BBOX = {
  xmin: -75.146,
  ymin: 39.964,
  xmax: -75.102,
  ymax: 40.006,
} as const;

export const STUDY_BBOX_PARAM = `${STUDY_BBOX.xmin},${STUDY_BBOX.ymin},${STUDY_BBOX.xmax},${STUDY_BBOX.ymax}`;

const PHILLY_LITTER_ENDPOINT =
  'https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Litter_Index_Blocks/FeatureServer/1/query';

interface ArcGisGeoJsonFeature {
  type: 'Feature';
  properties?: Record<string, unknown>;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  } | null;
}

interface ArcGisGeoJsonResponse {
  type: 'FeatureCollection';
  features?: ArcGisGeoJsonFeature[];
  exceededTransferLimit?: boolean;
  properties?: {
    exceededTransferLimit?: boolean;
  };
}

/**
 * Computes the midpoint along a polyline's cumulative segment length
 * so the 3D trash can lands directly on the street rather than off a curve.
 */
function computePolylineMidpoint(coords: LngLat[]): LngLat {
  if (coords.length === 0) return [-75.1265, 39.9835];
  if (coords.length === 1) return coords[0];

  let totalLength = 0;
  const segmentLengths: number[] = [];

  for (let i = 0; i < coords.length - 1; i++) {
    const dx = coords[i + 1][0] - coords[i][0];
    const dy = coords[i + 1][1] - coords[i][1];
    const len = Math.hypot(dx, dy);
    segmentLengths.push(len);
    totalLength += len;
  }

  if (totalLength === 0) return coords[0];

  const half = totalLength / 2;
  let traversed = 0;

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i];
    if (traversed + segLen >= half && segLen > 0) {
      const t = (half - traversed) / segLen;
      return [
        coords[i][0] + t * (coords[i + 1][0] - coords[i][0]),
        coords[i][1] + t * (coords[i + 1][1] - coords[i][1]),
      ];
    }
    traversed += segLen;
  }

  return coords[Math.floor(coords.length / 2)];
}

/**
 * Infers neighborhood zone (Fishtown vs. Kensington) using dataset attributes
 * when available, or falling back to the Lehigh Ave / Frankford Ave boundary line.
 */
export function inferNeighborhoodZone(
  lon: number,
  lat: number,
  rawNeighborhood?: string | null
): NeighborhoodZone {
  if (rawNeighborhood) {
    const upper = rawNeighborhood.toUpperCase();
    if (upper.includes('FISHTOWN')) return 'Fishtown';
    if (upper.includes('KENSINGTON')) return 'Kensington';
  }

  // Approximate tilted boundary along Lehigh Ave & Frankford/Front St corridor:
  // South of Lehigh Ave (which slopes slightly north-northeast from Front St toward Aramingo)
  // and east of N Front St corresponds to Fishtown / Olde Richmond.
  const lehighBoundaryLat = 39.9895 + (lon + 75.128) * 0.12;
  const isSouthOfLehigh = lat < lehighBoundaryLat;
  const isEastOfFront = lon > -75.1375;

  return isSouthOfLehigh && isEastOfFront ? 'Fishtown' : 'Kensington';
}

function extractLineCoordinates(
  geometry: ArcGisGeoJsonFeature['geometry']
): LngLat[] {
  if (!geometry || !geometry.coordinates) return [];

  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as unknown[])
      .filter(
        (pt): pt is [number, number] =>
          Array.isArray(pt) &&
          pt.length >= 2 &&
          typeof pt[0] === 'number' &&
          typeof pt[1] === 'number'
      )
      .map(([lon, lat]) => [lon, lat]);
  }

  if (
    geometry.type === 'MultiLineString' &&
    Array.isArray(geometry.coordinates)
  ) {
    // Pick the longest part if a street block is encoded as MultiLineString
    let best: LngLat[] = [];
    for (const part of geometry.coordinates as unknown[]) {
      if (!Array.isArray(part)) continue;
      const valid = part
        .filter(
          (pt): pt is [number, number] =>
            Array.isArray(pt) &&
            pt.length >= 2 &&
            typeof pt[0] === 'number' &&
            typeof pt[1] === 'number'
        )
        .map(([lon, lat]): LngLat => [lon, lat]);
      if (valid.length > best.length) {
        best = valid;
      }
    }
    return best;
  }

  return [];
}

function parseNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeLitterFeature(
  feature: ArcGisGeoJsonFeature,
  fallbackId: number
): LitterBlock | null {
  const coords = extractLineCoordinates(feature.geometry);
  if (coords.length < 2) return null;

  const props = feature.properties ?? {};
  const rawScore =
    parseNumber(props.hundred_block_score) ??
    parseNumber(props.streets_hundred_block_score) ??
    parseNumber(props.SCORE) ??
    parseNumber(props.LITTER_SCORE) ??
    parseNumber(props.MEAN_SCORE);

  if (rawScore === null) return null;

  const score = Math.min(4.0, Math.max(1.0, rawScore));
  const id =
    parseNumber(props.objectid) ??
    parseNumber(props.OBJECTID) ??
    fallbackId;

  const streetCandidate =
    props.lr_hundred_block ??
    props.STREET_NAME ??
    props.HUNDRED_BLOCK ??
    props.ST_NAME ??
    props.FULL_STREE ??
    'UNNAMED BLOCK';
  const streetName = String(streetCandidate).trim() || 'UNNAMED BLOCK';

  const year = parseNumber(props.year) ?? parseNumber(props.YEAR);
  const rawNeighborhood =
    typeof props.NEIGHBORHOOD === 'string' && props.NEIGHBORHOOD.trim()
      ? props.NEIGHBORHOOD.trim()
      : null;

  const midpoint = computePolylineMidpoint(coords);
  const neighborhoodZone = inferNeighborhoodZone(
    midpoint[0],
    midpoint[1],
    rawNeighborhood
  );

  return {
    id,
    streetName,
    score,
    year,
    rawNeighborhood,
    coordinates: coords,
    midpoint,
    neighborhoodZone,
  };
}

/**
 * Fetches live City of Philadelphia Litter Index block polylines scoped
 * to the Kensington / Fishtown bounding box for the latest survey year (2025),
 * automatically paginating if ArcGIS reports `exceededTransferLimit: true`.
 */
export async function fetchPhillyLitterBlocks(): Promise<LitterBlock[]> {
  const allBlocks: LitterBlock[] = [];
  const seenIds = new Set<number>();
  let offset = 0;
  const maxPages = 10;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where: 'year=2025',
      geometry: STUDY_BBOX_PARAM,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      orderByFields: 'objectid ASC',
      outFields:
        'objectid,year,seg_id,lr_hundred_block,hundred_block_score,streets_hundred_block_score,score_color',
      outSR: '4326',
      f: 'geojson',
    });

    if (offset > 0) {
      params.set('resultOffset', String(offset));
    }

    const response = await fetch(`${PHILLY_LITTER_ENDPOINT}?${params.toString()}`);
    if (!response.ok) {
      throw new Error(
        `Philadelphia Litter Index API failed (${response.status} ${response.statusText})`
      );
    }

    const data = (await response.json()) as ArcGisGeoJsonResponse;
    const features = Array.isArray(data.features) ? data.features : [];

    for (let i = 0; i < features.length; i++) {
      const normalized = normalizeLitterFeature(features[i], offset + i + 1);
      if (normalized && !seenIds.has(normalized.id)) {
        seenIds.add(normalized.id);
        allBlocks.push(normalized);
      }
    }

    const exceeded = Boolean(
      data.exceededTransferLimit || data.properties?.exceededTransferLimit
    );

    if (!exceeded || features.length === 0) {
      break;
    }

    offset += features.length;
  }

  return allBlocks;
}
