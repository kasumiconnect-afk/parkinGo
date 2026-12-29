import { AvailabilityCalendar } from "../../../reservas/presentation/components/AvailabilityCalendar";
import { OperatorReservationsList } from "../../../reservas/presentation/components/OperatorReservationsList";
import { useAuthStore } from "../../../../store/useAuthStore";
import { useCallback, useState } from "react";
import { useOperatorParking } from "../../application/useOperatorParking";
import { useReservasEstacionamientoQuery } from "../../../reservas/application/useReservasEstacionamientoQuery";
import { ModalEscanerAccesoGarita } from "../../../host/presentation/components/ModalEscanerAccesoGarita";
import { ManualQrConfirmationModal } from "../../../reservas/presentation/components/ManualQrConfirmationModal";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";

export function ParkingOperatorReservationsPage() {
  const userId = useAuthStore((state) => state.user?.id);
  const parking = useOperatorParking();
  const reservas = useReservasEstacionamientoQuery(parking.data?.id);
  const [selection, setSelection] = useState<{
    token?: string;
    detalleId?: string;
  } | null>(null);
  const [qrToConfirm, setQrToConfirm] = useState<BoletaReserva | null>(null);
  const closeScanner = useCallback(() => setSelection(null), []);

  if (parking.isPending)
    return <p role="status">Consultando tu parqueo asignado…</p>;
  if (parking.isError)
    return (
      <div role="alert">
        <p>No se pudo consultar tu parqueo asignado.</p>
        <button onClick={() => void parking.refetch()}>Reintentar</button>
      </div>
    );
  if (!parking.data)
    return (
      <p>
        No tienes un parqueo asignado. Solicita la asignación al administrador
        del parqueo.
      </p>
    );

  return (
    <section style={{ width: "100%", minWidth: 0 }}>
      <h1>Reservas y control de acceso</h1>
      <p>
        <strong>{parking.data.nombre}</strong> · {parking.data.direccion}
      </p>
      <p>
        Valida el ticket, confirma el cobro pendiente y registra la entrada o
        salida de cada vehículo.
      </p>
      <div
        style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 20 }}
      >
        <button className="btn btn-primary" onClick={() => setSelection({})}>
          Validar ticket en garita
        </button>
        <button
          className="btn btn-secondary"
          disabled={reservas.isFetching}
          onClick={() => void reservas.refetch()}
        >
          Actualizar reservas
        </button>
      </div>
      <AvailabilityCalendar
        key={parking.data.id}
        estacionamientoId={parking.data.id}
      />
      <OperatorReservationsList
        key={`${userId}:${parking.data.id}`}
        reservas={reservas.data ?? []}
        loading={reservas.isPending}
        failed={reservas.isError}
        refreshing={reservas.isFetching}
        onRetry={() => void reservas.refetch()}
        onConfirmQr={setQrToConfirm}
        onSelect={setSelection}
      />
      {selection && (
        <ModalEscanerAccesoGarita
          isOpen
          onClose={closeScanner}
          estacionamientoId={parking.data.id}
          initialToken={selection.token}
          detalleReservacionId={selection.detalleId}
        />
      )}
      {qrToConfirm && (
        <ManualQrConfirmationModal
          key={qrToConfirm.id}
          reserva={qrToConfirm}
          onClose={() => setQrToConfirm(null)}
        />
      )}
    </section>
  );
}
