import { reservationsDocument } from "../../domain/ReservationExport";
import { ReservationExportActions } from "./ReservationExportActions";
import { OperationalReportSummary } from "./OperationalReportSummary";
import { ReservationPaymentDetails } from "./ReservationPaymentDetails";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
import { useReservationFilters } from "../../application/useReservationFilters";
import { ReservationFiltersToolbar } from "./ReservationFiltersToolbar";
import { ReservationOverstayNotice } from "./ReservationOverstayNotice";
interface Props {
  reservas: BoletaReserva[];
  loading: boolean;
  failed: boolean;
  refreshing: boolean;
  onRetry: () => void;
  onConfirmQr: (reserva: BoletaReserva) => void;
  onSelect: (selection: { token?: string; detalleId?: string }) => void;
}
export function OperatorReservationsList({
  reservas,
  loading,
  failed,
  refreshing,
  onRetry,
  onConfirmQr,
  onSelect,
}: Props) {
  const list = useReservationFilters(reservas);
  return (
    <>
      {!loading && !failed && (
        <OperationalReportSummary reservas={reservas} refreshing={refreshing} />
      )}
      <ReservationFiltersToolbar
        filters={list.filters}
        onChange={list.change}
        onClear={list.clear}
        total={reservas.length}
        count={list.filtered.length}
        error={list.error}
        loading={loading}
        unavailable={failed}
      />
      <ReservationExportActions
        label="reservas filtradas"
        disabled={loading || failed || refreshing || Boolean(list.error)}
        createDocument={() =>
          reservationsDocument(list.filtered, list.filters, reservas.length)
        }
      />
      {loading ? (
        <p role="status">Cargando la lista de reservas…</p>
      ) : failed ? (
        <div className="reservation-list-empty" role="alert">
          <p>
            No se pudieron consultar las reservas. Intenta actualizar
            nuevamente.
          </p>
          <button
            className="btn btn-secondary"
            disabled={refreshing}
            onClick={onRetry}
          >
            Reintentar lista de reservas
          </button>
        </div>
      ) : list.error ? (
        <p>Corrige las fechas de los filtros.</p>
      ) : list.filtered.length === 0 ? (
        <div className="reservation-list-empty">
          <h2>
            {reservas.length === 0
              ? "Todavía no hay reservas"
              : "No hay coincidencias"}
          </h2>
          <p>
            {list.active
              ? "Prueba otros filtros o pulsa Limpiar filtros."
              : "Las reservas de los conductores aparecerán aquí. Pulsa Actualizar reservas para consultar de nuevo; no registres cobros sin una boleta válida."}
          </p>
        </div>
      ) : (
        list.filtered.map((reserva) => (
          <article
            key={reserva.id}
            aria-label={reserva.codigoReserva}
            style={{
              background: "var(--bg-card, #FFFFFF)",
              border: "1px solid #CBD5E1",
              borderRadius: 12,
              padding: 16,
              marginBottom: 16,
              overflowWrap: "anywhere",
            }}
          >
            <h2 style={{ fontSize: "1.1rem" }}>{reserva.codigoReserva}</h2>
            <ReservationOverstayNotice reserva={reserva} />
            <p>
              {reserva.clienteNombre} · <strong>{reserva.estado}</strong> · Bs.{" "}
              {reserva.total.toFixed(2)}
            </p>
            <ReservationPaymentDetails reserva={reserva} />
            {reserva.estado === "PENDIENTE_PAGO" &&
              reserva.metodoPago === "QR" && (
                <button
                  className="btn btn-primary"
                  onClick={() => onConfirmQr(reserva)}
                >
                  Revisar transferencia QR
                </button>
              )}
            {reserva.detalles.map((detalle) => {
              const salida = detalle.movimientos?.some(
                (movimiento) => movimiento.tipoMovimiento === "SALIDA",
              );
              const entrada = detalle.movimientos?.some(
                (movimiento) => movimiento.tipoMovimiento === "ENTRADA",
              );
              return (
                <div
                  key={detalle.id ?? detalle.espacioId}
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 12,
                    alignItems: "center",
                    marginTop: 12,
                  }}
                >
                  <span>
                    {detalle.codigoEspacio} ·{" "}
                    {detalle.vehiculoPlaca ?? "Sin placa"} ·{" "}
                    {salida
                      ? "Salida registrada"
                      : entrada
                        ? "Vehículo dentro"
                        : "Sin ingreso"}
                  </span>
                  <button
                    className="btn btn-secondary"
                    disabled={
                      !detalle.id ||
                      salida ||
                      reserva.estado === "CANCELADA" ||
                      reserva.estado === "COMPLETADA"
                    }
                    onClick={() =>
                      onSelect({
                        token: reserva.codigoReserva,
                        detalleId: detalle.id,
                      })
                    }
                  >
                    Validar {detalle.codigoEspacio}
                  </button>
                </div>
              );
            })}
          </article>
        ))
      )}
    </>
  );
}
