import { useSearchParams } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../../store/useAuthStore';
import { normalizeSystemRole } from '../../auth/domain/roleRouting';
import { validParkingId } from '../../auth/domain/reservationNavigation';
import { driverRepository } from '../infrastructure/HttpDriverRepository';
import type { DriverParking } from '../domain/DriverParking';

export function canStartReservation(parking: DriverParking): boolean {
  return parking.availableSpots > 0 && Boolean(parking.spaces?.some(space => space.status === 'DISPONIBLE'))
    && Boolean(parking.tarifas?.some(rate => rate.modalidad === 'HORA' && Number.isFinite(rate.monto) && rate.monto >= 0));
}

export function useReservationEntry() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('reservar');
  const id = validParkingId(requested);
  const user = useAuthStore(state => state.user);
  const isDriver = normalizeSystemRole(user?.role) === 'DRIVER';
  const query = useQuery({
    queryKey: ['driver', 'reservation-entry', user?.id, id],
    queryFn: async () => (await driverRepository.getParkings()).find(parking => parking.id === id) ?? null,
    enabled: Boolean(id && isDriver), staleTime: 0, refetchOnMount: 'always', retry: 1,
  });
  const parking = !query.isFetching && !query.error && query.data && canStartReservation(query.data) ? query.data : null;
  const message = !requested ? null : !id ? 'La selección de parqueo no es válida.'
    : !isDriver ? 'Para reservar necesitas una cuenta de conductor.'
    : query.isFetching || query.isPending ? 'Comprobando disponibilidad del parqueo seleccionado…'
    : query.error ? 'No pudimos comprobar el parqueo. Inténtalo nuevamente.'
    : !query.data ? 'El parqueo ya no está disponible en el catálogo.'
    : !parking ? 'El parqueo no tiene plazas disponibles o una tarifa por hora habilitada.' : null;
  return {
    requested: Boolean(requested), parking, message, error: query.error,
    refetch: query.refetch,
    close: () => setParams(previous => { const next = new URLSearchParams(previous); next.delete('reservar'); return next; }, { replace: true }),
  };
}
