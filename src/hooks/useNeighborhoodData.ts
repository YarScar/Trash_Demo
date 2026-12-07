import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchPhillyLitterBlocks } from '../services/phillyLitterApi';
import {
  fetchAcsTractDemographics,
  fetchTigerTractBoundaries,
} from '../services/censusApi';
import {
  computeStudyAreaStats,
  joinTractsWithDemographics,
} from '../services/spatialJoin';
import type { NeighborhoodDataset } from '../types/spatial';

/**
 * Fetches live Philadelphia Litter Index blocks, TIGERweb Census Tract geometries,
 * and ACS 5-Year socioeconomic records in parallel via React Query, then joins
 * and summarizes them in memory.
 */
export function useNeighborhoodData() {
  const litterQuery = useQuery({
    queryKey: ['philly-litter-blocks'],
    queryFn: fetchPhillyLitterBlocks,
  });

  const tigerQuery = useQuery({
    queryKey: ['tiger-tract-boundaries'],
    queryFn: fetchTigerTractBoundaries,
  });

  const acsQuery = useQuery({
    queryKey: ['acs-tract-demographics'],
    queryFn: fetchAcsTractDemographics,
  });

  const data = useMemo<NeighborhoodDataset | undefined>(() => {
    if (!litterQuery.data || !tigerQuery.data || !acsQuery.data) {
      return undefined;
    }

    const tracts = joinTractsWithDemographics(tigerQuery.data, acsQuery.data);
    const stats = computeStudyAreaStats(litterQuery.data, tracts);

    return {
      blocks: litterQuery.data,
      tracts,
      stats,
    };
  }, [litterQuery.data, tigerQuery.data, acsQuery.data]);

  const isLoading =
    litterQuery.isLoading || tigerQuery.isLoading || acsQuery.isLoading;

  const error = litterQuery.error ?? tigerQuery.error ?? acsQuery.error ?? null;

  const refetchAll = () => {
    void litterQuery.refetch();
    void tigerQuery.refetch();
    void acsQuery.refetch();
  };

  return {
    data,
    isLoading,
    error,
    refetchAll,
  };
}
