import { useQuery } from '@tanstack/react-query';
import { GetFeaturedParkingsUseCase } from './useCases/GetFeaturedParkingsUseCase';
import { HttpParkingRepository } from '../infrastructure/repositories/HttpParkingRepository';

// Instanciación manual (idealmente usar contenedor DI)
const repository = new HttpParkingRepository();
const getFeaturedParkingsUseCase = new GetFeaturedParkingsUseCase(repository);

export function useFeaturedParkings() {
  const query = useQuery({
    queryKey: ['public-parking-catalog'],
    queryFn: () => getFeaturedParkingsUseCase.execute(),
    staleTime: 30_000,
    refetchOnWindowFocus: 'always',
    refetchInterval: 15_000,
    retry: 1,
  });
  return { parkings: query.data ?? [], loading: query.isPending, error: query.error, refetch: query.refetch };
}
