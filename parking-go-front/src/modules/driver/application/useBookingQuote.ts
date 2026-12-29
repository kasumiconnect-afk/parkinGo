import { useQuery } from "@tanstack/react-query";
import { driverRepository } from "../infrastructure/HttpDriverRepository";
import type { CotizarReservaPayload } from "../domain/DriverBooking";

export function useBookingQuote(
  payload: CotizarReservaPayload,
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["driver", "booking-quote", payload],
    queryFn: () => driverRepository.cotizarReserva(payload),
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}
