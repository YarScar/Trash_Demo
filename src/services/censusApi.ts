import type { LngLat, TractDemographics } from '../types/spatial';
import { STUDY_BBOX_PARAM } from './phillyLitterApi';

const TIGERWEB_TRACT_ENDPOINT =
  'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query';

const ACS_5YEAR_CENSUS_ENDPOINT =
  'https://api.census.gov/data/2023/acs/acs5?get=NAME,B19013_001E,B17001_002E,B17001_001E&for=tract:*&in=state:42%20county:101';

// Keyless, CORS-enabled Esri Living Atlas ACS 5-Year Tract FeatureServers
// used automatically when VITE_CENSUS_API_KEY is not set (since api.census.gov
// now redirects unkeyed requests to missing_key.html without CORS headers).
const ESRI_ACS_INCOME_ENDPOINT =
  'https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/ACS_Median_Household_Income_View_Boundaries/FeatureServer/2/query';
const ESRI_ACS_POVERTY_ENDPOINT =
  'https://services.arcgis.com/P3ePLMYs2RVChkJx/ArcGIS/rest/services/ACS_Poverty_Status_View_Boundaries/FeatureServer/2/query';

export interface RawTractBoundary {
  geoid: string;
  tractFips: string;
  name: string;
  rings: LngLat[][];
  centroid: LngLat;
}

interface TigerWebFeature {
  type: 'Feature';
  properties?: {
    TRACT?: string;
    GEOID?: string;
    NAME?: string;
    CENTLAT?: string;
    CENTLON?: string;
  };
  geometry?: {
    type?: string;
    coordinates?: unknown;
  } | null;
}

interface TigerWebResponse {
  type: 'FeatureCollection';
  features?: TigerWebFeature[];
  exceededTransferLimit?: boolean;
  properties?: {
    exceededTransferLimit?: boolean;
  };
}

interface EsriArcGisFeature<T> {
  attributes?: T;
}

interface EsriArcGisJsonResponse<T> {
  features?: EsriArcGisFeature<T>[];
  exceededTransferLimit?: boolean;
}

interface EsriIncomeAttributes {
  GEOID?: string;
  NAME?: string;
  B19049_001E?: number | null;
}

interface EsriPovertyAttributes {
  GEOID?: string;
  NAME?: string;
  B17020_001E?: number | null;
  B17020_002E?: number | null;
  B17020_calc_pctPovE?: number | null;
}

function toLngLatRing(ring: unknown): LngLat[] {
  if (!Array.isArray(ring)) return [];
  return ring
    .filter(
      (pt): pt is [number, number] =>
        Array.isArray(pt) &&
        pt.length >= 2 &&
        typeof pt[0] === 'number' &&
        typeof pt[1] === 'number'
    )
    .map(([lon, lat]) => [lon, lat]);
}

function extractPolygonRings(
  geometry: TigerWebFeature['geometry']
): LngLat[][] {
  if (!geometry || !geometry.coordinates) return [];

  if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
    return (geometry.coordinates as unknown[])
      .map(toLngLatRing)
      .filter((r) => r.length >= 3);
  }

  if (
    geometry.type === 'MultiPolygon' &&
    Array.isArray(geometry.coordinates)
  ) {
    const rings: LngLat[][] = [];
    for (const poly of geometry.coordinates as unknown[]) {
      if (!Array.isArray(poly)) continue;
      for (const ring of poly) {
        const parsed = toLngLatRing(ring);
        if (parsed.length >= 3) {
          rings.push(parsed);
        }
      }
    }
    return rings;
  }

  return [];
}

function computeRingCentroid(ring: LngLat[]): LngLat {
  if (ring.length === 0) return [-75.1265, 39.9835];
  let sumLon = 0;
  let sumLat = 0;
  for (const [lon, lat] of ring) {
    sumLon += lon;
    sumLat += lat;
  }
  return [sumLon / ring.length, sumLat / ring.length];
}

/**
 * Fetches Census Tract boundary polygons covering Fishtown and Kensington
 * from the US Census Bureau TIGERweb ArcGIS REST Service.
 */
