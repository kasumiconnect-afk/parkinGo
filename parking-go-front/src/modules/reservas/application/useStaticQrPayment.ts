import { useQuery } from "@tanstack/react-query";
import { reservaAccessRepository } from "../infrastructure/HttpReservaAccessRepository";
import { useAuthStore } from "../../../store/useAuthStore";

export function useStaticQrPayment(reservaId: string, enabled: boolean) {
  const userId = useAuthStore((state) => state.user?.id);
  const status = useQuery({
    queryKey: ["reservas", "detail", userId, reservaId],
    queryFn: () => reservaAccessRepository.getReserva(reservaId),
    enabled: enabled && Boolean(reservaId),
    refetchInterval: (query) =>
      query.state.data?.estado === "PENDIENTE_PAGO" ? 4000 : false,
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });
  const qr = useQuery({
    queryKey: ["reservas", "static-qr", userId, reservaId],
    queryFn: () =>
      reservaAccessRepository.iniciarPago({ reservaId, metodoPago: "QR" }),
    enabled:
      enabled && Boolean(reservaId) && status.data?.estado === "PENDIENTE_PAGO",
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
  });
  return { status, qr };
}
