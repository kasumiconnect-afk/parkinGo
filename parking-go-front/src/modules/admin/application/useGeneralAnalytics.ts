import { useQuery } from '@tanstack/react-query';
import { adminRepository } from '../infrastructure/HttpAdminRepository';
import { useAuthStore } from '../../../store/useAuthStore';

export function useGeneralAnalytics(year: number) {
  const user = useAuthStore(state => state.user);
  return useQuery({
    queryKey: ['admin', 'analytics', user?.id, year],
    queryFn: () => adminRepository.getGeneralAnalytics(year),
    enabled: Boolean(user?.id) && (user?.role === 'SUPER_ADMIN' || user?.role === 'GENERAL_ADMIN'),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
}