export async function fetchTigerTractBoundaries(): Promise<RawTractBoundary[]> {
  const tracts: RawTractBoundary[] = [];
  let offset = 0;
  const maxPages = 5;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where: "STATE='42' AND COUNTY='101'",
      geometry: STUDY_BBOX_PARAM,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'TRACT,GEOID,NAME,CENTLAT,CENTLON',
      outSR: '4326',
      f: 'geojson',
    });

    if (offset > 0) {
      params.set('resultOffset', String(offset));
    }

    const response = await fetch(
      `${TIGERWEB_TRACT_ENDPOINT}?${params.toString()}`
    );
    if (!response.ok) {
      throw new Error(
        `US Census TIGERweb API failed (${response.status} ${response.statusText})`
      );
    }

    const data = (await response.json()) as TigerWebResponse;
    const features = Array.isArray(data.features) ? data.features : [];

    for (const feature of features) {
      const props = feature.properties;
      const rings = extractPolygonRings(feature.geometry);
      if (!props?.TRACT || rings.length === 0) continue;

      const tractFips = props.TRACT.padStart(6, '0');
      const geoid = props.GEOID ?? `42101${tractFips}`;
      const name = props.NAME ?? `Census Tract ${tractFips}`;

      const centLat = props.CENTLAT ? Number(props.CENTLAT) : NaN;
      const centLon = props.CENTLON ? Number(props.CENTLON) : NaN;
      const centroid: LngLat =
        Number.isFinite(centLon) && Number.isFinite(centLat)
          ? [centLon, centLat]
          : computeRingCentroid(rings[0]);

      tracts.push({
        geoid,
        tractFips,
        name,
        rings,
        centroid,
      });
    }

    const exceeded = Boolean(
      data.exceededTransferLimit || data.properties?.exceededTransferLimit
    );
    if (!exceeded || features.length === 0) {
      break;
    }
    offset += features.length;
  }

  return tracts;
}

/**
 * Sanitizes Census numeric fields where negative sentinels (e.g. -666666666)
 * indicate suppressed or unavailable tract estimates.
 */
function sanitizeCensusNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

/**
 * Queries an Esri Living Atlas ACS FeatureServer for all Philadelphia County
 * (GEOID 42101*) tracts, handling pagination if exceededTransferLimit is true.
 */
async function fetchEsriAcsTable<T>(
  endpoint: string,
  outFields: string
): Promise<T[]> {
  const rows: T[] = [];
  let offset = 0;
  const maxPages = 5;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      where: "GEOID LIKE '42101%'",
      outFields,
      returnGeometry: 'false',
      f: 'json',
    });
    if (offset > 0) {
      params.set('resultOffset', String(offset));
    }

    const response = await fetch(`${endpoint}?${params.toString()}`);
    if (!response.ok) {
      throw new Error(
        `ACS FeatureServer failed (${response.status} ${response.statusText})`
      );
    }

    const data = (await response.json()) as EsriArcGisJsonResponse<T>;
    const features = Array.isArray(data.features) ? data.features : [];
    for (const f of features) {
      if (f.attributes) {
        rows.push(f.attributes);
      }
    }

    if (!data.exceededTransferLimit || features.length === 0) {
      break;
    }
    offset += features.length;
  }

  return rows;
}

