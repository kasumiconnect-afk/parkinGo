import { useState } from "react";
import { useNavigate } from "react-router";
import { useAuthStore } from "../../../../store/useAuthStore";
import { useOperatorParking } from "../../../parking-operator/application/useOperatorParking";
import { useReservationNotices } from "../../application/useReservationNotices";
import { useReservasEstacionamientoQuery } from "../../application/useReservasEstacionamientoQuery";
import { useReservationReminders } from "../../application/useReservationReminders";
import type { BoletaReserva } from "../../../driver/domain/DriverBooking";
import type { ReminderScope } from "../../domain/ReservationReminder";
import { reminderMessage } from "../../domain/ReservationReminder";
import "./ReservationReminders.css";
const EMPTY: readonly BoletaReserva[] = [];
type Status = "loading" | "error" | "unassigned" | "ready";
interface Props {
  rows: readonly BoletaReserva[];
  scope: ReminderScope;
  status: Status;
  updatedAt: number;
  fetching: boolean;
  onRetry: () => void;
  onOpenReservations: () => void;
}
function ReservationReminders({
  rows,
  scope,
  status,
  updatedAt,
  fetching,
  onRetry,
  onOpenReservations,
}: Props) {
  const [mode, setMode] = useState<"auto" | "open" | "closed">("auto");
  const { reminders, stale } = useReservationReminders(
    { rows, ready: status === "ready", updatedAt, fetching },
    scope,
  );
  const open = mode === "open" || (mode === "auto" && reminders.length > 0);
  const unavailable = status === "error" || stale;
  return (
    <section
      className="reservation-reminders"
      aria-label="Recordatorios de estadía"
    >
      <div className="reservation-reminders__header">
        <button
          type="button"
          className="reservation-reminders__toggle"
          aria-expanded={open}
          onClick={() => setMode(open ? "closed" : "open")}
        >
          <i className="fa-regular fa-bell" aria-hidden="true" />
          <span>Recordatorios de estadía</span>
          <span
            className={`reservation-reminders__count ${reminders.some((item) => item.threshold === 10) ? "reservation-reminders__count--urgent" : ""}`}
          >
            {status === "loading"
              ? "Consultando"
              : unavailable
                ? "No disponible"
                : status === "unassigned"
                  ? "Sin asignación"
                  : reminders.length}
          </span>
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          aria-label="Actualizar recordatorios"
          onClick={onRetry}
          disabled={fetching}
        >
          Actualizar avisos
        </button>
        {reminders.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenReservations}
          >
            Revisar estadías
          </button>
        )}
      </div>
      {open && (
        <div className="reservation-reminders__body">
          <p className="reservation-reminders__note">
            Avisos de 30 y 10 minutos mientras la web está abierta. Se muestran
            los minutos restantes; los avisos se actualizan al consultar las
            reservas.
          </p>
          {status === "loading" ? (
            <p role="status">
              Consultando las estadías para comprobar los recordatorios…
            </p>
          ) : unavailable ? (
            <div role="alert">
              <p>
                No se pudieron verificar los recordatorios. Comprueba tu
                conexión y actualiza las reservas.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRetry}
                disabled={fetching}
              >
                Reintentar recordatorios
              </button>
            </div>
          ) : status === "unassigned" ? (
            <p>
              Solicita la asignación de un parqueo para habilitar los
              recordatorios.
            </p>
          ) : reminders.length === 0 ? (
            <p>
              No hay estadías en curso que terminen en los próximos 30 minutos.
            </p>
          ) : (
            <ul>
              {reminders.map((item) => (
                <li
                  key={item.key}
                  className={
                    item.threshold === 10
                      ? "reservation-reminders__item reservation-reminders__item--urgent"
                      : "reservation-reminders__item"
                  }
                >
                  <strong>
                    {item.threshold === 10
                      ? "Finaliza en breve"
                      : "Próxima a finalizar"}
                  </strong>
                  <span>{reminderMessage(item)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
export function DriverReservationReminders({
  onOpenReservations,
}: {
  onOpenReservations: () => void;
}) {
  const user = useAuthStore((state) => state.user);
  const query = useReservationNotices();
  if (!user?.id || user.role !== "DRIVER") return null;
  return (
    <ReservationReminders
      key={user.id}
      rows={query.data ?? EMPTY}
      scope={{ role: "driver", userId: user.id }}
      status={query.isPending ? "loading" : query.isError ? "error" : "ready"}
      updatedAt={query.dataUpdatedAt}
      fetching={query.isFetching}
      onRetry={() => void query.refetch()}
      onOpenReservations={onOpenReservations}
    />
  );
}
export function OperatorReservationReminders() {
  const user = useAuthStore((state) => state.user),
    navigate = useNavigate();
  const parking = useOperatorParking(true);
  const query = useReservasEstacionamientoQuery(
    parking.isError ? undefined : parking.data?.id,
  );
  if (!user?.id || user.role !== "PARKING_OPERATOR") return null;
  const status: Status = parking.isPending
    ? "loading"
    : parking.isError
      ? "error"
      : !parking.data?.id
        ? "unassigned"
        : query.isPending
          ? "loading"
          : query.isError
            ? "error"
            : "ready";
  return (
    <ReservationReminders
      key={`${user.id}:${parking.data?.id ?? "none"}`}
      rows={query.data ?? EMPTY}
      scope={{ role: "operator", userId: user.id, parkingId: parking.data?.id }}
      status={status}
      updatedAt={Math.min(query.dataUpdatedAt, parking.dataUpdatedAt)}
      fetching={query.isFetching || parking.isFetching}
      onRetry={() => {
        void parking.refetch();
        void query.refetch();
      }}
      onOpenReservations={() => void navigate("/dashboard/operator/reservas")}
    />
  );
}
