import { showToast } from '../../../../core/utils/toastr';
import { useState, type FormEvent } from "react";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
import { useConfirmarPagoMutation } from "../../application/usePagosReservaMutations";
import { authErrorMessage } from "../../../auth/application/authErrorMessage";

export function ManualQrConfirmationModal({
  reserva,
  onClose,
}: {
  reserva: BoletaReserva;
  onClose: () => void;
}) {
  const confirm = useConfirmarPagoMutation();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checked || confirm.isPending) return;
    setError("");
    try {
      await confirm.mutateAsync({
        reservaId: reserva.id,
        metodoPago: "QR",
        confirmadoManualmente: true,
      });
      showToast.success('Pago QR confirmado y registrado correctamente.', 'Pagos');
      onClose();
    } catch (cause: unknown) {
      setError(
        authErrorMessage(
          cause,
          "No se pudo registrar la confirmación. Actualiza la reserva y revisa el pago.",
        ),
      );
    }
  }
  return (
    <div
      className="modal-backdrop open active"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-qr-title"
    >
      <form
        className="modal-box"
        onSubmit={(event) => void submit(event)}
        style={{ maxHeight: "90vh", overflowY: "auto" }}
      >
        <header className="modal-header">
          <h2 id="manual-qr-title">Confirmar transferencia QR</h2>
          <button
            type="button"
            aria-label="Cerrar confirmación QR"
            disabled={confirm.isPending}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div
          style={{ padding: 20, display: "grid", gap: 16, color: "#17211B" }}
        >
          <p>
            <strong>{reserva.codigoReserva}</strong> · {reserva.clienteNombre}
          </p>
          <p>
            Total a verificar: <strong>Bs. {reserva.total.toFixed(2)}</strong>
          </p>
          <p>
            Comprueba en la cuenta bancaria del parqueo el abono completo y que
            corresponda a esta boleta. Un comprobante presentado por el
            conductor no acredita por sí solo el pago.
          </p>
          <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => setChecked(event.target.checked)}
            />
            He verificado el abono completo en la cuenta bancaria del parqueo
            para esta boleta.
          </label>
          {error && <p role="alert">{error}</p>}
          <button
            className="btn btn-primary"
            disabled={!checked || confirm.isPending}
            type="submit"
          >
            {confirm.isPending
              ? "Registrando…"
              : "Confirmar pago QR verificado"}
          </button>
          <button
            className="btn btn-secondary"
            disabled={confirm.isPending}
            type="button"
            onClick={onClose}
          >
            Cancelar revisión
          </button>
        </div>
      </form>
    </div>
  );
}
