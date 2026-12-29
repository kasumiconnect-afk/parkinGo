// src/modules/reservas/application/usePagosReservaMutations.ts
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { reservaAccessRepository } from '../infrastructure/HttpReservaAccessRepository';
import type { IniciarPagoPayload, ConfirmarPagoPayload, VerificarAccesoPayload, RegistrarMovimientoPayload } from '../domain/ReservaAccess';
export type { ResultadoVerificacionAcceso, IniciarPagoPayload, IniciarPagoResponse, ConfirmarPagoPayload, VerificarAccesoPayload, RegistrarMovimientoPayload } from '../domain/ReservaAccess';
import { DRIVER_KEYS } from '../../driver/application/useDriverQueries';

export const useIniciarPagoMutation = () => {
  return useMutation({
    mutationFn: (payload: IniciarPagoPayload) => reservaAccessRepository.iniciarPago(payload),
  });
};

export const useConfirmarPagoMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ConfirmarPagoPayload) => reservaAccessRepository.confirmarPago(payload),
    onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['reservation-notices'] });
      queryClient.invalidateQueries({ queryKey: ['parking-admin', 'operators'] });
      queryClient.invalidateQueries({ queryKey: ['parking-admin', 'operator-report'] });
      queryClient.invalidateQueries({ queryKey: ['public-parking-catalog'] });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.parkings() });
      // Invalidar caché de reservas del establecimiento y del conductor
      queryClient.invalidateQueries({ queryKey: ['reservas'] });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.activeBooking() });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.bookingsHistory() });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.boletas() });
    },
  });
};

export const useVerificarAccesoMutation = () => {
  return useMutation({
    mutationFn: (payload: VerificarAccesoPayload) => reservaAccessRepository.verificarAcceso(payload),
  });
};

export const useRegistrarMovimientoMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: RegistrarMovimientoPayload) => reservaAccessRepository.registrarMovimiento(payload),
    onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['reservation-notices'] });
      queryClient.invalidateQueries({ queryKey: ['parking-admin', 'operators'] });
      queryClient.invalidateQueries({ queryKey: ['parking-admin', 'operator-report'] });
      queryClient.invalidateQueries({ queryKey: ['public-parking-catalog'] });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.parkings() });
      queryClient.invalidateQueries({ queryKey: ['reservas'] });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.activeBooking() });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.bookingsHistory() });
      queryClient.invalidateQueries({ queryKey: DRIVER_KEYS.boletas() });
      queryClient.invalidateQueries({ queryKey: ['espacios'] });
      queryClient.invalidateQueries({ queryKey: ['estacionamientos'] });
    },
  });
};

