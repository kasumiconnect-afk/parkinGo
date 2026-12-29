import { useQuery } from '@tanstack/react-query';
import { driverRepository } from '../../driver/infrastructure/HttpDriverRepository';
import { useAuthStore } from '../../../store/useAuthStore';
export function useReservationNotices(){const id=useAuthStore(state=>state.user?.id);return useQuery({queryKey:['reservation-notices',id],queryFn:()=>driverRepository.getMisReservas(),enabled:Boolean(id),staleTime:10000,refetchInterval:15000,gcTime:0,retry:1});}