async function fetchFromDirectCensusApi(
  apiKey: string
): Promise<Map<string, TractDemographics>> {
  const url = `${ACS_5YEAR_CENSUS_ENDPOINT}&key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `US Census ACS 5-Year API failed (${response.status} ${response.statusText})`
    );
  }

  const rows = (await response.json()) as string[][];
  const map = new Map<string, TractDemographics>();

  if (!Array.isArray(rows) || rows.length < 2) {
    return map;
  }

  const headers = rows[0];
  const nameIdx = headers.indexOf('NAME');
  const incomeIdx = headers.indexOf('B19013_001E');
  const povBelowIdx = headers.indexOf('B17001_002E');
  const povTotalIdx = headers.indexOf('B17001_001E');
  const tractIdx = headers.indexOf('tract');

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rawTract = tractIdx >= 0 ? row[tractIdx] : undefined;
    if (!rawTract) continue;

    const tractFips = rawTract.padStart(6, '0');
    const medianIncome =
      incomeIdx >= 0 ? sanitizeCensusNumber(row[incomeIdx]) : null;
    const povertyCount =
      povBelowIdx >= 0 ? sanitizeCensusNumber(row[povBelowIdx]) : null;
    const povertyUniverse =
      povTotalIdx >= 0 ? sanitizeCensusNumber(row[povTotalIdx]) : null;

    const povertyRate =
      povertyCount !== null &&
      povertyUniverse !== null &&
      povertyUniverse > 0
        ? (povertyCount / povertyUniverse) * 100
        : null;

    map.set(tractFips, {
      tractFips,
      censusName: nameIdx >= 0 ? row[nameIdx] : `Tract ${tractFips}`,
      medianIncome,
      povertyCount,
      povertyUniverse,
      povertyRate,
    });
  }

  return map;
}

async function fetchFromEsriLivingAtlasAcs(): Promise<
  Map<string, TractDemographics>
> {
  const [incomeRows, povertyRows] = await Promise.all([
    fetchEsriAcsTable<EsriIncomeAttributes>(
      ESRI_ACS_INCOME_ENDPOINT,
      'GEOID,NAME,B19049_001E'
    ),
    fetchEsriAcsTable<EsriPovertyAttributes>(
      ESRI_ACS_POVERTY_ENDPOINT,
      'GEOID,NAME,B17020_001E,B17020_002E,B17020_calc_pctPovE'
    ),
  ]);

  const map = new Map<string, TractDemographics>();

  for (const row of incomeRows) {
    if (!row.GEOID) continue;
    const tractFips = row.GEOID.slice(-6).padStart(6, '0');
    map.set(tractFips, {
      tractFips,
      censusName: row.NAME ?? `Tract ${tractFips}`,
      medianIncome: sanitizeCensusNumber(row.B19049_001E),
      povertyCount: null,
      povertyUniverse: null,
      povertyRate: null,
    });
  }

  for (const row of povertyRows) {
    if (!row.GEOID) continue;
    const tractFips = row.GEOID.slice(-6).padStart(6, '0');
    const existing = map.get(tractFips);

    const povertyUniverse = sanitizeCensusNumber(row.B17020_001E);
    const povertyCount = sanitizeCensusNumber(row.B17020_002E);
    const precomputedPct = sanitizeCensusNumber(row.B17020_calc_pctPovE);

    const povertyRate =
      povertyCount !== null &&
      povertyUniverse !== null &&
      povertyUniverse > 0
        ? (povertyCount / povertyUniverse) * 100
        : precomputedPct;

    map.set(tractFips, {
      tractFips,
      censusName: existing?.censusName ?? row.NAME ?? `Tract ${tractFips}`,
      medianIncome: existing?.medianIncome ?? null,
      povertyCount,
      povertyUniverse,
      povertyRate,
    });
  }

  return map;
}

/**
 * Fetches US Census ACS 5-Year poverty and median household income estimates
 * for all Philadelphia County (42101) tracts and indexes them by 6-digit tract FIPS.
 *
 * Uses `api.census.gov` directly when `VITE_CENSUS_API_KEY` is configured,
 * and falls back to the public keyless Esri Living Atlas ACS 5-Year Tract services
 * so the app loads cleanly without CORS redirects out-of-the-box.
 */
export async function fetchAcsTractDemographics(): Promise<
  Map<string, TractDemographics>
> {
  const rawKey = import.meta.env.VITE_CENSUS_API_KEY as string | undefined;
  const hasValidCensusKey = Boolean(
    rawKey &&
      rawKey.trim() !== '' &&
      rawKey !== 'your_census_api_key_here'
  );

  if (hasValidCensusKey) {
    return fetchFromDirectCensusApi(rawKey!.trim());
  }

  return fetchFromEsriLivingAtlasAcs();
}
