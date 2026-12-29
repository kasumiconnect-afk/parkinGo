import { operationsDocument } from "../../domain/ReservationExport";
import { ReservationExportActions } from "./ReservationExportActions";
import { useMemo } from "react";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
import {
  operationalMoney,
  operationalReport,
} from "../../domain/OperationalReport";
export function OperationalReportSummary({
  reservas,
  refreshing = false,
}: {
  reservas: BoletaReserva[];
  refreshing?: boolean;
}) {
  const report = useMemo(() => operationalReport(reservas), [reservas]);
  const values: [string, string | number][] = [
    ["Efectivo completado", operationalMoney(report.cash)],
    ["QR confirmado", operationalMoney(report.qr)],
    ["Otros métodos completados", operationalMoney(report.other)],
    [
      "Saldo pendiente de reservas activas",
      operationalMoney(report.totalPorCobrar),
    ],
    ["Pagos reembolsados registrados", operationalMoney(report.refunds)],
    ["Entradas registradas", report.entries],
    ["Salidas registradas", report.exits],
    ["Vehículos dentro", report.inside],
  ];
  return (
    <details
      aria-label="Reporte operativo"
      style={{
        background: "var(--bg-card, #fff)",
        border: "1px solid var(--border-subtle, #CBD5CE)",
        borderRadius: 8,
        padding: 16,
        marginBottom: 16,
      }}
    >
      <summary style={{ cursor: "pointer", fontWeight: 700, color: "#006D36" }}>
        Reporte operativo del parqueo
      </summary>
      <p style={{ fontSize: ".8rem" }}>
        Todas las reservas consultadas, sin aplicar los filtros de la lista.
        Cobros según pagos completados registrados; el QR requiere confirmación
        manual.
      </p>
      {report.missing > 0 && (
        <p role="status">
          Faltan datos válidos de pago en {report.missing} reserva(s). Los
          importes no están disponibles.
        </p>
      )}
      <ReservationExportActions
        label="reporte operativo"
        disabled={refreshing}
        createDocument={() => operationsDocument(reservas)}
      />
      <dl
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(200px,100%),1fr))",
          gap: 12,
        }}
      >
        {values.map(([label, value]) => (
          <div key={label}>
            <dt style={{ fontSize: ".8rem" }}>{label}</dt>
            <dd style={{ margin: 0, fontWeight: 700 }}>{value}</dd>
          </div>
        ))}
      </dl>
      <p style={{ fontSize: ".75rem", color: "#64748B" }}>
        Resumen acumulado del estado actual de los registros. Los reembolsados
        se muestran por separado y no se restan otra vez de los completados. No
        es un cierre histórico de caja. Los vehículos dentro requieren entrada
        registrada y ausencia de salida, incluso si venció o se canceló la
        reserva.
      </p>
    </details>
  );
}
