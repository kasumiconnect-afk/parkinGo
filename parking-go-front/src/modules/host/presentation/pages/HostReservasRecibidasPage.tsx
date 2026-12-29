import { useAuthStore } from "../../../../store/useAuthStore";
import { AvailabilityCalendar } from "../../../reservas/presentation/components/AvailabilityCalendar";
import { feedbackError } from "../../../../core/utils/feedbackError";
// src/modules/host/presentation/pages/HostReservasRecibidasPage.tsx
import React, { useState } from "react";
import { useMiEstacionamientoQuery } from "../../../estacionamientos/application/useEstacionamientosQuery";
import { useReservasEstacionamientoQuery } from "../../../reservas/application/useReservasEstacionamientoQuery";
import { useConfirmarPagoMutation } from "../../../reservas/application/usePagosReservaMutations";
import { ReservasRecibidasTable } from "../../../reservas/presentation/components/ReservasRecibidasTable";
import { ModalConfirmarPagoEfectivo } from "../../../reservas/presentation/components/ModalConfirmarPagoEfectivo";
import { ModalEscanerAccesoGarita } from "../components/ModalEscanerAccesoGarita";
import { ManualQrConfirmationModal } from "../../../reservas/presentation/components/ManualQrConfirmationModal";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
import { showToast } from "../../../../core/utils/toastr";

export const HostReservasRecibidasPage: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const parkingQuery = useMiEstacionamientoQuery();
  const { data: miEstacionamiento, isLoading: loadingParking } = parkingQuery;
  const {
    data: reservas = [],
    isLoading: loadingReservas,
    refetch,
    isError: reservasFailed,
    isFetching: refreshing,
  } = useReservasEstacionamientoQuery(miEstacionamiento?.id);

  const confirmarPagoMutation = useConfirmarPagoMutation();
  const [selectedToPay, setSelectedToPay] = useState<BoletaReserva | null>(
    null,
  );
  const [qrToConfirm, setQrToConfirm] = useState<BoletaReserva | null>(null);
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);

  const handleConfirmarCobroEfectivo = async (payload: {
    reservaId: string;
    montoEntregado?: number;
    notas?: string;
  }) => {
    try {
      await confirmarPagoMutation.mutateAsync({
        reservaId: payload.reservaId,
        metodoPago: "EFECTIVO",
        montoEntregado: payload.montoEntregado,
        notas: payload.notas,
      });

      showToast.success(
        `Cobro en efectivo registrado exitosamente. La reserva ha sido confirmada.`,
        "Pagos",
      );
      setSelectedToPay(null);
      refetch();
    } catch (err: unknown) {
      console.error("Error al registrar cobro en efectivo:", err);
      showToast.error(
        feedbackError(
          err,
          "No se pudo registrar el cobro en efectivo. Verifica tu conexión o permisos.",
        ),
        "Pagos",
      );
    }
  };

  const isLoading = loadingParking || loadingReservas;
  const listError = parkingQuery.isError
    ? "No se pudo consultar tu parqueo. Intenta nuevamente."
    : !loadingParking && !miEstacionamiento?.id
      ? "No tienes un parqueo disponible para consultar reservas."
      : reservasFailed
        ? "No se pudieron consultar las reservas. Intenta actualizar nuevamente."
        : undefined;
  const retryList = () => {
    if (parkingQuery.isError || !miEstacionamiento?.id)
      void parkingQuery.refetch();
    else void refetch();
  };

  return (
    <div style={{ width: "100%", padding: "0.25rem 0" }}>
      {/* Cabecera del Módulo */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
          marginBottom: "1.25rem",
          borderBottom: "1px solid var(--border-subtle, #E2E8F0)",
          paddingBottom: "0.85rem",
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: "1.35rem",
              fontWeight: 800,
              color: "#0F172A",
            }}
          >
            Gestión de Reservas Recibidas
          </h2>
          <p
            style={{
              margin: "0.25rem 0 0 0",
              fontSize: "0.82rem",
              color: "#64748B",
            }}
          >
            Control de conductores, plazas asignadas y cobro exclusivo en garita
            (Efectivo & QR Digital) para{" "}
            <strong style={{ color: "#006D36" }}>
              {miEstacionamiento?.nombre || "Mi Cochera"}
            </strong>
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <button
            type="button"
            disabled={!miEstacionamiento?.id || parkingQuery.isError}
            onClick={() => setIsScannerOpen(true)}
            style={{
              background: "#006D36",
              color: "#FFFFFF",
              border: "none",
              borderRadius: "6px",
              padding: "0.5rem 1rem",
              fontSize: "0.82rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.45rem",
              boxShadow: "0 2px 6px rgba(0, 109, 54, 0.25)",
            }}
          >
            <i className="fa-solid fa-camera"></i>
            <span>Validar QR de Entrada</span>
          </button>

          <button
            type="button"
            aria-label="Actualizar reservas"
            onClick={retryList}
            disabled={isLoading || refreshing || parkingQuery.isFetching}
            style={{
              background: "#F1F5F9",
              border: "1px solid #CBD5E1",
              borderRadius: "6px",
              padding: "0.5rem 0.85rem",
              fontSize: "0.82rem",
              fontWeight: 700,
              color: "#334155",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            <i
              className={`fa-solid fa-rotate-right ${isLoading ? "fa-spin" : ""}`}
            ></i>
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {miEstacionamiento?.id && (
        <AvailabilityCalendar
          key={miEstacionamiento.id}
          estacionamientoId={miEstacionamiento.id}
        />
      )}

      {/* Tabla de Reservas Recibidas */}
      <ReservasRecibidasTable
        key={`${userId}:${miEstacionamiento?.id ?? "none"}`}
        errorMessage={listError}
        onRetry={retryList}
        refreshing={refreshing || parkingQuery.isFetching}
        reservas={reservas}
        loading={isLoading}
        onCobrarEfectivo={(reserva) => setSelectedToPay(reserva)}
        onConfirmarQr={setQrToConfirm}
      />

      {/* Modal de Cobro en Efectivo */}
      <ModalConfirmarPagoEfectivo
        isOpen={Boolean(selectedToPay)}
        onClose={() => setSelectedToPay(null)}
        reserva={selectedToPay}
        onConfirm={handleConfirmarCobroEfectivo}
        isLoading={confirmarPagoMutation.isPending}
      />
      {qrToConfirm && (
        <ManualQrConfirmationModal
          key={qrToConfirm.id}
          reserva={qrToConfirm}
          onClose={() => setQrToConfirm(null)}
        />
      )}

      {/* Modal de Escaneo y Validación QR en Garita */}
      <ModalEscanerAccesoGarita
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        estacionamientoId={miEstacionamiento?.id}
        onAccesoConfirmado={() => {
          refetch();
        }}
      />
    </div>
  );
};
