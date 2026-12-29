import { useEffect, useState } from "react";
import type { BoletaReserva } from "../../domain/DriverBooking";
import { useStaticQrPayment } from "../../../reservas/application/useStaticQrPayment";
import { authErrorMessage } from "../../../auth/application/authErrorMessage";

interface QrPaymentCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  reserva: BoletaReserva | null;
}

export function QrPaymentCheckoutModal({
  isOpen,
  onClose,
  reserva,
}: QrPaymentCheckoutModalProps) {
  const { status, qr } = useStaticQrPayment(reserva?.id ?? "", isOpen);
  const [now, setNow] = useState(() => Date.now());
  const [brokenImage, setBrokenImage] = useState<string | null>(null);
  useEffect(() => {
    if (!isOpen) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOpen]);
  if (!isOpen || !reserva) return null;
  const pending = status.data?.estado === "PENDIENTE_PAGO";
  const confirmed = ["CONFIRMADA", "EN_CURSO", "COMPLETADA"].includes(
    status.data?.estado ?? "",
  );
  const cancelled = status.data?.estado === "CANCELADA";
  const data = qr.data?.qrData;
  const seconds = data
    ? Math.max(0, Math.floor((Date.parse(data.expiraEn) - now) / 1000))
    : 0;
  const expired = Boolean(data && seconds <= 0);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="static-qr-title"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15,23,42,.7)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: "1rem",
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          background: "#FFFFFF",
          color: "#17211B",
          borderRadius: 16,
          width: "100%",
          maxWidth: 500,
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 25px 50px #0004",
        }}
      >
        <header
          style={{
            background: "#063D25",
            color: "#FFFFFF",
            padding: 20,
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <h2 id="static-qr-title" style={{ margin: 0, fontSize: "1.2rem" }}>
              Pago con QR bancario
            </h2>
            <p style={{ margin: "8px 0 0" }}>Boleta {reserva.codigoReserva}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar pago QR"
            onClick={onClose}
            style={{
              color: "#FFFFFF",
              background: "transparent",
              border: 0,
              cursor: "pointer",
              fontSize: 24,
            }}
          >
            ×
          </button>
        </header>
        <div
          style={{
            padding: 20,
            display: "grid",
            gap: 12,
            overflowWrap: "anywhere",
          }}
        >
          <p>
            <strong>{reserva.estacionamientoNombre}</strong>
          </p>
          <p>
            Monto exacto de esta reserva:{" "}
            <strong>Bs. {reserva.total.toFixed(2)}</strong>
          </p>
          {status.isPending && (
            <p role="status">Consultando estado de la reserva…</p>
          )}
          {status.isError && (
            <div role="alert">
              <p>
                No pudimos consultar el estado. Verifica la reserva antes de
                transferir.
              </p>
              <button onClick={() => void status.refetch()}>
                Reintentar estado del pago
              </button>
            </div>
          )}
          {confirmed && !status.isError && (
            <p role="status">
              El personal del parqueo confirmó tu pago. Tu ticket de acceso ya
              está disponible.
            </p>
          )}
          {cancelled && !status.isError && (
            <p role="alert">
              Esta reserva está cancelada o vencida. No realices una
              transferencia para esta boleta.
            </p>
          )}
          {pending && !status.isError && (
            <>
              <p>
                El QR es estático. Ingresa el monto exacto en tu aplicación
                bancaria y verifica el destinatario antes de transferir.
              </p>
              {qr.isPending && <p role="status">Cargando QR del parqueo…</p>}
              {qr.isError && (
                <div role="alert">
                  <p>
                    {authErrorMessage(
                      qr.error,
                      "No se pudo cargar el QR. Consulta al operador antes de pagar.",
                    )}
                  </p>
                  <button onClick={() => void qr.refetch()}>
                    Reintentar QR
                  </button>
                </div>
              )}
              {data && !qr.isError && !expired && (
                <>
                  <p>
                    <strong>{data.banco}</strong>
                    <br />
                    Destinatario: {data.titular}
                  </p>
                  {brokenImage === data.imagenUrl ? (
                    <p role="alert">
                      No se pudo mostrar la imagen bancaria. Consulta al
                      operador antes de transferir.
                    </p>
                  ) : (
                    <>
                      <a
                        href={data.imagenUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Abrir imagen bancaria original"
                      >
                        <img
                          src={data.imagenUrl}
                          alt="QR bancario estático del parqueo"
                          onError={() => setBrokenImage(data.imagenUrl)}
                          style={{
                            display: "block",
                            width: "100%",
                            height: "auto",
                            borderRadius: 8,
                          }}
                        />
                      </a>
                      <a href={data.imagenUrl} target="_blank" rel="noreferrer">
                        Abrir imagen original para guardar o escanear
                      </a>
                    </>
                  )}
                  <p>
                    Vigencia de la imagen bancaria: hasta{" "}
                    {new Date(
                      Date.parse(data.validoHasta) - 1,
                    ).toLocaleDateString("es-BO", {
                      timeZone: "America/La_Paz",
                    })}
                    .
                  </p>
                  <p role="timer" aria-live="off">
                    Plazo restante para confirmar esta reserva:{" "}
                    {Math.floor(seconds / 60)
                      .toString()
                      .padStart(2, "0")}
                    :{(seconds % 60).toString().padStart(2, "0")}
                  </p>
                </>
              )}
              {expired && (
                <p role="alert">
                  El plazo para usar este QR en esta reserva terminó. No
                  transfieras; consulta al operador.
                </p>
              )}
              <p>
                El pago permanece pendiente hasta que el operador compruebe el
                abono. Mostrar un comprobante o cerrar esta ventana no acredita
                el pago. Comunica al operador el código de tu boleta.
              </p>
              <button
                className="btn btn-outline"
                onClick={() => void status.refetch()}
                disabled={status.isFetching}
              >
                Consultar confirmación del operador
              </button>
            </>
          )}
          <button className="btn btn-primary" type="button" onClick={onClose}>
            {confirmed ? "Ver ticket de acceso" : "Volver a mi reserva"}
          </button>
        </div>
      </div>
    </div>
  );
}
