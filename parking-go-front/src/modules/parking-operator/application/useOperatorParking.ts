import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../../store/useAuthStore';
import { operatorParkingRepository } from '../infrastructure/HttpOperatorParkingRepository';

export function useOperatorParking() {
  const userId = useAuthStore((state) => state.user?.id);
  return useQuery({
    queryKey: ['operator-parking', userId],
    queryFn: () => operatorParkingRepository.getAssignedParking(),
    enabled: Boolean(userId),
    staleTime: 0,
    refetchOnWindowFocus: 'always',
    retry: 1,
  });
}
