import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
const states: Readonly<Record<string, string>> = {
  PENDIENTE: "pendiente",
  COMPLETADO: "completado",
  FALLIDO: "fallido",
  REEMBOLSADO: "reembolsado",
};
export function ReservationPaymentDetails({
  reserva,
}: {
  reserva: BoletaReserva;
}) {
  const labels = Array.isArray(reserva.pagos)
    ? [
        ...new Set(
          reserva.pagos.map(
            (payment) =>
              `${payment.metodoPago === "QR" ? "QR" : payment.metodoPago === "EFECTIVO" ? "Efectivo" : "Otro método"}: ${states[payment.estado] ?? "estado no reconocido"}`,
          ),
        ),
      ]
    : null;
  return (
    <small
      style={{
        display: "block",
        fontSize: ".74rem",
        color: "var(--text-muted, #64748B)",
        marginTop: 6,
        overflowWrap: "anywhere",
      }}
    >
      Pagos registrados:{" "}
      {labels === null
        ? "datos no disponibles"
        : labels.length
          ? labels.join(" · ")
          : "sin registros"}
    </small>
  );
}
